import { POST_QUERY_OPTIONS } from './postStore'
import { useQuery } from '@tanstack/react-query'
import { useAuth, useParsedToken } from './contexts/AuthContext'
import { getPostDetail } from './api/posts'
import { useLocalSearchParams } from 'expo-router'
import {
  getPrivateOptionValue,
  PrivateOptionNames,
  useSettings,
} from './api/settings'
import { useEffect, useMemo, useState } from 'react'
import { isLessPrivateThan, PrivacyLevel } from './api/privacy'
import { formatUserUrl, formatMediaUrl } from './formatters'
import {
  getDashboardContextPage,
  combineDashboardContextPages,
} from './api/dashboard'
import { useAsks } from './asks'
import { Exclusivity, InteractionControl, PostUser } from './api/posts.types'
import { ShareIntent, useShareIntentContext } from 'expo-share-intent'
import {
  generateValueFromMentionStateAndChangedText,
  parseValue,
} from 'react-native-controlled-mentions'
import { EDITOR_TRIGGERS_CONFIG, getAskData } from './api/content'
import type { PluraldawnSystem } from './api/pluraldawn'
import { matchPluraldawnText } from './pluraldawn'
import { findRootPost } from './interactionControl'

export type EditorSearchParams = {
  text?: string
  privacy?: string // PrivacyLevel
} & (
  | {
      type: 'reply'
      replyId: string
    }
  | {
      type: 'ask'
      askId: string
    }
  | {
      type: 'quote'
      quoteId: string
    }
  | {
      type: 'edit'
      editId: string
    }
  | {
      type: 'share'
    }
)

// unreserved URL characters (RFC 3986), same as the backend uses for validation
const SLUG_CHARS = 'a-zA-Z0-9._~-'
export const SLUG_REGEX = new RegExp(`^[${SLUG_CHARS}]+$`)
const NON_SLUG_CHARS = new RegExp(`[^${SLUG_CHARS}]+`, 'g')
const SLUG_MAX_LENGTH = 256

export function slugify(text: string) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // combining diacritics left over from NFKD
    .toLowerCase()
    .replace(NON_SLUG_CHARS, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
}

export type EditorFormState = {
  content: string
  contentWarning: string
  contentWarningOpen: boolean
  tags: string
  privacy: PrivacyLevel
  medias: EditorImage[]
  postingAs: string // user id
  postingAsMember?: string // pluraldawn member id, only shown in the editor and never published
  canQuote: boolean
  canReply: InteractionControl
  exclusivity?: Exclusivity
  articleMode?: boolean
  articleTitle?: string
  articleSlug?: string
}

export type EditorImage = {
  uri: string
  width: number
  height: number
  description?: string
  NSFW?: boolean
  id?: string
  // source file kept after upload, so it can be re-uploaded as another account
  localUri?: string
  fileName?: string | null
  mimeType?: string
}

export function getMediaSourceUri(media: EditorImage) {
  return media.localUri ?? media.uri
}

export function useEditorReplyContext(params: EditorSearchParams) {
  const { token } = useAuth()
  return useQuery({
    ...POST_QUERY_OPTIONS,
    queryKey: ['editorContext', params],
    queryFn: async ({ signal }) => {
      if (params.type === 'reply') {
        return await getPostDetail(token!, signal, params.replyId)
      }
      if (params.type === 'quote') {
        return await getPostDetail(token!, signal, params.quoteId)
      }
      if (params.type === 'edit') {
        return await getPostDetail(token!, signal, params.editId)
      }
      return null
    },
    enabled: !!token && !!params.type,
  })
}

