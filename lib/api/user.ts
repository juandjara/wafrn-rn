import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getJSON, statusError, StatusError } from '../http'
import {
  envAtom,
  getEnvironmentStatic,
  getInstanceEnvironment,
  instanceAtom,
  parseToken,
} from './auth'
import { EmojiBase, UserEmojiRelation } from './emojis'
import { Timestamps } from './types'
import { useAuth, useParsedToken } from '../contexts/AuthContext'
import { PostUser } from './posts.types'
import { PrivateOptionNames, PublicOption, PublicOptionNames } from './settings'
import { BSKY_HOST } from './html'
import { toggleFollowUser } from '../interaction'
import type { MediaUploadPayload } from './media'
import { formatAvatarUrl, formatFaviconUrl, formatUserUrl } from '../formatters'
import useAsyncStorage from '../useLocalStorage'
import { useToasts } from '../toasts'
import { getUploadableFile } from '@/lib/files'
import { router } from 'expo-router'
import { useTransition } from 'react'
import { isValidURL } from './content'

export type User = {
  createdAt: string // iso date
  avatar: string
  blocked: boolean
  description: string // HTML
  url: string
  serverBlocked: boolean
  remoteId: string | null
  name: string
  muted: boolean
  id: string
  headerImage: string | null
  followed: number
  followers: number
  followerCount: number | null
  followingCount: number | null
  federatedHostId: string | null
  federatedHost: null | {
    blocked: boolean
    createdAt: string // iso date
    updatedAt: string // iso date
    detail: string | null
    displayName: string
    friendServer: boolean
    id: string
    publicInbox: string
    publicKey: string | null
  }
  emojis: UserEmoji[]
  publicOptions: PublicOption[]
  bskyDid?: string
  manuallyAcceptsFollows: boolean
  postCount: number
  isBlueskyUser?: boolean
  isFediverseUser?: boolean
  isBskyPrimary?: boolean
  isAdmin?: boolean
  isBot?: boolean
  hideFollows?: boolean
  hideProfileNotLoggedIn?: boolean
  disableEmailNotifications?: boolean
  userMigratedTo?: string // raw actor URL, from the ActivityPub movedTo property
  migratedTo?: string // same account resolved to a handle; absent when this instance doesn't know the target user
  displayUrl?: string
  alternateUrl?: string
}
export type UserEmoji = EmojiBase &
  Timestamps & {
    emojiCollectionId: string | null
    userEmojiRelations: Timestamps & UserEmojiRelation
  }

