import { TELEGRAM_BOT_URL } from '@/constants/env'
import { Clusterer, Map, Placemark, useYMaps } from '@pbe/react-yandex-maps'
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
const MAP_CONTROLS: string[] = []
/** Xaritadagi belgi: oq doira, yashil hoshiya, ichida karta (tanlangani to'liq yashil va kattaroq) */
const svgHref = (body: string) =>
  'data:image/svg+xml;charset=UTF-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="104" viewBox="0 0 44 52">${body}</svg>`
  )
const pinShape = (bg: string, ring: string) =>
  `<path d="M15 37h14l-7 12z" fill="${ring}"/><circle cx="22" cy="21" r="17.5" fill="${bg}" stroke="${ring}" stroke-width="3"/>`
const pinHref = (bg: string, ring: string, icon: string, stripe: string) =>
  svgHref(
    `${pinShape(bg, ring)}<rect x="12.5" y="14.5" width="19" height="13" rx="3" fill="${icon}"/><rect x="12.5" y="18" width="19" height="3" fill="${stripe}"/>`
  )
const PIN = pinHref('#fff', '#16A34A', '#16A34A', '#fff')
const PIN_ON = pinHref('#15803D', '#0B5D2A', '#fff', '#15803D')
/** Yaqin turgan bankomatlar birlashgan belgi — ichiga soni yoziladi */
const CLUSTER = svgHref(pinShape('#fff', '#16A34A'))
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

/** Katta ekrandagi chap ro'yxat qatori: bank belgisi, nomi, soni; tanlangani yashil fonda */
function BankRow({
  name,
  count,
  on,
  badge,
  onClick,
}: {
  name: string
  count: number
  on: boolean
  badge?: { color: string; letters: string }
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'flex w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 px-2 py-2 text-left transition-colors',
        on ? 'bg-[#E8F7EE]' : 'bg-transparent hover:bg-[#F5F6F8]'
      )}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[0.75rem] font-[900] text-white"
        style={{ background: badge ? badge.color : '#15803D' }}
      >
        {badge ? (
          badge.letters
        ) : (
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            {[2, 10].map((y) =>
              [2, 10].map((x) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" rx="1.6" fill="#fff" />
              ))
            )}
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1 truncate text-[0.906rem] font-[700] text-[#111]">{name}</span>
      {on ? (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-go-green">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path
              d="M2.5 6.3l2.3 2.3 4.7-5"
              stroke="#fff"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ) : (
        <span className="shrink-0 text-[0.781rem] font-[600] text-[#9CA3AF]">{count}</span>
      )}
    </button>
  )
}

/** Xarita: har bir bankomat belgisi, mijozning o'zi; belgi bosilsa o'sha karta tanlanadi */
function AtmsMap({
  rows,
  selected,
  onSelect,
  user,
  mapRef,
  visible,
  size,
}: {
  rows: Row[]
  selected: string | null
  onSelect: (uuid: string | null) => void
  user: [number, number] | null
  mapRef: React.MutableRefObject<any>
  /** Telefonda «Ro'yxat» ochilganda xarita yashiriladi — qaytganda o'lchamini qayta oladi */
  visible: boolean
  /** Xarita qutisining balandligi — o'zgarsa xarita yangi o'lchamga moslashadi */
  size: number | null
}) {
  const ymaps = useYMaps(['templateLayoutFactory'])
  const countLayout = useMemo(
    () =>
      ymaps?.templateLayoutFactory.createClass(
        '<div style="width:44px;height:42px;text-align:center;font:800 15px/42px Arial,sans-serif;color:#15803D">{{ properties.geoObjects.length }}</div>'
      ),
    [ymaps]
  )
  const state = useMemo(() => {
    const pts: [number, number][] = rows.map((a) => [a.latitude, a.longitude])
    if (pts.length === 0) return { center: TOWN, zoom: 14, controls: MAP_CONTROLS }
    if (pts.length === 1) return { center: pts[0], zoom: 16, controls: MAP_CONTROLS }
    const lats = pts.map((p) => p[0])
    const lngs = pts.map((p) => p[1])
    return {
      bounds: [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      margin: 48,
      controls: MAP_CONTROLS,
    }
  }, [rows])

  // Kartada tanlangan bankomatga xarita silliq suriladi
  useEffect(() => {
    const a = rows.find((r) => r.uuid === selected)
    if (a && mapRef.current)
      mapRef.current.panTo([a.latitude, a.longitude], { duration: 350, flying: false })
  }, [selected, rows, mapRef])

  useEffect(() => {
    if (visible) mapRef.current?.container?.fitToViewport()
  }, [visible, size, mapRef])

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
        // Xarita qutining oxirgi o'lchamidan oldin yaratilgan bo'lishi mumkin
        m?.container?.fitToViewport()
      }}
      onClick={() => onSelect(null)}
    >
      {user && <Placemark geometry={user} options={{ preset: 'islands#blueCircleDotIcon' }} />}
      <Clusterer
        options={
          {
            clusterIcons: [{ href: CLUSTER, size: [44, 52], offset: [-22, -49] }],
            ...(countLayout ? { clusterIconContentLayout: countLayout } : {}),
            groupByCoordinates: false,
            gridSize: 64,
            zoomMargin: 60,
            hasBalloon: false,
          } as any
        }
      >
        {rows.map((a) => (
          <Placemark
            key={a.uuid}
            geometry={[a.latitude, a.longitude]}
            properties={{ hintContent: a.bank }}
            modules={['geoObject.addon.hint']}
            options={{
              iconLayout: 'default#image',
              iconImageHref: a.uuid === selected ? PIN_ON : PIN,
              iconImageSize: a.uuid === selected ? [52, 61] : [44, 52],
              iconImageOffset: a.uuid === selected ? [-26, -58] : [-22, -49],
              zIndex: a.uuid === selected ? 900 : 500,
            }}
            onClick={() => onSelect(a.uuid)}
          />
        ))}
      </Clusterer>
    </Map>
  )
}