export function useEditorData() {
  const params = useLocalSearchParams<EditorSearchParams>()
  const { data: settings } = useSettings()
  const { data: reply, isLoading: isReplyLoading } =
    useEditorReplyContext(params)
  const { data: asks, isLoading: isAsksLoading } = useAsks({
    answered: false,
    enabled: params.type === 'ask',
  })
  const { env } = useAuth()
  const me = useParsedToken()
  const myUserId = me?.userId
  const {
    shareIntent: liveShareIntent,
    hasShareIntent,
    resetShareIntent,
  } = useShareIntentContext()
  const [shareIntent, setShareIntent] = useState<ShareIntent | null>(null)

  // copy the share once it arrives; the live value is cleared right after
  if (
    params.type === 'share' &&
    hasShareIntent &&
    liveShareIntent !== shareIntent
  ) {
    setShareIntent(liveShareIntent)
  }

  useEffect(() => {
    if (shareIntent) {
      resetShareIntent()
    }
  }, [shareIntent, resetShareIntent])

  // shared files are not uploaded yet, so the editor adds them through the same path as picked images
  const sharedMedias = useMemo(() => {
    if (
      params.type !== 'share' ||
      shareIntent?.type !== 'media' ||
      !shareIntent.files?.length
    ) {
      return null
    }
    return shareIntent.files.map(
      (f) =>
        ({
          height: f.height ?? 0,
          width: f.width ?? 0,
          description: shareIntent.meta?.title ?? '',
          fileName: f.fileName ?? '',
          mimeType: f.mimeType,
          uri: f.path,
        }) as EditorImage,
    )
  }, [params.type, shareIntent])

  const isLoading = useMemo(() => {
    if (!params.type) {
      return false
    }
    if (params.type === 'ask') {
      return isAsksLoading
    }
    return isReplyLoading
  }, [isReplyLoading, isAsksLoading, params.type])

  return useMemo(() => {
    const disableForceAltText = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.DisableForceAltText,
    )
    const defaultPrivacy = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.DefaultPostPrivacy,
    )
    const defaultCanReply = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.DefaultPostEditorCanReply,
    )
    const defaultCanQuote = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.DefaultPostEditorCanQuote,
    )
    const autoTags = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.AutoAddSpecifiedTags,
    )
    const autoAskTags = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.AutoAddSpecifiedTagsAsks,
    )
    const askTagsReplaceGeneral = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.AutoAddSpecifiedTagsAsksNoGeneral,
    )
    const autoContentWarning = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.AutoAddContentWarning,
    )
    const defaultExclusivity = getPrivateOptionValue(
      settings?.options || [],
      PrivateOptionNames.DefaultExclusivity,
    )

    let ask = null
    let replyLabel = 'wooting'
    let mentionedUsers = [] as PostUser[]
    const context = reply
      ? getDashboardContextPage(reply)
      : combineDashboardContextPages([])
    const formState: EditorFormState = {
      content: params.text ?? '',
      contentWarning: autoContentWarning,
      contentWarningOpen: !!autoContentWarning,
      tags: autoTags,
      privacy: params.privacy ? Number(params.privacy) : defaultPrivacy,
      medias: [] as EditorImage[],
      postingAs: myUserId || '',
      canQuote: defaultCanQuote !== InteractionControl.NoOne,
      canReply:
        params.type === 'reply' ? InteractionControl.SameAsOp : defaultCanReply,
      exclusivity: defaultExclusivity,
    }

    if (params.type === 'ask') {
      ask = asks?.find((a) => a.id === Number(params.askId))
      if (ask) {
        replyLabel = 'answering'
        if (autoAskTags) {
          formState.tags = askTagsReplaceGeneral
            ? autoAskTags
            : [autoTags, autoAskTags].filter(Boolean).join(', ')
        }
      }
    }

    let privacySelectDisabled = false
    let contentWarningDisabled = false
    let pendingPublish: 'queued' | 'scheduled' | null = null
    let interactionControlDisabled =
      params.type === 'edit' || params.type === 'reply'
    let maxPrivacy: PrivacyLevel | undefined
    let invertMaxPrivacy = false

    if (reply && params.type === 'quote') {
      replyLabel = 'quoting'
      const quotePost = reply.posts[0]
      if (quotePost) {
        formState.privacy = Math.max(quotePost.privacy, defaultPrivacy)
        maxPrivacy = quotePost.privacy
      }
    }

    if (reply && params.type === 'reply') {
      replyLabel = 'replying'
      const replyPost = reply.posts[0]
      if (replyPost) {
        formState.exclusivity = replyPost.exclusivity

        if (
          findRootPost(replyPost)?.replyControl === InteractionControl.Anyone
        ) {
          interactionControlDisabled = false
          formState.canReply = defaultCanReply
        }

        maxPrivacy = replyPost.privacy
        formState.privacy = isLessPrivateThan(replyPost.privacy, defaultPrivacy)
          ? defaultPrivacy
          : replyPost.privacy

        const replyCW = replyPost.content_warning || ''
        if (replyCW) {
          const cw = replyCW.toLowerCase().startsWith('re:')
            ? replyCW
            : `re: ${replyCW}`
          formState.contentWarning = cw
          formState.contentWarningOpen = true
        }

        const userId = replyPost.userId

        privacySelectDisabled = !!replyPost.isBskyExclusive
        if (privacySelectDisabled) {
          formState.privacy = PrivacyLevel.PUBLIC
        }

        // quoting creates a mention to the quoted author on the quoter post.
        // when replying directly to a top-level quote, neither that author
        // nor anyone mentioned inside the quoted post belongs in the reply
        const usersToIgnore = new Set<string>()
        if (myUserId) {
          usersToIgnore.add(myUserId)
        }
        if (replyPost.hierarchyLevel <= 1) {
          const quoteRelation = reply.quotes.find(
            (q) => q.quoterPostId === replyPost.id,
          )
          const quotedPost = reply.quotedPosts.find(
            (p) => p.id === quoteRelation?.quotedPostId,
          )
          if (quotedPost) {
            usersToIgnore.add(quotedPost.userId)
            for (const mention of reply.mentions) {
              if (mention.post === quotedPost.id) {
                usersToIgnore.add(mention.userMentioned)
              }
            }
          }
        }

        const mentionIds = new Set<string>()
        if (userId !== myUserId) {
          mentionIds.add(userId)
        }
        for (const mention of reply.mentions) {
          if (
            mention.post === replyPost.id &&
            !usersToIgnore.has(mention.userMentioned)
          ) {
            mentionIds.add(mention.userMentioned)
          }
        }

        mentionedUsers = Array.from(mentionIds)
          .map((id) => context.users[id])
          .filter((u) => !!u)
      }
    }

    if (reply && params.type === 'edit') {
      replyLabel = 'editing'
      const post = reply.posts[0]
      ask = getAskData(post, context)
      const tags = reply.tags
        .filter((t) => t.postId === post.id)
        .map((t) => t.tagName)
      const medias = reply.medias
        .filter((m) => m.postId === post.id)
        .map((m) => ({
          ...m,
          uri: formatMediaUrl(m.url),
          width: m.width || 0,
          height: m.height || 0,
        }))

      let content = post.markdownContent || ''
      const mentions = reply.mentions.filter((m) => m.post === post.id)
      for (const mention of mentions) {
        const user = context.users[mention.userMentioned]
        if (!user) {
          continue
        }
        const remoteId = user.remoteId || `${env?.BASE_URL}/blog/${user.url}`
        const mentionText = `[${formatUserUrl(user.url)}](${remoteId}?id=${
          user.id
        })`
        content = content.replace(formatUserUrl(user.url), mentionText)
      }

      mentionedUsers = Array.from(
        new Set(mentions.map((m) => context.users[m.userMentioned])),
      ).filter((u) => !!u)

      formState.content = content
      formState.tags = tags.join(', ')
      formState.medias = medias
      formState.privacy = post.privacy
      formState.contentWarning = post.content_warning || ''
      formState.contentWarningOpen = !!post.content_warning
      contentWarningDisabled = !!post.forcedCw
      if (post.queuedPostPublishing) {
        pendingPublish = 'queued'
      } else if (post.publishAt) {
        pendingPublish = 'scheduled'
      }
      formState.articleMode = !!post.slug
      formState.articleTitle = post.title ?? undefined
      formState.articleSlug = post.slug ?? undefined
      formState.canReply = post.replyControl ?? InteractionControl.Anyone
      formState.canQuote = !post.quoteControl

      if (post.parentId) {
        if (post.privacy === PrivacyLevel.DRAFT) {
          // draft reply: capped by the parent
          // the server only clamps to the parent privacy on create, not on edit
          const parent = post.ancestors?.find((a) => a.id === post.parentId)
          maxPrivacy = parent?.privacy
        } else {
          // published reply: picker locked, other flags set for disabling "save as draft"
          privacySelectDisabled = true
          maxPrivacy = post.privacy
          invertMaxPrivacy = true
        }
      } else if (post.privacy !== PrivacyLevel.DRAFT) {
        // published root post
        maxPrivacy = post.privacy
        invertMaxPrivacy = true
      }
    }

    if (params.type === 'share' && shareIntent) {
      if (shareIntent.text) {
        formState.content = shareIntent.text
      }
      if (shareIntent.type === 'file') {
        // TODO
      }
    }

    return {
      ask,
      reply,
      replyLabel,
      context,
      formState,
      params,
      disableForceAltText,
      mentionedUsers,
      isLoading,
      privacySelectDisabled,
      contentWarningDisabled,
      interactionControlDisabled,
      pendingPublish,
      maxPrivacy,
      invertMaxPrivacy,
      sharedMedias,
    }
  }, [
    myUserId,
    env?.BASE_URL,
    asks,
    reply,
    settings,
    params,
    isLoading,
    shareIntent,
    sharedMedias,
  ])
}

export function simpleEditorState(content: string) {
  return {
    tags: '',
    content,
    contentWarning: '',
    contentWarningOpen: false,
    medias: [],
    privacy: PrivacyLevel.PUBLIC,
    canQuote: true,
    canReply: InteractionControl.Anyone,
    postingAs: '',
  } satisfies EditorFormState
}

/**
 * Finds pluraldawn indicators in the editor `value` and swaps the indicator for the member's avatar emoji
 * to help other servers who only know of the emoji avatar indicator recognize this post properly
 */
export function swapPluraldawnIndicator(
  value: string,
  system: PluraldawnSystem,
) {
  const mentionState = parseValue(value, Object.values(EDITOR_TRIGGERS_CONFIG))
  const text = mentionState.plainText
  const match = matchPluraldawnText(text, system)
  const avatar = match?.member.avatarShortcode
  const memberId = match?.member.id

  if (avatar) {
    const textBefore = text.slice(0, match.start)
    const matchText = text.slice(match.start, match.end)
    const textAfter = text.slice(match.end)
    if (matchText !== avatar) {
      const newText = `${textBefore}${avatar}${textAfter}`
      value = generateValueFromMentionStateAndChangedText(mentionState, newText)
    }
  }

  return { value, memberId }
}
