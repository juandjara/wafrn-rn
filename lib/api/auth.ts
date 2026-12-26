import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { getJSON } from '../http'
import { createAtom } from '@xstate/store'
import { getItem } from '@/lib/storage'
import { setStorageItemAsync } from '../useLocalStorage'
import * as WebBrowser from 'expo-web-browser'

export const AUTH_TOKEN_KEY = 'wafrn_token'
export const SAVED_INSTANCE_KEY = 'wafrn_instance_url'
export const DEFAULT_INSTANCE = 'https://app.wafrn.net'

export type EnvStatus = 'pending' | 'error' | 'success'

function getInitialAuthState() {
  try {
    const savedToken = getItem(AUTH_TOKEN_KEY)
    const savedInstance = getItem(SAVED_INSTANCE_KEY)
    const instance = savedInstance
      ? (JSON.parse(savedInstance) as string)
      : null
    const token = savedToken ? (JSON.parse(savedToken) as string) : null
    const tokenValid = !!parseToken(token)
    return { token: tokenValid ? token : null, instance }
  } catch (err) {
    console.error('Failed to restore auth state:', err)
    return { token: null, instance: null }
  }
}
const { token, instance } = getInitialAuthState()

export const tokenAtom = createAtom<string | null>(token)
export const instanceAtom = createAtom<string>(instance ?? DEFAULT_INSTANCE)
export const envAtom = createAtom<Environment | undefined>(undefined)
export const statusAtom = createAtom<EnvStatus>('pending')

// sync token and instance writes with storage
// subscribed here because a notification link can switch accounts before any component mounts
tokenAtom.subscribe((value) => {
  setStorageItemAsync(AUTH_TOKEN_KEY, value ? JSON.stringify(value) : null)
})
instanceAtom.subscribe((value) => {
  setStorageItemAsync(SAVED_INSTANCE_KEY, value ? JSON.stringify(value) : null)
})

export type ParsedToken = {
  birthDate: string // ISO date
  email: string
  exp: number // expiration date in seconds
  iat: number // issued at in seconds
  role: number // marks admin or user
  url: string // @ handle of the user
  userId: string
}

function isValidURL(str: string, base?: string) {
  try {
    new URL(str, base)
    return true
  } catch {
    return false
  }
}

/** parses a JWT token. The 'force' flag makes it parse and return an expired token too */
export function parseToken(token: string | null, force?: boolean) {
  if (!token) return null

  try {
    const decoed = JSON.parse(atob(token.split('.')[1])) as ParsedToken
    const expMs = decoed.exp * 1000
    const now = Date.now()
    if (expMs < now && !force) {
      console.warn('Token expired')
      return null
    }
    return decoed
  } catch (error) {
    console.error(`Error parsing token: ${token}`, error)
    return null
  }
}

type RegisterType = 'PUBLIC' | 'INVITE' | 'PRIVATE'
type ShowType = 'HIDDEN' | 'LOGGEDIN' | 'PUBLIC'

type EnvironmenResponse = {
  maxUploadSize: number
  baseUrl: string
  logo: string
  baseMediaUrl: string
  externalCacheurl: string
  frontUrl: string
  shortenPosts: number
  registrationLevel: RegisterType
  bubbleHostsShowType: ShowType
  blockedHostsShowType: ShowType
  reviewRegistrations: boolean
  disablePWA: boolean
  maintenance: boolean
  maintenanceMessage: string
  webpushPublicKey: string
  enableOptInFederationToThreads?: boolean
  oidcEnabled?: boolean
  oidcAuthName?: string
  featureFlags?: {
    gifApiKey?: boolean
    drafts?: boolean
    paginatedThreads?: boolean
    oidcAppRedirect?: boolean
  }
}
export type Environment = {
  API_URL: string
  MEDIA_URL: string
  CACHE_URL: string
  BASE_URL: string
  CACHE_HOST: string
  SERVER_VAPID_KEY: string
  ENABLE_DRAFTS?: boolean
  ENABLE_PAGINATED_THREADS?: boolean
  ENABLE_THREADS_FEDERATION?: boolean
  ENABLE_GIFS?: boolean
  REGISTER_HAS_REVIEW: boolean
  REGISTER_TYPE: RegisterType
  ENABLE_OIDC_LOGIN: boolean
  OIDC_AUTH_NAME: string
}

