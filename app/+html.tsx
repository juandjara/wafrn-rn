import {
  ScrollViewStyleReset,
  useServerDocumentContext,
} from 'expo-router/html'
import type { PropsWithChildren } from 'react'
import { Colors } from '@/constants/Colors'

/**
 * Wraps every web page. Runs only in Node during static/server rendering.
 */
export default function Root({ children }: PropsWithChildren) {
  // headNodes and bodyNodes carry the page metadata, styles and JS bundles
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } =
    useServerDocumentContext()

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              :root { color-scheme: dark; }
              body { background-color: ${Colors.dark.background}; }
            `,
          }}
        />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        <noscript>
          Please enable Javascript in order to use this webapp
        </noscript>
        {children}
        {bodyNodes}
      </body>
    </html>
  )
}
