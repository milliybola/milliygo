import { Map, Placemark } from '@pbe/react-yandex-maps'
import { useEffect, useMemo, useRef, useState } from 'react'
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

/** G'allaorol markazi — bankomat bo'lmaganda xarita shu yerda ochiladi */
const TOWN: [number, number] = [40.0239, 67.5889]
const BANK_COLORS = ['#0E9F6E', '#2563EB', '#D97706', '#DB2777', '#7C3AED', '#0891B2', '#DC2626']

/** Bank nomidan doimiy rang va 1–2 harfli belgi («Asaka bank» → AB) */
function bankBadge(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
  return { color: BANK_COLORS[h % BANK_COLORS.length], letters }
}

function Tag({ children, green }: { children: React.ReactNode; green?: boolean }) {
  return (
    <span
      className={cx(
        'rounded-[8px] px-2 py-[5px] text-[0.719rem] font-[700] leading-none',
        green ? 'bg-[#E8F7EE] text-go-green' : 'bg-[#F2F3F5] text-[#3A3F47]'
      )}
    >
      {children}
    </span>
  )
}

/** Xarita: har bir bankomat belgisi, mijozning o'zi; belgi bosilsa o'sha karta tanlanadi */
function AtmsMap({
  rows,
  selected,
  onSelect,
  user,
}: {
  rows: Row[]
  selected: string | null
  onSelect: (uuid: string) => void
  user: [number, number] | null
}) {
  const mapRef = useRef<any>(null)
  const state = useMemo(() => {
    const pts: [number, number][] = rows.map((a) => [a.latitude, a.longitude])
    if (pts.length === 0) return { center: TOWN, zoom: 14, controls: [] as string[] }
    if (pts.length === 1) return { center: pts[0], zoom: 16, controls: [] as string[] }
    const lats = pts.map((p) => p[0])
    const lngs = pts.map((p) => p[1])
    return {
      bounds: [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      margin: 48,
      controls: [] as string[],
    }
  }, [rows])

  // Kartada tanlangan bankomatga xarita silliq suriladi
  useEffect(() => {
    const a = rows.find((r) => r.uuid === selected)
    if (a && mapRef.current)
      mapRef.current.panTo([a.latitude, a.longitude], { duration: 350, flying: false })
  }, [selected, rows])

  return (
    <Map
      state={state as any}
      width="100%"
      height="100%"
      options={
        {
          suppressMapOpenBlock: true,
          yandexMapDisablePoiInteractivity: true,
          maxZoom: 18,
        } as any
      }
      instanceRef={(m: any) => {
        mapRef.current = m
      }}
    >
      {user && <Placemark geometry={user} options={{ preset: 'islands#blueCircleDotIcon' }} />}
      {rows.map((a) => (
        <Placemark
          key={a.uuid}
          geometry={[a.latitude, a.longitude]}
          properties={{ hintContent: a.bank }}
          modules={['geoObject.addon.hint']}
          options={{
            preset:
              a.uuid === selected ? 'islands#darkGreenMoneyIcon' : 'islands#greenMoneyCircleIcon',
            zIndex: a.uuid === selected ? 900 : 500,
          }}
          onClick={() => onSelect(a.uuid)}
        />
      ))}
    </Map>
  )
}

/** Bankomat kartasi: bank belgisi, masofa, manzil va mo'ljal, ish vaqti, kartalar, «Yo'l ko'rsatish» */
function AtmCard({
  atm,
  nearest,
  selected,
  onSelect,
}: {
  atm: Row
  nearest: boolean
  selected: boolean
  onSelect: () => void
}) {
  const hours = atmHours(atm)
  const badge = bankBadge(atm.bank)
  return (
    <div
      id={`atm-${atm.uuid}`}
      onClick={onSelect}
      className={cx(
        'flex min-w-0 cursor-pointer scroll-mt-24 flex-col gap-3 rounded-[20px] border border-solid bg-white p-4 transition-shadow',
        selected
          ? 'border-go-green shadow-[0_6px_20px_rgba(21,128,61,0.14)]'
          : 'border-go-line shadow-[0_1px_4px_rgba(0,0,0,0.04)]'
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-[1rem] font-[900] tracking-[0.3px] text-white"
          style={{ background: badge.color }}
        >
          {badge.letters}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[1.031rem] font-[800] leading-tight tracking-[-0.2px] text-[#111]">
            {atm.bank}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.813rem] text-[#6B7280]">
            {atm.distance !== null && (
              <span className="font-[700] text-[#111]">{formatDistance(atm.distance)}</span>
            )}
            {nearest && (
              <span className="rounded-full bg-[#E8F7EE] px-2 py-[2px] text-[0.688rem] font-[800] text-go-green">
                Eng yaqin
              </span>
            )}
          </span>
        </span>
      </div>

      <div className="flex flex-col gap-2 rounded-[14px] bg-[#F7F8FA] p-3">
        <div className="flex items-start gap-2 text-[0.875rem] leading-snug text-[#111]">
          <IconPin size={16} className="mt-[2px] shrink-0 text-[#9CA3AF]" />
          <span className="min-w-0">
            <span className="font-[600]">{atm.address}</span>
            {atm.landmark && <span className="block text-[#6B7280]">{atm.landmark}</span>}
          </span>
        </div>
        {hours && (
          <div className="flex items-center gap-2 text-[0.875rem] text-[#3A3F47]">
            <IconClock size={16} className="shrink-0 text-[#9CA3AF]" />
            <span className={atm.is_24h ? 'font-[700] text-go-green' : undefined}>{hours}</span>
          </div>
        )}
      </div>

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
        onClick={(e) => e.stopPropagation()}
        className="mt-auto flex h-12 items-center justify-center gap-2 rounded-[14px] bg-go-green text-[0.938rem] font-[800] text-white no-underline transition-opacity hover:opacity-90"
      >
        <IconNavigate size={18} />
        Yo&apos;l ko&apos;rsatish
      </a>
    </div>
  )
}

/** /bankomatlar/ — Taomlar sahifasi uslubida: sarlavha, bank chiplari, eng yaqinidan boshlab ro'yxat */
export default function AtmsPage() {
  const [bank, setBank] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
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

  const user = useMemo<[number, number] | null>(
    () => (hasLocation && lat !== null && lng !== null ? [lat, lng] : null),
    [hasLocation, lat, lng]
  )
  const ready = !q.isLoading && !q.isError && rows.length > 0

  // Xaritadagi belgi bosilganda o'sha karta ko'rinadigan joyga keladi
  const pickFromMap = (uuid: string) => {
    setSelected(uuid)
    document.getElementById(`atm-${uuid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <div className="pb-8">
      <FoodHeader title="Bankomatlar" />

      <Page className="pt-2.5 lg:pt-6">
        <h1 className="m-0 mb-2 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
          Bankomatlar
        </h1>
        <p className="m-0 text-[0.875rem] leading-snug text-[#6B7280]">
          {hasLocation
            ? "Eng yaqin bankomat ro'yxat boshida. Xaritadagi belgini bossangiz, o'sha bankomat ko'rsatiladi."
            : "G'allaoroldagi bankomatlar. Xaritadagi belgini bossangiz, o'sha bankomat ko'rsatiladi."}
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

      <Page className="mt-4">
        {q.isLoading ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,420px)_1fr]">
            <Skeleton className="h-[240px] rounded-[20px] lg:order-2 lg:h-[520px]" />
            <div className="flex flex-col gap-3">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-[230px] rounded-[20px]" />
              ))}
            </div>
          </div>
        ) : q.isError ? (
          <EmptyState
            emoji="📡"
            title="Yuklab bo'lmadi"
            text="Internetni tekshirib, qayta urinib ko'ring."
            action={<Button onClick={() => q.refetch()}>Qayta urinish</Button>}
          />
        ) : !ready ? (
          <EmptyState emoji="🏧" title="Hozircha bankomat yo'q" text="Tez orada qo'shiladi." />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start lg:gap-5">
            <div className="h-[240px] overflow-hidden rounded-[20px] border border-solid border-go-line bg-[#EEF1F4] lg:sticky lg:top-24 lg:order-2 lg:h-[calc(100vh-140px)] lg:min-h-[420px]">
              <AtmsMap rows={rows} selected={selected} onSelect={pickFromMap} user={user} />
            </div>
            <div className="flex flex-col gap-3">
              {rows.map((a, i) => (
                <AtmCard
                  key={a.uuid}
                  atm={a}
                  nearest={i === 0 && rows.length > 1 && a.distance !== null}
                  selected={a.uuid === selected}
                  onSelect={() => setSelected(a.uuid)}
                />
              ))}
            </div>
          </div>
        )}
      </Page>
    </div>
  )
}
