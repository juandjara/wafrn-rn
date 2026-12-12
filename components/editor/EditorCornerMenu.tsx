import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from '@expo/vector-icons'
import { Pressable, Text, View } from 'react-native'
import { useState } from 'react'
import { clsx } from 'clsx'
import { useCSSString } from '@/lib/cssVariables'
import BottomSheet from '../BottomSheet'
import { CreatePostPayload } from '@/lib/api/posts'
import {
  clampPrivacy,
  PRIVACY_ICONS,
  PRIVACY_LABELS,
  PrivacyLevel,
} from '@/lib/api/privacy'
import SchedulePostModal from './SchedulePostModal'

export default function EditorCornerMenu({
  open,
  setOpen,
  privacy,
  onPublish,
  articleMode,
  setArticleMode,
  pendingPublish,
  maxPrivacy,
  invertMaxPrivacy,
}: {
  open: boolean
  setOpen: (flag: boolean) => void
  privacy: PrivacyLevel
  maxPrivacy?: PrivacyLevel
  invertMaxPrivacy: boolean
  onPublish: (extra?: Partial<CreatePostPayload>) => void
  articleMode: boolean
  setArticleMode: (flag: boolean) => void
  pendingPublish: 'queued' | 'scheduled' | null
}) {
  const gray600 = useCSSString('--color-gray-600')
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const isDraft = privacy === PrivacyLevel.DRAFT
  const draftToggleTarget = clampPrivacy(
    isDraft ? PrivacyLevel.PUBLIC : PrivacyLevel.DRAFT,
    maxPrivacy,
    invertMaxPrivacy,
  )
  // edits can't make a published post more private, so it can't go back to draft
  const canSaveAsDraft = isDraft || draftToggleTarget === PrivacyLevel.DRAFT
  const isQueued = pendingPublish === 'queued'
  const isScheduled = pendingPublish === 'scheduled'

  // the server publishes a pending post when an edit clears both fields
  const publishNow = () =>
    onPublish({ queuedPostPublishing: false, publishAt: null })

  const options = [
    {
      name: isDraft
        ? draftToggleTarget === PrivacyLevel.PUBLIC
          ? 'Make draft public'
          : `Publish draft as ${PRIVACY_LABELS[draftToggleTarget]}`
        : 'Save as draft',
      description: isDraft
        ? `Change privacy to ${PRIVACY_LABELS[draftToggleTarget]} and publish the woot`
        : canSaveAsDraft
          ? 'Change privacy to Draft and save the woot'
          : "Published woots can't go back to draft",
      icon: (
        <MaterialCommunityIcons
          name={
            isDraft ? PRIVACY_ICONS[draftToggleTarget] : 'archive-edit-outline'
          }
          color={gray600}
          size={24}
        />
      ),
      disabled: !canSaveAsDraft,
      action: () => onPublish({ privacy: draftToggleTarget }),
    },
    {
      name: articleMode ? 'Convert back to woot' : 'Convert to article',
      description: articleMode
        ? 'Turn this article back into a simple woot'
        : 'Turn this woot into an article with its separate title and its proper URL',
      icon: (
        <Ionicons
          name={articleMode ? 'send' : 'newspaper-outline'}
          color={gray600}
          size={24}
        />
      ),
      action: () => setArticleMode(!articleMode),
    },
    {
      name: isQueued ? 'Publish now' : 'Add to queue',
      description: isQueued
        ? 'Take the woot out of the queue and publish it now'
        : 'Add the woot to a slow queue and the server will publish it when it has some alone time (min. 1 hour)',
      icon: (
        <MaterialCommunityIcons
          name={isQueued ? 'send' : 'layers-outline'}
          color={gray600}
          size={24}
        />
      ),
      action: () => {
        if (isQueued) {
          publishNow()
        } else {
          onPublish({ queuedPostPublishing: true })
        }
      },
    },
    {
      name: isScheduled ? 'Publish now' : 'Schedule post',
      description: isScheduled
        ? 'Cancel the schedule and publish the woot now'
        : 'Schedule your woot to be published at a certain date and time. This is checked in the server every 15 minutes so there might be some small delay in minutes',
      icon: (
        <MaterialIcons
          name={isScheduled ? 'send' : 'schedule'}
          color={gray600}
          size={24}
        />
      ),
      action: () => {
        if (isScheduled) {
          publishNow()
        } else {
          setScheduleModalOpen(true)
        }
      },
    },
  ]

  return (
    <>
      {scheduleModalOpen && (
        <SchedulePostModal
          onPublish={onPublish}
          open={scheduleModalOpen}
          setOpen={setScheduleModalOpen}
        />
      )}
      {open && (
        <BottomSheet open setOpen={setOpen}>
          <View>
            {options.map((opt, i) => (
              <Pressable
                key={i}
                disabled={opt.disabled}
                className={clsx(
                  'bg-white active:bg-gray-200 p-4 flex-row gap-4',
                  { 'opacity-50': opt.disabled },
                )}
                onPress={() => {
                  setOpen(false)
                  opt.action()
                }}
              >
                {opt.icon}
                <View className="grow shrink mr-2">
                  <Text className="font-bold mb-1">{opt.name}</Text>
                  <Text>{opt.description}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </BottomSheet>
      )}
    </>
  )
}
