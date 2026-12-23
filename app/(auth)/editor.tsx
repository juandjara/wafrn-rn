import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from '@expo/vector-icons'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import {
  generateValueFromMentionStateAndChangedText,
  isTriggerConfig,
  useMentions,
} from 'react-native-controlled-mentions'
import { CreatePostPayload, useCreatePostMutation } from '@/lib/api/posts'
import { DashboardContextProvider } from '@/lib/contexts/DashboardContext'
import PostFragment from '@/components/dashboard/PostFragment'
import { InsetWidthProvider } from '@/lib/contexts/ContainerWidthContext'
import EditorActions, {
  EditorActionProps,
} from '@/components/editor/EditorActions'
import ImageList from '@/components/editor/EditorImages'
import EditorInput from '@/components/editor/EditorInput'
import { useMediaUploadMutation } from '@/lib/api/media'
import { formatMediaUrl } from '@/lib/formatters'
import {
  clearSelectionRangeFormat,
  EDITOR_TRIGGERS_CONFIG,
  getTextFromMentionState,
} from '@/lib/api/content'
import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import {
  EditorFormState,
  EditorImage,
  getMediaSourceUri,
  slugify,
  swapPluraldawnIndicator,
  useEditorData,
} from '@/lib/editor'
import Loading from '@/components/Loading'
import { Exclusivity, PostUser } from '@/lib/api/posts.types'
import { useCSSString } from '@/lib/cssVariables'
import { Colors } from '@/constants/Colors'
import AskCard from '@/components/posts/Ask'
import PrivacySelect from '@/components/PrivacySelect'
import { useAuth } from '@/lib/contexts/AuthContext'
import { clampPrivacy, PRIVACY_ORDER, PrivacyLevel } from '@/lib/api/privacy'
import { Link } from 'expo-router'
import { clsx } from 'clsx'
import EditorCornerMenu from '@/components/editor/EditorCornerMenu'
import PostingAsSelector from '@/components/editor/PostingAsSelector'
import { usePluraldawnSystem } from '@/lib/api/pluraldawn'
import BottomSheet from '@/components/BottomSheet'
import InteractionControlPicker from '@/components/InteractionControlPicker'
import { replyNeedsApproval } from '@/lib/interactionControl'
import RadioGroup from '@/components/RadioGroup'

