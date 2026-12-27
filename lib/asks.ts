import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PostAsk, PostUser } from './api/posts.types'
import { getJSON } from './http'
import { useAuth } from './contexts/AuthContext'
import { showToastError, showToastSuccess } from './toasts'
import { getEnvironmentStatic } from './api/auth'
import { EmojiBase, UserEmojiRelation } from './api/emojis'

export type UserAsksData = {
  users: PostUser[]
  asks: PostAsk[]
  emojis?: EmojiBase[]
  userEmojiRelation?: UserEmojiRelation[]
}

export type Ask = PostAsk & {
  user?: PostUser
  userEmojis?: EmojiBase[]
}

function getAskerEmojis(userId: string, data: UserAsksData) {
  if (!data.emojis || !data.userEmojiRelation) {
    return undefined
  }
  const ids = data.userEmojiRelation
    .filter((e) => e.userId === userId)
    .map((e) => e.emojiId)
  return data.emojis.filter((e) => ids.includes(e.id))
}

export async function getAsks(
  token: string,
  signal: AbortSignal,
  answered: boolean,
) {
  const env = getEnvironmentStatic()
  const json = await getJSON(
    `${env?.API_URL}/user/myAsks?answered=${answered ? 'true' : 'false'}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )
  const data = json as UserAsksData
  return data.asks.map((ask) => {
    const user = data.users.find((user) => user.id === ask.userAsker)
    return {
      ...ask,
      user,
      userEmojis: getAskerEmojis(ask.userAsker, data),
    } satisfies Ask
  })
}

export function asksQueryKey(answered: boolean) {
  return ['asks', answered] as const
}

export function useAsks({
  answered,
  enabled = true,
}: {
  answered: boolean
  enabled?: boolean
}) {
  const { token } = useAuth()
  return useQuery({
    queryKey: asksQueryKey(answered),
    queryFn: ({ signal }) => getAsks(token!, signal, answered),
    enabled: !!token && enabled,
  })
}

async function deleteAsk(token: string, askId: number) {
  const env = getEnvironmentStatic()
  await getJSON(`${env?.API_URL}/user/ignoreAsk`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: askId }),
  })
}

export function useDeleteAskMutation() {
  const { token } = useAuth()
  const qc = useQueryClient()

  return useMutation({
    mutationKey: ['deleteAsk'],
    mutationFn: (askId: number) => deleteAsk(token!, askId),
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to delete ask`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Ask deleted`)
    },
    onSettled: async () => {
      await qc.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'asks' ||
          query.queryKey[0] === 'notificationsBadge',
      })
    },
  })
}

type AskPayload = {
  question: string
  userAskedUrl: string
  anonymous: boolean
}

async function ask(token: string, payload: Omit<AskPayload, 'anonymous'>) {
  const env = getEnvironmentStatic()
  const url = `${env?.API_URL}/user/${payload.userAskedUrl}/ask`
  await getJSON(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    },
    body: JSON.stringify({ question: payload.question }),
  })
}

export function useAskMutation() {
  const { token } = useAuth()
  const qc = useQueryClient()

  return useMutation({
    mutationKey: ['ask'],
    mutationFn: ({ anonymous, question, userAskedUrl }: AskPayload) => {
      return ask(anonymous ? '' : token!, { question, userAskedUrl })
    },
    onError: (err, variables, context) => {
      console.error(err)
      showToastError(`Failed to ask`)
    },
    onSuccess: (data, variables) => {
      showToastSuccess(`Question asked`)
    },
    onSettled: async () => {
      await qc.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'asks' ||
          query.queryKey[0] === 'notificationsBadge',
      })
    },
  })
}
