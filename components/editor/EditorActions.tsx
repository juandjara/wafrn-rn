import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import ColorPicker from './ColorPicker'
import { launchImageLibraryAsync } from 'expo-image-picker'
import EditorCanvas from './EditorCanvas'
import EmojiPicker from '../EmojiPicker'
import GifSearch from './GifSearch'
import { EditorFormState, EditorImage } from '@/lib/editor'
import { useCSSString } from '@/lib/cssVariables'
import { InteractionControl } from '@/lib/api/posts.types'
import { clsx } from 'clsx'

export type EditorActionProps = {
  actions: {
    insertCharacter: (character: string) => void
    wrapSelection: (start: string, end?: string) => void
    addImages: (images: EditorImage[]) => void
    toggleCW: () => void
    setInteractionPickerOpen: (flag: boolean) => void
  }
  form: EditorFormState
  contentWarningDisabled: boolean
  interactionControlDisabled: boolean
}

export default function EditorActions({
  actions,
  form,
  contentWarningDisabled,
  interactionControlDisabled,
}: EditorActionProps) {
  const isInteractionControlModified =
    (form.canReply !== InteractionControl.Anyone &&
      form.canReply !== InteractionControl.SameAsOp) ||
    !form.canQuote

  const { contentWarningOpen } = form
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [showCanvas, setShowCanvas] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showGifPicker, setShowGifPicker] = useState(false)
  const yellow500 = useCSSString('--color-yellow-500')

  function colorSelection(color: string) {
    actions.wrapSelection(`[fg=${color}](`, ')')
  }

  async function pickImages() {
    const result = await launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      allowsMultipleSelection: true,
      orderedSelection: true,
      quality: 0.5,
      exif: false,
    })
    if (!result.canceled) {
      actions.addImages(result.assets)
    }
  }

  function handleGifSelect(gif: EditorImage) {
    actions.addImages([gif])
    setShowGifPicker(false)
  }

  return (
    <View>
      {showGifPicker && (
        <GifSearch
          open
          onClose={() => setShowGifPicker(false)}
          onSelect={handleGifSelect}
        />
      )}
      {showCanvas && (
        <EditorCanvas
          open
          setOpen={setShowCanvas}
          addImage={(image) => actions.addImages([image])}
        />
      )}
      {showColorPicker && (
        <ColorPicker
          open
          onClose={() => setShowColorPicker(false)}
          onSelect={colorSelection}
        />
      )}
      {showEmojiPicker && (
        <EmojiPicker
          title="Add an emoji"
          includePersonal
          onClose={() => setShowEmojiPicker(false)}
          onPick={(emoji) => {
            actions.insertCharacter(emoji.content || emoji.name)
            setShowEmojiPicker(false)
          }}
        />
      )}
      <ScrollView
        contentContainerClassName="gap-3 w-full justify-center p-3"
        className="shrink-0 grow-0"
        keyboardShouldPersistTaps="always"
        horizontal
      >
        <Pressable
          onPress={() => actions.setInteractionPickerOpen(true)}
          accessibilityLabel={`Interaction Control: ${isInteractionControlModified ? 'Restricted' : 'Open'}`}
          disabled={interactionControlDisabled}
          className={clsx('active:bg-white/50 bg-white/15 p-2 rounded-full', {
            'opacity-50 pointer-events-none': interactionControlDisabled,
          })}
        >
          <MaterialCommunityIcons
            name={
              isInteractionControlModified ? 'lock-outline' : 'lock-off-outline'
            }
            color="white"
            size={24}
          />
        </Pressable>
        <Pressable
          onPress={() => setShowEmojiPicker(true)}
          className="active:bg-white/50 bg-white/15 p-2 rounded-full"
          accessibilityLabel="Open emoji picker"
        >
          <MaterialIcons name="emoji-emotions" size={24} color="white" />
        </Pressable>
        <Pressable
          onPress={actions.toggleCW}
          disabled={contentWarningDisabled}
          className={clsx('active:bg-white/50 bg-white/15 p-2 rounded-full', {
            'opacity-50 pointer-events-none': contentWarningDisabled,
          })}
          accessibilityLabel="Toggle content warning"
        >
          <Ionicons
            name="warning"
            size={24}
            color={contentWarningOpen ? yellow500 : 'white'}
          />
        </Pressable>
        <Pressable
          onPress={pickImages}
          className="active:bg-white/50 bg-white/15 p-2 rounded-full"
          accessibilityLabel="Upload images or videos from your device"
        >
          <MaterialCommunityIcons name="image" color="white" size={24} />
        </Pressable>
        <Pressable
          onPress={() => setShowColorPicker(true)}
          className="active:bg-white/50 bg-white/15 p-2 rounded-full"
          accessibilityLabel="Open color picker"
        >
          <MaterialCommunityIcons
            name="format-color-text"
            color="white"
            size={24}
          />
        </Pressable>
        <Pressable
          onPress={() => setShowCanvas(true)}
          className="active:bg-white/50 bg-white/15 p-2 rounded-full"
          accessibilityLabel="Open canvas"
        >
          <MaterialCommunityIcons name="brush" color="white" size={24} />
        </Pressable>
        <Pressable
          onPress={() => setShowGifPicker(true)}
          className="active:bg-white/50 bg-white/15 p-2 rounded-full"
          accessibilityLabel="Open GIF search"
        >
          <MaterialIcons name="gif" color="white" size={24} />
        </Pressable>
      </ScrollView>
    </View>
  )
}