export async function getUser(
  token: string,
  signal: AbortSignal,
  handle?: string,
) {
  if (!handle) {
    const parsed = parseToken(token)!
    handle = parsed.url
  }
  const instanceHost = new URL(instanceAtom.get()).host
  if (handle.endsWith(instanceHost)) {
    handle = handle.replace(instanceHost, '').replaceAll('@', '')
  }

  try {
    const env = getEnvironmentStatic()
    const json = await getJSON(`${env?.API_URL}/user?id=${handle}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
    return json as User
  } catch (e) {
    if ((e as StatusError).status === 404) {
      throw statusError(404, `User "${handle}" not found`)
    } else {
      throw e
    }
  }
}

export function useCurrentUser() {
  const { token } = useAuth()
  return useQuery({
    queryKey: ['currentUser', token],
    queryFn: ({ signal }) => getUser(token!, signal),
    enabled: !!token,
  })
}

export function useUser(handle: string) {
  const { token } = useAuth()
  return useQuery({
    queryKey: ['user', handle],
    queryFn: ({ signal }) => getUser(token!, signal, handle),
    enabled: !!token,
  })
}

async function refetchUserData(token: string, handle: string) {
  const env = getEnvironmentStatic()
  await getJSON(
    `${env?.API_URL}/user/${encodeURIComponent(handle)}/refetchData`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  )
}

export function useRefetchUserDataMutation(user: User) {
  const qc = useQueryClient()
  const { token } = useAuth()
  const { showToastError, showToastSuccess, showToastInfo } = useToasts()

  return useMutation({
    mutationKey: ['refetchUserData', user.url],
    mutationFn: () => refetchUserData(token!, user.url),
    onMutate: () => {
      showToastInfo('Refetching remote user...')
    },
    onError: (err) => {
      console.error(err)
      showToastError('Failed to refetch user data')
    },
    onSuccess: () => {
      showToastSuccess('User data refetched')
      return qc.invalidateQueries({ queryKey: ['user', user.url] })
    },
  })
}

const ACCOUNT_SWITCHER_KEY = 'wafrn_account_switcher_data'

type SavedAccount = {
  token: string
  instance: string
  cacheHost?: string
}

export function useAccounts() {
  const qc = useQueryClient()
  const { env, token, setToken, instance, setInstance } = useAuth()
  const {
    loading: _loading,
    value: _accountsData,
    setValue: setAccountsData,
  } = useAsyncStorage<SavedAccount[]>(ACCOUNT_SWITCHER_KEY, [])
  const { showToastSuccess } = useToasts()
  const [loadingTransition, startTransition] = useTransition()
  const loading = _loading || loadingTransition

  const accountsData = _accountsData?.length
    ? _accountsData
    : [{ token: token!, instance, cacheHost: env?.CACHE_HOST }]

  const accounts = accountsData
    .map((a) => {
      const user = parseToken(a.token)
      if (!user) {
        return null
      }
      // avatars must be fetched from the home server because current server may not have them cached
      const avatar = formatAvatarUrl(
        { id: user.userId, avatar: undefined },
        a.cacheHost || a.instance,
      )
      const instanceHost = isValidURL(a.instance)
        ? new URL(a.instance).host
        : a.instance
      const fullUrl =
        user.url.lastIndexOf('@') > 0 ? user.url : `${user.url}@${instanceHost}`
      return {
        id: user.userId,
        url: user.url,
        fullUrl: formatUserUrl(fullUrl),
        avatar,
        role: user.role,
        email: user.email,
        token: a.token,
        instance: a.instance,
      }
    })
    .filter((a) => !!a)
    .sort((a, b) => a.fullUrl.localeCompare(b.fullUrl))

  function addAccount(token: string, instance: string, cacheHost: string) {
    setAccountsData([...accountsData, { token, instance, cacheHost }])
  }
  function removeAccount(userId: string) {
    setAccountsData(
      accountsData.filter((a) => {
        const parsed = parseToken(a.token, true)
        const shouldDelete = parsed && parsed.userId === userId
        return !shouldDelete
      }),
    )
  }
  function removeAll() {
    setAccountsData([])
  }
  function getAccountData(userId: string) {
    return accountsData.find((a) => {
      const parsed = parseToken(a.token, true)
      return parsed && parsed.userId === userId
    })
  }
  function requireAccountData(userId: string) {
    const data = getAccountData(userId)
    if (!data?.token || !data?.instance) {
      throw new Error(`invalid account data: ${JSON.stringify(data)}`)
    }
    return data
  }
  function updateCacheHost(token: string, cacheHost: string) {
    setAccountsData(
      accountsData.map((a) => {
        if (a.token === token) {
          return { ...a, cacheHost }
        }
        return a
      }),
    )
  }

  function nextTick() {
    return new Promise<void>((resolve) => {
      setTimeout(resolve)
    })
  }

  async function selectAccount(userId: string) {
    const account = accounts.find((a) => a.id === userId)
    if (!account) {
      return
    }

    const { token, instance } = account
    startTransition(async () => {
      setInstance(instance)
      setToken(token)
      const env = await getInstanceEnvironment(instance)
      envAtom.set(env)
      updateCacheHost(token, env.CACHE_HOST)
      const url = parseToken(token)?.url ?? ''
      showToastSuccess(`You are now waffing as ${url}`)
      await nextTick()
      await qc.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] !== 'environment',
      })
    })
  }

  return {
    accounts,
    loading,
    addAccount,
    removeAccount,
    selectAccount,
    removeAll,
    getAccountData,
    requireAccountData,
  }
}

export type Follow = Omit<PostUser, 'remoteId'> & {
  follows: Timestamps & {
    accepted: boolean
    followerId: string
    followedId: string
    remoteFollowId: string | null
  }
}

export async function getFollowers(
  token: string,
  signal: AbortSignal,
  handle: string,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(
    `${env?.API_URL}/user/${handle}/follows?followers=false`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  return json as Follow[]
}
export async function getFollowed(
  token: string,
  signal: AbortSignal,
  handle: string,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(
    `${env?.API_URL}/user/${handle}/follows?followers=true`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  return json as Follow[]
}

export function useFollowers(handle?: string) {
  const { token } = useAuth()
  return useQuery({
    queryKey: ['followers', handle],
    queryFn: ({ signal }) => getFollowers(token!, signal, handle!),
    enabled: !!token && !!handle,
  })
}

export function useFollowed(handle?: string) {
  const { token } = useAuth()
  return useQuery({
    queryKey: ['followed', handle],
    queryFn: ({ signal }) => getFollowed(token!, signal, handle!),
    enabled: !!token && !!handle,
  })
}

export function getRemoteInfo(user: User, atprotoHost = BSKY_HOST) {
  if (user.remoteId) {
    return {
      href: user.displayUrl || user.remoteId,
      name: user.federatedHost?.displayName,
    }
  }
  if (user.bskyDid && user.url.startsWith('@')) {
    try {
      const url = new URL(`https://${atprotoHost}/profile/${user.bskyDid}`)
      return {
        href: url.toString(),
        name: url.hostname,
      }
    } catch (err) {
      console.error(err)
      return null
    }
  }
  return null
}

