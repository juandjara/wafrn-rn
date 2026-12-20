import { type Atom, createAtom, createStore } from '@xstate/store'
import { useAtom, useSelector } from '@xstate/store/react'
import { DerivedPostData } from './api/content'
import { Post } from './api/posts.types'

type PostLayoutState = {
  cwOpen?: boolean
  collapsed?: boolean
}

type StoreState = {
  layout: Record<string, PostLayoutState | undefined>
}

// One atom per post, so a write does not copy the whole object
// and only notifies the components showing that post.
// Using a WeakMap keyed by the post object so the state is released together with the query data that holds it
// when the post is garbage collected
const derivedStateAtoms = new WeakMap<Post, Atom<DerivedPostData | undefined>>()

function getDerivedStateAtom(post: Post) {
  let atom = derivedStateAtoms.get(post)
  if (!atom) {
    atom = createAtom<DerivedPostData | undefined>(undefined)
    derivedStateAtoms.set(post, atom)
  }
  return atom
}

export function useDerivedPostState(post: Post) {
  return useAtom(getDerivedStateAtom(post))
}

export function setDerivedPostState(post: Post, state: DerivedPostData) {
  getDerivedStateAtom(post).set(state)
}

/**
 * Options spread into every query whose data is rendered with one or many `PostFragment` components.
 * Turning off structural sharing avoids giving the UI old or copied post references after a refetch
 * which would read wrong values from the WeakMap, either no values or values from a previous outdated fetch.
 */
export const POST_QUERY_OPTIONS = { structuralSharing: false } as const

const postStore = createStore({
  context: {
    layout: {},
  } as StoreState,
  on: {
    toggleCollapsed: (context, payload: { id: string; flag: boolean }) => {
      const layout = context.layout[payload.id] || ({} as PostLayoutState)
      const newLayout = {
        ...context.layout,
        [payload.id]: {
          ...layout,
          collapsed: payload.flag,
        },
      }
      return { layout: newLayout }
    },
    toggleCwOpen: (context, payload: { id: string; flag: boolean }) => {
      const layout = context.layout[payload.id] || ({} as PostLayoutState)
      const newLayout = {
        ...context.layout,
        [payload.id]: {
          ...layout,
          cwOpen: payload.flag,
        },
      }
      return { layout: newLayout }
    },
  },
})

export function usePostLayout(postId: string) {
  const state = useSelector(postStore, (state) => state.context.layout[postId])
  return state || {}
}

export function useLayoutData() {
  return useSelector(postStore, (state) => state.context.layout)
}

export function toggleCollapsed(postId: string, flag: boolean) {
  postStore.send({ type: 'toggleCollapsed', id: postId, flag })
}

export function toggleCwOpen(postId: string, flag: boolean) {
  postStore.send({ type: 'toggleCwOpen', id: postId, flag })
}