/** Bankomat kartasi: bank belgisi, masofa, manzil va mo'ljal, ish vaqti, kartalar, «Yo'l ko'rsatish» */
function AtmCard({
  atm,
  nearest,
  selected,
  onSelect,
  sheet,
}: {
  atm: Row
  nearest: boolean
  selected: boolean
  onSelect?: () => void
  /** Telefonda xarita ustidan chiqadigan pastki karta */
  sheet?: boolean
}) {
  const hours = atmHours(atm)
  const badge = bankBadge(atm.bank)
  return (
    <div
      id={sheet ? undefined : `atm-${atm.uuid}`}
      onClick={onSelect}
      className={cx(
        'flex min-w-0 scroll-mt-24 flex-col gap-3 border border-solid bg-white p-4 transition-shadow',
        sheet
          ? 'rounded-[24px] border-transparent pt-2.5 shadow-[0_-6px_28px_rgba(0,0,0,0.16)]'
          : 'cursor-pointer rounded-[20px]',
        sheet
          ? ''
          : selected
            ? 'border-go-green shadow-[0_6px_20px_rgba(21,128,61,0.14)]'
            : 'border-go-line shadow-[0_1px_4px_rgba(0,0,0,0.04)]'
      )}
    >
      {sheet && <span className="mx-auto block h-1 w-10 rounded-full bg-[#D5D8DD]" />}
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
      {/* Bot ochiladi va sababni so'raydi; administrator tekshirib, kerak bo'lsa ro'yxatdan oladi */}
      <a
        href={`${TELEGRAM_BOT_URL}?start=atm_${atm.uuid}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="-mt-1 self-center text-[0.75rem] font-[600] text-[#9CA3AF] no-underline hover:text-[#6B7280]"
      >
        Ishlamayaptimi yoki xato bormi? Xabar bering
      </a>
    </div>
  )
}

/** Telefonda xarita ekranning qolgan qismini to'liq egallaydi (pastda bo'sh joy qolmasin) */
function useFillHeight(active: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number | null>(null)
  useEffect(() => {
    if (!active) return
    const calc = () => {
      const el = ref.current
      if (!el || window.innerWidth >= 1024) return setH(null)
      setH(
        Math.max(
          360,
          Math.round(window.innerHeight - el.getBoundingClientRect().top - window.scrollY)
        )
      )
    }
    calc()
    window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [active])
  return [ref, h] as const
}

/** Xarita ustidagi dumaloq oq tugma (+, −, joylashuv) */
function MapButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] border-0 bg-white text-[#111] shadow-[0_2px_12px_rgba(0,0,0,0.16)] active:bg-[#F2F3F5]"
    >
      {children}
    </button>
  )
}

/** /bankomatlar/ — Taomlar sahifasi uslubida: sarlavha, bank chiplari, eng yaqinidan boshlab ro'yxat */
export default function AtmsPage() {
  const [bank, setBank] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  // Telefonda ikki ko'rinish: xarita (asosiy) va ro'yxat. Katta ekranda ikkalasi yonma-yon
  const [view, setView] = useState<'map' | 'list'>('map')
  const mapRef = useRef<any>(null)
  const [me, setMe] = useState<[number, number] | null>(null)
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
  const pickFromMap = (uuid: string | null) => {
    setSelected(uuid)
    if (!uuid) return
    document.getElementById(`atm-${uuid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const sheetAtm = rows.find((r) => r.uuid === selected) || null
  const [fillRef, fillH] = useFillHeight(ready && view === 'map')
  const zoomBy = (d: number) => {
    const m = mapRef.current
    if (m) m.setZoom(m.getZoom() + d, { duration: 200, checkZoomRange: true })
  }

  // «Mening joylashuvim»: saqlangan manzil bo'lsa o'sha, bo'lmasa telefon joylashuvi so'raladi
  const goToMe = () => {
    const go = (pt: [number, number]) =>
      mapRef.current?.setCenter(pt, 16, { duration: 350, checkZoomRange: true })
    if (user) return go(user)
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt: [number, number] = [pos.coords.latitude, pos.coords.longitude]
        setMe(pt)
        go(pt)
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  return (
    <div className={cx(view === 'map' && ready ? 'pb-0' : 'pb-8', 'lg:pb-8')}>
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

      {ready && (
        <div className="mx-auto grid w-full max-w-[720px] grid-cols-2 gap-2 px-4 pt-3 lg:hidden">
          {(
            [
              ['map', 'Xarita'],
              ['list', "Ro'yxat"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={cx(
                'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-solid text-[0.906rem] font-[800] transition-colors',
                view === key
                  ? 'border-[#BDE5CB] bg-[#E3F6EA] text-go-green'
                  : 'border-go-line bg-white text-[#111]'
              )}
            >
              {key === 'map' ? (
                <IconPin size={17} />
              ) : (
                <svg width="17" height="17" viewBox="0 0 18 18" fill="none" aria-hidden>
                  <path
                    d="M6.5 4.5h9M6.5 9h9M6.5 13.5h9M2.6 4.5h.01M2.6 9h.01M2.6 13.5h.01"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {label}
            </button>
          ))}
        </div>
      )}

      {banks.length > 1 && view === 'list' && (
        <div className="mx-auto w-full max-w-[720px] pt-3 lg:hidden">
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
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,340px)_1fr]">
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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,340px)_1fr] lg:items-start lg:gap-5">
            <div
              ref={fillRef}
              style={fillH ? ({ '--atm-map-h': `${fillH}px` } as React.CSSProperties) : undefined}
              className={cx(
                view === 'map' ? 'block' : 'hidden',
                'relative -mx-4 h-[var(--atm-map-h,calc(100dvh-232px))] min-h-[360px] overflow-hidden bg-[#EEF1F4] lg:sticky lg:top-24 lg:order-2 lg:mx-0 lg:block lg:h-[calc(100vh-140px)] lg:min-h-[420px] lg:rounded-[20px] lg:border lg:border-solid lg:border-go-line'
              )}
            >
              <AtmsMap
                rows={rows}
                selected={selected}
                onSelect={pickFromMap}
                user={user || me}
                mapRef={mapRef}
                visible={view === 'map'}
                size={fillH}
              />
              <div className="absolute right-3 top-3 z-10 flex flex-col gap-2">
                <MapButton label="Yaqinlashtirish" onClick={() => zoomBy(1)}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <path
                      d="M9 3v12M3 9h12"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </MapButton>
                <MapButton label="Uzoqlashtirish" onClick={() => zoomBy(-1)}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                    <path
                      d="M3 9h12"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </MapButton>
                <span className="hidden lg:block">
                  <MapButton label="Mening joylashuvim" onClick={goToMe}>
                    <IconNavigate size={18} className="text-[#2563EB]" />
                  </MapButton>
                </span>
              </div>
              {sheetAtm ? (
                <div className="absolute inset-x-2 bottom-2 z-10 lg:hidden">
                  <AtmCard atm={sheetAtm} nearest={false} selected sheet />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={goToMe}
                  className="absolute bottom-11 left-3 z-10 flex h-11 cursor-pointer items-center gap-2 rounded-full border-0 bg-white px-4 text-[0.875rem] font-[700] text-[#111] shadow-[0_4px_16px_rgba(0,0,0,0.16)] lg:hidden"
                >
                  <IconNavigate size={17} className="text-[#2563EB]" />
                  Mening joylashuvim
                </button>
              )}
            </div>
            <div className={cx(view === 'list' ? 'flex' : 'hidden', 'flex-col gap-3 lg:flex')}>
              {banks.length > 1 && (
                <div className="hidden rounded-[20px] border border-solid border-go-line bg-white p-3 lg:block">
                  <div className="px-2 pb-2 pt-1 text-[0.938rem] font-[800] text-[#111]">
                    Banklar
                  </div>
                  <BankRow
                    name="Barchasi"
                    count={q.data?.atms.length || 0}
                    on={!bank}
                    onClick={() => setBank(null)}
                  />
                  {banks.map((b) => (
                    <BankRow
                      key={b.name}
                      name={b.name}
                      count={b.count}
                      on={b.name === bank}
                      badge={bankBadge(b.name)}
                      onClick={() => setBank(b.name)}
                    />
                  ))}
                </div>
              )}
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
