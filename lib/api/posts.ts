import { POST_QUERY_OPTIONS } from '../postStore'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { getJSON, statusError, StatusError } from '../http'
import {
  DashboardData,
  Exclusivity,
  InteractionControl,
  Post,
  PostThread,
} from './posts.types'
import { PrivacyLevel } from './privacy'
import { getEnvironmentStatic, getInstanceEnvironment } from './auth'
import { BSKY_HOST } from './html'
import { EditorImage } from '../editor'
import { useAccounts } from './user'
import { router } from 'expo-router'
import { useToasts } from '../toasts'
import {
  PrivateOptionNames,
  usePrivateOptionValue,
  useSettings,
} from './settings'
import { processPost } from '../feeds'
import { ensurePluraldawnSystem } from './pluraldawn'
import {
  combineDashboardContextPages,
  getDashboardContextPage,
} from './dashboard'

export const MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG = {
  minIndexForVisible: 1,
}

export const VIEWABILITY_CONFIG = {
  minimumViewTime: 500,
  itemVisiblePercentThreshold: 40,
}

export const FLATLIST_PERFORMANCE_CONFIG = {
  viewabilityConfig: VIEWABILITY_CONFIG,
  initialNumToRender: 6,
  windowSize: 12,
  removeClippedSubviews: true,
  updateCellsBatchingPeriod: 200,
  maxToRenderPerBatch: 6,
}

export async function getArticlePostId(
  token: string,
  signal: AbortSignal,
  slug: string,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(`${env?.API_URL}/article/${slug}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  })
  const data = json as DashboardData
  const post = data.posts[0]
  if (!post) {
    throw statusError(404, `Article "${slug}" not found`)
  }
  return post.id
}

export function useArticlePostId(slug: string) {
  const { token } = useAuth()
  return useQuery({
    queryKey: ['article', slug],
    queryFn: async ({ signal }) => {
      return await getArticlePostId(token!, signal, slug)
    },
    enabled: !!token && !!slug,
  })
}

export async function getPostDetail(
  token: string,
  signal: AbortSignal,
  id: string,
) {
  try {
    const env = getEnvironmentStatic()
    const version = env.ENABLE_PAGINATED_THREADS ? 'v3' : 'v2'
    const json = await getJSON(`${env?.API_URL}/${version}/post/${id}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    })
    const data = json as DashboardData
    return data
  } catch (e) {
    if ((e as StatusError).status === 404) {
      throw statusError(404, `Post with id "${id}" not found`)
    } else {
      throw e
    }
  }
}

export function usePostDetail(id: string) {
  const { token } = useAuth()
  const { data: settings } = useSettings()

  return useQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['post', id, 'detail'],
    queryFn: async ({ signal }) => {
      const data = await getPostDetail(token!, signal, id)
      const post = data.posts[0]
      const context = getDashboardContextPage(data)
      await ensurePluraldawnSystem(post.userId, settings)
      await processPost(post, context, settings)
      return { post, context }
    },
    enabled: !!token && !!settings && !!id,
  })
}

