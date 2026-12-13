import { createStore } from '@xstate/store'
import { useSelector } from '@xstate/store/react'

const imageRetriesStore = createStore({
  context: {} as Record<string, number>,
  on: {
    bump: (context, payload: { url: string }) => ({
      ...context,
      [payload.url]: (context[payload.url] || 0) + 1,
    }),
  },
})

// The retry count goes in the URL rather than in expo-image's `cacheKey`
// because the image does not get reloaded while it is in memory
export function useRetriedImageUrl(url: string) {
  const retries = useSelector(
    imageRetriesStore,
    (state) => state.context[url] || 0,
  )
  if (retries === 0) {
    return url
  }
  return `${url}${url.includes('?') ? '&' : '?'}retry=${retries}`
}

export function bumpImageRetries(url: string) {
  imageRetriesStore.send({ type: 'bump', url })
}
