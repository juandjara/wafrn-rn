import { PostUser } from '@/lib/api/posts.types'
import useDebounce from '@/lib/useDebounce'
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons'
import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import {
  generateValueFromMentionStateAndChangedText,
  Suggestion,
  useMentions,
} from 'react-native-controlled-mentions'
import EditorSuggestions from './EditorSuggestions'
import { clearSelectionRangeFormat, MENTION_REGEX } from '@/lib/api/content'
import { useAuth } from '@/lib/contexts/AuthContext'
import { EditorFormState, slugify } from '@/lib/editor'
import { useCSSString } from '@/lib/cssVariables'
import { useFocusRing } from '@/lib/styles'
import { clsx } from 'clsx'

type MentionApi = ReturnType<typeof useMentions>

type Selection = { start: number; end: number }
type EditorProps = MentionApi & {
  formState: EditorFormState
  updateFormState: (
    key: keyof EditorFormState,
    value: EditorFormState[keyof EditorFormState],
  ) => void
  selection: Selection
  mentionState: MentionApi['mentionState']
  showTags?: boolean
  disabled?: boolean
  contentWarningDisabled?: boolean
  onSelectionChange?: (selection: Selection) => void
}

const EDITOR_MIN_HEIGHT = 140

export default function EditorInput({
  textInputProps,
  triggers,
  formState,
  updateFormState,
  selection,
  mentionState,
  showTags = true,
  disabled = false,
  contentWarningDisabled = false,
  onSelectionChange,
}: EditorProps) {
  const yellow500 = useCSSString('--color-yellow-500')
  const { ringClassName, inputProps } = useFocusRing()
  const { env } = useAuth()
  const tagsLine = formState.tags
  const parsedTags = tagsLine
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const { type } = useLocalSearchParams<{ type: 'reply' | 'ask' | 'quote' }>()
  const placeholderTypeMap = {
    reply: 'Write your reply',
    ask: 'Write your answer',
    quote: 'Write your quote',
  }
  const placeholder = type ? placeholderTypeMap[type] : 'How are you feeling?'
  const [height, setHeight] = useState(EDITOR_MIN_HEIGHT)
  const debouncedText = useDebounce(mentionState.plainText, 300)
  const debouncedSelectionStart = useDebounce(selection.start, 300)

  const debouncedMentionKeyword = useMemo(() => {
    const MAX_CHARACTER_LOOKUP = 300
    const textBeforeCursor = debouncedText.substring(
      Math.max(0, debouncedSelectionStart - MAX_CHARACTER_LOOKUP),
      debouncedSelectionStart,
    )
    const regex = new RegExp(MENTION_REGEX.source + '$', 'gi')
    const match = textBeforeCursor.match(regex)
    const lastMention = match && match[0]?.substring(1)
    return lastMention || undefined
  }, [debouncedText, debouncedSelectionStart])

  function selectMentionUser(data: Suggestion) {
    const id = (data as PostUser).id
    const remoteId =
      (data as PostUser).remoteId ||
      `${env?.BASE_URL}/blog/${(data as PostUser).url}`
    const replaceTarget = `@${debouncedMentionKeyword}`
    const replaceValue = `[${data.name}](${remoteId}?id=${id}) `
    const newText = mentionState.plainText.replace(replaceTarget, replaceValue)
    const newSelection =
      debouncedSelectionStart + (replaceValue.length - replaceTarget.length)
    onSelectionChange?.({
      start: newSelection,
      end: newSelection,
    })

    updateFormState(
      'content',
      generateValueFromMentionStateAndChangedText(
        clearSelectionRangeFormat(mentionState, selection),
        newText,
      ),
    )
  }

  const slug = slugify(formState.articleSlug ?? formState.articleTitle ?? '')

  return (
    <View
      id="editor"
      className={clsx('border border-gray-600 rounded-lg mx-2', ringClassName)}
    >
      {formState.articleMode && (
        <View>
          <View className="border border-gray-600 rounded-md m-0.5">
            <TextInput
              numberOfLines={1}
              style={inputProps.style}
              placeholderTextColorClassName="accent-gray-500"
              className="text-white py-2 px-3"
              placeholder="Article title"
              value={formState.articleTitle}
              onChangeText={(text) => updateFormState('articleTitle', text)}
            />
          </View>
          <View className="border border-gray-600 rounded-md m-0.5">
            <TextInput
              numberOfLines={1}
              style={inputProps.style}
              placeholderTextColorClassName="accent-gray-500"
              className="text-white py-2 px-3"
              placeholder="Article URL"
              value={slug}
              onChangeText={(text) => updateFormState('articleSlug', text)}
            />
          </View>
        </View>
      )}
      {formState.contentWarningOpen && (
        <View className="border border-yellow-500 pl-8 rounded-md m-0.5">
          {formState.contentWarning?.toLowerCase().includes('fedi meta') ? (
            <MaterialCommunityIcons
              className="absolute left-2 top-2"
              name="skull-outline"
              color={yellow500}
              size={24}
            />
          ) : (
            <Ionicons
              className="absolute left-2 top-2"
              name="warning"
              color={yellow500}
              size={24}
            />
          )}
          <TextInput
            numberOfLines={1}
            style={inputProps.style}
            placeholderTextColorClassName="accent-gray-500"
            className="text-white py-2 px-3"
            placeholder="Content warning"
            readOnly={contentWarningDisabled}
            value={formState.contentWarning}
            onChangeText={(text) => updateFormState('contentWarning', text)}
          />
        </View>
      )}
      <View className="flex-1 shrink-0">
        <TextInput
          {...inputProps}
          readOnly={disabled}
          multiline
          textAlignVertical="top"
          placeholderTextColorClassName="accent-gray-500"
          className="text-white py-2 px-3"
          style={{
            ...inputProps.style,
            minHeight: EDITOR_MIN_HEIGHT,
            height: Math.max(height, EDITOR_MIN_HEIGHT),
          }}
          placeholder={placeholder}
          onContentSizeChange={(ev) =>
            setHeight(ev.nativeEvent.contentSize.height)
          }
          {...textInputProps}
        />
      </View>
      <EditorSuggestions
        onSelect={selectMentionUser}
        keyword={debouncedMentionKeyword}
        type="mention"
      />
      <EditorSuggestions {...triggers.emoji} type="emoji" />
      {showTags && (
        <View className="overflow-hidden border-t border-gray-600 shrink-0">
          <TextInput
            numberOfLines={1}
            placeholderTextColorClassName="accent-gray-500"
            className="text-white py-2 px-3"
            placeholder="Tags"
            value={tagsLine}
            onChangeText={(text) => updateFormState('tags', text)}
          />
          {parsedTags.length > 0 && (
            <View className="flex-row flex-wrap items-center gap-2 p-2">
              {parsedTags.map((tag, index) => (
                <Text
                  key={index}
                  className="bg-gray-600 px-1 rounded-lg text-white"
                >
                  #{tag}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  )
}
