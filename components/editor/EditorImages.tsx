import { Colors } from '@/constants/Colors'
import { isVideo, MediaUploadVariables } from '@/lib/api/media'
import { MaterialIcons } from '@expo/vector-icons'
import { useTheme } from 'expo-router/react-navigation'
import { useMutationState } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Image } from 'expo-image'
import { useState } from 'react'
import {
  useWindowDimensions,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import Video from '../Video'
import { useAccounts } from '@/lib/api/user'
import { formatUserUrl } from '@/lib/formatters'
import { EditorImage, getMediaSourceUri } from '@/lib/editor'
import { useResolveClassNames } from 'uniwind'
import { useCSSString } from '@/lib/cssVariables'
import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { BOTTOM_BAR_HEIGHT, CONTENT_MAX_WIDTH } from '@/lib/styles'

const COMMON_MEDIA_LIMIT = 4

export default function ImageList({
  images,
  setImages,
  disableForceAltText,
  postingAccountId,
}: {
  images: EditorImage[]
  setImages: (images: EditorImage[]) => void
  disableForceAltText: boolean
  postingAccountId: string
}) {
  const uploadingMedias = useMutationState({
    filters: {
      mutationKey: ['mediaUpload'],
      status: 'pending',
    },
    select: (m) =>
      (m.state.variables as MediaUploadVariables | undefined)?.medias,
  }).at(-1)

  const sx = useSafeAreaPadding()
  const { accounts } = useAccounts()
  const postingAccount = accounts.find((a) => a.id === postingAccountId)
  const theme = useTheme()
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const selectedImage = images[openIndex ?? 0]
  // Only used inside the full-screen preview Modal below.
  const { width } = useWindowDimensions()
  const size = Math.min(width, CONTENT_MAX_WIDTH) - 24

  const red700 = useCSSString('--color-red-700')
  const gray700 = useCSSString('--color-gray-700')
  const cyan900 = useCSSString('--color-cyan-900')
  const cyan600 = useCSSString('--color-cyan-600')
  const gray300 = useCSSString('--color-gray-300')
  const imageCn = useResolveClassNames('rounded-md border border-gray-500 m-2')

  if (!images.length) {
    return null
  }

  function updateOpenImage(update: Partial<EditorImage>) {
    setImages(
      images.map((img, i) => (i === openIndex ? { ...img, ...update } : img)),
    )
  }

  function isLoading(img: EditorImage) {
    return uploadingMedias?.some((v) => v.uri === getMediaSourceUri(img))
  }

  function removeImage(index: number) {
    setImages(images.filter((_, i) => i !== index))
  }

  return (
    <>
      {openIndex !== null && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setOpenIndex(null)}
        >
          <KeyboardAwareScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-3"
            style={{
              backgroundColor: Colors.dark.background,
              paddingTop: sx.paddingTop + 8,
            }}
            contentContainerStyle={{
              paddingBottom: sx.paddingBottom + BOTTOM_BAR_HEIGHT,
              // The scroll view keeps painting edge to edge; only the form is capped.
              width: '100%',
              maxWidth: CONTENT_MAX_WIDTH,
              marginHorizontal: 'auto',
            }}
          >
            <View className="flex-row items-center pb-3">
              <Pressable
                className="p-1 bg-white/10 rounded-full mr-3"
                accessibilityLabel="Go back"
                onPress={() => setOpenIndex(null)}
              >
                <MaterialIcons
                  name="arrow-back"
                  color={theme.colors.text as string}
                  size={24}
                />
              </Pressable>
              <Text className="text-white grow text-lg">Editing media</Text>
              <Pressable
                className="flex-row items-center gap-2 bg-red-100 active:bg-red-200 px-2 py-1 m-1 rounded-lg"
                onPress={() => {
                  setOpenIndex(null)
                  removeImage(openIndex!)
                }}
              >
                <Text className="text-sm font-medium text-red-700">Delete</Text>
                <MaterialIcons name="delete" color={red700} size={20} />
              </Pressable>
            </View>
            <View className="border border-gray-600 rounded-lg">
              {isVideo(selectedImage.mimeType, selectedImage.uri) ? (
                <Video
                  src={selectedImage.uri}
                  width={size}
                  height={size}
                  title={`${formatUserUrl(postingAccount?.url)} video`}
                />
              ) : (
                <Image
                  source={selectedImage.uri}
                  contentFit="contain"
                  style={{ width: size, height: size }}
                />
              )}
            </View>
            <Pressable
              onPress={() => updateOpenImage({ NSFW: !selectedImage.NSFW })}
              className="flex-row items-center gap-4 mt-3"
            >
              <Text className="text-white grow">Mark media as sensitive</Text>
              <Switch
                value={selectedImage.NSFW}
                onValueChange={(NSFW) => updateOpenImage({ NSFW })}
                trackColor={{ false: gray700, true: cyan900 }}
                thumbColor={selectedImage.NSFW ? cyan600 : gray300}
              />
            </Pressable>
            <View className="mt-3">
              <Text className="text-gray-300">Description</Text>
              <TextInput
                multiline
                numberOfLines={4}
                value={selectedImage.description}
                onChangeText={(description) => updateOpenImage({ description })}
                placeholder="Please enter a brief description"
                placeholderTextColorClassName={
                  selectedImage.description || disableForceAltText
                    ? 'accent-gray-500'
                    : 'accent-red-300/50'
                }
                className={clsx(
                  'text-white w-full border bg-white/5 p-2 mt-1 rounded-md',
                  selectedImage.description || disableForceAltText
                    ? 'border-transparent'
                    : 'border-red-500',
                )}
              />
            </View>
            <Pressable
              onPress={() => setOpenIndex(null)}
              className="bg-cyan-800 active:bg-cyan-700 flex-row gap-2 justify-center items-center p-2 mt-4 rounded-md"
            >
              <MaterialIcons name="done" color="white" size={24} />
              <Text className="text-white text-lg">Done</Text>
            </Pressable>
          </KeyboardAwareScrollView>
        </Modal>
      )}
      <View>
        {images.length > COMMON_MEDIA_LIMIT && (
          <Text className="text-white text-sm p-3">
            Note: Only the first {COMMON_MEDIA_LIMIT} images will be displayed
            in platforms like Mastodon
          </Text>
        )}
        <ScrollView
          horizontal
          style={{ flex: 0 }}
          contentContainerStyle={{ flex: 0 }}
        >
          {images.map((img, index) => (
            <View className="relative" key={img.uri}>
              <Pressable
                disabled={isLoading(img)}
                onPress={() => setOpenIndex(index)}
              >
                <Image
                  source={img.uri}
                  contentFit="cover"
                  style={[imageCn, { width: 100, height: 100 }]}
                />
              </Pressable>
              <Pressable
                disabled={isLoading(img)}
                className={clsx(
                  'absolute top-0 right-0 bg-white rounded-full p-1',
                  { 'opacity-0': isLoading(img) },
                )}
                accessibilityLabel="Remove image"
                onPress={() => removeImage(index)}
              >
                <MaterialIcons name="close" color="black" size={20} />
              </Pressable>
              {img.description || disableForceAltText ? null : (
                <View
                  className={clsx(
                    'absolute bottom-0 right-0 p-1.5 rounded-full bg-red-700',
                    { 'opacity-0': isLoading(img) },
                  )}
                >
                  <MaterialIcons name="warning" color="white" size={16} />
                </View>
              )}
              {isLoading(img) ? (
                <View
                  style={StyleSheet.absoluteFill}
                  className="z-10 items-center justify-center bg-black/50"
                >
                  <ActivityIndicator size="large" color="white" />
                </View>
              ) : null}
              {isVideo(img.mimeType, img.uri) ? (
                <View className="absolute bottom-3 left-3 p-1.5 rounded-full bg-black/50">
                  <MaterialIcons name="videocam" color="white" size={16} />
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      </View>
    </>
  )
}
