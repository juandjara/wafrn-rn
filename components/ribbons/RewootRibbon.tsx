import { PostUser } from '@/lib/api/posts.types'
import { formatAvatarUrl } from '@/lib/formatters'
import { AntDesign } from '@expo/vector-icons'
import { EmojiBase } from '@/lib/api/emojis'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'

export default function RewootRibbon({
  user,
  emojis,
  className,
  size,
}: {
  user: PostUser
  emojis?: EmojiBase[]
  className?: string
  size?: RibbonSize
}) {
  return (
    <BaseRibbon
      size={size}
      avatar={formatAvatarUrl(user)}
      name={user.name}
      emojis={emojis}
      icon={<AntDesign name="retweet" size={20} color="white" />}
      label="rewooted"
      link={`/user/${user?.url}`}
      className={className}
    />
  )
}
