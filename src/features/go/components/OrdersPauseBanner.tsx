import { useQuery } from '@tanstack/react-query'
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

/** Sayt tepasidagi iliq ogohlantirish: yetkazib berish vaqtincha to'xtatilgan */
export default function OrdersPauseBanner({ className = '' }: { className?: string }) {
  const pause = useOrdersPause()
  if (!pause) return null
  return (
    <div role="status" className={`bg-[#FFF4CC] px-4 py-3 text-[#5C4400] ${className}`}>
      <div className="mx-auto flex max-w-[1200px] items-start gap-2.5">
        <span className="text-[1.25rem] leading-none">❄️</span>
        <p className="m-0 text-[0.9375rem] font-[600] leading-snug">{pause.message}</p>
      </div>
    </div>
  )
}
