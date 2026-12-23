import { Exclusivity, type Post } from '@/lib/api/posts.types'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { formatUserUrl, formatDate } from '@/lib/formatters'
import { useDashboardContext } from '@/lib/contexts/DashboardContext'
import Media from '../posts/Media'
import { Link, router, useLocalSearchParams } from 'expo-router'
import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from '@expo/vector-icons'
import { PRIVACY_ICONS, PRIVACY_LABELS, PrivacyLevel } from '@/lib/api/privacy'
import HtmlEngineRenderer from '../posts/HtmlEngineRenderer'
import UserCard from '../user/UserCard'
import Poll from '../posts/Poll'
import { clsx } from 'clsx'
import {
  setDerivedPostState,
  toggleCollapsed,
  toggleCwOpen,
  useDerivedPostState,
  usePostLayout,
} from '@/lib/postStore'
import { useEffect, useMemo, useState } from 'react'
import ImageGallery from '../posts/ImageGallery'
import { useHiddenUserIds } from '@/lib/api/mutes-and-blocks'
import { useCSSString } from '@/lib/cssVariables'
import InteractionMenu from '../interactions/InteractionMenu'
import PostReactionList from '../posts/PostReactionList'
import {
  POST_MARGIN,
  DerivedPostData,
  getDerivedPostState,
} from '@/lib/api/content'
import {
  PrivateOptionNames,
  usePrivateOptionValue,
  useSettings,
} from '@/lib/api/settings'
import AskCard from '../posts/Ask'
import { useContainerWidth } from '@/lib/contexts/ContainerWidthContext'
import { requestIdle } from '@/lib/requestIdle'
import { collapseWhitespace } from '@/lib/api/html'

const QUOTE_BORDER_WIDTH = 1

// Where the post sits inside a card shared with other thread posts, or `alone` for a card of its own.
// `top` relies on the InteractionRibbon below it to round the bottom corners.
const POSITION_CN = {
  top: 'rounded-t-lg',
  middle: 'border-t border-slate-600',
  afterGap: '',
  alone: 'rounded-lg',
} as const

type PostFragmentProps = {
  post: Post
  isQuote?: boolean
  hasCornerMenu?: boolean
  collapsible?: boolean
  clickable?: boolean
  position?: PostPosition
}

export type PostPosition = keyof typeof POSITION_CN

export default function PostFragment({ post, ...props }: PostFragmentProps) {
  const derivedState = useDerivedPostState(post)
  const context = useDashboardContext()
  const { data: settings } = useSettings()

  useEffect(() => {
    if (settings && !derivedState) {
      return requestIdle(() => {
        const derivedState = getDerivedPostState(post, context, settings)
        setDerivedPostState(post, derivedState)
      })
    }
  }, [post, derivedState, context, settings])

  return derivedState ? (
    <PostFragmentInner postState={derivedState} {...props} />
  ) : null
}

