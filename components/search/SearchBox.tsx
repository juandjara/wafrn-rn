import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, TextInput, TouchableOpacity, View } from 'react-native'
import { useCSSString } from '@/lib/cssVariables'
import { useFocusRing } from '@/lib/styles'
import { clsx } from 'clsx'

export default function SearchBox({
  query,
  onSearch,
  onBack = () => router.back(),
  className,
}: {
  query: string
  onSearch: (query: string) => void
  onBack?: () => void
  className?: string
}) {
  const sx = useSafeAreaPadding()
  const [searchTerm, setSearchTerm] = useState(query)
  const { ringClassName, inputProps } = useFocusRing()
  const gray300 = useCSSString('--color-gray-300')

  return (
    <View
      style={{ marginTop: sx.paddingTop }}
      className={clsx(
        className,
        'flex-row items-center border-b border-gray-600 h-16',
        ringClassName,
      )}
    >
      <Pressable
        className="ml-3 mr-2 p-2 bg-black/30 rounded-full"
        accessibilityLabel="Go back"
        onPress={onBack}
      >
        <MaterialCommunityIcons name="arrow-left" size={20} color="white" />
      </Pressable>
      <TextInput
        {...inputProps}
        placeholderTextColorClassName="accent-gray-500"
        placeholder="Search text or enter URL"
        className="text-white shrink grow"
        numberOfLines={1}
        value={searchTerm}
        onChangeText={setSearchTerm}
        inputMode="search"
        onSubmitEditing={(e) => onSearch(e.nativeEvent.text)}
      />
      <TouchableOpacity
        className="shrink-0 grow-0 p-2 mr-2 rounded-full"
        accessibilityLabel="Clear search"
        onPress={() => {
          if (query) {
            onSearch('')
          } else {
            setSearchTerm('')
          }
        }}
      >
        <MaterialCommunityIcons
          color={gray300}
          name={searchTerm ? 'close' : 'magnify'}
          size={24}
        />
      </TouchableOpacity>
    </View>
  )
}
