import '../styles/global.css'
import { QueryClientProvider } from '@tanstack/react-query'
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
} from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider } from '@/lib/contexts/AuthContext'
import { ErrorBoundaryProps, Slot } from 'expo-router'
import { MenuProvider } from 'react-native-popup-menu'
import * as Clipboard from 'expo-clipboard'
import {
  configureReanimatedLogger,
  ReanimatedLogLevel,
} from 'react-native-reanimated'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import useSafeAreaPadding from '@/lib/useSafeAreaPadding'
import { Toasts } from '@backpackapp-io/react-native-toast'
import { Colors } from '@/constants/Colors'
import { queryClient } from '@/lib/queryClient'
import HtmlEngineProvider from '@/components/posts/HtmlEngineProvider'
import { showToastSuccess } from '@/lib/toasts'
import { DarkTheme, ThemeProvider } from 'expo-router/react-navigation'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { ShareIntentProvider } from 'expo-share-intent'
import NetInfoRibbon from '@/components/NetInfoRibbon'
import { DeviceTextMetricsProbe } from '@/lib/textMetrics'
import {
  AntDesign,
  Feather,
  FontAwesome6,
  Foundation,
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
  Octicons,
} from '@expo/vector-icons'
import * as Font from 'expo-font'

// Default reanimated logger configuration
configureReanimatedLogger({
  level: ReanimatedLogLevel.warn,
  strict: false,
})

// Fonts and @font-face rules most be loaded at app startup on Web
// because the web fallback fonts block the fontfaceobserver readiness detection
// and it times out never being set to ready.
// This makes all icon fonts loaded for the first time an icon is rendered
const webIconFonts = {
  ...AntDesign.font,
  ...Feather.font,
  ...FontAwesome6.font,
  ...Foundation.font,
  ...Ionicons.font,
  ...MaterialCommunityIcons.font,
  ...MaterialIcons.font,
  ...Octicons.font,
}
const isWebServer = Platform.OS === 'web' && typeof window === 'undefined'

function loadWebIconFonts() {
  Font.loadAsync(webIconFonts).catch(() => {
    // fontfaceobserver may reject because of detection resistance or duplicated font rules
    // but fonts might still be loaded
    console.error('Initial font loading for web failed')
  })
}

if (Platform.OS === 'web' && !isWebServer) {
  loadWebIconFonts()
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  backdrop: {
    opacity: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
})

export default function RootLayout() {
  // on the server fonts can only be registered while rendering a request
  if (isWebServer) {
    loadWebIconFonts()
  }

  return (
    <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <ShareIntentProvider
          options={{
            debug: __DEV__,
            resetOnBackground: false,
          }}
        >
          <AuthProvider>
            <ThemeProvider value={DarkTheme}>
              <GestureHandlerRootView style={styles.root}>
                <NetInfoRibbon />
                <DeviceTextMetricsProbe />
                <MenuProvider backHandler customStyles={styles}>
                  <HtmlEngineProvider>
                    <Slot />
                  </HtmlEngineProvider>
                </MenuProvider>
                {/* Toasts are put last so it paints on top of everything on web. */}
                {/* `preventScreenReaderFromHiding` is needed because RN always reports the screen reader is enabled on Web */}
                <Toasts preventScreenReaderFromHiding={Platform.OS === 'web'} />
              </GestureHandlerRootView>
            </ThemeProvider>
          </AuthProvider>
        </ShareIntentProvider>
      </QueryClientProvider>
    </KeyboardProvider>
  )
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const sx = useSafeAreaPadding()

  return (
    <SafeAreaProvider>
      <View
        className="flex-1 bg-red-800 p-4"
        style={{ marginTop: sx.paddingTop, marginBottom: sx.paddingBottom }}
      >
        <ScrollView className="flex-1">
          <Text className="text-white text-xl font-medium mb-4">
            Something went wrong, sorry :c
          </Text>
          <Text
            className="text-white"
            style={{
              fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
            }}
          >
            {error.message}
          </Text>
          <View className="mt-4">
            <Pressable
              onPress={async () => {
                if (error.stack) {
                  await Clipboard.setStringAsync(error.stack)
                  showToastSuccess('Copied!')
                }
              }}
              className="bg-white mb-2 p-2 rounded"
            >
              <Text className="text-gray-700 text-center font-medium text-lg">
                Copy error details to clipboard
              </Text>
            </Pressable>
            <Pressable onPress={retry} className="bg-red-200 p-2 rounded">
              <Text className="text-red-800 text-center font-medium text-lg">
                Retry
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </SafeAreaProvider>
  )
}
