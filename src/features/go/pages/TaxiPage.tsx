import { Map, Placemark, Polyline, useYMaps } from '@pbe/react-yandex-maps'
import { message } from 'antd'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import LocationPicker, { type PickedPlace } from '../components/LocationPicker'
import { reverseGeocode } from '../lib/geocode'
import { useHydrated, useSession, useUserLocation } from '../lib/session'
import {
  FINAL_STATUSES,
  TaxiError,
  cancelRide,
  createTaxiOrder,
  fetchActiveRide,
  fetchRide,
  fmtSum,
  quoteTaxi,
  rateRide,
  sosRide,
  tariffImage,
  useRidesConfig,
  type RideOrder,
  type RidePlace,
  type TaxiTariff,
} from '../lib/taxi'
import { cx } from '../lib/utils'
import { IconBack, IconChevronRight, IconClose, IconSearch } from '../ui/icons'
import { Button, Skeleton } from '../ui/primitives'

/*
 * /taksi/ — tasdiqlangan maket (docs/taksi-taomlar-uslubi-maket.html), Taomlar bo'limi uslubida:
 * sarlavha + «Qayerdan», sariq «Qayerga boramiz?» kartasi, tariflar (3D rasmlar), oxirgi joylar;
 * manzil tanlangach — xarita kartasi, tarif narxlari, «Ayol haydovchi» tanlovi, pastda «… chaqirish»;
 * safar — ovqat buyurtmasi kuzatuvidek qadamlar.
 */

type LatLng = [number, number]
interface Place {
  address: string
  sub?: string
  lat: number
  lng: number
}

const HOME: LatLng = [39.995353, 67.578836] // G'allaorol
const ECONOMY = 'ECONOMY'

/** Manzildan oldin ko'rsatiladigan tariflar (narx manzil tanlangach serverdan keladi) */
const TARIFF_PREVIEW = [
  { code: ECONOMY, name: 'Oddiy', note: "4 o'rin" },
  { code: 'comfort', name: 'Komfort', note: 'Konditsioner' },
  { code: 'oilaviy', name: 'Oilaviy', note: "6–7 o'rin" },
]

const pt = (p: RidePlace | Place | null | undefined): LatLng | null =>
  p && p.lat != null && p.lng != null ? [p.lat, p.lng] : null

