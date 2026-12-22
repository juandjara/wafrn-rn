import { Link } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { clsx } from 'clsx'
import { EmojiBase } from '@/lib/api/emojis'
import TextWithEmojis from '../TextWithEmojis'
import { useResolveClassNames } from 'uniwind'

export default function BaseRibbon({
  avatar,
  name,
  emojis,
  link,
  className,
  label = '',
  icon,
}: {
  avatar: string
  name: string
  emojis?: EmojiBase[]
  link?: string
  className?: string
  label?: string
  icon: React.ReactNode
}) {
  const content = (
    <View
      className={clsx(
        'm-0.5 flex-row gap-1.5 items-center overflow-hidden',
        className,
      )}
    >
      <View className="ml-1.5">{icon}</View>
      <Image
        source={{ uri: avatar }}
        style={[
          useResolveClassNames('rounded-md border border-gray-500'),
          { width: 20, height: 20 },
        ]}
      />
      <Text className="flex-1" numberOfLines={1}>
        <TextWithEmojis
          text={name}
          emojis={emojis}
          className="text-white"
          fontSize={12}
        />
        <Text className="text-xs text-gray-300"> {label}</Text>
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
