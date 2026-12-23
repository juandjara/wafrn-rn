import { Link } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { clsx } from 'clsx'
import { EmojiBase } from '@/lib/api/emojis'
import TextWithEmojis from '../TextWithEmojis'
import { useResolveClassNames } from 'uniwind'

// `compact` is for ribbons that annotate a post (feeds, post detail),
// `regular` for ribbons that are the main content of a list item (notifications).
const SIZES = {
  compact: { rowCN: '', avatarSize: 20, fontSize: 12, labelCN: 'text-xs' },
  regular: {
    rowCN: 'py-1.5',
    avatarSize: 24,
    fontSize: 14,
    labelCN: 'text-sm',
  },
} as const

export type RibbonSize = keyof typeof SIZES

export default function BaseRibbon({
  avatar,
  name,
  emojis,
  link,
  className,
  label = '',
  icon,
  size = 'compact',
}: {
  avatar: string
  name: string
  emojis?: EmojiBase[]
  link?: string
  className?: string
  label?: string
  icon: React.ReactNode
  size?: RibbonSize
}) {
  const { rowCN, avatarSize, fontSize, labelCN } = SIZES[size]
  const content = (
    <View
      className={clsx(
        'm-0.5 flex-row gap-1.5 items-center overflow-hidden',
        rowCN,
        className,
      )}
    >
      <View className="ml-1.5">{icon}</View>
      <Image
        source={{ uri: avatar }}
        style={[
          useResolveClassNames('rounded-md border border-gray-500'),
          { width: avatarSize, height: avatarSize },
        ]}
      />
      <Text className="flex-1" numberOfLines={1}>
        <TextWithEmojis
          text={name}
          emojis={emojis}
          className="text-white"
          fontSize={fontSize}
        />
        <Text className={clsx(labelCN, 'text-gray-300')}> {label}</Text>
      </Text>
    </View>
  )

  return link ? (
    <Link href={link} asChild>
      <Pressable>{content}</Pressable>
    </Link>
  ) : (
    content
  )
}
