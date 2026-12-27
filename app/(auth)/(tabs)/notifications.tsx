import PostFragment from '@/components/dashboard/PostFragment'
import Header, { useHeaderInset } from '@/components/Header'
import Loading from '@/components/Loading'
import RefreshButton from '@/components/RefreshButton'
import RewootRibbon from '@/components/ribbons/RewootRibbon'
import { useHiddenUserIds } from '@/lib/api/mutes-and-blocks'
import { getUserEmojis } from '@/lib/api/content'
import {
  combineDashboardContextPages,
  useNotifications,
} from '@/lib/api/dashboard'
import {
  DashboardContextProvider,
  useDashboardContext,
} from '@/lib/contexts/DashboardContext'
import { formatTimeAgo } from '@/lib/formatters'
import { FullNotification } from '@/lib/notifications'
import { useLayoutData } from '@/lib/postStore'
import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import { useScrollToTop } from 'expo-router/react-navigation'
import { memo, useRef, useState, useTransition } from 'react'
import { Text, View, FlatList, Pressable } from 'react-native'
import QuoteRibbon from '@/components/ribbons/QuoteRibbon'
import LikeRibbon from '@/components/ribbons/LikeRibbon'
import EmojiReactRibbon from '@/components/ribbons/EmojiReactRibbon'
import FollowRibbon from '@/components/ribbons/FollowRibbon'
import ReplyRibbon from '@/components/ribbons/ReplyRibbon'
import {
  FLATLIST_PERFORMANCE_CONFIG,
  MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG,
} from '@/lib/api/posts'
import BiteRibbon from '@/components/ribbons/BiteRibbon'
import { POST_CARD_INSET, useBottomBarHeight } from '@/lib/styles'
import {
  InsetWidthProvider,
  useContainerWidth,
} from '@/lib/contexts/ContainerWidthContext'
import { clsx } from 'clsx'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useCSSString } from '@/lib/cssVariables'
import { requestIdle } from '@/lib/requestIdle'

export default function NotificationList() {
  const sx = useSafeAreaPadding()
  const headerInset = useHeaderInset()
  const gray300 = useCSSString('--color-gray-300')
  const bottomBarHeight = useBottomBarHeight()
  const bottomPadding = sx.paddingBottom + bottomBarHeight
  const [showDetached, setShowDetached] = useState(false)
  const { data, fetchNextPage, hasNextPage, isFetching, refetch } =
    useNotifications(showDetached)

  const notifications = data ? data.pages.flatMap((p) => p.feed) : []
  const context = combineDashboardContextPages(
    data?.pages.map((p) => p.context) ?? [],
  )

  const layoutData = useLayoutData()

  const listRef = useRef<FlatList<FullNotification>>(null)

  useScrollToTop(listRef)

  const [isRefreshing, startTransition] = useTransition()

  function refresh() {
    startTransition(async () => {
      await refetch()
      requestIdle(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: false })
      })
    })
  }

  function toggleDetached() {
    setShowDetached((s) => !s)
  }

  const cornerButton = (
    <Pressable
      accessibilityLabel={`Unapproved notifications: ${showDetached ? 'shown' : 'hidden'}`}
      onPress={toggleDetached}
      className="p-1.5 rounded-full active:bg-gray-300/30"
    >
      <MaterialCommunityIcons
        name={showDetached ? 'lock' : 'lock-off-outline'}
        size={20}
        color={gray300}
      />
    </Pressable>
  )

  return (
    <View style={{ flex: 1, paddingTop: headerInset }}>
      <Header
        title={showDetached ? 'Unapproved notifications' : 'Notifications'}
        right={
          <>
            <RefreshButton onPress={refresh} refreshing={isRefreshing} />
            {cornerButton}
          </>
        }
      />
      <DashboardContextProvider data={context}>
        <FlatList
          ref={listRef}
          refreshing={isRefreshing}
          onRefresh={refresh}
          data={notifications}
          extraData={layoutData}
          keyExtractor={(n) => String(n.id)}
          renderItem={({ item }) => <NotificationItem notification={item} />}
          onEndReached={() => hasNextPage && !isFetching && fetchNextPage()}
          onEndReachedThreshold={2}
          ListFooterComponent={isFetching ? <Loading /> : undefined}
          contentInset={{ bottom: bottomPadding }}
          maintainVisibleContentPosition={
            MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG
          }
          {...FLATLIST_PERFORMANCE_CONFIG}
        />
      </DashboardContextProvider>
    </View>
  )
}