export async function getInstanceEnvironment(instanceURL: string) {
  const url = `${instanceURL}/api/environment`
  const res = await getJSON(url)
  const env = res as EnvironmenResponse

  if (env.maintenance) {
    throw new Error(
      'Sorry, this server is in maintenance mode. Check back soon',
    )
  }

  const isValid =
    isValidURL(env.baseUrl, instanceURL) &&
    isValidURL(env.baseMediaUrl, instanceURL) &&
    isValidURL(env.externalCacheurl, instanceURL)

  if (!isValid) {
    throw new Error(
      'Invalid environment response. baseUrl, baseMediaUrl, and externalCacheurl must be valid URLs',
    )
  }

  const SERVER_VAPID_KEY = env.webpushPublicKey
  const API_URL = new URL(env.baseUrl, instanceURL).href
  const MEDIA_URL = new URL(env.baseMediaUrl, instanceURL).href
  const CACHE_URL = new URL(env.externalCacheurl, instanceURL).href
  const BASE_URL = new URL(env.baseUrl, instanceURL).origin
  const CACHE_HOST = new URL(env.externalCacheurl, instanceURL).host
  const ENABLE_DRAFTS = !!env.featureFlags?.drafts
  const ENABLE_PAGINATED_THREADS = !!env.featureFlags?.paginatedThreads
  const ENABLE_THREADS_FEDERATION = !!env.enableOptInFederationToThreads
  const ENABLE_GIFS = !!env.featureFlags?.gifApiKey
  const REGISTER_HAS_REVIEW = env.reviewRegistrations
  const REGISTER_TYPE = env.registrationLevel
  // without oidcAppRedirect the server would finish the login on its web client
  const ENABLE_OIDC_LOGIN =
    !!env.oidcEnabled && !!env.featureFlags?.oidcAppRedirect
  const OIDC_AUTH_NAME = env.oidcAuthName || 'OpenID'

  return {
    API_URL,
    MEDIA_URL,
    CACHE_URL,
    BASE_URL,
    CACHE_HOST,
    SERVER_VAPID_KEY,
    ENABLE_DRAFTS,
    ENABLE_PAGINATED_THREADS,
    ENABLE_THREADS_FEDERATION,
    ENABLE_GIFS,
    REGISTER_HAS_REVIEW,
    REGISTER_TYPE,
    ENABLE_OIDC_LOGIN,
    OIDC_AUTH_NAME,
  } satisfies Environment
}

// The server ends the OIDC flow by redirecting here, followed by the path and
// query it would send its web client to (wafrn: backend/routes/auth.ts)
export const OIDC_REDIRECT_URL = 'wafrn://oidc-callback'

export type OidcLoginResult =
  | { type: 'token'; token: string; mfaRequired: boolean }
  | { type: 'register'; email: string; username: string }
  | { type: 'error'; error: string }
  | { type: 'cancel' }

/**
 * Runs the instance's OIDC login in an auth session. The token is only
 * trusted from this result, never from an incoming link
 */
export async function loginWithOidc(
  env: Environment,
): Promise<OidcLoginResult> {
  let result: WebBrowser.WebBrowserAuthSessionResult
  try {
    result = await WebBrowser.openAuthSessionAsync(
      `${env.API_URL}/login/oidc?useAppScheme=true`,
      OIDC_REDIRECT_URL,
    )
  } catch (error) {
    console.error(error)
    return { type: 'error', error: 'could not open the browser' }
  }
  if (result.type !== 'success') {
    return { type: 'cancel' }
  }
  const url = new URL(result.url)
  const params = url.searchParams
  if (url.pathname === '/register') {
    return {
      type: 'register',
      email: params.get('email') ?? '',
      username: params.get('username') ?? '',
    }
  }
  const token = params.get('openid_token')
  if (token) {
    return {
      type: 'token',
      token,
      mfaRequired: params.get('mfa_required') === 'true',
    }
  }
  return { type: 'error', error: params.get('error') ?? 'unknown error' }
}

export function useEnvironment(instance: string, enabled = true) {
  return useQuery({
    queryKey: ['environment', instance],
    queryFn: () => getInstanceEnvironment(instance),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
    enabled,
  })
}

type TokenResponse = {
  success: true
  mfaRequired?: boolean
  mfaOptions?: string[]
  token: string
}

type LoginPayload = {
  email: string
  password: string
}

type LoginMfaPayload = {
  firstPassToken: string
  mfaToken: string
}

export async function login(
  env: Environment,
  { email, password }: LoginPayload,
) {
  const url = `${env.API_URL}/login`
  const res = await getJSON(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  })
  const json = res as TokenResponse
  return json
}

export async function loginMfa(env: Environment, mfaPayload: LoginMfaPayload) {
  const url = `${env.API_URL}/login/mfa`
  const res = await getJSON(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${mfaPayload.firstPassToken}`,
    },
    body: JSON.stringify({ token: mfaPayload.mfaToken }),
  })
  const json = res as TokenResponse
  return json.token
}

export function useLoginMutation(env?: Environment) {
  return useMutation<TokenResponse, Error, { email: string; password: string }>(
    {
      mutationKey: ['signIn'],
      mutationFn: (body) =>
        env
          ? login(env, body)
          : Promise.reject(new Error('Environment is not ready')),
    },
  )
}

export function useLoginMfaMutation(env?: Environment) {
  return useMutation<string, Error, LoginMfaPayload>({
    mutationKey: ['signIn'],
    mutationFn: (body) =>
      env
        ? loginMfa(env, body)
        : Promise.reject(new Error('Environment is not ready')),
  })
}

export function getEnvironmentStatic() {
  const env = envAtom.get()
  if (!env) {
    throw new Error('Cannot access environment. Is the server running?')
  }
  return env
}

export async function getInstanceApiUrl(instance?: string) {
  const env = getEnvironmentStatic()
  if (instance && instance !== env.BASE_URL) {
    const instanceEnv = await getInstanceEnvironment(instance)
    return instanceEnv.API_URL
  }
  return env.API_URL
}