function PostFragmentInner({
  postState,
  isQuote,
  hasCornerMenu = true,
  collapsible = true,
  clickable = true,
  position,
}: Omit<PostFragmentProps, 'post'> & {
  postState: DerivedPostData
}) {
  const {
    user,
    userEmojis,
    postContent,
    tags,
    tagFollowedMap,
    medias,
    quotedPost,
    ask,
    poll,
    isEdited,
    contentWarning,
    initialCWOpen,
    hiddenLinks,
    mentionedUsers,
    isHidden,
    post,
  } = postState

  const showQuotedPost = !!quotedPost && !isQuote

  const width = useContainerWidth()
  const contentWidth =
    width - POST_MARGIN - (isQuote ? POST_MARGIN + QUOTE_BORDER_WIDTH * 2 : 0)

  const layout = usePostLayout(post.id)
  const cwOpen = layout.cwOpen ?? initialCWOpen
  const collapsed = layout.collapsed ?? false

  const gray200 = useCSSString('--color-gray-200')
  const yellow500 = useCSSString('--color-yellow-500')
  const contentWarningHTML = collapseWhitespace(contentWarning)

  const { postid } = useLocalSearchParams()
  const isDetailView = postid === post.id

  const [imageGalleryOpen, setImageGalleryOpen] = useState<number | null>(null)

  const contentInnerStyle = useMemo(
    () =>
      StyleSheet.create({
        post: {
          paddingHorizontal: contentWarning ? 12 : 0,
          marginBottom: 4,
        },
      }).post,
    [contentWarning],
  )

  const hiddenUserIds = useHiddenUserIds()
  const displayBlockedMentions = usePrivateOptionValue(
    PrivateOptionNames.DisplayMentionsOfBlockedUsers,
  )
  const hiddenUserMentioned =
    !displayBlockedMentions &&
    mentionedUsers.some((user) => hiddenUserIds.includes(user.id))
  const hiddenUserQuoted =
    !!quotedPost && hiddenUserIds.includes(quotedPost.userId)

  function collapsePost() {
    if (collapsible) {
      toggleCollapsed(post.id, !collapsed)
    }
  }

  function toggleCW() {
    toggleCwOpen(post.id, !cwOpen)
  }

  function goToDetail() {
    if (clickable && !isDetailView) {
      router.navigate(`/post/${post.id}`)
    }
  }

  function getDateLineIcon() {
    if (post.privacy === PrivacyLevel.PUBLIC) {
      if (post.exclusivity === Exclusivity.Bluesky) {
        return 'butterfly'
      }
      if (post.exclusivity === Exclusivity.Fediverse) {
        return 'asterisk'
      }
    }
    return PRIVACY_ICONS[post.privacy]
  }

  function getPrivacyLabel() {
    const base = PRIVACY_LABELS[post.privacy]
    if (post.privacy === PrivacyLevel.PUBLIC) {
      if (post.exclusivity === Exclusivity.Bluesky) {
        return `${base} (Bluesky only)`
      }
      if (post.exclusivity === Exclusivity.Fediverse) {
        return `${base} (Fedi only)`
      }
    }
    return base
  }

  if (isHidden) {
    return null
  }

  const postCN = clsx(
    'px-3 bg-indigo-950 relative',
    position && POSITION_CN[position],
    {
      'rounded-xl': isQuote,
    },
  )

  if (hiddenUserMentioned || hiddenUserQuoted) {
    return (
      <View
        className={clsx(postCN, 'overflow-hidden flex-row items-center gap-2')}
        style={{ maxHeight: 300, maxWidth: width }}
      >
        <MaterialIcons name="block" color="white" size={24} />
        <Text className="text-gray-300 text-center text-sm p-4 shrink">
          This post has been hidden because it{' '}
          {hiddenUserMentioned ? 'mentions' : 'quotes'} a blocked or muted user
        </Text>
      </View>
    )
  }

  if (post.isDeleted) {
    return (
      <View
        className={clsx(postCN, 'overflow-hidden flex-row items-center gap-3')}
        style={{ maxHeight: 300, maxWidth: width }}
      >
        <MaterialIcons name="delete-forever" color="white" size={24} />
        <Text className="text-gray-300 text-center text-sm p-4">
          This post has been deleted
        </Text>
      </View>
    )
  }

  return (
    <Pressable
      className={postCN}
      onLongPress={collapsePost}
      onPress={goToDetail}
    >
      {hasCornerMenu && (
        <View className="absolute z-20 top-0 right-0">
          <InteractionMenu post={post} />
        </View>
      )}
      {user && <UserCard user={user} emojis={userEmojis} />}
      <View id="date-line" className="w-full flex-row gap-1 items-center">
        {isEdited && (
          <MaterialCommunityIcons
            accessibilityLabel="Edited at"
            name="pencil"
            color="white"
            size={16}
          />
        )}
        {post.publishAt || post.queuedPostPublishing ? (
          <MaterialCommunityIcons
            accessibilityLabel={
              post.publishAt ? 'Scheduled post' : 'Queued post'
            }
            name="clock-plus"
            color="white"
            size={16}
          />
        ) : null}
        <Text numberOfLines={1} className="text-xs text-gray-200">
          {formatDate(post.publishAt ?? post.updatedAt)}
        </Text>
        <MaterialCommunityIcons
          name={getDateLineIcon()}
          color="white"
          size={16}
        />
        <Text numberOfLines={1} className="grow text-xs text-gray-300">
          {getPrivacyLabel()}
        </Text>
      </View>
      {collapsed ? (
        <Pressable
          className="rounded-xl my-4 p-3 bg-gray-600/75 active:bg-gray-800/75"
          onPress={collapsePost}
        >
          <Text className="text-white">
            This post is collapsed. Click to expand.
          </Text>
        </Pressable>
      ) : (
        <>
          <View
            id="content"
            className={clsx('relative', {
              'border border-yellow-500 rounded-xl my-4': !!contentWarning,
            })}
          >
            <>
              {contentWarning && (
                <View
                  id="content-warning-indicator"
                  className="flex-row items-start gap-3 p-2 bg-linear-to-b from-yellow-400/10 from-50%"
                >
                  <View className="ml-1 pt-0.5 gap-1">
                    {contentWarning.toLowerCase().includes('fedi meta') ? (
                      <MaterialCommunityIcons
                        name="skull"
                        size={24}
                        color={yellow500}
                      />
                    ) : (
                      <Ionicons name="warning" size={24} color={yellow500} />
                    )}
                    {medias.length > 0 && (
                      <MaterialCommunityIcons
                        name="image"
                        color="white"
                        size={24}
                      />
                    )}
                    {showQuotedPost && (
                      <MaterialIcons
                        name="format-quote"
                        size={24}
                        color={gray200}
                      />
                    )}
                  </View>
                  <View className="shrink grow gap-2">
                    <Text className="text-yellow-100 leading-5">
                      <HtmlEngineRenderer
                        disableLinkCards
                        html={contentWarningHTML}
                        // 24: icon size, 8: p-2, 4: ml-1
                        contentWidth={contentWidth - 24 - 8 - 4}
                      />
                    </Text>
                    <Pressable
                      id="content-warning-toggle"
                      className="px-3 py-2 mt-1 rounded-full bg-indigo-900 border border-indigo-950"
                      onPress={toggleCW}
                    >
                      <Text className="text-indigo-100 text-center text-base">
                        {cwOpen ? 'Hide' : 'Show'} content
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
              {cwOpen ? (
                <View id="content-inner" style={contentInnerStyle}>
                  {ask && <AskCard className="mt-4 mb-2" ask={ask} />}
                  {mentionedUsers.length > 0 && (
                    <ScrollView
                      horizontal
                      contentContainerClassName="gap-2"
                      className="shrink-0 grow-0 mt-2"
                    >
                      {mentionedUsers.map((u) => (
                        <Link key={u.id} href={`/user/${u.url}`}>
                          <Text className="text-cyan-200 text-sm">
                            {formatUserUrl(u.url)}
                          </Text>
                        </Link>
                      ))}
                    </ScrollView>
                  )}
                  <View collapsable={false} className="py-2">
                    <HtmlEngineRenderer
                      html={postContent}
                      contentWidth={contentWidth}
                      hiddenLinks={hiddenLinks}
                    />
                  </View>
                  {medias.length > 0 && (
                    <View id="media-list" className="pt-4 pb-2">
                      <ImageGallery
                        open={imageGalleryOpen !== null}
                        setOpen={(open) => setImageGalleryOpen(open ? 0 : null)}
                        medias={medias}
                        index={imageGalleryOpen ?? 0}
                      />
                      {medias.map((media, index) => (
                        <Media
                          key={`${media.id}-${index}`}
                          media={media}
                          contentWidth={contentWidth}
                          userUrl={formatUserUrl(user?.url)}
                          onPress={() => setImageGalleryOpen(index)}
                        />
                      ))}
                    </View>
                  )}
                  {poll && (
                    <Poll
                      key={post.id}
                      postId={post.id}
                      poll={poll}
                      interactable={isDetailView}
                    />
                  )}
                  {tags.length > 0 && (
                    <View className="flex-row flex-wrap gap-2 py-2 z-40 mb-3 border-t border-cyan-700">
                      {tags.map((tag, index) => (
                        <Link
                          key={`${tag}-${index}`}
                          href={`/search?q=${tag}`}
                          className={clsx(
                            'py-0.5 px-1.5 rounded-md',
                            tagFollowedMap[tag]
                              ? 'bg-cyan-200/90'
                              : 'bg-cyan-600/20',
                          )}
                          asChild
                        >
                          <Pressable>
                            <Text
                              className={clsx(
                                'text-sm',
                                tagFollowedMap[tag]
                                  ? 'text-cyan-900'
                                  : 'text-cyan-200',
                              )}
                            >
                              #{tag}
                            </Text>
                          </Pressable>
                        </Link>
                      ))}
                    </View>
                  )}
                  {showQuotedPost && (
                    <View
                      id="quoted-post"
                      className="my-2 border-gray-500 rounded-xl bg-gray-500/10"
                      style={{ borderWidth: QUOTE_BORDER_WIDTH }}
                    >
                      <PostFragment isQuote post={quotedPost} />
                    </View>
                  )}
                </View>
              ) : null}
            </>
          </View>
          <PostReactionList post={post} />
        </>
      )}
    </Pressable>
  )
}