function NotificationItem_({
  notification,
}: {
  notification: FullNotification
}) {
  const width = useContainerWidth()
  const context = useDashboardContext()
  const user = { ...notification.user, remoteId: null }
  const userEmojis = getUserEmojis(user, context)
  const hiddenUserIds = useHiddenUserIds()

  if (hiddenUserIds.includes(user.id)) {
    return (
      <View
        className="mb-4 mx-1.5 rounded-lg bg-indigo-950 overflow-hidden relative"
        style={{ maxHeight: 300, maxWidth: width }}
      >
        <Text className="text-gray-300 text-center text-sm p-4">
          Hidden notification from a blocked or muted user ({user.url})
        </Text>
      </View>
    )
  }

  let ribbon = null
  if (notification.notificationType === 'REWOOT') {
    ribbon = <RewootRibbon size="regular" user={user} emojis={userEmojis} />
  }
  if (notification.notificationType === 'QUOTE') {
    ribbon = <QuoteRibbon size="regular" user={user} emojis={userEmojis} />
  }
  if (notification.notificationType === 'LIKE') {
    ribbon = <LikeRibbon size="regular" user={user} emojis={userEmojis} />
  }
  if (notification.notificationType === 'EMOJIREACT') {
    const id =
      'emojiId' in notification.emoji! ? notification.emoji.emojiId : null
    const emoji = id ? context.emojis[id]! : notification.emoji!.content
    ribbon = (
      <EmojiReactRibbon
        size="regular"
        user={user}
        userEmojis={userEmojis}
        reactionEmoji={emoji}
      />
    )
  }
  if (notification.notificationType === 'POSTBITE') {
    ribbon = (
      <BiteRibbon size="regular" user={user} emojis={userEmojis} type="post" />
    )
  }
  if (notification.notificationType === 'USERBITE') {
    ribbon = (
      <BiteRibbon size="regular" user={user} emojis={userEmojis} type="user" />
    )
  }
  if (notification.notificationType === 'FOLLOW') {
    ribbon = <FollowRibbon size="regular" user={user} emojis={userEmojis} />
  }
  if (notification.notificationType === 'MENTION') {
    ribbon = (
      <ReplyRibbon
        size="regular"
        user={user}
        emojis={userEmojis}
        postId={notification.post!.id}
        isReply={!!notification.post!.parentId}
      />
    )
  }

  return (
    <InsetWidthProvider
      inset={POST_CARD_INSET}
      className="mb-4 rounded-lg overflow-hidden relative"
      style={{ maxHeight: 300, maxWidth: width }}
    >
      <View
        className={notification.post ? '' : 'border border-gray-600 rounded-lg'}
      >
        {ribbon}
      </View>
      <View
        className={clsx(
          'px-2.5 py-1 absolute bg-indigo-950 rounded-md',
          notification.post ? 'right-0 top-2' : 'right-2 top-2',
        )}
      >
        <Text numberOfLines={1} className="text-gray-300 text-xs">
          {formatTimeAgo(notification.createdAt)}
        </Text>
      </View>
      {notification.post ? (
        <>
          <PostFragment
            post={notification.post}
            hasCornerMenu={false}
            collapsible={false}
            position="alone"
          />
          <View
            className={clsx(
              'flex-row justify-center absolute pt-4 pb-2 px-2 bottom-0 left-0 right-0',
              'bg-linear-to-t from-indigo-900 to-transparent',
            )}
          ></View>
        </>
      ) : null}
    </InsetWidthProvider>
  )
}
const NotificationItem = memo(NotificationItem_)
