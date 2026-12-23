import { PostUser } from '@/lib/api/posts.types'
import { useDisplayUser } from '@/lib/api/pluraldawn'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { EmojiBase } from '@/lib/api/emojis'
import BaseRibbon, { type RibbonSize } from './BaseRibbon'

export default function ReplyRibbon({
  user,
  emojis,
  postId,
  className,
  isReply = true,
  size,
}: {
  user: PostUser
  emojis?: EmojiBase[]
  postId: string
  className?: string
  isReply?: boolean
  size?: RibbonSize
}) {
  const display = useDisplayUser(user)
  const label = isReply ? 'replied' : 'mentioned you'
  const icon = (
    <MaterialCommunityIcons
      name={isReply ? 'reply' : 'at'}
      size={20}
      color="white"
      className="mb-0.5"
    />
  )

  return (
    <BaseRibbon
      size={size}
      avatar={display.avatarUrl}
      name={display.name}
      emojis={emojis}
      icon={icon}
      label={label}
      link={`/post/${postId}`}
      className={className}
    />
  )
}