export default function EditorView() {
  const {
    ask,
    reply,
    context,
    formState,
    params,
    disableForceAltText,
    isLoading,
    mentionedUsers,
    replyLabel,
    privacySelectDisabled,
    contentWarningDisabled,
    interactionControlDisabled,
    pendingPublish,
    maxPrivacy,
    invertMaxPrivacy,
    sharedMedias,
  } = useEditorData()

  const gray300 = useCSSString('--color-gray-300')
  const gray800 = useCSSString('--color-gray-800')
  const yellow500 = useCSSString('--color-yellow-500')

  const sx = useSafeAreaPadding()
  const [selection, setSelection] = useState({ start: 0, end: 0 })
  const [_mentions, setMentions] = useState<PostUser[] | null>(null)
  const [_form, setForm] = useState<EditorFormState | null>(null)
  const [cornerMenuOpen, setCornerMenuOpen] = useState(false)
  const [interactionPickerOpen, setInteractionPickerOpen] = useState(false)

  const mentions = _mentions ? _mentions : mentionedUsers
  const form = _form || formState

  const { data: pluraldawnSystem } = usePluraldawnSystem(form.postingAs)
  const swapTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  function update<T extends keyof EditorFormState>(
    key: T,
    value: (typeof form)[T] | ((prev: (typeof form)[T]) => (typeof form)[T]),
  ) {
    // disable updates if initial editor data is still loading
    if (!isLoading) {
      const newValue = typeof value === 'function' ? value(form[key]) : value
      setForm((_prev) => {
        const prev = _prev || formState
        return { ...prev, [key]: newValue }
      })
      if (key === 'content') {
        clearTimeout(swapTimer.current)
        swapTimer.current = setTimeout(
          () => swapIndicator(newValue as string),
          300,
        )
      }
    }
  }

  // runs once typing pauses, on the content written last
  function swapIndicator(value: string) {
    if (!pluraldawnSystem) {
      return
    }
    const swap = swapPluraldawnIndicator(value, pluraldawnSystem)
    setForm((_prev) => {
      const prev = _prev || formState
      if (
        prev.content !== value ||
        (prev.content === swap.value && prev.postingAsMember === swap.memberId)
      ) {
        return prev
      }
      return { ...prev, content: swap.value, postingAsMember: swap.memberId }
    })
  }

  function deleteMention(id: string) {
    setMentions(mentions.filter((u) => u.id !== id))
  }

  const uploadMutation = useMediaUploadMutation()
  const createMutation = useCreatePostMutation()

  function uploadImages(images: EditorImage[], postingAccountId: string) {
    const sourceUris = images.map(getMediaSourceUri)
    uploadMutation.mutate(
      {
        postingAccountId,
        medias: images.map((m, i) => ({
          uri: sourceUris[i],
          type: m.mimeType!,
          name: m.fileName!,
        })),
      },
      {
        onSuccess: (data) => {
          setForm((_prev) => {
            const prev = _prev || formState
            const medias = prev.medias.map((m) => {
              const index = sourceUris.indexOf(getMediaSourceUri(m))
              if (index === -1) {
                return m
              }
              return {
                ...m,
                localUri: sourceUris[index],
                uri: formatMediaUrl(data[index].url || ''),
                id: data[index].id,
              }
            })
            return { ...prev, medias }
          })
        },
        onError: () => {
          setForm((_prev) => {
            const prev = _prev || formState
            const medias = prev.medias.filter(
              (m) => !sourceUris.includes(getMediaSourceUri(m)),
            )
            return { ...prev, medias }
          })
        },
      },
    )
  }

  function updatePostingAs(userId: string) {
    update('postingAs', userId)
    const mediaIds = form.medias.filter((m) => m.id)
    if (mediaIds.length > 0) {
      uploadImages(mediaIds, userId)
    }
  }

  // a post keeps its author when edited,
  // and an in-flight upload would finish as the previous account
  const postingAsSelectorDisabled =
    params.type === 'edit' || uploadMutation.isPending

  function computeCanPublish() {
    if (createMutation.isPending || uploadMutation.isPending) {
      return false
    }
    const invalidMedias = form.medias.some((m) => {
      return disableForceAltText ? false : !m.description
    })
    if (invalidMedias) {
      return false
    }
    return (
      form.content.length > 0 ||
      form.tags.length > 0 ||
      form.medias.length > 0 ||
      form.contentWarning.length > 0
    )
  }
  const canPublish = computeCanPublish()

  const mentionApi = useMentions({
    value: form.content,
    onChange: (value) => update('content', value),
    triggersConfig: EDITOR_TRIGGERS_CONFIG,
    onSelectionChange: setSelection,
  })

  function computeExclusivityDisabled() {
    let disabled = form.privacy !== PrivacyLevel.PUBLIC
    // editing exclusivity would have no effect if the post was already federated
    if (reply) {
      const replyIsDraft = reply?.posts[0].privacy === PrivacyLevel.DRAFT
      // only allow editing exclusivity if editing a draft
      disabled = disabled || !replyIsDraft
    }
    return disabled
  }
  const exclusivityToggleDisabled = computeExclusivityDisabled()

  function onPublish(extra?: Partial<CreatePostPayload>) {
    if (!canPublish) {
      return
    }

    Keyboard.dismiss()

    const text = getTextFromMentionState(mentionApi.mentionState)
    const editorMentionedUserIds = mentionApi.mentionState.parts
      .filter(
        (p) =>
          p.data?.id &&
          p.config &&
          isTriggerConfig(p.config) &&
          p.config.trigger === '@',
      )
      .map((p) => {
        try {
          const url = new URL(p.data!.id)
          return url.searchParams.get('id')
        } catch (err) {
          console.error(err)
          return ''
        }
      })
      .filter((s) => !!s) as string[]

    const mentionedUserIds = Array.from(
      new Set([...editorMentionedUserIds, ...mentions.map((u) => u.id)]),
    )

    const slug = slugify(form.articleSlug ?? form.articleTitle ?? '')
    createMutation.mutate({
      content: text,
      parentId: params.type === 'reply' ? params.replyId : undefined,
      askId: params.type === 'ask' ? params.askId : undefined,
      quotedPostId: params.type === 'quote' ? params.quoteId : undefined,
      editingPostId: params.type === 'edit' ? params.editId : undefined,
      contentWarning: form.contentWarningOpen ? form.contentWarning : undefined,
      joinedTags: form.tags,
      medias: form.medias.map((m) => ({
        id: m.id!,
        uri: m.uri,
        width: m.width,
        height: m.height,
        description: m.description || '',
        NSFW: m.NSFW || false,
      })),
      mentionedUserIds,
      postingAccountId: form.postingAs,
      canQuote: form.canQuote,
      canReply: form.canReply,
      exclusivity: form.exclusivity,
      title: form.articleMode ? form.articleTitle : undefined,
      slug: form.articleMode ? slug : undefined,
      ...extra,
      privacy: clampPrivacy(
        extra?.privacy ?? form.privacy,
        maxPrivacy,
        invertMaxPrivacy,
      ),
    })
  }

  const actions = {
    insertCharacter: (character: string) => {
      const text = mentionApi.mentionState.plainText
      const textBeforeCursor = text.substring(0, selection.start)
      const textAfterCursor = text.substring(selection.end)
      const newText = `${textBeforeCursor}${character}${textAfterCursor}`
      update(
        'content',
        generateValueFromMentionStateAndChangedText(
          mentionApi.mentionState,
          newText,
        ),
      )
    },
    wrapSelection: (start: string, end?: string) => {
      const text = mentionApi.mentionState.plainText
      const textBeforeCursor = text.substring(0, selection.start)
      const textInCursor = text.substring(selection.start, selection.end)
      if (!textInCursor) {
        return
      }
      const textAfterCursor = text.substring(selection.end)
      const newText = `${textBeforeCursor}${start}${textInCursor}${
        end || start
      }${textAfterCursor}`
      update(
        'content',
        generateValueFromMentionStateAndChangedText(
          clearSelectionRangeFormat(mentionApi.mentionState, selection),
          newText,
        ),
      )
    },
    addImages: (images: EditorImage[]) => {
      update('medias', (prev) => prev.concat(images))
      uploadImages(images, form.postingAs)
    },
    toggleCW: () => {
      update('contentWarningOpen', !form.contentWarningOpen)
    },
    setInteractionPickerOpen,
  } satisfies EditorActionProps['actions']

  const addedSharedMedias = useRef<EditorImage[] | null>(null)
  useEffect(() => {
    if (
      isLoading ||
      !sharedMedias ||
      addedSharedMedias.current === sharedMedias
    ) {
      return
    }
    addedSharedMedias.current = sharedMedias
    actions.addImages(sharedMedias)
  }, [isLoading, sharedMedias, actions])

  const { env } = useAuth()

  const enableDrafts = env?.ENABLE_DRAFTS
  const privacyOptions = enableDrafts
    ? PRIVACY_ORDER
    : PRIVACY_ORDER.filter((p) => p !== PrivacyLevel.DRAFT)

  return (
    <DashboardContextProvider data={context}>
      <KeyboardAvoidingView
        style={{
          flex: 1,
          marginTop: sx.paddingTop,
          marginBottom: sx.paddingBottom,
          backgroundColor: Colors.dark.background,
        }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View className="flex-row justify-between items-center px-2">
          <Link href="../" className="rounded-full p-1">
            <MaterialIcons name="close" color="white" size={20} />
          </Link>
          {enableDrafts ? (
            <Link asChild href="/drafts">
              <Pressable className="border-gray-600 border active:bg-white/30 px-2 py-1 rounded-xl flex-row items-center gap-2">
                <MaterialCommunityIcons
                  name="archive-edit-outline"
                  color={gray300}
                  size={20}
                />
                <Text className="text-white">Drafts</Text>
              </Pressable>
            </Link>
          ) : null}
          <View className="grow"></View>
          <Pressable
            disabled={!canPublish}
            onPress={() => onPublish()}
            className={clsx(
              'h-10 pl-4 pr-3 py-2 my-2 rounded-l-full flex-row items-center gap-2',
              {
                'bg-cyan-800': canPublish,
                'bg-gray-400/25 opacity-50': !canPublish,
              },
            )}
          >
            {createMutation.isPending ? (
              <ActivityIndicator size="small" color="white" />
            ) : form.articleMode ? (
              <Ionicons name="newspaper-outline" color="white" size={20} />
            ) : (
              <MaterialCommunityIcons
                name={
                  form.privacy === PrivacyLevel.DRAFT
                    ? 'content-save-edit'
                    : 'send'
                }
                color="white"
                size={20}
              />
            )}
            <Text className="font-medium text-white">
              {form.privacy === PrivacyLevel.DRAFT ? 'Save' : 'Woot!'}
            </Text>
          </Pressable>
          <Pressable
            disabled={!canPublish}
            onPress={() => setCornerMenuOpen(true)}
            className={clsx(
              'h-10 border-l border-gray-400 p-2 px-1.5 my-2 rounded-r-full',
              {
                'bg-cyan-800': canPublish,
                'bg-gray-400/25 opacity-50': !canPublish,
              },
            )}
          >
            <MaterialCommunityIcons
              name="chevron-down"
              color="white"
              size={24}
            />
          </Pressable>
          <EditorCornerMenu
            open={cornerMenuOpen}
            setOpen={setCornerMenuOpen}
            privacy={form.privacy}
            onPublish={onPublish}
            articleMode={!!form.articleMode}
            setArticleMode={(flag) => update('articleMode', flag)}
            pendingPublish={pendingPublish}
            maxPrivacy={maxPrivacy}
            invertMaxPrivacy={invertMaxPrivacy}
          />
        </View>
        <ScrollView
          id="editor-scroll"
          style={{ flexGrow: 0, paddingBottom: 4 }}
          keyboardShouldPersistTaps="handled"
        >
          {isLoading ? (
            <View className="absolute inset-0 flex-1 justify-center items-center">
              <Loading />
            </View>
          ) : null}
          {mentions.length > 0 && (
            <ScrollView
              horizontal
              contentContainerClassName="gap-3"
              className="shrink-0 grow-0 m-2"
            >
              {mentions.map((u) => (
                <View
                  key={u.id}
                  className="rounded-lg border border-gray-700 pl-2 flex-row items-center gap-2"
                >
                  <Text className="text-sm text-cyan-500">{u.url}</Text>
                  <Pressable
                    className="rounded-md bg-white/5 p-1"
                    accessibilityLabel={`Remove mention of ${u.url}`}
                    onPress={() => deleteMention(u.id)}
                  >
                    <MaterialIcons name="close" size={20} color={gray300} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}
          <EditorInput
            {...mentionApi}
            formState={form}
            updateFormState={update}
            selection={selection}
            mentionState={mentionApi.mentionState}
            disabled={isLoading}
            contentWarningDisabled={contentWarningDisabled}
            onSelectionChange={setSelection}
          />
          <ImageList
            images={form.medias}
            setImages={(images) => update('medias', images)}
            disableForceAltText={disableForceAltText}
            postingAccountId={form.postingAs}
          />
          <View className="mx-2 mt-3 rounded-lg bg-indigo-950">
            <View className="flex-row items-center px-3 py-2 gap-2">
              <PostingAsSelector
                selectedUserId={form.postingAs}
                selectedMemberId={form.postingAsMember}
                setSelectedUserId={updatePostingAs}
                disabled={postingAsSelectorDisabled}
              />
              <Text numberOfLines={1} className="text-white text-sm">
                is {replyLabel}
              </Text>
              <View className="grow" />
              <Text numberOfLines={1} className="text-white text-sm">
                in
              </Text>
              <View className="shrink">
                <PrivacySelect
                  title={
                    <>
                      <View className="px-4 py-2">
                        <Text className="text-lg font-medium">
                          Select posting mode
                        </Text>
                        <Text className="text-gray-500 font-medium">
                          Who can read this post?
                        </Text>
                      </View>
                      <View className="my-1.5 px-2">
                        <RadioGroup<Exclusivity>
                          value={form.exclusivity ?? Exclusivity.None}
                          onValueChange={(val) => update('exclusivity', val)}
                          color={gray800}
                          disabled={exclusivityToggleDisabled}
                          options={[
                            {
                              value: Exclusivity.None,
                              label: 'Both',
                            },
                            {
                              value: Exclusivity.Fediverse,
                              label: 'Fedi only',
                            },
                            {
                              value: Exclusivity.Bluesky,
                              label: 'Bsky only',
                            },
                          ]}
                        />
                      </View>
                    </>
                  }
                  smallLabels
                  options={privacyOptions}
                  privacy={form.privacy}
                  setPrivacy={(p: PrivacyLevel) => {
                    update('privacy', p)
                    if (p !== PrivacyLevel.PUBLIC) {
                      update('exclusivity', Exclusivity.Fediverse)
                    }
                  }}
                  maxPrivacy={maxPrivacy}
                  disabled={privacySelectDisabled}
                  invertMaxPrivacy={invertMaxPrivacy}
                  bottom={
                    <Pressable
                      className="px-4 py-2 active:opacity-50"
                      onPress={() => setInteractionPickerOpen(true)}
                    >
                      <Text>
                        Who can interact with this post?{' '}
                        <Text className="text-sky-600">See here</Text>
                      </Text>
                    </Pressable>
                  }
                />
              </View>
            </View>
          </View>
          {params.type === 'reply' &&
          reply &&
          replyNeedsApproval(reply, form.postingAs) ? (
            <View className="mx-2 mt-2 flex-row items-start gap-2 rounded-lg bg-indigo-950 px-3 py-2">
              <Ionicons
                name="warning"
                color={yellow500}
                size={20}
                className="mt-1"
              />
              <Text className="shrink text-white text-sm">
                Your reply might not federate until it has been approved by the
                owner of the woot or thread.
              </Text>
            </View>
          ) : null}
          {reply ? (
            <InsetWidthProvider inset={8} className="mt-2">
              <PostFragment
                post={reply.posts[0]}
                collapsible={false}
                clickable={false}
                hasCornerMenu={false}
                position="alone"
              />
            </InsetWidthProvider>
          ) : null}
          {ask ? (
            <AskCard className="mx-2 mt-2 bg-indigo-950 border-0" ask={ask} />
          ) : null}
        </ScrollView>
        <BottomSheet
          className="bg-indigo-950"
          open={interactionPickerOpen}
          setOpen={setInteractionPickerOpen}
        >
          <InteractionControlPicker
            title="Who can interact with this post?"
            canReply={form.canReply}
            canQuote={form.canQuote}
            onChange={({ canQuote, interactionControl }) => {
              update('canQuote', canQuote)
              update('canReply', interactionControl)
            }}
          />
        </BottomSheet>
        <EditorActions
          actions={actions}
          form={form}
          contentWarningDisabled={contentWarningDisabled}
          interactionControlDisabled={interactionControlDisabled}
        />
      </KeyboardAvoidingView>
    </DashboardContextProvider>
  )
}
