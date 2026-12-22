import { MaterialCommunityIcons } from '@expo/vector-icons'
import { Text, View } from 'react-native'
import { clsx } from 'clsx'

export default function PinRibbon({ className }: { className?: string }) {
  return (
    <View
      className={clsx(
        'm-0.5 flex-row gap-1.5 items-center overflow-hidden',
        className,
      )}
    >
      <MaterialCommunityIcons
        name="pin"
        size={20}
        color="white"
        className="ml-1.5"
      />
      <Text className="text-xs text-gray-300">pinned</Text>
    </View>
  )
}