async function getLegacyPostReplies(
  token: string,
  signal: AbortSignal,
  id: string,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(`${env?.API_URL}/forum/${id}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  })
  return json as DashboardData
}

export function useLegacyPostDetail(id: string) {
  const { token } = useAuth()
  const { data: settings } = useSettings()

  return useQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['post', id, 'legacyDetail'],
    queryFn: async ({ signal }) => {
      const [postData, repliesData] = await Promise.all([
        getPostDetail(token!, signal, id),
        getLegacyPostReplies(token!, signal, id),
      ])
      const post = postData.posts[0]
      const replies = repliesData.posts
      const repliesContext = getDashboardContextPage(repliesData)
      const postContext = getDashboardContextPage(postData)
      const context = combineDashboardContextPages([
        repliesContext,
        postContext,
      ])
      await ensurePluraldawnSystem(post.userId, settings)
      await processPost(post, context, settings)
      return { post, replies, context }
    },
    enabled: !!token && !!settings && !!id,
  })
}

type PostAncestorsPage = DashboardData & {
  hasMore: boolean
  totalAncestors: number
}

const ANCESTORS_PER_PAGE = 10

// paginated list of the ancestors of a post, starting at the given post parent and going up to the root
async function getPostAncestors(
  token: string,
  signal: AbortSignal,
  id: string,
  page: number,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(
    `${env?.API_URL}/v3/post/${id}?page=${page}&perPage=${ANCESTORS_PER_PAGE}&order=nearest`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  return json as PostAncestorsPage
}

export function usePostAncestors(id: string, enabled: boolean) {
  const { token } = useAuth()

  return useInfiniteQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['post', id, 'ancestors'],
    queryFn: async ({ pageParam, signal }) => {
      const data = await getPostAncestors(token!, signal, id, pageParam)
      return {
        ancestors: data.posts.filter((p) => p.id !== id),
        hasMore: data.hasMore,
        context: getDashboardContextPage(data),
      }
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages, lastPageParam) =>
      lastPage.hasMore ? lastPageParam + 1 : undefined,
    enabled: enabled && !!token && !!id,
  })
}

type PostRepliesPage = DashboardData & {
  total: number
  hasMore: boolean
  totalRewoots: number
  rewootEntries: { userId: string; createdAt: string }[]
}

export type PostRepliesEntry =
  | ({ type: 'reply' } & PostThread)
  | { type: 'rewoot'; userId: string; createdAt: string }

async function getPostReplies(
  token: string,
  signal: AbortSignal,
  id: string,
  page: number,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(
    `${env?.API_URL}/v3/forum/${id}?page=${page}&rewoots=true`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  return json as PostRepliesPage
}

export function usePostReplies(id: string) {
  const { token } = useAuth()

  return useInfiniteQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['post', id, 'replies'],
    queryFn: async ({ pageParam, signal }) => {
      const data = await getPostReplies(token!, signal, id, pageParam)
      // the server sorts the whole list by date, so merging inside each page is enough
      const entries: PostRepliesEntry[] = [
        ...data.posts.map((post) => ({ type: 'reply' as const, ...post })),
        ...data.rewootEntries.map((r) => ({
          type: 'rewoot' as const,
          ...r,
        })),
      ].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      return {
        entries,
        total: data.total,
        totalRewoots: data.totalRewoots,
        hasMore: data.hasMore,
        context: getDashboardContextPage(data),
      }
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages, lastPageParam) =>
      lastPage.hasMore ? lastPageParam + 1 : undefined,
    enabled: !!token && !!id,
  })
}

export async function requestMoreRemoteReplies(token: string, id: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/loadRemoteResponses?id=${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function useRemoteRepliesMutation(postId: string) {
  const { token } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['loadRemoteReplies', postId],
    mutationFn: async () => {
      await requestMoreRemoteReplies(token!, postId)
      await qc.invalidateQueries({ queryKey: ['post', postId] })
    },
  })
}

export type CreatePostPayload = {
  content: string
  parentId?: string
  askId?: string
  contentWarning?: string
  quotedPostId?: string
  editingPostId?: string
  joinedTags?: string // comma separated tags
  privacy: PrivacyLevel
  medias: Required<Omit<EditorImage, 'fileName' | 'mimeType'>>[]
  mentionedUserIds: string[]
  postingAccountId: string
  canQuote: boolean
  canReply: InteractionControl
  queuedPostPublishing?: boolean
  publishAt?: number | null // unix timestamp
  exclusivity?: Exclusivity
  title?: string
  slug?: string
}

export async function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
/** wait for the estimated time the post queue takes to process creating a post */
export async function arbitraryWaitPostQueue() {
  await wait(500)
}

export async function createPost(
  token: string,
  payload: Omit<CreatePostPayload, 'postingAccountId'>,
  instance?: string,
) {
  const env = getEnvironmentStatic()
  let apiURL = env.API_URL
  if (instance && instance !== env.BASE_URL) {
    const env = await getInstanceEnvironment(instance)
    apiURL = env.API_URL
  }
  const data = await getJSON(`${apiURL}/v3/createPost`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      content: payload.content,
      parent: payload.parentId,
      medias: payload.medias,
      tags: payload.joinedTags,
      privacy: payload.privacy,
      content_warning: payload.contentWarning || '',
      idPostToEdit: payload.editingPostId,
      postToQuote: payload.quotedPostId,
      ask: payload.askId,
      mentionedUserIds: payload.mentionedUserIds,
      canQuote: payload.canQuote,
      canReply: payload.canReply,
      queuedPostPublishing: payload.queuedPostPublishing,
      publishAt: payload.publishAt,
      exclusivity: payload.exclusivity,
      title: payload.title,
      slug: payload.slug,
    }),
  })
  await arbitraryWaitPostQueue()

  const json = data as { id: string }
  return json.id
}

export function useCreatePostMutation() {
  const { env } = useAuth()
  const { getAccountData } = useAccounts()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation<string, Error, CreatePostPayload>({
    mutationKey: ['createPost'],
    mutationFn: async (payload) => {
      const data = getAccountData(payload.postingAccountId)
      if (!data?.token || !data?.instance) {
        throw new Error(
          `cannot post with invalid account data: ${JSON.stringify(data)}`,
        )
      }
      return await createPost(data.token, payload, data.instance)
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to create woot: ${err.message}`)
    },
    onSuccess: (data, variables) => {
      if (variables.privacy === PrivacyLevel.DRAFT) {
        showToastSuccess('Draft saved')
      } else if (variables.queuedPostPublishing) {
        showToastSuccess('Woot queued')
      } else if (variables.publishAt) {
        showToastSuccess('Woot scheduled')
      } else {
        showToastSuccess('Woot created')
      }

      const instance =
        getAccountData(variables.postingAccountId)?.instance ?? ''
      if (env?.BASE_URL === instance) {
        router.replace(`/post/${data}`)
      } else {
        router.replace(
          `/search?q=${encodeURIComponent(`${instance}/post/${data}`)}`,
        )
      }
    },
  })
}

