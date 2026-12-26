import { toast } from '@backpackapp-io/react-native-toast'
import {
  envAtom,
  getInstanceEnvironment,
  instanceAtom,
  parseToken,
  tokenAtom,
} from './api/auth'
import parseIncomingPath from './parseIncomingPath'
import { queryClient } from './queryClient'
import { getStorageItemAsync, setStorageItemAsync } from './useLocalStorage'

export const ACCOUNT_SWITCHER_KEY = 'wafrn_account_switcher_data'

export type SavedAccount = {
  token: string
  instance: string
  cacheHost?: string
}

/**
 * Returns the data of the new account, or null if it is already the active one.
 * Throws without changing the session when the account can't be used.
 */
async function activateAccount(userId: string) {
  if (parseToken(tokenAtom.get())?.userId === userId) {
    return null
  }

  const saved = await getStorageItemAsync(ACCOUNT_SWITCHER_KEY)
  const accounts = saved ? (JSON.parse(saved) as SavedAccount[]) : []
  const account = accounts.find((a) => parseToken(a.token)?.userId === userId)
  const user = parseToken(account?.token ?? null)
  if (!account || !user) {
    throw new Error('the account is not saved or its session has expired')
  }

  const { token, instance } = account
  const env = await getInstanceEnvironment(instance)
  queryClient.setQueryData(['environment', instance], env)

  if (account.cacheHost !== env.CACHE_HOST) {
    await setStorageItemAsync(
      ACCOUNT_SWITCHER_KEY,
      JSON.stringify(
        accounts.map((a) =>
          a === account ? { ...a, cacheHost: env.CACHE_HOST } : a,
        ),
      ),
    )
  }

  envAtom.set(env)
  instanceAtom.set(instance)
  tokenAtom.set(token)

  // each queryFn captures the token on render, so refetching before that would send the old one
  await new Promise((resolve) => setTimeout(resolve))
  queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey[0] !== 'environment',
  })
  return user
}

/**
 * Switch to a saved account, showing a toast with the result.
 * Returns a boolean saying whether the account was switched or not
 */
export async function switchAccount(userId: string) {
  try {
    const user = await activateAccount(userId)
    if (user) {
      toast.success(`You are now waffing as ${user.url}`, {
        styles: {
          text: { color: '#0d542b' }, // green-900
          view: { backgroundColor: '#dcfce7', borderRadius: 8 }, // green-100
        },
      })
    }
    return true
  } catch (error) {
    console.error('[switchAccount]: error switching account', error)
    const reason = error instanceof Error ? error.message : 'unknown error'
    toast.error(`Could not switch account: ${reason}`, {
      styles: {
        text: { color: '#82181a' }, // red-900
        view: { backgroundColor: '#ffe2e2', borderRadius: 8 }, // red-100
      },
    })
    return false
  }
}

/**
 * Get the app route for a link coming from outside of the app.
 * Notification links have an `account` param with the id of the notified user,
 * And that is used to switch to that account before navigating to the route
 */
export function handleIncomingLink(
  link: string,
): string | Promise<string | null> {
  const [base, query] = link.split('?')
  const params = new URLSearchParams(query)
  const userId = params.get('account')
  if (!userId || !link.startsWith('wafrn:')) {
    // Non-wafrn links or links without an account param return synchronously,
    // because expo-router needs that to render the first screen without waiting.
    return parseIncomingPath(link) ?? link
  }

  params.delete('account')
  const rest = params.toString()
  const cleanLink = rest ? `${base}?${rest}` : base
  return switchAccount(userId).then((switched) => {
    if (switched) {
      return parseIncomingPath(cleanLink) ?? cleanLink
    }
    return null
  })
}