export type EditProfilePayload = {
  name?: string
  avatar?: MediaUploadPayload
  headerImage?: MediaUploadPayload
  description?: string // html, not markdown
  manuallyAcceptsFollows?: boolean
  hideFollows?: boolean
  hideProfileNotLoggedIn?: boolean
  disableEmailNotifications?: boolean
  isBot?: boolean
  options?: {
    name: PrivateOptionNames | PublicOptionNames
    value: string // result of JSON.stringify
  }[]
}

async function updateProfile(token: string, payload: EditProfilePayload) {
  const formData = new FormData()
  formData.append('name', payload.name || '')
  formData.append('description', payload.description || '')
  formData.append(
    'manuallyAcceptsFollows',
    payload.manuallyAcceptsFollows ? 'true' : 'false',
  )
  formData.append('hideFollows', payload.hideFollows ? 'true' : 'false')
  formData.append(
    'hideProfileNotLoggedIn',
    payload.hideProfileNotLoggedIn ? 'true' : 'false',
  )
  formData.append(
    'disableEmailNotifications',
    payload.disableEmailNotifications ? 'true' : 'false',
  )
  formData.append('isBot', payload.isBot ? 'true' : 'false')
  formData.append('options', JSON.stringify(payload.options || []))
  if (payload.avatar) {
    formData.append('avatar', await getUploadableFile(payload.avatar))
  }
  if (payload.headerImage) {
    formData.append('headerImage', await getUploadableFile(payload.headerImage))
  }

  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/editProfile`, {
    method: 'POST',
    body: formData,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useEditProfileMutation() {
  const qc = useQueryClient()
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()
  const { data: me } = useCurrentUser()
  const handle = me?.url

  return useMutation({
    mutationKey: ['editProfile'],
    mutationFn: (payload: EditProfilePayload) =>
      updateProfile(token!, {
        ...payload,
        name: payload.name || me?.name,
        description: payload.description || me?.description,
        manuallyAcceptsFollows:
          payload.manuallyAcceptsFollows ?? me?.manuallyAcceptsFollows,
        hideFollows: payload.hideFollows ?? me?.hideFollows,
        hideProfileNotLoggedIn:
          payload.hideProfileNotLoggedIn ?? me?.hideProfileNotLoggedIn,
        disableEmailNotifications:
          payload.disableEmailNotifications ?? me?.disableEmailNotifications,
        isBot: payload.isBot ?? me?.isBot,
      }),
    onError: (err, variables, context) => {
      console.error(err)
      showToastError('Failed editing profile')
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Profile edited`)
    },
    // after either error or success, refetch the settings to account for new options
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'settings' ||
          query.queryKey[0] === 'currentUser' ||
          (query.queryKey[0] === 'user' && query.queryKey[1] === handle),
      })
    },
  })
}

