import { PostUser } from '@/lib/api/posts.types'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'
import { EmojiBase } from '@/lib/api/emojis'
import { formatAvatarUrl } from '@/lib/formatters'
import { MaterialCommunityIcons } from '@expo/vector-icons'

export default function BiteRibbon({
  user,
  emojis,
  type,
  size,
}: {
  user: PostUser
  emojis: EmojiBase[]
  type: 'user' | 'post'
  size?: RibbonSize
}) {
  return (
    <BaseRibbon
      size={size}
      avatar={formatAvatarUrl(user)}
      name={user.name}
      emojis={emojis}
      link={`/user/${user.url}`}
      label={type === 'user' ? 'bit you' : 'bit your post'}
      icon={<MaterialCommunityIcons name="cookie" size={20} color="white" />}
    />
  )
}
