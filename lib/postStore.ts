import { type Atom, createAtom, createStore } from '@xstate/store'
import { useAtom, useSelector } from '@xstate/store/react'
import { DerivedPostData } from './api/content'

type PostLayoutState = {
  cwOpen?: boolean
  collapsed?: boolean
}

type StoreState = {
  layout: Record<string, PostLayoutState | undefined>
}

// one atom per post, so a write does not copy the whole object
// and only notifies the components showing that post
const derivedStateAtoms = new Map<string, Atom<DerivedPostData | undefined>>()

function getDerivedStateAtom(postId: string) {
  let atom = derivedStateAtoms.get(postId)
  if (!atom) {
    atom = createAtom<DerivedPostData | undefined>(undefined)
    derivedStateAtoms.set(postId, atom)
  }
  return atom
}

export function useDerivedPostState(postId: string) {
  return useAtom(getDerivedStateAtom(postId))
}

export function setDerivedPostState(id: string, state: DerivedPostData) {
  getDerivedStateAtom(id).set(state)
}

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
