import { useEffect, useState, useSyncExternalStore } from 'react'
import axios from 'axios'
import { useQueryClient } from '@tanstack/react-query'
import { API_BASE } from '@/constants/env'
import {
  isServerDown,
  isServerDownError,
  markServerDown,
  markServerUp,
  subscribeServerStatus,
} from '@/utils/serverStatus'

const PROBE_URL = `${API_BASE}/base-categories/?partner_type=restaurant`
const RETRY_MS = 15000

/** Server javob beradimi (har qanday HTTP javob, 5xx shlyuz xatolaridan tashqari — "ishlayapti") */
async function probe(): Promise<boolean> {
  try {
    await axios.get(PROBE_URL, { timeout: 10000 })
    return true
  } catch (e) {
    return !isServerDownError(e)
  }
}

/**
 * Server ishlamay qolganda (Cloudflare 522 va h.k.) yoki internet uzilganda
 * sahifa tepasida xabar ko'rsatadi; server qaytgach o'zi yo'qoladi va ma'lumotni qayta yuklaydi.
 */
const ServerDownBanner = () => {
  const queryClient = useQueryClient()
  const down = useSyncExternalStore(subscribeServerStatus, isServerDown, () => false)
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  // Sahifa ochilganda bir marta tekshiramiz: 522 da oddiy so'rov ~20 soniya osilib turadi,
  // foydalanuvchi shuncha vaqt bo'sh sahifaga qarab o'tirmasin.
  useEffect(() => {
    let alive = true
    probe().then((ok) => {
      if (alive && !ok) markServerDown()
    })
    return () => {
      alive = false
    }
  }, [])

  // Ishlamayotgan paytda davriy tekshiruv; qaytgach — ma'lumotlarni qayta yuklaymiz
  useEffect(() => {
    if (!down) return
    let alive = true
    const id = window.setInterval(async () => {
      if (!navigator.onLine) return
      if ((await probe()) && alive) {
        markServerUp()
        queryClient.invalidateQueries()
      }
    }, RETRY_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [down, queryClient])

  if (!down && !offline) return null

  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-0 z-[2000] bg-red-600 px-4 pb-2.5 text-center text-white shadow-lg"
      style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10px)' }}
    >
      <div className="text-[14px] font-bold leading-snug">
        {offline ? 'Internet aloqasi yo‘q' : 'Serverda vaqtincha nosozlik'}
      </div>
      <div className="text-[12.5px] leading-snug opacity-90">
        {offline
          ? 'Ulanishni tekshiring — aloqa tiklangach sahifa o‘zi yangilanadi.'
          : 'Ustida ishlayapmiz. Tez orada qayta ishga tushadi — sahifa o‘zi yangilanadi.'}
      </div>
    </div>
  )
}

export default ServerDownBanner
