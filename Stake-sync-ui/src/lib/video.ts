/** Days a proof video is kept after it's reviewed (the API deletes it then). */
export const VIDEO_KEEP_DAYS = 14

/** Length of a local video file, read from its metadata in the browser. */
export function clipSeconds(url: string) {
  return new Promise<number>((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => resolve(v.duration)
    v.onerror = () => reject(new Error('unreadable'))
    v.src = url
  })
}

/** A recording format this browser can produce that the API accepts, or null if it can't record. */
export function recordingType() {
  if (typeof MediaRecorder === 'undefined') return null
  return ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? null
}
