import { PostMedia } from './posts.types'
import { useMutation, useQuery } from '@tanstack/react-query'
import { isValidURL } from './content'
import { Timestamps } from './types'
import { useAccounts } from './user'
import { getJSON } from '../http'
import { getEnvironmentStatic, getInstanceApiUrl } from './auth'
import { launchImageLibraryAsync } from 'expo-image-picker'
import { useToasts } from '../toasts'
import { getUploadableFile } from '@/lib/files'

const AUDIO_EXTENSIONS = [
  '.aac',
  '.m4a',
  '.mp3',
  '.oga',
  '.ogg',
  '.opus',
  '.wav',
  '.weba',
]
const VIDEO_EXTENSIONS = ['.mp4', '.webm']
const IMG_EXTENSIONS = [
  '.bmp',
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.png',
  '.svg',
  '.webp',
  '.avif',
  '.blob', // weird ¿misskey? thing
  '.jfif', // I dont know what this is but it's in the wild
]

export function isVideo(mime: string | undefined, url: string) {
  if (!isValidURL(url)) return false
  return (
    mime?.startsWith('video') ||
    VIDEO_EXTENSIONS.some((ext) => url.endsWith(ext))
  )
}
export function isAudio(mime: string | undefined, url: string) {
  if (!isValidURL(url)) return false
  return (
    mime?.startsWith('audio') ||
    AUDIO_EXTENSIONS.some((ext) => url.endsWith(ext))
  )
}
export function isNotAV(mime: string | undefined, url: string) {
  return !isVideo(mime, url) && !isAudio(mime, url) && !isImage(mime, url)
}
export function isSVG(url: string) {
  if (!isValidURL(url)) return false
  return url.endsWith('svg')
}
export function isImage(mime: string | undefined, url: string) {
  if (!isValidURL(url)) {
    return false
  }

  if (mime?.startsWith('image')) {
    return true
  }

  let fullUrl = new URL(url)
  const env = getEnvironmentStatic()
  const isCDN = fullUrl.host === env?.CACHE_HOST
  if (isCDN) {
    url = decodeURIComponent(fullUrl.searchParams.get('media') || '')
    if (!isValidURL(url)) return false
    fullUrl = new URL(url)
  }
  const hasExtension = fullUrl.pathname.includes('.')
  return (
    !hasExtension ||
    IMG_EXTENSIONS.some((ext) => fullUrl.pathname.endsWith(ext))
  )
}

export function getGIFAspectRatio(media: PostMedia) {
  const sp = new URL(media.url).searchParams
  const h = sp.get('hh') ? Number(sp.get('hh')) : media.width
  const w = sp.get('ww') ? Number(sp.get('ww')) : media.height
  return w && h ? w / h : 1
}

export function getAspectRatio(media: PostMedia) {
  return media.width && media.height ? media.height / media.width : 1
}

export type MediaUploadPayload = {
  uri: string
  type: string
  name: string
}

export async function uploadMedia(
  token: string,
  payload: MediaUploadPayload,
  instance?: string,
) {
  const url = `${await getInstanceApiUrl(instance)}/uploadMedia`
  const fd = new FormData()
  const file = await getUploadableFile(payload)
  fd.append('image', file)

  const json = await getJSON(url, {
    method: 'POST',
    body: fd,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  })

  const data = json as MediaUploadResponse[]

  return Array.isArray(data) ? data[0] : data
}

export type MediaUploadVariables = {
  postingAccountId: string
  medias: MediaUploadPayload[]
}

// the server only lets a post use media uploaded by its own author,
// so uploads must go out as the account that will publish the post
export function useMediaUploadMutation() {
  const { requireAccountData } = useAccounts()
  const { showToastSuccess, showToastError } = useToasts()

  return useMutation({
    mutationKey: ['mediaUpload'],
    mutationFn: ({ postingAccountId, medias }: MediaUploadVariables) => {
      const { token, instance } = requireAccountData(postingAccountId)
      return Promise.all(medias.map((m) => uploadMedia(token, m, instance)))
    },
    onSuccess: () => {
      showToastSuccess('Media uploaded')
    },
    onError: (err) => {
      console.error(err)
      showToastError('Failed to upload media')
    },
  })
}

export type MediaUploadResponse = Timestamps &
  Omit<PostMedia, 'posts' | 'description' | 'aspectRatio'> & {
    userId: string
    ipUpload: string
  }

export function extensionFromMimeType(mime: string) {
  return (
    mime
      .split('/')
      .pop()
      ?.replace('jpeg', 'jpg')
      .replace('svg+xml', 'svg')
      .replace('x-icon', 'ico') || ''
  )
}

// TODO: Add a switch to support uploading GIF files as avatars
// android will convert gif files to png if allow editing or compression is enabled
export async function pickEditableImage() {
  const result = await launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    allowsMultipleSelection: false,
    quality: 0.5,
  })
  if (result.canceled) {
    return null
  }
  const img = result.assets[0]
  return {
    uri: img.uri,
    name:
      img.fileName ?? img.uri.split('/').pop() ?? `picked-image-${Date.now()}`,
    type: img.mimeType!,
  }
}

export type LinkPreview = {
  images: string[]
  videos: string[]
  favicons: string[]
  siteName?: string
  title?: string
  description?: string
  url?: string
}

export async function getLinkPreview(signal: AbortSignal, link: string) {
  const env = getEnvironmentStatic()
  const data = await getJSON(
    `${env?.API_URL}/linkPreview/?url=${encodeURIComponent(link)}`,
    {
      signal,
    },
  )
  return data as LinkPreview
}

export function useLinkPreview(link: string | null) {
  return useQuery({
    queryKey: ['linkPreview', link],
    queryFn: ({ signal }) => getLinkPreview(signal, link!),
    enabled: !!link,
  })
}

type ReloadImagePayload = {
  src: string // must be a valid URL
}

async function reloadImage({ src }: ReloadImagePayload) {
  if (!isValidURL(src)) {
    throw new Error('src must be a valid URL')
  }
  // Force image re-download on the server
  // the native image cache does not go through fetch but through native image libraries
  // and it is bypassed by the retry param from `useRetriedImageUrl`
  await fetch(`${src}${src.includes('?') ? '&' : '?'}force=true`)
}

export function useReloadImageMutation() {
  return useMutation({
    mutationKey: ['reload-image'],
    mutationFn: reloadImage,
  })
}
