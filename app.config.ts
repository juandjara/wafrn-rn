import type { ExpoConfig } from 'expo/config'
import pkg from './package.json'

const versionName = pkg.version
const [major, minor, patch] = versionName.split('.').map(Number)
const versionNumber = major * 1000000 + minor * 1000 + patch

// Expo CLI overrides NODE_ENV on its own, so the app variant needs its own variable.
// Anything that is not explicitly development is production, so a release can never get the dev identity.
const isDev = process.env.APP_VARIANT === 'development'
const appId = isDev ? 'dev.djara.wafrn_rn.dev' : 'dev.djara.wafrn_rn'
const name = isDev ? 'Wafrn Dev' : 'Wafrn'
const description =
  'A multi-instance client for wafrn, the tumblr-like fediverse network.'
const icon = isDev
  ? './assets/images/logo_w_dev.png'
  : './assets/images/logo_w.png'
const monochromeIcon = isDev
  ? './assets/images/logo_w_dev_monochrome.png'
  : './assets/images/logo_w_monochrome.png'

const plugins = [
  'expo-router',
  'expo-secure-store',
  'expo-font',
  [
    'expo-splash-screen',
    {
      image: './assets/images/wafrn-logo.png',
      resizeMode: 'contain',
      backgroundColor: '#151718',
      android: { imageWidth: 200 },
      ios: { enableFullScreenImage_legacy: true },
    },
  ],
  '@react-native-community/datetimepicker',
  [
    'expo-video',
    {
      supportsBackgroundPlayback: true,
      supportsPictureInPicture: false,
    },
  ],
  [
    'expo-share-intent',
    {
      iosActivationRules: {
        NSExtensionActivationSupportsText: true,
        NSExtensionActivationSupportsWebURLWithMaxCount: 1,
        NSExtensionActivationSupportsWebPageWithMaxCount: 1,
        NSExtensionActivationSupportsImageWithMaxCount: 1,
        NSExtensionActivationSupportsMovieWithMaxCount: 1,
        NSExtensionActivationSupportsFileWithMaxCount: 1,
      },
      disableAndroid: true,
    },
  ],
] as ExpoConfig['plugins']

if (isDev) {
  plugins!.push([
    'expo-dev-client',
    {
      launchMode: 'launcher',
    },
  ])
}

let instances: string[] = []
try {
  instances = require('./instances.json')
} catch {
  console.error('error loading file instances.json')
}

const ATPROTO_INTENT_LINKS = ['bsky.app', 'witchsky.app', 'deer.social']

// only open links for these paths
// this way we can avoid opening links the app does not have like /dashboard or /api/oidc
const WAFRN_LINK_PATHS = [
  '/post/',
  '/fediverse/',
  '/blog/',
  '/article/',
  '/dashboard/search/',
  '/activate/',
  '/resetPassword/',
]

function intentLink(
  host: string,
  autoVerify: boolean,
  pathPrefixes?: string[],
) {
  return {
    action: 'VIEW',
    autoVerify,
    data: pathPrefixes
      ? pathPrefixes.map((pathPrefix) => ({
          scheme: 'https',
          host,
          pathPrefix,
        }))
      : [{ scheme: 'https', host }],
    category: ['BROWSABLE', 'DEFAULT'],
  }
}

export default {
  expo: {
    name,
    description,
    slug: 'wafrn-rn',
    version: versionName,
    orientation: 'portrait',
    icon,
    scheme: 'wafrn',
    userInterfaceStyle: 'dark',
    platforms: ['ios', 'android', 'web'],
    ios: {
      supportsTablet: true,
      bundleIdentifier: isDev ? 'dev.djara.wafrn-rn.dev' : 'dev.djara.wafrn-rn',
      buildNumber: '2',
      associatedDomains: instances.map((l) => `applinks:${l}`),
      infoPlist: {
        UIBackgroundModes: ['audio', 'remote-notification'],
        ITSAppUsesNonExemptEncryption: false,
        NSPhotoLibraryAddUsageDescription:
          'WAFRN requires write-only access to your library in order to download images and videos from posts',
      },
    },
    android: {
      versionCode: versionNumber,
      adaptiveIcon: {
        foregroundImage: icon,
        monochromeImage: monochromeIcon,
        backgroundColor: '#151718',
      },
      permissions: [],
      package: appId,
      intentFilters: [
        ...instances.map((host) => intentLink(host, true, WAFRN_LINK_PATHS)),
        ...ATPROTO_INTENT_LINKS.map((host) => intentLink(host, false)),
      ],
    },
    plugins,
    experiments: {
      typedRoutes: false,
      reactCompiler: true,
    },
    extra: {
      router: {
        // only for the web build
        origin: process.env.EXPO_ROUTER_ORIGIN || false,
      },
      eas: {
        projectId: '8453855c-b400-4d59-bd72-0ebfa1a95eb2',
      },
    },
    runtimeVersion: pkg.version,
    web: {
      output: 'server',
      favicon: './assets/images/favicon.png',
      // `name` here is the PWA manifest name, separate from the native app name above.
      name,
      shortName: name,
      description,
      lang: 'en',
      themeColor: '#151718',
      backgroundColor: '#151718',
      display: 'standalone',
    },
  } satisfies ExpoConfig,
}
