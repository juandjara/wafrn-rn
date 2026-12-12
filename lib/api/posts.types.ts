import { PostEmoji, PostEmojiRelation, UserEmojiRelation } from './emojis'
import { PrivacyLevel } from './privacy'
import { Timestamps } from './types'

export enum InteractionControl {
  Anyone = 0,
  Followers = 1,
  Following = 2,
  FollowersAndFollowing = 3,
  FollowersAndMentioned = 4,
  FollowingAndMentioned = 5,
  FollowersFollowingAndMentioned = 6,
  MentionedUsersOnly = 7,
  NoOne = 8,
  // Same audiences as above, but interactions are held (waitToSendPost)
  // until the post owner accepts them (FEP-6fce manualApproval).
  // Never selectable in the UI.
  AnyoneManualApproval = 9,
  FollowersManualApproval = 10,
  FollowingManualApproval = 11,
  FollowersAndFollowingManualApproval = 12,
  FollowersAndMentionedManualApproval = 13,
  FollowingAndMentionedManualApproval = 14,
  FollowersFollowingAndMentionedManualApproval = 15,
  MentionedUsersOnlyManualApproval = 16,
  // Defer interaction control to root post policy.
  // Set by the backend on many cases but never selectable in the UI.
  SameAsOp = 100,
}

export type PostInteractionControl = {
  replyControl?: InteractionControl
  likeControl?: InteractionControl
  reblogControl?: InteractionControl
  quoteControl?: InteractionControl
  canReply: boolean
  canLike: boolean
  canReblog: boolean
  canQuote: boolean
}

export enum Exclusivity {
  None = 0,
  Fediverse = 1,
  Bluesky = 2,
}
export const EXCLUSIVITY_LABELS = {
  [Exclusivity.None]: 'Both Fediverse and Bluesky',
  [Exclusivity.Fediverse]: 'Only Fediverse',
  [Exclusivity.Bluesky]: 'Only Bluesky',
}

type PostArticle = {
  title?: string | null
  slug?: string | null
}

export type BlueskySelfLabel = 'porn' | 'sexual' | 'nudity'

export type Post = {
  id: string
  content_warning: string | null
  forcedCw?: string | null // CW set by an admin; replaces content_warning, and edits cannot change it
  blueskySelfLabel?: BlueskySelfLabel | null
  blueskyGraphicMedia?: boolean
  content: string
  markdownContent?: string | null
  remotePostId: string | null
  privacy: PrivacyLevel
  featured?: string | null // ISO string of when the post was pinned
  isReblog?: boolean
  isDeleted?: boolean
  isReply?: boolean
  isBskyExclusive?: boolean
  waitToSendPost?: boolean // held until a manual-approval interaction is accepted
  authorizationUrl?: string | null
  publishAt?: string | null // ISO string, set for scheduled posts
  queuedPostPublishing?: boolean | null
  createdAt: string // ISO string
  updatedAt: string // ISO string
  userId: string
  hierarchyLevel: number
  parentId: string | null
  rootId?: string | null
  detached?: boolean
  language?: string | null
  notes: number
  bskyCid?: string | null
  bskyUri?: string | null // uri in the format at://<did>/app.bsky.feed.post/<postId>
  displayUrl: string | null // for cases of bridging and such
  exclusivity?: Exclusivity
} & PostInteractionControl &
  PostArticle

export type PostThread = Post & {
  ancestors: Post[]
  notes: number
  omittedAncestors?: number // number of ancestors cut from the thread
  omittedAncestorsAfter?: string | null // id of the ancestor the omitted ones come after
}

export type PostUser = {
  url: string // @handle
  avatar: string
  id: string // uuid
  name: string
  remoteId: string | null // full url
  pronouns?: string
  memberId?: string
}

export type PostEmojiContext = {
  emojis?: PostEmoji[]
  userEmojiRelation?: UserEmojiRelation[]
  postEmojiRelation?: PostEmojiRelation[]
  postEmojiReactions?: PostEmojiReaction[]
}

export type PostUserRelation = {
  userId: string
  postId: string
}

export type PostEmojiReaction = PostUserRelation & {
  id?: string // TODO: these ids are returned in the notifications endpoint but not in other endpoints
  remoteId?: string // TODO: these ids are returned in the notifications endpoint but not in other endpoints
  content: string
  emojiId: string | null
}

export type PostMedia = {
  id: string
  url: string
  mediaOrder: number
  external: boolean
  description: string
  NSFW: boolean
  postId: string
  blurhash?: string | null
  aspectRatio?: number
  height?: number
  width?: number
  mediaType?: string
}

export type PostMention = {
  post: string
  userMentioned: string
}

export type PostPoll = Timestamps & {
  id: number
  postId: string
  endDate: string // ISO string
  multiChoice: boolean
  questionPollQuestions: PollQuestion[]
}
export type PollQuestion = Timestamps & {
  id: number
  index: number
  remoteReplies: number
  questionPollId: number
  questionText: string
  questionPollAnswers: PollAnswer[]
}
export type PollAnswer = Timestamps & {
  id: number
  remoteId: string
  userId: string
  questionPollQuestionId: number
}

export type PostQuote = Timestamps & {
  quotedPostId: string
  quoterPostId: string
}
export type PostTag = {
  postId: string
  tagName: string // raw tag text content
}

export type DashboardData = {
  emojiRelations: PostEmojiContext
  likes: PostUserRelation[]
  medias: PostMedia[]
  mentions: PostMention[]
  polls: PostPoll[]
  posts: PostThread[]
  quotedPosts: Post[]
  quotes: PostQuote[]
  users: PostUser[]
  tags: PostTag[]
  asks?: PostAsk[]
  rewootIds?: string[] // ids of posts rewooted by me
  bookmarks?: PostUserRelation[] // posts bookmarked by me
  likeCounts?: { postId: string; count: number }[] // real total of capped likes
  emojiReactionCounts?: { postId: string; content: string; count: number }[] // real total of capped reactions
  scannedUntil?: number | null // dashboard only: oldest post the server scanned
  omittedIds?: string[] // ancestors cut from the threads of this page, all threads together
}

export type PostAsk = Timestamps & {
  id: number
  apObject: string // full AP object encoded as JSON, not typed
  postId: string
  userAsked: string // ID
  userAsker: string // ID
  question: string // raw question text parsed from AP object
}
