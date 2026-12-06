export interface PixelSize {
  width: number
  height: number
}

const PROBE_TIMEOUT = 8000

/**
 * 用隐藏的 video 元素读取视频画面尺寸（主进程无法解封装视频）。
 * 读取失败或超时返回 null，由调用方决定是否保留该项。
 */
export function probeVideoSize(url: string): Promise<PixelSize | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    let done = false
    let timer = 0

    const finish = (size: PixelSize | null): void => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      video.removeEventListener('loadedmetadata', onMeta)
      video.removeEventListener('error', onError)
      video.removeAttribute('src')
      video.load()
      resolve(size)
    }
    const onMeta = (): void => {
      const width = video.videoWidth
      const height = video.videoHeight
      finish(width > 0 && height > 0 ? { width, height } : null)
    }
    const onError = (): void => finish(null)

    timer = window.setTimeout(() => finish(null), PROBE_TIMEOUT)
    video.preload = 'metadata'
    video.muted = true
    video.addEventListener('loadedmetadata', onMeta)
    video.addEventListener('error', onError)
    video.src = url
  })
}
