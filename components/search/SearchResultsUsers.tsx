import { getSearchResultUsers, useSearch } from '@/lib/api/search'
import { FlashList, FlashListRef } from '@shopify/flash-list'
import { forwardRef, useMemo, useRef } from 'react'
import { Text, View, ScrollViewProps, ScrollView } from 'react-native'
import UserCard from '../user/UserCard'
import { useBottomBarHeight } from '@/lib/styles'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { requestIdle } from '@/lib/requestIdle'

const RenderScrollComponent = forwardRef<ScrollView, ScrollViewProps>(
  (props, ref) => <KeyboardAwareScrollView {...props} ref={ref as any} />,
)
RenderScrollComponent.displayName = 'RenderScrollComponent'

export default function SearchResultsUsers({ query }: { query: string }) {
  const bottomBarHeight = useBottomBarHeight()
  const { data, fetchNextPage, hasNextPage, isFetching, refetch } =
    useSearch(query)

  const users = useMemo(
    () => getSearchResultUsers(data?.pages ?? []),
    [data?.pages],
  )

  const listRef = useRef<FlashListRef<(typeof users)[number]>>(null)

  async function refresh() {
    await refetch()
    requestIdle(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false })
    })
  }

  return (
    <FlashList
      ref={listRef}
      refreshing={isFetching}
      onRefresh={refresh}
      data={users}
      contentContainerStyle={{
        paddingBottom: bottomBarHeight,
      }}
      onEndReachedThreshold={2}
      keyExtractor={(item) => item.user.id}
      renderItem={({ item }) => (
        <View className="px-2 pb-1 bg-indigo-950 border-b border-gray-500">
          <UserCard user={item.user} emojis={item.userEmojis} />
        </View>
      )}
      onEndReached={() => hasNextPage && !isFetching && fetchNextPage()}
      ListFooterComponent={
        <View>
          {!isFetching && users.length === 0 && (
            <Text className="text-white text-center py-4">No users found</Text>
          )}
        </View>
      }
      renderScrollComponent={RenderScrollComponent}
    />
  )
}