async function approveFollow(token: string, followId: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/user/approveFollow/${followId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useApproveFollowMutation() {
  const qc = useQueryClient()
  const me = useParsedToken()
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['approveFollow'],
    mutationFn: (followId: string) => approveFollow(token!, followId),
    onError: (err, variables, context) => {
      console.error(err)
      showToastError('Failed approving follow')
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Follow approved`)
    },
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) => {
          const query1 =
            query.queryKey[0] === 'followers' && query.queryKey[1] === me?.url
          const query2 = query.queryKey[0] === 'settings'
          const query3 = query.queryKey[0] === 'notificationsBadge'
          return query1 || query2 || query3
        },
      })
    },
  })
}

async function deleteFollow(token: string, followId: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/user/deleteFollow/${followId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useDeleteFollowMutation() {
  const qc = useQueryClient()
  const me = useParsedToken()
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['deleteFollow'],
    mutationFn: (followId: string) => deleteFollow(token!, followId),
    onError: (err, variables, context) => {
      console.error(err)
      showToastError('Failed deleting follow')
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Follow deleted`)
    },
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) => {
          const query1 =
            query.queryKey[0] === 'followers' && query.queryKey[1] === me?.url
          const query2 = query.queryKey[0] === 'settings'
          const query3 = query.queryKey[0] === 'notificationsBadge'
          return query1 || query2 || query3
        },
      })
    },
  })
}

type MastodonCSVParseResponse = {
  foundUsers: Omit<PostUser, 'remoteId'>[]
  notFoundUsers: string[]
}

async function loadMastodonFollowersCSV(token: string, localFileUri: string) {
  const env = getEnvironmentStatic()
  const url = `${env?.API_URL}/loadFollowList`
  const fd = new FormData()
  const file = await getUploadableFile({ uri: localFileUri })
  fd.append('follows', file)

  const json = await getJSON(url, {
    method: 'POST',
    body: fd,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  })

  const data = json as MastodonCSVParseResponse
  const found = data.foundUsers
  const notFound = data.notFoundUsers.filter((u) => u && u !== '@')

  return {
    total: found.length + notFound.length,
    found: found.length,
    notFound: notFound.length,
    users: [
      ...notFound.map((u) => ({ type: 'notFound' as const, username: u })),
      ...found.map((u) => ({ type: 'found' as const, user: u })),
    ],
  }
}

export function useFollowsParserMutation() {
  const { token } = useAuth()
  const qc = useQueryClient()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['importFollows'],
    mutationFn: (localFileUri: string) =>
      loadMastodonFollowersCSV(token!, localFileUri),
    onError: (err, variables, context) => {
      console.error(err)
      showToastError('CSV Follows read failed')
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`CSV Follows loaded`)
    },
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) => {
          const query1 =
            query.queryKey[0] === 'followers' && query.queryKey[1] === 'me'
          const query2 = query.queryKey[0] === 'settings'
          const query3 = query.queryKey[0] === 'notificationsBadge'
          return query1 || query2 || query3
        },
      })
    },
  })
}

export function useFollowAllMutation() {
  const qc = useQueryClient()
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['followAll'],
    mutationFn: async ({
      users,
      progressCallback,
    }: {
      users: { id: string; url: string }[]
      progressCallback: (ev: number) => void
    }) => {
      let count = 0
      let countOk = 0
      for (const user of users) {
        count++
        progressCallback(count)
        try {
          await toggleFollowUser({
            token: token!,
            userId: user.id,
            isFollowing: false,
          })
          countOk++
        } catch (err) {
          console.error(err)
          showToastError(`Error while following ${formatUserUrl(user.url)}`)
        }
      }
      return countOk
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError('Failed following users')
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Followed ${data}/${variables.users.length} users`)
    },
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) => {
          const query1 =
            query.queryKey[0] === 'followers' && query.queryKey[1] === 'me'
          const query2 = query.queryKey[0] === 'settings'
          const query3 = query.queryKey[0] === 'notificationsBadge'
          return query1 || query2 || query3
        },
      })
    },
  })
}

type RegisterPayload = {
  email: string
  password: string
  inviteCode?: string
  url: string // username
  birthDate: string // date in ms
  avatar?: MediaUploadPayload
  description: string // bio
}

export async function register(token: string, payload: RegisterPayload) {
  const formData = new FormData()
  formData.append('email', payload.email)
  formData.append('password', payload.password)
  if (payload.inviteCode) {
    formData.append('inviteCode', payload.inviteCode)
  }
  formData.append('url', payload.url)
  formData.append('birthDate', payload.birthDate)
  formData.append('description', payload.description)
  if (payload.avatar) {
    formData.append('avatar', await getUploadableFile(payload.avatar))
  }

  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/register`, {
    method: 'POST',
    body: formData,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useRegisterMutation() {
  const { token } = useAuth()
  const { showToastError } = useToasts()

  return useMutation({
    mutationKey: ['register'],
    mutationFn: (payload: RegisterPayload) => register(token!, payload),
    onError: (err) => {
      console.error(err)
      const code = (err as StatusError).status
      if (code === 401) {
        showToastError('This username or email already exists')
      } else if (code === 400) {
        showToastError('Invalid register form data')
      } else {
        showToastError(err.message)
      }
    },
  })
}

export async function requestPasswordChange(token: string, email: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/forgotPassword`, {
    method: 'POST',
    body: JSON.stringify({ email }),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
}

export function usePasswordChangeRequestMutation() {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['password-change-request'],
    mutationFn: (email: string) => requestPasswordChange(token!, email),
    onSuccess: () => {
      showToastSuccess(
        'Request sent! If your email address is correct, you should receive an email soon',
      )
    },
    onError: (err) => {
      console.error(err)
      const code = (err as StatusError).status
      if (code === 400) {
        showToastError('Invalid email')
      } else {
        showToastError(err.message)
      }
    },
  })
}

type PasswordChangePayload = {
  email: string
  password: string
  code: string
}

async function completePasswordChange(
  token: string,
  payload: PasswordChangePayload,
) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/resetPassword`, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
}

export function usePasswordChangeCompleteMutation() {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['password-change-complete'],
    mutationFn: (payload: PasswordChangePayload) =>
      completePasswordChange(token!, payload),
    onSuccess: () => {
      showToastSuccess('Password changed!')
    },
    onError: (err) => {
      console.error(err)
      showToastError('Password change failed')
    },
  })
}

export function useAccountActivateMutation() {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['account-activation'],
    mutationFn: (payload: AccountActivationPayload) =>
      activateAccount(token!, payload),
    onSuccess: () => {
      showToastSuccess('Your account was activated')
    },
    onError: (err) => {
      console.error(err)
      showToastError('Account activation failed')
    },
  })
}

