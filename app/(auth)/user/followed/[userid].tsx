import Loading from '@/components/Loading'
import { useFollowed } from '@/lib/api/user'
import { useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { FlatList, Text, View } from 'react-native'
import { formatTimeAgo } from '@/lib/formatters'
import FollowCard from '@/components/user/FollowCard'
import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import Header, { useHeaderInset } from '@/components/Header'
import RefreshButton from '@/components/RefreshButton'

export default function Followed() {
  const sx = useSafeAreaPadding()
  const headerInset = useHeaderInset()
  const { userid } = useLocalSearchParams()
  const { data, isFetching, refetch } = useFollowed(userid as string)
  const sorted = useMemo(
    () =>
      data?.sort((a, b) => {
        return (
          new Date(b.follows.createdAt).getTime() -
          new Date(a.follows.createdAt).getTime()
        )
      }),
    [data],
  )

  return (
    <View style={{ ...sx, flex: 1, paddingTop: headerInset }}>
      <Header
        title="Followed users"
        right={<RefreshButton onPress={refetch} refreshing={isFetching} />}
      />
      <FlatList
        data={sorted}
        onRefresh={refetch}
        style={{ flex: 1 }}
        refreshing={isFetching}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          return (
            <View className="bg-indigo-950 border-t border-gray-600 px-2 relative">
              <FollowCard follow={item} />
              <View className="absolute top-2 right-3">
                <Text className="text-gray-300 text-xs font-medium">
                  {formatTimeAgo(item.follows.createdAt)}
                </Text>
              </View>
            </View>
          )
        }}
        ListFooterComponent={isFetching ? <Loading /> : undefined}
      />
    </View>
  )
}