export async function rewoot(
  token: string,
  postId: string,
  privacy: PrivacyLevel,
) {
  return await createPost(token, {
    content: '',
    parentId: postId,
    privacy,
    medias: [],
    mentionedUserIds: [],
    canQuote: true,
    canReply: InteractionControl.Anyone,
  })
}

export async function deleteRewoot(token: string, postId: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/deleteRewoots?id=${postId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useRewootMutation(post: Post) {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  // the backend will limit the privacy level to the rewooted post's privacy
  // when that one is more private than this
  const defaultRewootPrivacy = usePrivateOptionValue(
    PrivateOptionNames.DefaultPostRewootPrivacy,
  )

  return useMutation<void, Error, boolean>({
    mutationKey: ['rewoot', post.id],
    mutationFn: async (isRewooted) => {
      if (isRewooted) {
        await deleteRewoot(token!, post.id)
      } else {
        await rewoot(token!, post.id, defaultRewootPrivacy)
      }
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to ${variables ? 'un' : ''}rewoot: ${err.message}`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Woot ${variables ? 'un' : ''}rewooted`)
    },
  })
}

export async function deletePost(token: string, postId: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/deletePost?id=${postId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}

export function useDeleteMutation(post: Post) {
  const { token } = useAuth()
  const qc = useQueryClient()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['deletePost', post.id],
    mutationFn: async () => {
      await deletePost(token!, post.id)
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to delete woot`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Woot deleted`)
    },
    onSettled: async () => {
      // refetch the thread where this post was a reply
      await qc.invalidateQueries({
        queryKey: ['post', post.parentId],
      })
      // remove post detail from cache
      qc.removeQueries({
        queryKey: ['post', post.id],
      })
    },
  })
}

export async function voteOnPoll(
  token: string,
  pollId: number,
  votes: number[],
) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/v2/pollVote/${pollId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ votes }),
  })
}

export function useVoteMutation(pollId: number | null) {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['votePoll', pollId],
    mutationFn: async (votes: number[]) => {
      if (pollId) {
        await voteOnPoll(token!, pollId, votes)
      }
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to vote`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Poll voted`)
    },
  })
}

export function getRemotePostUrl(post: Post, atprotoHost = BSKY_HOST) {
  if (post.displayUrl) {
    return post.displayUrl
  }
  if (post.remotePostId) {
    return post.remotePostId
  }
  if (post.bskyUri) {
    const parts = post.bskyUri.replace('at://', '').split('/')
    const did = parts[0]
    const postId = parts[2]
    return `https://${atprotoHost}/profile/${did}/post/${postId}`
  }
  return null
}

async function refederatePost(token: string, postId: string) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/refederatePost`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ postId }),
  })
}

export function useRefederatePostMutation() {
  const { token } = useAuth()
  const { showToastError, showToastSuccess } = useToasts()

  return useMutation({
    mutationKey: ['refederate-post'],
    mutationFn: async (postId: string) => {
      await refederatePost(token!, postId)
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to refederate post`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Post refederation started`)
    },
  })
}
