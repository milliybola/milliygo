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
 * butun ekranni yopadigan xabar (logo bilan). Server qaytgach o'zi yo'qoladi va ma'lumotni qayta yuklaydi.
 *
 * Bitta so'rov xato bergani hali "server o'chgan" degani emas (sust internet) — ekran yopilishidan
 * oldin alohida tekshiruv (probe) bilan tasdiqlanadi.
 */
const ServerDownBanner = () => {
  const queryClient = useQueryClient()
  const suspected = useSyncExternalStore(subscribeServerStatus, isServerDown, () => false)
  const [confirmed, setConfirmed] = useState(false)
  const [offline, setOffline] = useState(false)
  const [checking, setChecking] = useState(false)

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
      if (!alive || ok) return
      setConfirmed(true)
      markServerDown()
    })
    return () => {
      alive = false
    }
  }, [])

  // Shubha tug'ilganda darhol, keyin davriy tekshiruv; qaytgach — ma'lumotlarni qayta yuklaymiz
  useEffect(() => {
    if (!suspected) {
      setConfirmed(false)
      return
    }
    let alive = true
    const check = async () => {
      if (!navigator.onLine) return
      const ok = await probe()
      if (!alive) return
      if (ok) {
        markServerUp()
        queryClient.invalidateQueries()
      } else {
        setConfirmed(true)
      }
    }
    check()
    const id = window.setInterval(check, RETRY_MS)
    return () => {
      alive = false
      window.clearInterval(id)
    }
  }, [suspected, queryClient])

  const visible = offline || (suspected && confirmed)

  // Ekran yopiq paytda orqadagi sahifa aylanmasin
  useEffect(() => {
    if (!visible) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [visible])

  if (!visible) return null

  const retry = async () => {
    if (checking) return
    setChecking(true)
    const ok = navigator.onLine && (await probe())
    setChecking(false)
    if (ok) {
      markServerUp()
      queryClient.invalidateQueries()
    }
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="server-down-title"
      className="fixed inset-0 z-[3000] flex flex-col items-center justify-center bg-white px-6 text-center"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/go/logo.png"
        alt="MilliyGo"
        width={112}
        height={112}
        className="h-28 w-28 rounded-[28px] shadow-[0_12px_32px_rgba(0,0,0,.14)]"
      />
      <h1
        id="server-down-title"
        className="mt-7 text-[22px] font-black leading-tight text-gray-900"
      >
        {offline ? 'Internet aloqasi yo‘q' : 'Texnik ishlar olib borilmoqda'}
      </h1>
      <p className="mt-2.5 max-w-[320px] text-[15px] leading-relaxed text-gray-500">
        {offline
          ? 'Ulanishni tekshiring. Aloqa tiklangach sahifa o‘zi ochiladi.'
          : 'Xizmat vaqtincha ishlamayapti. Tez orada qaytamiz — sahifa o‘zi ochiladi.'}
      </p>
      <button
        type="button"
        onClick={retry}
        disabled={checking}
        className="mt-7 min-h-12 rounded-2xl bg-primary px-7 text-[15px] font-bold text-white disabled:opacity-60"
      >
        {checking ? 'Tekshirilmoqda…' : 'Qayta urinish'}
      </button>
    </div>
  )
}

export default ServerDownBanner
