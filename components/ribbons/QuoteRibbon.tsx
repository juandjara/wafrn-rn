import { EmojiBase } from '@/lib/api/emojis'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'
import { useDisplayUser } from '@/lib/api/pluraldawn'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { PostUser } from '@/lib/api/posts.types'

export default function QuoteRibbon({
  user,
  emojis,
  size,
}: {
  user: PostUser
  emojis: EmojiBase[]
  size?: RibbonSize
}) {
  const display = useDisplayUser(user)
  return (
    <BaseRibbon
      size={size}
      avatar={display.avatarUrl}
      name={display.name}
      emojis={emojis}
      link={`/user/${user.url}`}
      label="qouted your post"
      icon={
        <MaterialCommunityIcons
          name="format-quote-close"
          size={20}
          color="white"
        />
      }
    />
  )
}