function distKm(a: LatLng, b: LatLng) {
  const r = Math.PI / 180
  const dLat = (b[0] - a[0]) * r
  const dLng = (b[1] - a[1]) * r
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

const fmtKm = (v: number) => `${v.toFixed(1).replace('.', ',')} km`
const hhmm = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('uz-UZ', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : ''

/** «Oʻzbekiston, Jizzax viloyati, G'allaorol, Mustaqillik ko'chasi, 14» → «Mustaqillik ko'chasi, 14» */
function shortAddress(a: string) {
  const parts = a
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const rest = parts.filter((p) => !/o[ʻ'`‘’]?zbekiston|viloyat|tuman/i.test(p))
  return (rest.length > 2 ? rest.slice(-2) : rest).join(', ') || a
}

/* ─────────── Oxirgi joylar: taksi safarlari + manzil tanlash tarixi (brauzerda) ─────────── */

const RECENT_KEY = 'go_taxi_recent'

function readList(key: string): any[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

const validPlace = (p: any): p is Place =>
  p &&
  typeof p.address === 'string' &&
  p.address &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng)

function loadRecent(): Place[] {
  const taxi = readList(RECENT_KEY).filter(validPlace)
  const hist = readList('go_location_history')
    .map((h) => ({ address: h?.title, sub: h?.subtitle, lat: h?.lat, lng: h?.lng }))
    .filter(validPlace)
  const out: Place[] = []
  for (const p of [...taxi, ...hist]) {
    if (!out.some((x) => distKm([x.lat, x.lng], [p.lat, p.lng]) < 0.08)) out.push(p)
  }
  return out
}

function saveRecent(p: Place) {
  const rest = readList(RECENT_KEY)
    .filter(validPlace)
    .filter((x) => distKm([x.lat, x.lng], [p.lat, p.lng]) >= 0.08)
  localStorage.setItem(
    RECENT_KEY,
    JSON.stringify(
      [{ address: p.address, sub: p.sub, lat: p.lat, lng: p.lng }, ...rest].slice(0, 8)
    )
  )
}

/* ───────────────────────── Xarita kartasi ───────────────────────── */

const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving'
const roadCache = new globalThis.Map<string, LatLng[]>()

/** Ikki nuqta orasidagi yo'l bo'yicha chiziq ([lat, lng] ro'yxati) yoki null */
async function roadRoute(a: LatLng, b: LatLng, signal: AbortSignal): Promise<LatLng[] | null> {
  const k = `${a[0].toFixed(4)},${a[1].toFixed(4)};${b[0].toFixed(4)},${b[1].toFixed(4)}`
  const hit = roadCache.get(k)
  if (hit) return hit
  const r = await fetch(
    `${OSRM_URL}/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`,
    { signal }
  )
  if (!r.ok) return null
  const j = await r.json()
  const c: [number, number][] | undefined = j?.routes?.[0]?.geometry?.coordinates
  if (!c || c.length < 2) return null
  const coords = c.map(([lng, lat]) => [lat, lng] as LatLng)
  roadCache.set(k, coords)
  return coords
}

const MAP_OPTIONS = {
  suppressMapOpenBlock: true,
  maxZoom: 18,
  autoFitToViewport: 'always',
  yandexMapDisablePoiInteractivity: true,
} as any

function MapCard({
  from,
  to,
  car,
  dashed,
  height = 'h-[240px] lg:h-[300px]',
}: {
  from?: LatLng | null
  to?: LatLng | null
  car?: LatLng | null
  dashed?: boolean
  height?: string
}) {
  const [map, setMap] = useState<any>(null)
  // Chiziq: haydovchi kelayotgan bo'lsa — mashinadan olib ketish joyiga, aks holda — yo'nalish
  const line: [LatLng, LatLng] | null =
    car && from ? [car, from] : car && to ? [car, to] : from && to ? [from, to] : null
  // Yo'l bo'yicha marshrut (OSRM, OpenStreetMap yo'llari); mashina har 3 soniyada siljiydi —
  // ~100 m aniqlikda qayta so'raladi. Topilmasa — to'g'ri chiziq qoladi.
  const lineKey = line ? line.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(';') : ''
  const [road, setRoad] = useState<{ key: string; coords: LatLng[] } | null>(null)
  useEffect(() => {
    if (!line || !lineKey) return
    const ctl = new AbortController()
    roadRoute(line[0], line[1], ctl.signal)
      .then((coords) => {
        if (coords) setRoad({ key: lineKey, coords })
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [lineKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const routeLine: LatLng[] | null =
    road && road.key === lineKey ? [line![0], ...road.coords, line![1]] : line

  const pts = [from, to, car].filter(Boolean) as LatLng[]
  const fitPts = routeLine && routeLine.length > 2 ? [...pts, ...routeLine] : pts
  const key = JSON.stringify(pts) + (routeLine?.length ?? 0)
  useEffect(() => {
    if (!map || !pts.length) return
    if (pts.length === 1) {
      map.setCenter(pts[0], 16, { duration: 250 })
      return
    }
    const lats = fitPts.map((p) => p[0])
    const lngs = fitPts.map((p) => p[1])
    map.setBounds(
      [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      { checkZoomRange: true, zoomMargin: [44, 44, 44, 44], duration: 250 }
    )
  }, [map, key]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cx('relative overflow-hidden rounded-[22px] bg-[#EEF0EA]', height)}>
      <Map
        defaultState={{ center: pts[0] || HOME, zoom: 15 }}
        width="100%"
        height="100%"
        options={MAP_OPTIONS}
        instanceRef={(m: any) => {
          if (m && m !== map) setMap(m)
        }}
      >
        {routeLine && (
          <Polyline
            geometry={routeLine}
            options={{
              strokeColor: '#111111',
              strokeWidth: 4,
              strokeOpacity: 0.75,
              strokeStyle: dashed ? 'shortdash' : 'solid',
            }}
          />
        )}
        {from && <Placemark geometry={from} options={{ preset: 'islands#greenCircleDotIcon' }} />}
        {to && <Placemark geometry={to} options={{ preset: 'islands#redCircleDotIcon' }} />}
        {car && <Placemark geometry={car} options={{ preset: 'islands#yellowAutoCircleIcon' }} />}
      </Map>
    </div>
  )
}

/* ───────────────────────── Sarlavha (Taomlar `FoodHeader` uslubida) ───────────────────────── */

function PreviewBadge() {
  const preview = useRidesConfig().data?.is_preview
  if (!preview) return null
  return (
    <span className="ml-2 rounded-md bg-go-goldsoft px-1.5 py-0.5 align-middle text-[0.6875rem] font-[800] tracking-normal text-go-goldtext">
      Sinov
    </span>
  )
}

function TaxiHeader({
  title,
  sub,
  onSub,
  onBack,
}: {
  title: string
  sub?: ReactNode
  onSub?: () => void
  onBack?: () => void
}) {
  const subNode = sub && (
    <span className="mt-0.5 flex items-center gap-1.5">
      <span className="truncate text-[0.875rem] font-[500] text-go-muted">{sub}</span>
      {onSub && (
        <span className="flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full bg-[#1F2937] text-white">
          <IconChevronRight size={13} />
        </span>
      )}
    </span>
  )
  return (
    <div className="sticky top-0 z-[60] bg-white/[0.97] backdrop-blur lg:static lg:bg-transparent">
      <div className="mx-auto flex h-16 w-full max-w-[640px] items-center gap-3 px-4 lg:h-auto lg:px-0 lg:pb-2 lg:pt-6">
        {onBack ? (
          <button
            type="button"
            aria-label="Orqaga"
            onClick={onBack}
            className="flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-go-chip text-go-ink"
          >
            <IconBack size={22} />
          </button>
        ) : (
          <Link
            href="/"
            aria-label="MilliyGo — bosh sahifa"
            className="shrink-0 rounded-full shadow-[0_3px_10px_rgba(21,128,61,0.18)] lg:hidden"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/go/logo.png"
              alt=""
              className="block h-[50px] w-[50px] rounded-full object-cover"
            />
          </Link>
        )}
        {onSub ? (
          <button
            type="button"
            onClick={onSub}
            className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left"
          >
            <span className="block text-[1.625rem] font-[800] leading-[1.1] tracking-[-0.5px] text-go-ink lg:text-[2rem]">
              {title}
              <PreviewBadge />
            </span>
            {subNode}
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <span className="block text-[1.625rem] font-[800] leading-[1.1] tracking-[-0.5px] text-go-ink lg:text-[2rem]">
              {title}
              <PreviewBadge />
            </span>
            {subNode}
          </div>
        )}
        <Link
          href="/"
          aria-label="Yopish"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EDEEF0] text-[#4B5563] no-underline"
        >
          <IconClose size={22} />
        </Link>
      </div>
    </div>
  )
}

/* ───────────────────────── Kichik bo'laklar ───────────────────────── */

const Body = ({ children, pad = true }: { children: ReactNode; pad?: boolean }) => (
  <div className={cx('mx-auto w-full max-w-[640px] px-4 lg:px-0', pad && 'pb-36 lg:pb-12')}>
    {children}
  </div>
)

function Section({
  title,
  right,
  children,
}: {
  title: string
  right?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="m-0 text-[1.1875rem] font-[900] tracking-[-0.3px] text-go-ink">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

const Dot = ({ c }: { c: 'g' | 'r' }) => (
  <span
    className={cx('h-2.5 w-2.5 shrink-0 rounded-full', c === 'g' ? 'bg-go-bright' : 'bg-go-red')}
  />
)

function RouteRow({
  c,
  value,
  end,
  onClick,
}: {
  c: 'g' | 'r'
  value: string
  end?: ReactNode
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3 border-0 bg-transparent px-0 py-3 text-left',
        onClick && 'cursor-pointer'
      )}
    >
      <Dot c={c} />
      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-[700] text-go-ink">
        {value}
      </span>
      {end && <span className="shrink-0 text-[0.8125rem] text-go-muted">{end}</span>}
      {onClick && <IconChevronRight size={18} className="shrink-0 text-go-hint" />}
    </Tag>
  )
}

function RouteCard(props: {
  from: string
  to: string
  toEnd?: ReactNode
  onFrom?: () => void
  onTo?: () => void
}) {
  return (
    <div className="mt-3 rounded-[20px] border border-solid border-go-line2 bg-white px-4">
      <RouteRow c="g" value={props.from} onClick={props.onFrom} />
      <div className="ml-[22px] h-px bg-go-line2" />
      <RouteRow c="r" value={props.to} end={props.toEnd} onClick={props.onTo} />
    </div>
  )
}

/** Tarif kartasi: 3D rasm, nomi, izoh, narx; tanlangani sariq ramkada */
function TariffCard({
  code,
  name,
  note,
  price,
  tag,
  active,
  disabled,
  onClick,
}: {
  code: string
  name: string
  note: string
  price?: string
  tag?: string | null
  active: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'relative flex w-[132px] shrink-0 cursor-pointer flex-col items-start rounded-[18px] border-2 border-solid px-2.5 pb-3 pt-2 text-left transition-colors',
        active
          ? 'border-go-gold bg-[#FFFBEB]'
          : 'border-transparent bg-[#F6F7F8] hover:bg-[#F0F1F3]',
        disabled && !active && 'opacity-60'
      )}
    >
      {tag && (
        <span className="absolute left-2 top-2 z-[1] rounded-md bg-go-soft px-1.5 py-0.5 text-[0.6875rem] font-[800] text-go-green">
          {tag}
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={tariffImage(code)}
        alt=""
        className="h-[66px] w-full object-contain mix-blend-multiply"
      />
      <span className="mt-1 text-[0.9375rem] font-[800] text-go-ink">{name}</span>
      <span className="text-[0.75rem] text-go-muted">{note}</span>
      {price && <span className="mt-1 text-[1rem] font-[900] text-go-ink">{price}</span>}
    </button>
  )
}

function Pill({
  children,
  on,
  onClick,
}: {
  children: ReactNode
  on?: boolean
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'span'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border-0 px-3.5 py-2.5 text-[0.8125rem] font-[700]',
        on ? 'bg-go-soft text-go-green' : 'bg-go-chip text-go-ink',
        onClick && 'cursor-pointer'
      )}
    >
      {children}
    </Tag>
  )
}

/** Pastga yopishgan sariq tugma (telefonda) */
function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[60] border-0 border-t border-solid border-go-line bg-white/[0.97] backdrop-blur lg:static lg:mt-5 lg:border-0 lg:bg-transparent"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto w-full max-w-[640px] px-4 pt-3 lg:px-0">{children}</div>
    </div>
  )
}

/* ───────────────────────── 1–2. Chaqirish ───────────────────────── */

function OrderView({ onCreated }: { onCreated: (o: RideOrder) => void }) {
  const qc = useQueryClient()
  const loc = useUserLocation()
  const ymaps = useYMaps(['geocode'])
  const [fromSel, setFromSel] = useState<Place | null>(null)
  const from: Place = fromSel ?? {
    address: '',
    lat: loc.lat ?? HOME[0],
    lng: loc.lng ?? HOME[1],
  }
  const [to, setTo] = useState<Place | null>(null)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [tariff, setTariff] = useState(ECONOMY)
  const [women, setWomen] = useState(false)
  const [comment, setComment] = useState('')
  const [editComment, setEditComment] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [recent] = useState<Place[]>(loadRecent)

  // Olib ketish joyining ko'cha nomi
  const needAddr = !from.address
  useEffect(() => {
    if (!needAddr) return
    let live = true
    reverseGeocode(from.lat, from.lng, ymaps).then((a) => {
      if (live) setFromSel({ address: shortAddress(a), lat: from.lat, lng: from.lng })
    })
    return () => {
      live = false
    }
  }, [needAddr, from.lat, from.lng, ymaps])

  const quoteKey = ['go', 'rides', 'quote', from.lat, from.lng, to?.lat, to?.lng, women]
  const quoteQ = useQuery({
    queryKey: quoteKey,
    queryFn: () => quoteTaxi(from, to!, women),
    enabled: !!to,
    retry: false,
    staleTime: 30_000,
  })
  const quote = quoteQ.data
  const tariffs: TaxiTariff[] = quote?.tariffs?.length
    ? quote.tariffs
    : quote
      ? [
          {
            code: ECONOMY,
            name: 'Oddiy',
            description: '',
            seats: 4,
            price: quote.price,
            nearby_drivers: quote.nearby_drivers,
            eta_min: null,
          },
        ]
      : []
  const chosen = tariffs.find((t) => t.code === tariff) || tariffs[0]

  const onPick = (p: PickedPlace) => {
    const place = { address: shortAddress(p.address), lat: p.lat, lng: p.lng }
    if (picking === 'from') setFromSel(place)
    else setTo(place)
  }

  const order = async () => {
    if (!to || !chosen || !from.address) return
    setOrdering(true)
    try {
      const o = await createTaxiOrder(from, to, chosen.price, comment.trim(), chosen.code, women)
      saveRecent(to)
      onCreated(o)
    } catch (e: any) {
      if (e instanceof TaxiError && e.code === 'PRICE_CHANGED') {
        qc.invalidateQueries({ queryKey: ['go', 'rides', 'quote'] })
        message.info('Narx yangilandi — qarab chiqing va yana bosing')
      } else if (e instanceof TaxiError && e.code === 'HAS_ACTIVE' && e.data) {
        onCreated(e.data)
      } else {
        if (e instanceof TaxiError && e.code === 'NO_WOMEN_DRIVERS') setWomen(false)
        message.error(e?.message || 'Xatolik')
      }
    } finally {
      setOrdering(false)
    }
  }

  const picker = (
    <LocationPicker
      open={picking !== null}
      onClose={() => setPicking(null)}
      onPick={onPick}
      initial={
        picking === 'to' && to ? { lat: to.lat, lng: to.lng } : { lat: from.lat, lng: from.lng }
      }
    />
  )
  const fromText = from.address || 'Manzil aniqlanmoqda…'

  /* ── 1. Qayerga boramiz? ── */
  if (!to) {
    const here: LatLng = [from.lat, from.lng]
    const places = recent.filter((p) => distKm(here, [p.lat, p.lng]) > 0.15).slice(0, 5)
    return (
      <>
        <TaxiHeader title="Taksi" sub={`Qayerdan: ${fromText}`} onSub={() => setPicking('from')} />
        <Body>
          <button
            type="button"
            onClick={() => setPicking('to')}
            className="relative mt-2 block h-[172px] w-full cursor-pointer overflow-hidden rounded-[24px] border-0 bg-[linear-gradient(135deg,#FFE68A_0%,#FFC93C_100%)] p-0 text-left shadow-[0_8px_24px_rgba(245,180,0,0.25)] lg:h-[200px]"
          >
            <span className="absolute left-[18px] top-[18px] max-w-[60%]">
              <span className="block text-[1.375rem] font-[900] leading-[1.15] tracking-[-0.3px] text-go-ink lg:text-[1.75rem]">
                Qayerga boramiz?
              </span>
              <span className="mt-1 block text-[0.8125rem] font-[500] text-[#7A5A00]">
                Narx oldindan ma&apos;lum, to&apos;lov naqd
              </span>
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/go/taxi_economy.webp"
              alt=""
              className="absolute -right-2 top-2 w-[150px] mix-blend-multiply lg:w-[200px]"
            />
            <span className="absolute inset-x-3 bottom-3 flex items-center gap-2.5 rounded-[14px] bg-white px-4 py-3.5 text-[1rem] font-[700] text-go-hint shadow-[0_4px_14px_rgba(0,0,0,0.08)]">
              <IconSearch size={20} className="text-go-ink" />
              Manzilni kiriting
            </span>
          </button>

          <Section title="Tariflar">
            <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
              {TARIFF_PREVIEW.map((t) => (
                <TariffCard
                  key={t.code}
                  code={t.code}
                  name={t.name}
                  note={t.note}
                  active={tariff === t.code}
                  onClick={() => setTariff(t.code)}
                />
              ))}
            </div>
          </Section>

          {places.length > 0 && (
            <Section title="Oxirgi joylar">
              <div>
                {places.map((p) => (
                  <button
                    key={`${p.lat},${p.lng}`}
                    type="button"
                    onClick={() => setTo(p)}
                    className="flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-go-line bg-transparent px-0 py-3 text-left"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-go-goldsoft text-[1.0625rem]">
                      🕘
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.9375rem] font-[700] text-go-ink">
                        {p.address}
                      </span>
                      {p.sub && (
                        <span className="block truncate text-[0.8125rem] text-go-muted">
                          {p.sub}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[0.75rem] text-go-hint">
                      {fmtKm(distKm(here, [p.lat, p.lng]))}
                    </span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          <button
            type="button"
            onClick={() => setPicking('to')}
            className="mt-2 flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-0 py-3 text-left"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-go-chip text-[1.0625rem]">
              📍
            </span>
            <span className="text-[0.9375rem] font-[700] text-go-ink">Xaritadan tanlash</span>
          </button>
        </Body>
        {picker}
      </>
    )
  }

  /* ── 2. Tarif, narx va chaqirish ── */
  const noDrivers = chosen && chosen.nearby_drivers === 0
  const ready = !!chosen && !quoteQ.isFetching && !!from.address
  return (
    <>
      <TaxiHeader title="Taksi" onBack={() => setTo(null)} />
      <Body>
        <MapCard from={[from.lat, from.lng]} to={[to.lat, to.lng]} />
        <RouteCard
          from={fromText}
          to={to.address}
          toEnd={quote ? `${fmtKm(quote.distance_km)} · ${quote.duration_min} daq` : null}
          onFrom={() => setPicking('from')}
          onTo={() => setPicking('to')}
        />

        <Section title="Tarif">
          {quoteQ.error ? (
            <div className="rounded-[14px] bg-[#FFF1F0] p-3.5 text-[0.9375rem] font-[600] text-[#C2410C]">
              {(quoteQ.error as Error).message}
            </div>
          ) : !tariffs.length ? (
            <div className="flex gap-2.5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[150px] w-[132px] rounded-[18px]" />
              ))}
            </div>
          ) : (
            <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
              {tariffs.map((t) => (
                <TariffCard
                  key={t.code}
                  code={t.code}
                  name={t.name}
                  note={t.nearby_drivers === 0 ? "Hozir yo'q" : t.description || `${t.seats} o'rin`}
                  price={fmtSum(t.price)}
                  tag={t.eta_min != null ? `${t.eta_min} daq` : null}
                  active={chosen?.code === t.code}
                  disabled={t.nearby_drivers === 0}
                  onClick={() => setTariff(t.code)}
                />
              ))}
            </div>
          )}
        </Section>

        <div className="mt-4 flex flex-wrap gap-2">
          <Pill>💵 Naqd</Pill>
          <Pill on={!!comment.trim()} onClick={() => setEditComment((v) => !v)}>
            💬 {comment.trim() ? 'Izoh ✓' : 'Izoh'}
          </Pill>
          {quote?.women_available && (
            <Pill on={women} onClick={() => setWomen((v) => !v)}>
              👩 Ayol haydovchi
              {quote.women_surcharge ? ` +${fmtSum(quote.women_surcharge)}` : ''}
              {women ? ' ✓' : ''}
            </Pill>
          )}
        </div>
        {editComment && (
          <input
            autoFocus
            value={comment}
            maxLength={300}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Masalan: darvoza oldida turaman"
            className="mt-3 h-12 w-full rounded-[14px] border-0 bg-go-chip px-4 text-[0.9375rem] outline-none"
          />
        )}
        {noDrivers && (
          <p className="m-0 mt-3 rounded-[12px] bg-[#FFF7ED] px-3.5 py-2.5 text-[0.8125rem] text-[#B45309]">
            Bu tarifda hozir yaqinda bo&apos;sh haydovchi yo&apos;q — baribir chaqirib
            ko&apos;rishingiz yoki boshqa tarifni tanlashingiz mumkin.
          </p>
        )}
      </Body>
      <BottomBar>
        <button
          type="button"
          disabled={!ready || ordering}
          onClick={order}
          className={cx(
            'flex min-h-[56px] w-full cursor-pointer items-center gap-2 rounded-[16px] border-0 bg-go-gold px-5 text-left text-go-ink transition-colors hover:bg-[#E5A800]',
            (!ready || ordering) && 'pointer-events-none opacity-50'
          )}
        >
          {ordering && (
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-t-transparent" />
          )}
          <span className="text-[1.0625rem] font-[900]">
            {chosen ? `${chosen.name} chaqirish` : 'Taksi chaqirish'}
          </span>
          {chosen && (
            <span className="ml-auto text-[0.9375rem] font-[700] opacity-85">
              {fmtSum(chosen.price)}
            </span>
          )}
        </button>
        <p className="m-0 mt-1.5 text-center text-[0.75rem] text-go-hint">
          Narx qat&apos;iy — yo&apos;lda o&apos;zgarmaydi
        </p>
      </BottomBar>
      {picker}
    </>
  )
}

/* ───────────────────────── 3–5. Safar ───────────────────────── */

function Plate({ plate }: { plate: string }) {
  const m = plate.trim().match(/^(\d{2})\s*(.+)$/)
  return (
    <span className="flex shrink-0 items-center gap-1.5 rounded-lg border-2 border-solid border-go-ink bg-white px-2 py-1 text-[0.9375rem] font-[800] tracking-[0.5px] text-go-ink">
      {m ? (
        <>
          <span className="border-0 border-r-2 border-solid border-go-ink pr-1.5 text-[0.8125rem]">
            {m[1]}
          </span>
          {m[2]}
        </>
      ) : (
        plate
      )}
    </span>
  )
}

function Action({
  icon,
  label,
  onClick,
  href,
  tone,
  busy,
}: {
  icon: string
  label: string
  onClick?: () => void
  href?: string
  tone?: 'gold' | 'red'
  busy?: boolean
}) {
  const cls = cx(
    'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-0 px-1 py-2.5 text-center text-[0.8125rem] font-[700] no-underline',
    tone === 'gold' ? 'bg-go-gold text-go-ink' : 'bg-go-chip',
    tone === 'red' ? 'text-go-red' : 'text-go-ink',
    busy && 'pointer-events-none opacity-50'
  )
  const inner = (
    <>
      <span className="text-[1.25rem] leading-none">{icon}</span>
      {label}
    </>
  )
  return href ? (
    <a href={href} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  )
}

/** Ovqat buyurtmasi kuzatuvidek qadamlar */
function Steps({ o }: { o: RideOrder }) {
  const steps = [
    { label: 'Buyurtma berildi', at: o.created_at, hint: '' },
    {
      label: "Haydovchi yo'lda",
      at: o.accepted_at,
      hint: o.status === 'SEARCHING' ? 'Yaqin haydovchilarga yuborildi' : '',
    },
    { label: 'Haydovchi yetib keldi', at: o.arrived_at, hint: '' },
    { label: "Yo'ldamiz", at: o.started_at, hint: '' },
    { label: `Yetib keldingiz · ${fmtSum(o.price)} naqd`, at: o.completed_at, hint: '' },
  ]
  const current = FINAL_STATUSES.includes(o.status) ? -1 : steps.findIndex((s) => !s.at)
  return (
    <div className="mt-3 rounded-[20px] border border-solid border-go-line2 bg-white px-4 py-2">
      {steps.map((s, i) => {
        const done = !!s.at
        const now = i === current
        return (
          <div key={s.label} className="flex items-start gap-3 py-2">
            <span
              className={cx(
                'mt-px flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[0.75rem] font-[800]',
                done
                  ? 'bg-go-bright text-white'
                  : now
                    ? 'bg-go-gold text-go-ink'
                    : 'bg-go-chip text-go-hint'
              )}
            >
              {done ? '✓' : i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={cx(
                  'block text-[0.9375rem] font-[700]',
                  done || now ? 'text-go-ink' : 'text-go-hint'
                )}
              >
                {s.label}
              </span>
              {(done ? hhmm(s.at) : now ? s.hint : '') && (
                <span className="block text-[0.75rem] text-go-muted">
                  {done ? hhmm(s.at) : s.hint}
                </span>
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function RideView({ initial, onNew }: { initial: RideOrder; onNew: () => void }) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['go', 'ride', initial.uuid],
    queryFn: () => fetchRide(initial.uuid),
    initialData: initial,
    refetchInterval: (query) =>
      query.state.data && FINAL_STATUSES.includes(query.state.data.status) ? false : 3000,
    refetchIntervalInBackground: true,
  })
  const o = q.data!
  const [busy, setBusy] = useState(false)
  const [stars, setStars] = useState(0)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (o.status !== 'SEARCHING') return
    const t = setInterval(() => setTick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [o.status])

  const set = (n: RideOrder) => qc.setQueryData(['go', 'ride', initial.uuid], n)

  const cancel = async () => {
    const msg =
      o.status === 'SEARCHING'
        ? "Qidiruvni to'xtatamizmi?"
        : "Haydovchi sizga yo'lda. Safarni bekor qilamizmi?"
    if (!window.confirm(msg)) return
    setBusy(true)
    try {
      set(await cancelRide(o.uuid))
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
      q.refetch()
    } finally {
      setBusy(false)
    }
  }

  const rate = async () => {
    setBusy(true)
    try {
      set(await rateRide(o.uuid, stars))
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }

  const sos = async () => {
    const call = window.confirm(
      `Xavf sezsangiz — ${o.sos_phone} ga qo'ng'iroq qiling. Operatorimizga ham safar ma'lumoti yuboriladi.\n\n«OK» — ${o.sos_phone} ga qo'ng'iroq, «Bekor» — faqat operatorga xabar.`
    )
    if (call) window.location.href = `tel:${o.sos_phone}`
    try {
      const r = await sosRide(o.uuid)
      if (!call)
        message.info(
          r.sent
            ? "Operatorga yuborildi. Siz bilan bog'lanamiz"
            : `Yuborib bo'lmadi — ${o.sos_phone} ga qo'ng'iroq qiling`
        )
    } catch {
      /* qo'ng'iroq asosiy */
    }
  }

  const leave = () => {
    if (window.history.length > 1) window.history.back()
    else window.location.href = '/'
  }

  const d = o.driver
  const car: LatLng | null = d && d.lat != null && d.lng != null ? [d.lat, d.lng] : null
  const from = pt(o.from)
  const to = pt(o.to)
  const active =
    !!d && (o.status === 'ACCEPTED' || o.status === 'ARRIVED' || o.status === 'IN_PROGRESS')
  const tariffName = o.tariff?.name || 'Oddiy'

  const map =
    o.status === 'IN_PROGRESS' ? (
      <MapCard to={to} car={car} dashed />
    ) : o.status === 'ACCEPTED' || o.status === 'ARRIVED' ? (
      <MapCard from={from} car={car} dashed />
    ) : (
      <MapCard from={from} to={to} height="h-[200px] lg:h-[260px]" />
    )

  let card: ReactNode
  if (o.status === 'SEARCHING') {
    const started = o.search ? new Date(o.search.started_at).getTime() : Date.now()
    const total = o.search?.timeout_sec || 180
    const pct = Math.min(100, ((Date.now() - started) / 1000 / total) * 100)
    card = (
      <>
        <div className="text-[1.3125rem] font-[900] tracking-[-0.3px] text-go-ink">
          Haydovchi qidirilmoqda…
        </div>
        <div className="mt-0.5 text-[0.8125rem] text-go-muted">
          {tariffName}
          {o.women_only ? ' · ayol haydovchi' : ''} · {fmtSum(o.price)} naqd
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded bg-go-chip">
          <div className="h-full rounded bg-go-gold transition-all" style={{ width: `${pct}%` }} />
        </div>
        <Button block variant="ghost" className="mt-4" loading={busy} onClick={cancel}>
          Bekor qilish
        </Button>
      </>
    )
  } else if (active && d) {
    const title =
      o.status === 'ACCEPTED'
        ? d.eta_min != null
          ? `${d.eta_min} daqiqada keladi`
          : "Haydovchi yo'lda"
        : o.status === 'ARRIVED'
          ? 'Haydovchi sizni kutyapti'
          : "Yo'ldamiz"
    card = (
      <>
        <div className="text-[1.3125rem] font-[900] tracking-[-0.3px] text-go-ink">{title}</div>
        <div className="mt-0.5 text-[0.8125rem] text-go-muted">
          {tariffName} · {d.car_color} {d.car_model}
        </div>
        <div className="my-3.5 flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-go-goldsoft text-[1.125rem] font-[900] text-go-ink">
            {(d.name || 'H').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.9375rem] font-[800] text-go-ink">{d.name}</span>
            <span className="block text-[0.8125rem] text-go-muted">
              {[
                d.rating > 0 ? `⭐ ${d.rating.toFixed(1).replace('.', ',')}` : null,
                `${d.trips_count} safar`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <Plate plate={d.plate} />
        </div>
        <div className={cx('grid gap-2', o.can_cancel ? 'grid-cols-3' : 'grid-cols-2')}>
          {d.phone ? (
            <Action icon="📞" label="Qo'ng'iroq" href={`tel:${d.phone}`} tone="gold" />
          ) : (
            <Action icon="📞" label="Qo'ng'iroq" tone="gold" busy />
          )}
          <Action icon="🛡️" label="Xavfsizlik" onClick={sos} tone="red" />
          {o.can_cancel && <Action icon="✕" label="Bekor" onClick={cancel} busy={busy} />}
        </div>
      </>
    )
  } else if (o.status === 'COMPLETED') {
    card = (
      <>
        <div className="text-[1.3125rem] font-[900] tracking-[-0.3px] text-go-ink">
          Yetib keldingiz! 🎉
        </div>
        <div className="mt-0.5 text-[0.875rem] text-go-muted">
          To&apos;lov: {fmtSum(o.price)} naqd. MilliyGo bilan yurganingiz uchun rahmat!
        </div>
        {o.can_rate ? (
          <>
            <p className="m-0 mt-4 text-center font-[700] text-go-ink">Safar qanday o&apos;tdi?</p>
            <div className="mt-1 flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i} yulduz`}
                  onClick={() => setStars(i)}
                  className={cx(
                    'cursor-pointer border-0 bg-transparent text-[2.25rem] leading-none',
                    i <= stars ? 'text-go-gold' : 'text-[#E5E7EB]'
                  )}
                >
                  ★
                </button>
              ))}
            </div>
            <Button
              block
              variant="gold"
              className="mt-3"
              loading={busy}
              disabled={!stars}
              onClick={rate}
            >
              Baholash
            </Button>
          </>
        ) : (
          <>
            {o.rating != null && (
              <p className="m-0 mt-4 text-center text-go-muted">Bahoingiz uchun rahmat! 🙏</p>
            )}
            <Button block variant="gold" className="mt-3" onClick={onNew}>
              Yana taksi chaqirish
            </Button>
          </>
        )}
      </>
    )
  } else {
    const expired = o.status === 'EXPIRED'
    card = (
      <>
        <div className="text-[1.3125rem] font-[900] tracking-[-0.3px] text-go-ink">
          {expired ? "Hozircha bo'sh haydovchi topilmadi 😔" : 'Safar bekor qilindi'}
        </div>
        <div className="mt-1 text-[0.875rem] text-go-muted">
          {expired
            ? "Hamma haydovchilar band. Bir-ikki daqiqadan keyin yana urinib ko'ring yoki boshqa tarifni tanlang."
            : o.cancelled_by === 'ADMIN'
              ? "Operator safarni bekor qildi. Savol bo'lsa, qo'llab-quvvatlashga yozing."
              : "Kerak bo'lsa, qayta chaqirasiz."}
        </div>
        <Button block variant="gold" className="mt-4" onClick={onNew}>
          Qayta chaqirish
        </Button>
      </>
    )
  }

  return (
    <>
      <TaxiHeader title={`Safar #${o.number}`} onBack={leave} />
      <Body>
        {map}
        <div className="mt-3 rounded-[20px] border border-solid border-go-line2 bg-white p-4 shadow-[0_4px_18px_rgba(0,0,0,0.05)]">
          {card}
        </div>
        <RouteCard from={o.from.address} to={o.to.address} />
        {o.status !== 'CANCELLED' && o.status !== 'EXPIRED' && <Steps o={o} />}
      </Body>
    </>
  )
}

/* ───────────────────────── Sahifa ───────────────────────── */

/** /taksi/ — shahar taksisi: chaqirish va safar kuzatish (SuperApp bilan bir xil API) */
export default function TaxiPage() {
  const hydrated = useHydrated()
  const { isAuthenticated, openLogin } = useSession()
  // undefined — foydalanuvchi hali tanlamagan: serverdagi faol safar ko'rsatiladi; null — yangi chaqirish
  const [picked, setPicked] = useState<RideOrder | null | undefined>(undefined)
  const activeQ = useQuery({
    queryKey: ['go', 'rides', 'active'],
    queryFn: fetchActiveRide,
    enabled: hydrated && isAuthenticated,
    retry: false,
    staleTime: 0,
  })
  const ride = picked !== undefined ? picked : (activeQ.data ?? null)
  const checked = !isAuthenticated || !activeQ.isLoading

  if (!hydrated || !checked)
    return (
      <>
        <TaxiHeader title="Taksi" />
        <Body>
          <Skeleton className="mt-2 h-[172px] rounded-[24px]" />
          <Skeleton className="mt-6 h-[150px] rounded-[18px]" />
        </Body>
      </>
    )

  if (!isAuthenticated)
    return (
      <>
        <TaxiHeader title="Taksi" />
        <Body>
          <div className="mt-2 rounded-[24px] bg-[linear-gradient(135deg,#FFE68A_0%,#FFC93C_100%)] p-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/go/taxi_economy.webp"
              alt=""
              className="mx-auto w-[160px] mix-blend-multiply"
            />
            <h2 className="m-0 mt-1 text-[1.25rem] font-[900] text-go-ink">
              Taksi chaqirish uchun kiring
            </h2>
            <p className="m-0 mt-1 text-[0.875rem] text-[#7A5A00]">
              Haydovchi siz bilan bog&apos;lanishi uchun telefon raqamingiz kerak.
            </p>
            <Button block className="mt-4" onClick={openLogin}>
              Kirish
            </Button>
          </div>
        </Body>
      </>
    )

  return ride ? (
    <RideView key={ride.uuid} initial={ride} onNew={() => setPicked(null)} />
  ) : (
    <OrderView onCreated={setPicked} />
  )
}
