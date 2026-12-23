import { formatAvatarUrl, formatEmojiUrl } from '@/lib/formatters'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'
import { PostUser } from '@/lib/api/posts.types'
import { EmojiBase } from '@/lib/api/emojis'
import { Text } from 'react-native'
import { Image } from 'expo-image'

const EMOJI_SIZE = 20

export default function EmojiReactRibbon({
  user,
  userEmojis,
  reactionEmoji,
  size,
}: {
  user: PostUser
  userEmojis: EmojiBase[]
  reactionEmoji: EmojiBase | string
  size?: RibbonSize
}) {
  return (
    <BaseRibbon
      size={size}
      avatar={formatAvatarUrl(user)}
      name={user.name}
      emojis={userEmojis}
      link={`/user/${user.url}`}
      label="reacted to your post"
      icon={
        typeof reactionEmoji === 'string' ? (
          // fixed scale so the glyph keeps the same footprint as the image variant
          <Text
            allowFontScaling={false}
            style={{
              width: EMOJI_SIZE,
              lineHeight: EMOJI_SIZE,
              fontSize: 16,
              textAlign: 'center',
            }}
          >
            {reactionEmoji}
          </Text>
        ) : (
          <Image
            contentFit="contain"
            enforceEarlyResizing
            source={{ uri: formatEmojiUrl(reactionEmoji.uuid) }}
            style={{
              width: EMOJI_SIZE,
              height: EMOJI_SIZE,
            }}
          />
        )
      }
    />
  )
}
