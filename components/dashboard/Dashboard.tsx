import {
  combineDashboardContextPages,
  DashboardMode,
  dashboardQueryKey,
  useDashboard,
} from '@/lib/api/dashboard'
import { FlatList, Text } from 'react-native'
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useTransition,
} from 'react'
import { DashboardContextProvider } from '@/lib/contexts/DashboardContext'
import { useQueryClient } from '@tanstack/react-query'
import Loading from '../Loading'
import { useScrollToTop, useFocusEffect } from 'expo-router/react-navigation'
import { useLayoutData } from '@/lib/postStore'
import {
  FLATLIST_PERFORMANCE_CONFIG,
  MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG,
} from '@/lib/api/posts'
import { FeedItem, feedKeyExtractor } from '@/lib/feeds'
import FeedItemRenderer from './FeedItemRenderer'
import { requestIdle } from '@/lib/requestIdle'

function itemRenderer({ item }: { item: FeedItem }) {
  return <FeedItemRenderer item={item} />
}

export type DashboardRef = {
  refresh: () => void
}

export default function Dashboard({
  mode = DashboardMode.FEED,
  header,
  bottomPadding,
  ref,
}: {
  mode: DashboardMode
  header?: React.ReactElement
  bottomPadding?: number
  ref?: React.Ref<DashboardRef>
}) {
  const layoutData = useLayoutData()
  const listRef = useRef<FlatList<FeedItem>>(null)
  const { data, isLoading, isFetching, fetchNextPage, hasNextPage, refetch } =
    useDashboard(mode)

  const [isRefreshing, startTransition] = useTransition()

  function refresh() {
    startTransition(async () => {
      await refetch()
      requestIdle(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: false })
      })
    })
  }

  useImperativeHandle(ref, () => ({ refresh }))

  const qc = useQueryClient()
  const focusEffect = useCallback(() => {
    // If we are beyond the first page, when screen loses focus (navigation away), cancel in-flight queries
    // `isLoading` is good here because it will only be true when we are loading with no previous data or pages
    return () => {
      if (!isLoading) {
        qc.cancelQueries({ queryKey: dashboardQueryKey(mode) })
      }
    }
  }, [qc, mode, isLoading])
  useFocusEffect(focusEffect)

  const context = combineDashboardContextPages(
    data?.pages.map((p) => p.context) ?? [],
  )
  const feed = data?.pages.flatMap((p) => p.feed)

  const contentInset = { bottom: bottomPadding }

  useScrollToTop(listRef)

  function onEndReached() {
    if (hasNextPage && !isFetching) {
      fetchNextPage()
    }
  }

  const pages = data?.pages ?? []
  const lastPageIsEmpty = pages[pages.length - 1]?.feed.length === 0

  // we might get an empty page if all the content in there is blocked, muted or filtered in other way
  // and the FlatList onEndReached will not trigger so we check here
  useEffect(() => {
    if (lastPageIsEmpty && hasNextPage && !isFetching) {
      fetchNextPage()
    }
  }, [lastPageIsEmpty, hasNextPage, isFetching, fetchNextPage])

  if (isLoading) {
    return <Loading />
  }

  return (
    <DashboardContextProvider data={context}>
      <FlatList
        ref={listRef}
        refreshing={isRefreshing}
        onRefresh={refresh}
        extraData={layoutData}
        data={feed}
        keyExtractor={feedKeyExtractor}
        renderItem={itemRenderer}
        onEndReached={onEndReached}
        ListFooterComponent={hasNextPage ? <Loading /> : undefined}
        ListHeaderComponent={header}
        ListEmptyComponent={ListEmpty}
        contentInset={contentInset}
        maintainVisibleContentPosition={
          MAINTAIN_VISIBLE_CONTENT_POSITION_CONFIG
        }
        {...FLATLIST_PERFORMANCE_CONFIG}
      />
    </DashboardContextProvider>
  )
}

function ListEmpty() {
  return <Text className="text-gray-300 text-center py-3">No more posts</Text>
}