type AccountActivationPayload = {
  email: string
  code: string
}

async function activateAccount(
  token: string,
  payload: AccountActivationPayload,
) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/activateUser`, {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
}

async function enableBluesky(token: string, password: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/v2/enable-bluesky`, {
    method: 'POST',
    body: JSON.stringify({ password }),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useEnableBlueskyMutation() {
  const { token } = useAuth()
  const qc = useQueryClient()
  const me = useParsedToken()
  const handle = me?.url
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['enableBluesky'],
    mutationFn: (password: string) => enableBluesky(token!, password),
    onSuccess: () => {
      showToastSuccess('Bluesky integration enabled')
    },
    onError: (err) => {
      showToastError('Failed enabling Bluesky integration')
    },
    onSettled: () => {
      return qc.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'settings' ||
          query.queryKey[0] === 'currentUser' ||
          (query.queryKey[0] === 'user' && query.queryKey[1] === handle),
      })
    },
  })
}

const bskyLogo = require('@/assets/images/bluesky_logo.svg')
const fediLogo = require('@/assets/images/fediverse_logo.svg')
const bigW = require('@/assets/images/logo_w.png')

export function getIconFromInstance(user: User) {
  if (!user.federatedHost?.publicInbox) {
    return null
  }
  return { uri: formatFaviconUrl(user.federatedHost.publicInbox) }
}

export function getUrlDecoration(user: User) {
  const instanceIcon = getIconFromInstance(user)
  if (instanceIcon) {
    return instanceIcon
  }

  if (user.isBlueskyUser) {
    return bskyLogo
  }
  if (user.isFediverseUser) {
    return fediLogo
  }
  return bigW
}

export async function deleteAccount(token: string, password: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/user/selfDeactivate`, {
    method: 'POST',
    body: JSON.stringify({ password }),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useDeleteAccountMutation() {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()
  const { removeAccount } = useAccounts()

  return useMutation({
    mutationKey: ['deleteAccount'],
    mutationFn: (password: string) => deleteAccount(token!, password),
    onSuccess: () => {
      showToastSuccess('Account deleted')
      const account = parseToken(token, true)
      if (account) {
        removeAccount(account.userId)
      }
      router.navigate('/sign-out')
    },
    onError: () => {
      showToastError('Failed deleting account')
    },
  })
}

export async function getGifApiKey(token: string, signal: AbortSignal) {
  const env = getEnvironmentStatic()
  const json = await getJSON(`${env?.API_URL}/gifApiKey`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  })
  const data = json as { apiKey: string | undefined }
  return data.apiKey
}
