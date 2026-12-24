import { POST_QUERY_OPTIONS } from '../postStore'
import { useInfiniteQuery } from '@tanstack/react-query'
import { getJSON } from '../http'
import { DashboardData, PostEmojiReaction, PostUser } from './posts.types'
import { useAuth } from '../contexts/AuthContext'
import { DashboardContextData } from '../contexts/DashboardContext'
import { Timestamps } from './types'
import {
  getNotifications,
  notificationPageToDashboardPage,
  parseNotificationPage,
  useNotificationBadges,
} from '../notifications'
import { getEnvironmentStatic, instanceAtom } from './auth'
import {
  getPrivateOptionValue,
  PrivateOptionNames,
  useFeedSettings,
} from './settings'
import {
  getFeedData,
  getNotificationsFeedData,
  getPinnedFeedData,
} from '../feeds'
import { PostEmoji } from './emojis'

export enum DashboardMode {
  LOCAL = 2,
  FEED = 1,
  FEDERATED = 0,
  PRIVATE = 10,
  MUTED_POSTS = 25,
  BOOKMARKS = 50,
  DRAFTS = 30,
  SCHEDULED_POSTS = 60,
  QUEUED_POSTS = 61,
}

export async function getDashboard({
  mode,
  startTime,
  token,
  signal,
}: {
  mode: DashboardMode
  startTime: number
  token: string
  signal: AbortSignal
}) {
  const env = getEnvironmentStatic()
  const version = env.ENABLE_PAGINATED_THREADS ? 'v3' : 'v2'
  const json = await getJSON(
    `${env?.API_URL}/${version}/dashboard?level=${mode}&startScroll=${startTime || Date.now()}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  const data = json as DashboardData
  return data
}

export function dashboardQueryKey(mode: DashboardMode) {
  return ['dashboard', mode] as const
}

// dashboard modes where feed dedupe is applicable
const DEDUPED_MODES = [
  DashboardMode.FEED,
  DashboardMode.LOCAL,
  DashboardMode.FEDERATED,
]

export function useDashboard(mode: DashboardMode) {
  const { token } = useAuth()
  const { refetch: refetchBadge } = useNotificationBadges()
  const settings = useFeedSettings()

  return useInfiniteQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: dashboardQueryKey(mode),
    queryFn: async ({ pageParam, signal }) => {
      const list = await getDashboard({
        mode,
        startTime: pageParam.startTime,
        token: token!,
        signal,
      })
      const context = getDashboardContextPage(list)
      const dedupe =
        DEDUPED_MODES.includes(mode) &&
        getPrivateOptionValue(
          settings?.options || [],
          PrivateOptionNames.DedupePostsInFeed,
        )
      const seenPostIds = dedupe ? new Set(pageParam.seenPostIds) : undefined
      // ancestors trimmed from this page's threads must count as seen before
      // filtering, or a long thread resurfaces its trimmed posts later in the same page
      if (seenPostIds) {
        for (const id of list.omittedIds ?? []) {
          seenPostIds.add(id)
        }
      }
      const feed = await getFeedData(context, list.posts, settings, seenPostIds)

      const lastDate =
        list.scannedUntil === undefined
          ? getLastDate(list.posts)
          : (list.scannedUntil ?? undefined)

      await refetchBadge()
      return {
        context,
        feed,
        lastDate,
        // pass this to the query cache in array form so storage is easier
        seenPostIds: seenPostIds ? [...seenPostIds] : [],
      }
    },
    initialPageParam: { startTime: 0, seenPostIds: [] as string[] },
    getNextPageParam: (lastPage) =>
      lastPage.lastDate === undefined
        ? undefined
        : { startTime: lastPage.lastDate, seenPostIds: lastPage.seenPostIds },
    enabled: !!token && !!settings,
    staleTime: Infinity, // prevent re-fetching old data
  })
}

export function getLastDate(posts: Timestamps[]) {
  if (!posts.length) {
    return undefined
  }
  const dates = posts.map((post) => new Date(post.createdAt).getTime())
  return Math.min(...dates) - 1
}

function groupTags(data: DashboardData) {
  const tags = {} as Record<string, string[]>
  for (const tag of data.tags) {
    tags[tag.postId] = tags[tag.postId] ?? []
    tags[tag.postId].push(tag.tagName)
  }
  return tags
}

function groupLikes(data: DashboardData) {
  const likes = {} as Record<string, string[]>
  for (const like of data.likes) {
    likes[like.postId] = likes[like.postId] ?? []
    likes[like.postId].push(like.userId)
  }
  return likes
}

function groupReactionCounts(data: DashboardData) {
  const counts = {} as Record<string, Record<string, number>>
  for (const c of data.emojiReactionCounts ?? []) {
    counts[c.postId] = counts[c.postId] ?? {}
    counts[c.postId][c.content] = c.count
  }
  return counts
}

function groupPostReactions(data: DashboardData) {
  const source = data.emojiRelations.postEmojiReactions ?? []
  const reactions = {} as Record<string, PostEmojiReaction[]>
  for (const reaction of source) {
    reactions[reaction.postId] = reactions[reaction.postId] ?? []
    reactions[reaction.postId].push(reaction)
  }
  return reactions
}

export function getDashboardContextPage(data: DashboardData) {
  const context = {
    ...data,
    users: Object.fromEntries(data.users.map((u) => [u.id, u])),
    emojis: Object.fromEntries(
      (data.emojiRelations.emojis ?? []).map((e) => [e.id, e]),
    ),
    emojiRelations: {
      userEmojiRelation: data.emojiRelations.userEmojiRelation,
      postEmojiRelation: data.emojiRelations.postEmojiRelation,
      postEmojiReactions: groupPostReactions(data),
    },
    tags: groupTags(data),
    likes: groupLikes(data),
    likeCounts: Object.fromEntries(
      (data.likeCounts ?? []).map((c) => [c.postId, c.count]),
    ),
    reactionCounts: groupReactionCounts(data),
    rewootIds: Object.fromEntries(
      (data.rewootIds ?? []).map((id) => [id, true as const]),
    ),
    bookmarks: Object.fromEntries(
      (data.bookmarks ?? []).map((b) => [b.postId, true as const]),
    ),
  } satisfies DashboardContextData
  return context as DashboardContextData
}

function combine<T>(
  pages: DashboardContextData[],
  key:
    | keyof DashboardContextData
    | ((data: DashboardContextData) => Record<string, T | undefined>),
) {
  const target = {} as Record<string, T>
  for (const page of pages) {
    const newData = typeof key === 'function' ? key(page) : page[key]
    if (newData) {
      Object.assign(target, newData)
    }
  }
  return target
}

// merge objects from many dashboard context pages into a single one
export function combineDashboardContextPages(pages: DashboardContextData[]) {
  const combined: DashboardContextData = {
    users: combine<PostUser>(pages, 'users'),
    emojis: combine<PostEmoji>(pages, 'emojis'),
    emojiRelations: {
      userEmojiRelation: pages.flatMap(
        (p) => p.emojiRelations.userEmojiRelation ?? [],
      ),
      postEmojiRelation: pages.flatMap(
        (p) => p.emojiRelations.postEmojiRelation ?? [],
      ),
      postEmojiReactions: combine<PostEmojiReaction[]>(
        pages,
        (p) => p.emojiRelations.postEmojiReactions,
      ),
    },
    tags: combine<string[]>(pages, 'tags'),
    likes: combine<string[]>(pages, 'likes'),
    likeCounts: combine<number>(pages, 'likeCounts'),
    reactionCounts: combine<Record<string, number>>(pages, 'reactionCounts'),
    medias: dedupeById(pages.flatMap((p) => p.medias)),
    mentions: pages.flatMap((p) => p.mentions),
    polls: pages.flatMap((p) => p.polls),
    quotedPosts: pages.flatMap((p) => p.quotedPosts),
    quotes: pages.flatMap((p) => p.quotes),
    asks: pages.flatMap((p) => p.asks ?? []),
    rewootIds: combine<true>(pages, (p) => p.rewootIds),
    bookmarks: combine<true>(pages, (p) => p.bookmarks),
  }
  return combined
}

export function dedupeById<T extends { id: string }>(items: T[]) {
  const ids = new Set<string>()
  return items.filter((item) => {
    if (ids.has(item.id)) {
      return false
    }
    ids.add(item.id)
    return true
  })
}

export function dedupePosts(pages: DashboardData[]) {
  const posts = pages.flatMap((page) => page.posts) || []
  console.log(`Deduping ${posts.length} posts`)
  const deduped = dedupeById(posts).sort((a, b) => {
    const sortA = new Date(a.updatedAt).getTime()
    const sortB = new Date(b.updatedAt).getTime()
    return sortB - sortA
  })
  console.log(`Deduped to ${deduped.length} posts`)
  return deduped
}

async function getUserFeed({
  startTime,
  handle,
  token,
  signal,
  featured = false,
}: {
  startTime: number
  handle: string
  token: string
  signal: AbortSignal
  featured?: boolean
}) {
  const instanceHost = new URL(instanceAtom.get()).host
  if (handle.endsWith(instanceHost)) {
    handle = handle.replace(instanceHost, '').replaceAll('@', '')
  }

  const env = getEnvironmentStatic()
  const version = env.ENABLE_PAGINATED_THREADS ? 'v3' : 'v2'
  const json = await getJSON(
    `${env?.API_URL}/${version}/blog?page=0&id=${handle}&startScroll=${startTime || Date.now()}${featured ? '&featured=true' : ''}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  const data = json as DashboardData
  return data
}

export function useUserFeed(handle: string) {
  const { token } = useAuth()
  const settings = useFeedSettings()

  return useInfiniteQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['dashboard', 'userFeed', handle],
    queryFn: async ({ pageParam, signal }) => {
      const isFirstPage = pageParam === 0
      const [list, pinnedList] = await Promise.all([
        getUserFeed({
          handle,
          startTime: pageParam,
          token: token!,
          signal,
        }),
        isFirstPage
          ? getUserFeed({
              handle,
              startTime: 0,
              token: token!,
              signal,
              featured: true,
            })
          : null,
      ])
      let context = getDashboardContextPage(list)
      let feed = await getFeedData(context, list.posts, settings)

      if (pinnedList) {
        const pinnedContext = getDashboardContextPage(pinnedList)
        const pinnedFeed = await getPinnedFeedData(
          pinnedContext,
          pinnedList.posts,
          settings,
        )
        feed = [...pinnedFeed, ...feed]
        context = combineDashboardContextPages([pinnedContext, context])
      }

      const lastDate = getLastDate(list.posts)
      return { context, feed, lastDate }
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.lastDate,
    enabled: !!token && !!settings,
    staleTime: Infinity, // prevent re-fetching old data
  })
}

// pass showDetached true to ONLY show unauthorized notifications
export function useNotifications(showDetached: boolean) {
  const { refetch: refetchBadge } = useNotificationBadges()
  const { token } = useAuth()
  const settings = useFeedSettings()
  return useInfiniteQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['notifications', showDetached],
    queryFn: async ({ pageParam, signal }) => {
      const list = await getNotifications({
        token: token!,
        page: pageParam.page,
        date: pageParam.date,
        signal,
        showDetached,
      })
      const dashboardData = notificationPageToDashboardPage(list)
      const context = getDashboardContextPage(dashboardData)
      const feed = await getNotificationsFeedData(
        context,
        parseNotificationPage(list),
        settings,
      )
      const endDate = getLastDate(list.notifications)

      await refetchBadge()
      return { context, feed, endDate }
    },
    initialPageParam: {
      date: 0,
      page: 0,
    },
    getNextPageParam: (lastPage, allPages, lastPageParam) => {
      if (lastPage.feed.length === 0) {
        return undefined
      }
      return {
        date: lastPage.endDate ?? 0,
        page: lastPageParam.page + 1,
      }
    },
    enabled: !!token && !!settings,
    staleTime: Infinity, // prevent re-fetching old data
  })
}
