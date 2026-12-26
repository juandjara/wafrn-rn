import { toast, ToastOptions } from '@backpackapp-io/react-native-toast'
import { getCSSString } from '@/lib/cssVariables'

export function showToastSuccess(message: string) {
  toast.success(message, {
    styles: {
      text: {
        color: getCSSString('--color-green-900'),
      },
      view: {
        backgroundColor: getCSSString('--color-green-100'),
        borderRadius: 8,
      },
    },
  })
}

export function showToastError(message: string, options?: ToastOptions) {
  toast.error(message, {
    styles: {
      text: {
        color: getCSSString('--color-red-900'),
      },
      view: {
        backgroundColor: getCSSString('--color-red-100'),
        borderRadius: 8,
      },
    },
    ...options,
  })
}

export function showToastDarkSouls(message: string) {
  toast(message.toUpperCase(), {
    duration: 3000,
    styles: {
      text: {
        color: getCSSString('--color-red-500'),
        fontSize: 24,
      },
      view: {
        backgroundColor: getCSSString('--color-black'),
        borderRadius: 8,
      },
    },
  })
}

export function showToastInfo(message: string, options?: ToastOptions) {
  toast(message, {
    styles: {
      text: {
        color: getCSSString('--color-blue-900'),
      },
      view: {
        backgroundColor: getCSSString('--color-white'),
        borderRadius: 8,
      },
    },
    ...options,
  })
}
