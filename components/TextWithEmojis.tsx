import { EmojiBase, useInstanceEmojis } from '@/lib/api/emojis'
import { formatEmojiUrl } from '@/lib/formatters'
import { MaterialIcons } from '@expo/vector-icons'
import { useMemo } from 'react'
import { Image, Text, TextProps } from 'react-native'
import { MAX_FONT_SCALE, useFontScale } from '@/lib/styles'
import { useTextMetrics } from '@/lib/textMetrics'

const EMOJI_REGEX = /:[a-zA-Z0-9_]+:/g
const LINE_HEIGHT_RATIO = 1.75

export default function TextWithEmojis({
  text: textProp,
  emojis,
  className,
  fontSize = 14,
  ...props
}: {
  text: string
  emojis?: EmojiBase[]
  fontSize?: number
} & TextProps) {
  const text = textProp || ''

  const { data: instanceEmojis } = useInstanceEmojis()

  const fontScale = useFontScale()
  const { height: emojiSize, baselineOffset: emojiOffset } =
    useTextMetrics(fontSize)

  const emojiMap = useMemo(() => {
    const list =
      emojis ?? instanceEmojis?.flatMap((group) => group.emojis) ?? []
    const map = new Map<string, EmojiBase>()
    for (const emoji of list) {
      map.set(emoji.name.replaceAll(':', ''), emoji)
    }
    return map
  }, [emojis, instanceEmojis])

  const elements = useMemo(() => {
    const matches = Array.from(text.matchAll(EMOJI_REGEX))
    const elements = [] as React.ReactNode[]
    let lastIndex = 0
    let matchIndex = 0
    for (const match of matches) {
      const matchText = match[0]
      const textBefore = text.slice(lastIndex, match.index)
      lastIndex = match.index + matchText.length
      elements.push(<Text key={`${matchIndex}--text1`}>{textBefore}</Text>)
      const emoji = emojiMap.get(matchText.replaceAll(':', ''))
      if (emoji) {
        elements.push(
          <Image
            key={`${matchIndex}-${emoji.name}`}
            source={{
              uri: formatEmojiUrl(emoji.uuid),
              width: emojiSize,
              height: emojiSize,
            }}
            alt={emoji.name.replaceAll(':', '')}
            style={{
              overflow: 'hidden',
              transform: [{ translateY: emojiOffset }],
              marginHorizontal: 1,
            }}
          />,
        )
      } else {
        elements.push(
          <MaterialIcons
            key={`${matchIndex}--empty-emoji`}
            name="check-box-outline-blank"
            color="white"
            size={emojiSize}
          />,
        )
      }
      matchIndex++
    }

    elements.push(
      <Text key={`${matchIndex}--text-end`}>{text.slice(lastIndex)} </Text>,
    )
    return elements
  }, [text, emojiMap, emojiSize, emojiOffset])

  return (
    <Text
      {...props}
      className={className}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[
        props.style,
        // scale the line height so it keeps in check with the font size scaled by accesibility settings
        {
          fontSize,
          lineHeight: fontSize * LINE_HEIGHT_RATIO * fontScale,
        },
      ]}
      textBreakStrategy="simple"
      id="text-with-emojis"
    >
      {elements}
    </Text>
  )
}
