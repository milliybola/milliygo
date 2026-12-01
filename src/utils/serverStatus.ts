/**
 * Server (API) ishlayaptimi — global holat.
 * So'rovlar natijasiga qarab axios interceptor'lari yangilaydi; ServerDownBanner ko'rsatadi.
 */
let down = false
const listeners = new Set<() => void>()

const set = (value: boolean) => {
  if (down === value) return
  down = value
  listeners.forEach((l) => l())
}

export const markServerUp = () => set(false)
export const markServerDown = () => set(true)
export const isServerDown = () => down

export const subscribeServerStatus = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Xato "server ishlamayapti" turidanmi?
 * Cloudflare 52x sahifalarida CORS sarlavhasi bo'lmaydi — brauzer javobni ko'rsatmaydi,
 * axios'da bu javobsiz "Network Error" bo'lib keladi. Shuning uchun javobsiz xatolar ham sanaladi
 * (bekor qilingan so'rovlardan tashqari).
 */
export const isServerDownError = (error: any): boolean => {
  if (!error || error.code === 'ERR_CANCELED') return false
  const status = error.response?.status
  if (status) return status === 502 || status === 504 || (status >= 520 && status <= 530)
  return true
}
