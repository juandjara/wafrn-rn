import { PostUser } from '@/lib/api/posts.types'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'
import { EmojiBase } from '@/lib/api/emojis'
import { formatAvatarUrl } from '@/lib/formatters'
import { MaterialCommunityIcons } from '@expo/vector-icons'

export default function LikeRibbon({
  user,
  emojis,
  size,
}: {
  user: PostUser
  emojis: EmojiBase[]
  size?: RibbonSize
}) {
  return (
    <BaseRibbon
      size={size}
      avatar={formatAvatarUrl(user)}
      name={user.name}
      emojis={emojis}
      link={`/user/${user.url}`}
      label="liked your post"
      icon={<MaterialCommunityIcons name="heart" size={20} color="white" />}
    />
  )
}
