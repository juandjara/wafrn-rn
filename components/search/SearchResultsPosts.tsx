import { combineDashboardContextPages } from '@/lib/api/dashboard'
import { SearchType, useSearch } from '@/lib/api/search'
import { useSettings } from '@/lib/api/settings'
import { useLayoutData } from '@/lib/postStore'
import { useEffect, useRef, useTransition } from 'react'
import { type FlatList, Pressable, Text, View } from 'react-native'
import { DashboardContextProvider } from '@/lib/contexts/DashboardContext'
import Animated from 'react-native-reanimated'
import { useFollowTagMutation } from '@/lib/interaction'
import { clsx } from 'clsx'
import {
  FLATLIST_PERFORMANCE_CONFIG,
  MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG,
} from '@/lib/api/posts'
import { useCornerButtonAnimation } from '../CornerButton'
import { KeyboardStickyView } from 'react-native-keyboard-controller'
import { type FeedItem, feedKeyExtractor } from '@/lib/feeds'
import FeedItemRenderer from '../dashboard/FeedItemRenderer'
import SearchResultsUsers from './SearchResultsUsers'
import { useScrollToTop } from 'expo-router/react-navigation'
import { requestIdle } from '@/lib/requestIdle'

function renderItem({ item }: { item: any }) {
  return <FeedItemRenderer item={item} />
}

const styles = {
  flex: { flex: 1 },
}

export default function SearchResultsPosts({
  query,
  type,
}: {
  query: string
  type: SearchType
}) {
  const layoutData = useLayoutData()
  const listRef = useRef<FlatList<FeedItem> | null>(null)
  const { data, fetchNextPage, hasNextPage, isFetching, refetch } =
    useSearch(query)

  const context = combineDashboardContextPages(
    (data?.pages ?? []).map((p) => p.context).filter((x) => !!x),
  )
  const feedData = data?.pages.flatMap((p) => p.feed).filter((x) => !!x)

  const [isRefreshing, startTransition] = useTransition()

  function refresh() {
    startTransition(async () => {
      await refetch()
      requestIdle(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: false })
      })
    })
  }

  const mutation = useFollowTagMutation()

  const { data: settings } = useSettings()
  const followingTag = !!settings?.followedHashtags.includes(
    query.replace('#', ''),
  )
  const showFollowButton = type !== SearchType.URL
  const { scrollHandler, buttonStyle } = useCornerButtonAnimation()

  useScrollToTop(listRef)

  function onEndReached() {
    if (hasNextPage && !isFetching) {
      fetchNextPage()
    }
  }

  const pages = data?.pages ?? []
  const lastPageIsEmpty = pages[pages.length - 1]?.feed?.length === 0

  // we might get an empty page if all the content in there is blocked, muted or filtered in other way
  // and the FlatList onEndReached will not trigger so we check here
  useEffect(() => {
    if (lastPageIsEmpty && hasNextPage && !isFetching) {
      fetchNextPage()
    }
  }, [lastPageIsEmpty, hasNextPage, isFetching, fetchNextPage])

  // a URL can point to a profile instead of a post
  if (pages.some((p) => p.users?.foundUsers.length)) {
    return <SearchResultsUsers query={query} />
  }

  return (
    <>
      <DashboardContextProvider data={context}>
        <Animated.FlatList
          ref={listRef}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          refreshing={isRefreshing}
          onRefresh={refresh}
          data={feedData}
          extraData={layoutData}
          style={styles.flex}
          onEndReachedThreshold={2}
          keyExtractor={feedKeyExtractor}
          renderItem={renderItem}
          onEndReached={onEndReached}
          ListFooterComponent={
            <View>
              {!isFetching && feedData?.length === 0 && (
                <Text className="text-white text-center py-4">
                  {type === SearchType.URL
                    ? 'No results found'
                    : 'No posts found'}
                </Text>
              )}
            </View>
          }
          maintainVisibleContentPosition={
            MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG
          }
          {...FLATLIST_PERFORMANCE_CONFIG}
        />
      </DashboardContextProvider>
      {showFollowButton && (
        <KeyboardStickyView>
          <Animated.View
            style={buttonStyle}
            className="absolute z-20 bottom-4 right-4"
          >
            <Pressable
              className={clsx(
                'ml-8 bg-white active:bg-blue-50 px-5 py-2 rounded-full shadow shadow-blue-600',
                mutation.isPending && 'opacity-50',
              )}
              onPress={() =>
                mutation.mutate({
                  tag: query,
                  isFollowing: followingTag,
                })
              }
              disabled={mutation.isPending}
            >
              <Text numberOfLines={1} className="text-blue-800">
                {followingTag ? 'Unfollow' : 'Follow'}{' '}
                <Text className="font-medium">{query}</Text>
              </Text>
            </Pressable>
          </Animated.View>
        </KeyboardStickyView>
      )}
    </>
  )
}
