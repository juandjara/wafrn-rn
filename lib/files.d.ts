export type UploadableFile = {
  uri: string
  name?: string
  type?: string
}

export type NamedUploadableFile = UploadableFile & { name: string }

/**
 * Convert an arbitrary URI (file://, content://, blob:) into a FormData-appendable Blob.
 * Always returns a fresh Blob/File and does not stream.
 */
export declare function getUploadableFile(file: UploadableFile): Promise<Blob>

/**
 * Like `getUploadableFile`, for uploads where the server reads meaning from the file name.
 * On native the picked file is a cache copy with a generated name, so it is copied again
 * under `name`.
 */
export declare function getNamedUploadableFile(
  file: NamedUploadableFile,
): Promise<Blob>

/**
 * Persist base64-encoded bytes to a URI suitable for later upload via `getUploadableFile`.
 * On native this writes to the app cache directory and returns a `file://` URI.
 * On web it returns a `blob:` URL backed by an in-memory Blob.
 */
export declare function writeBase64ToCache(
  filename: string,
  base64: string,
  mimeType: string,
): Promise<string>

/**
 * User-initiated "save this file to my device" action, for media generated in the app (e.g. a QR code).
 * The format must be one the device gallery accepts. SVG is not.
 * On native, persists to the cache then saves to the media library.
 * On web, triggers a browser download.
 */
export declare function saveBytesToDevice(
  filename: string,
  bytes: Uint8Array,
  mimeType: string,
): Promise<void>

/**
 * User-initiated "save this remote URL to my device" action.
 * On native, downloads to cache then saves to the media library.
 * On web, fetches as a blob and triggers a browser download.
 */
export declare function downloadToDevice(
  url: string,
  mime: string,
): Promise<void>

/**
 * Fetch a remote URL into a local URI suitable for `getUploadableFile`.
 * Used when content from a third-party (e.g. a Tenor GIF) needs to be attached to
 * a post: download once, then upload to our server.
 * On native, writes the response body to the app cache and returns a `file://` URI.
 * On web, returns a `blob:` URL.
 * Caller is responsible for letting it be garbage-collected after the upload completes.
 */
export declare function fetchToLocalUri(
  url: string,
  filename: string,
): Promise<string>
