import { type FeedItem } from '@/lib/feeds'
import { memo } from 'react'
import { clsx } from 'clsx'
import { View } from 'react-native'
import RewootRibbon from '../ribbons/RewootRibbon'
import PinRibbon from '../ribbons/PinRibbon'
import { Link } from 'expo-router'
import PostFragment from './PostFragment'
import InteractionRibbon from '../posts/InteractionRibbon'
import { InsetWidthProvider } from '@/lib/contexts/ContainerWidthContext'
import { POST_CARD_INSET } from '@/lib/styles'

function FeedItemRenderer_({ item }: { item: FeedItem }) {
  if (item.type === 'pin-ribbon') {
    return <PinRibbon />
  }
  if (item.type === 'rewoot-ribbon') {
    return <RewootRibbon user={item.user} emojis={item.emojis} />
  }
  if (item.type === 'more-posts') {
    return (
      <View
        className={clsx('mx-1.5 bg-blue-950', item.first && 'rounded-t-lg')}
      >
        <Link
          href={`/post/${item.postId}`}
          className="text-sm text-white py-2 px-4"
        >
          ...{item.count} more posts
        </Link>
      </View>
    )
  }
  if (item.type === 'post') {
    return (
      <InsetWidthProvider inset={POST_CARD_INSET}>
        <PostFragment post={item.post} position={item.position} />
      </InsetWidthProvider>
    )
  }
  if (item.type === 'interaction-ribbon') {
    return (
      <View className="mb-4 mx-1.5">
        <InteractionRibbon post={item.post} />
      </View>
    )
  }
  return null
}

const FeedItemRenderer = memo(FeedItemRenderer_)
export default FeedItemRenderer
