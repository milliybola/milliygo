import { useMemo, useState } from 'react'
import FoodHeader from '../components/FoodHeader'
import {
  atmHours,
  atmRouteHref,
  distanceMeters,
  formatDistance,
  useAtms,
  type Atm,
} from '../lib/atms'
import { useUserLocation } from '../lib/session'
import { cx } from '../lib/utils'
import { IconClock, IconClose, IconNavigate, IconPin, IconSliders } from '../ui/icons'
import { Button, EmptyState, Page, Skeleton } from '../ui/primitives'

type Row = Atm & { distance: number | null }

function Tag({ children, green }: { children: React.ReactNode; green?: boolean }) {
  return (
    <span
      className={cx(
        'rounded-full px-2.5 py-1 text-[0.719rem] font-[700]',
        green ? 'bg-[#E8F7EE] text-go-green' : 'bg-[#F2F3F5] text-[#3A3F47]'
      )}
    >
      {children}
    </span>
  )
}

/** Bankomat kartasi: bank, masofa, manzil va mo'ljal, ish vaqti, kartalar, «Yo'l ko'rsatish» */
function AtmCard({ atm }: { atm: Row }) {
  const hours = atmHours(atm)
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-[18px] border border-solid border-go-line bg-white p-3.5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 text-[1rem] font-[800] leading-tight tracking-[-0.2px] text-[#111]">
          {atm.bank}
        </span>
        {atm.distance !== null && (
          <span className="shrink-0 rounded-full bg-[#111] px-2.5 py-1 text-[0.75rem] font-[700] text-white">
            {formatDistance(atm.distance)}
          </span>
        )}
      </div>

      <div className="flex items-start gap-2 text-[0.875rem] leading-snug text-[#3A3F47]">
        <IconPin size={16} className="mt-[2px] shrink-0 text-[#9CA3AF]" />
        <span className="min-w-0">
          {atm.address}
          {atm.landmark && <span className="block text-[#6B7280]">{atm.landmark}</span>}
        </span>
      </div>

      {hours && (
        <div className="flex items-center gap-2 text-[0.875rem] text-[#3A3F47]">
          <IconClock size={16} className="shrink-0 text-[#9CA3AF]" />
          <span className={atm.is_24h ? 'font-[700] text-go-green' : undefined}>{hours}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {atm.uzcard && <Tag>Uzcard</Tag>}
        {atm.humo && <Tag>Humo</Tag>}
        {atm.visa && <Tag>Visa / Mastercard</Tag>}
        {atm.cash_in && <Tag green>Pul qo&apos;yish mumkin</Tag>}
      </div>

      {atm.note && <p className="m-0 text-[0.813rem] leading-snug text-[#6B7280]">{atm.note}</p>}

      <a
        href={atmRouteHref(atm)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#F2F3F5] text-[0.906rem] font-[700] text-[#111] no-underline transition-colors hover:bg-[#E8EAED]"
      >
        <IconNavigate size={17} />
        Yo&apos;l ko&apos;rsatish
      </a>
    </div>
  )
}

/** /bankomatlar/ — Taomlar sahifasi uslubida: sarlavha, bank chiplari, eng yaqinidan boshlab ro'yxat */
export default function AtmsPage() {
  const [bank, setBank] = useState<string | null>(null)
  const { lat, lng, hasLocation } = useUserLocation()
  const q = useAtms()
  const banks = q.data?.banks || []

  const rows = useMemo<Row[]>(() => {
    const list = (q.data?.atms || [])
      .filter((a) => !bank || a.bank === bank)
      .map((a) => ({
        ...a,
        distance:
          hasLocation && lat !== null && lng !== null
            ? distanceMeters(lat, lng, a.latitude, a.longitude)
            : null,
      }))
    if (hasLocation) list.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
    return list
  }, [q.data, bank, lat, lng, hasLocation])

  return (
    <div className="pb-6">
      <FoodHeader title="Bankomatlar" />

      <Page className="pt-2.5 lg:pt-6">
        <h1 className="m-0 mb-2 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
          Bankomatlar
        </h1>
        <p className="m-0 text-[0.875rem] leading-snug text-[#6B7280]">
          {hasLocation
            ? "Sizga eng yaqin bankomat tepada turibdi. «Yo'l ko'rsatish»ni bossangiz, xarita ochiladi."
            : "G'allaoroldagi bankomatlar. «Yo'l ko'rsatish»ni bossangiz, xarita ochiladi."}
        </p>
      </Page>

      {banks.length > 1 && (
        <div className="mx-auto w-full max-w-[720px] pt-3 lg:max-w-[1180px] lg:px-6">
          <div className="no-scrollbar flex h-10 gap-2 overflow-x-auto px-4 lg:px-0">
            <button
              type="button"
              aria-label={bank ? 'Filtrni tozalash' : 'Filtrlar'}
              onClick={() => setBank(null)}
              className={cx(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 transition-colors',
                bank
                  ? 'cursor-pointer bg-go-green text-white'
                  : 'cursor-default bg-[#F2F3F5] text-[#1F2937]'
              )}
            >
              {bank ? <IconClose size={20} /> : <IconSliders size={20} />}
            </button>
            {banks.map((b) => {
              const on = b.name === bank
              return (
                <button
                  key={b.name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setBank(on ? null : b.name)}
                  className={cx(
                    'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[20px] border-0 px-3.5 text-[0.844rem] font-[600] transition-colors',
                    on ? 'bg-go-green text-white' : 'bg-[#F2F3F5] text-[#1F2937]'
                  )}
                >
                  {b.name}
                  <span className={cx('text-[0.75rem]', on ? 'text-white/80' : 'text-[#9CA3AF]')}>
                    {b.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <Page className="mt-[18px]">
        {q.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[190px] rounded-[18px]" />
            ))}
          </div>
        ) : q.isError ? (
          <EmptyState
            emoji="📡"
            title="Yuklab bo'lmadi"
            text="Internetni tekshirib, qayta urinib ko'ring."
            action={<Button onClick={() => q.refetch()}>Qayta urinish</Button>}
          />
        ) : rows.length === 0 ? (
          <EmptyState emoji="🏧" title="Hozircha bankomat yo'q" text="Tez orada qo'shiladi." />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((a) => (
              <AtmCard key={a.uuid} atm={a} />
            ))}
          </div>
        )}
      </Page>
    </div>
  )
}
