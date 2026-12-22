import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { fetchOrdersPause } from '../lib/api'

/** Buyurtmalar vaqtincha to'xtatilganmi (superadmin tugmasi). Xato bo'lsa — to'xtatilmagan deb hisoblanadi. */
export function useOrdersPause() {
  const q = useQuery({
    queryKey: ['go', 'orders-pause'],
    queryFn: fetchOrdersPause,
    staleTime: 60_000,
    refetchInterval: 120_000,
  })
  return q.data?.paused ? q.data : null
}

/** Butun ekranli iliq xabar: xizmat vaqtincha to'xtatilgan (tugma o'chirilgach o'zi yopiladi) */
export default function OrdersPauseBanner() {
  const pause = useOrdersPause()

  useEffect(() => {
    if (!pause) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [pause])

  if (!pause) return null
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="orders-pause-title"
      className="fixed inset-0 z-[2500] flex flex-col items-center justify-center bg-white px-6 text-center"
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
        id="orders-pause-title"
        className="mt-7 text-[22px] font-black leading-tight text-gray-900"
      >
        Vaqtincha tanaffusdamiz ❄️
      </h1>
      <p className="mt-3 max-w-[360px] whitespace-pre-line text-[16px] leading-relaxed text-gray-600">
        {pause.message}
      </p>
    </div>
  )
}
