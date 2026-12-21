import { Circle, Map, Placemark, Polyline, useYMaps } from '@pbe/react-yandex-maps'
import { message } from 'antd'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LocationService } from '@/services/location-service'
import {
  preciseAddress,
  resolveHit,
  reverseGeocode,
  suggestPlaces,
  type SuggestHit,
} from '../lib/geocode'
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
import { IconBack, IconSearch } from '../ui/icons'
import { Button, Skeleton } from '../ui/primitives'

/*
 * /taksi/ — Yandex Go uslubi (docs/taksi-sayt-v2-maket.html, egasi tasdiqlagan 2026-12-20).
 * Shahar ichi taksi — alohida xizmat (shaharlararo va pochta o'z sahifalarida).
 * xarita butun ekranda, pastda bitta panel (kompyuterda chapda suzuvchi panel).
 * 1) olib ketish joyi xaritani surib tanlanadi, «Qayerga borasiz?» + oxirgi joylar
 * 2) narx kartasi + «Taksi chaqirish · narx»  3) qidiruv  4) haydovchi yo'lda  5) yakun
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
const DESKTOP_PANEL = 432 // panel kengligi + chekka (kompyuterda xarita shu qismini ko'rsatmaydi)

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

export const fmtKm = (v: number) => `${v.toFixed(1).replace('.', ',')} km`

/** «Oʻzbekiston, Jizzax viloyati, G'allaorol, Mustaqillik ko'chasi, 14» → «Mustaqillik ko'chasi, 14» */
function shortAddress(a: string) {
  const parts = a
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const rest = parts.filter((p) => !/o[ʻ'`‘’]?zbekiston|viloyat|tuman/i.test(p))
  return (rest.length > 2 ? rest.slice(-2) : rest).join(', ') || a
}

/** Nuqta nomi: aniq manzil (uy, mashhur joy yonida, ko'cha) bo'lmasa — Yandex/OSM qisqartmasi */
async function placeName(lat: number, lng: number, ymaps?: any) {
  return (
    (await preciseAddress(lat, lng, ymaps)) || shortAddress(await reverseGeocode(lat, lng, ymaps))
  )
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

/* ───────────────────────── Xarita ───────────────────────── */

// Yo'l bo'yicha marshrut: Yandex route kalitda yopiq, shuning uchun OSRM (OpenStreetMap yo'llari).
// Keyin o'z OSRM serverimizga o'tkaziladi. Topilmasa — to'g'ri chiziq qoladi.
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving'
const roadCache = new globalThis.Map<string, LatLng[]>()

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

/** Chiziq nuqtalari: yo'l bo'yicha (kelguncha — to'g'ri chiziq); ~100 m aniqlikda qayta so'raladi */
function useRoadLine(a?: LatLng | null, b?: LatLng | null): LatLng[] | null {
  const key = a && b ? [a, b].map((p) => p.map((v) => v.toFixed(3)).join(',')).join(';') : ''
  const [road, setRoad] = useState<{ key: string; coords: LatLng[] } | null>(null)
  useEffect(() => {
    if (!a || !b || !key) return
    const ctl = new AbortController()
    roadRoute(a, b, ctl.signal)
      .then((coords) => {
        if (coords) setRoad({ key, coords })
      })
      .catch(() => {})
    return () => ctl.abort()
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!a || !b) return null
  return road && road.key === key ? [a, ...road.coords, b] : [a, b]
}

const MAP_OPTIONS = {
  suppressMapOpenBlock: true,
  maxZoom: 18,
  autoFitToViewport: 'always',
  yandexMapDisablePoiInteractivity: true,
  avoidFractionalZoom: false, // qidiruvda kamera silliq uzoqlashishi uchun
} as any

export function TaxiMap({
  insetLeft,
  pick,
  from,
  to,
  car,
  line,
  pulse,
  searchSince,
}: {
  insetLeft: number
  /** Olib ketish joyini tanlash: markazdagi belgi, xarita surilganda joy yangilanadi */
  pick?: { center: LatLng; onMove: () => void; onIdle: (c: LatLng) => void }
  from?: LatLng | null
  to?: LatLng | null
  car?: LatLng | null
  line?: { a: LatLng; b: LatLng; dashed?: boolean } | null
  pulse?: LatLng | null
  /** Qidiruv boshlangan vaqt (ms): kamera sekin uzoqlashadi — radius kengayotgani ko'rinadi */
  searchSince?: number | null
}) {
  const [map, setMap] = useState<any>(null)
  const roadLine = useRoadLine(line?.a, line?.b)
  const ymaps = useYMaps(['templateLayoutFactory'])
  // Radar (haydovchi qidirilmoqda): olib ketish nuqtasidan to'lqinlar va aylanuvchi nur
  const radarLayout = useMemo(
    () =>
      (ymaps as any)?.templateLayoutFactory?.createClass(
        '<div class="go-radar"><span class="ring"></span>' +
          '<span class="ring"></span><span class="ring"></span><span class="dot"></span></div>'
      ) || null,
    [ymaps]
  )
  const pickRef = useRef(pick)
  useEffect(() => {
    pickRef.current = pick
  })

  // Tanlash rejimi: xarita surilishi
  const picking = !!pick
  useEffect(() => {
    if (!map || !picking) return
    const begin = () => pickRef.current?.onMove()
    const end = () => pickRef.current?.onIdle(map.getCenter() as LatLng)
    map.events.add('actionbegin', begin)
    map.events.add('actionend', end)
    return () => {
      map.events.remove('actionbegin', begin)
      map.events.remove('actionend', end)
    }
  }, [map, picking])

  // Tashqaridan o'zgargan markaz (GPS, ro'yxatdan tanlash)
  const pc = pick?.center
  useEffect(() => {
    if (!map || !pc) return
    const cur = map.getCenter() as LatLng
    if (distKm(cur, pc) > 0.005) map.setCenter(pc, Math.max(map.getZoom(), 16), { duration: 250 })
  }, [map, pc?.[0], pc?.[1]]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nuqtalar sig'ishi (tanlash rejimidan tashqari)
  const pts = [from, to, car].filter(Boolean) as LatLng[]
  const fit = roadLine && roadLine.length > 2 ? [...pts, ...roadLine] : pts
  const key = JSON.stringify(pts) + (roadLine?.length ?? 0)
  useEffect(() => {
    if (!map || picking || !pts.length) return
    if (pts.length === 1) {
      map.setCenter(pts[0], 16, { duration: 250 })
      return
    }
    const lats = fit.map((p) => p[0])
    const lngs = fit.map((p) => p[1])
    map.setBounds(
      [
        [Math.min(...lats), Math.min(...lngs)],
        [Math.max(...lats), Math.max(...lngs)],
      ],
      { checkZoomRange: true, zoomMargin: [80, 48, 48, 48 + insetLeft], duration: 250 }
    )
  }, [map, picking, key, insetLeft]) // eslint-disable-line react-hooks/exhaustive-deps

  // Haydovchi qidirilmoqda: Yandex Go'dagidek kamera sekin uzoqlashadi (16 → 13, har 30 s da 1 daraja)
  useEffect(() => {
    if (!map || !pulse || searchSince == null || !Number.isFinite(searchSince)) return
    const step = () => {
      const sec = Math.max(0, (Date.now() - searchSince) / 1000)
      map.setCenter(pulse, Math.max(13, 16 - sec / 30), { duration: 2400 })
    }
    step()
    const t = setInterval(step, 2500)
    return () => clearInterval(t)
  }, [map, pulse?.[0], pulse?.[1], searchSince]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Map
      defaultState={{ center: pick?.center || pts[0] || HOME, zoom: 16 }}
      width="100%"
      height="100%"
      options={MAP_OPTIONS}
      instanceRef={(m: any) => {
        if (m && m !== map) setMap(m)
      }}
    >
      {pulse &&
        (radarLayout ? (
          <Placemark
            geometry={pulse}
            options={{
              iconLayout: radarLayout,
              iconShape: { type: 'Circle', coordinates: [0, 0], radius: 1 } as any,
              zIndex: 1,
            }}
          />
        ) : (
          <Circle
            geometry={[pulse, 260]}
            options={{
              fillColor: '#F5B40033',
              strokeColor: '#F5B400',
              strokeOpacity: 0.7,
              strokeWidth: 2,
            }}
          />
        ))}
      {line && roadLine && (
        <Polyline
          geometry={roadLine}
          options={{
            strokeColor: '#111111',
            strokeWidth: 4,
            strokeOpacity: 0.75,
            strokeStyle: line.dashed ? 'shortdash' : 'solid',
          }}
        />
      )}
      {from && <Placemark geometry={from} options={{ preset: 'islands#greenCircleDotIcon' }} />}
      {to && <Placemark geometry={to} options={{ preset: 'islands#redCircleDotIcon' }} />}
      {car && <Placemark geometry={car} options={{ preset: 'islands#yellowAutoCircleIcon' }} />}
    </Map>
  )
}

/** Markazdagi «Shu yerdan olib ketamiz» belgisi — uchi aynan xarita markazida */
function CenterPin({ moving, to }: { moving: boolean; to?: boolean }) {
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 z-[2] flex flex-col items-center transition-transform duration-150"
      style={{ transform: `translate(-50%, calc(-100% + 7px)) translateY(${moving ? -8 : 0}px)` }}
    >
      <span className="whitespace-nowrap rounded-[10px] bg-go-ink px-2.5 py-1.5 text-[0.8125rem] font-[700] text-white shadow-[0_2px_8px_rgba(0,0,0,0.2)]">
        {moving ? 'Joy tanlanmoqda…' : to ? 'Shu yerga boramiz' : 'Shu yerdan olib ketamiz'}
      </span>
      <span className="h-[22px] w-[3px] bg-go-ink" />
      <span
        className={cx(
          '-mt-0.5 h-[14px] w-[14px] rounded-full border-[3px] border-solid border-white shadow-[0_0_0_1px_rgba(0,0,0,0.2)]',
          to ? 'bg-go-red' : 'bg-go-bright'
        )}
      />
    </div>
  )
}

/* ───────────────────────── Ekran: xarita + panel ───────────────────────── */

function useDesktop() {
  const [d, setD] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const f = () => setD(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return d
}

function leavePage() {
  if (window.history.length > 1) window.history.back()
  else window.location.href = '/'
}

export function RoundBtn({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-go-ink shadow-[0_2px_10px_rgba(0,0,0,0.15)]"
    >
      {children}
    </button>
  )
}

function PreviewBadge() {
  const preview = useRidesConfig().data?.is_preview
  if (!preview) return null
  return (
    <span className="ml-1.5 rounded-md bg-go-goldsoft px-1.5 py-0.5 align-middle text-[0.6875rem] font-[800] text-go-goldtext">
      Sinov
    </span>
  )
}

export function Screen({
  map,
  overlay,
  onBack = leavePage,
  right,
  title = 'Taksi',
  children,
}: {
  map: (insetLeft: number) => ReactNode
  overlay?: ReactNode
  onBack?: () => void
  right?: ReactNode
  title?: string
  children: ReactNode
}) {
  const desktop = useDesktop()
  const sheetRef = useRef<HTMLDivElement>(null)
  const [sheetH, setSheetH] = useState(320)
  useEffect(() => {
    const el = sheetRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSheetH(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#F2F1EC]">
      <div className="absolute inset-x-0 top-0" style={{ bottom: desktop ? 0 : sheetH - 1 }}>
        {map(desktop ? DESKTOP_PANEL : 0)}
        {overlay}
      </div>

      {/* Telefon: suzuvchi tepa tugmalar */}
      <div
        className="absolute inset-x-3 z-[5] flex items-center gap-2 lg:hidden"
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}
      >
        <RoundBtn label="Orqaga" onClick={onBack}>
          <IconBack size={22} />
        </RoundBtn>
        <span className="rounded-full bg-white px-4 py-2.5 text-[0.9375rem] font-[800] text-go-ink shadow-[0_2px_10px_rgba(0,0,0,0.15)]">
          {title}
          <PreviewBadge />
        </span>
        {right && <span className="ml-auto">{right}</span>}
      </div>

      {/* Panel: telefonda pastda, kompyuterda chapda */}
      <div
        ref={sheetRef}
        className="absolute inset-x-0 bottom-0 z-[6] max-h-[80%] overflow-y-auto rounded-t-[24px] bg-white px-4 pt-2 shadow-[0_-6px_24px_rgba(0,0,0,0.12)] lg:bottom-auto lg:left-4 lg:right-auto lg:top-4 lg:max-h-[calc(100%-32px)] lg:w-[400px] lg:rounded-[20px] lg:px-5 lg:pt-5 lg:shadow-[0_6px_28px_rgba(0,0,0,0.14)]"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-3 h-1 w-[38px] rounded bg-[#D9DCE1] lg:hidden" />
        <div className="mb-4 hidden items-center gap-3 lg:flex">
          <RoundBtn label="Orqaga" onClick={onBack}>
            <IconBack size={20} />
          </RoundBtn>
          <h1 className="m-0 text-[1.5rem] font-[900] tracking-[-0.5px] text-go-ink">
            {title}
            <PreviewBadge />
          </h1>
          {right && <span className="ml-auto">{right}</span>}
        </div>
        {children}
      </div>
    </div>
  )
}

/* ───────────────────────── Kichik bo'laklar ───────────────────────── */

export const Dot = ({ c }: { c: 'g' | 'r' }) => (
  <span
    className={cx('h-2.5 w-2.5 shrink-0 rounded-full', c === 'g' ? 'bg-go-bright' : 'bg-go-red')}
  />
)

function RouteRow({
  c,
  label,
  value,
  onClick,
  end,
}: {
  c: 'g' | 'r'
  label?: string
  value: string
  onClick?: () => void
  end?: ReactNode
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3 border-0 bg-transparent px-0 py-2.5 text-left',
        onClick && 'cursor-pointer'
      )}
    >
      <Dot c={c} />
      <span className="min-w-0 flex-1">
        {label && <span className="block text-[0.6875rem] font-[600] text-go-hint">{label}</span>}
        <span className="block truncate text-[0.9375rem] font-[600] text-go-ink">{value}</span>
      </span>
      {end}
      {onClick && <span className="text-[1.125rem] text-go-hint">›</span>}
    </Tag>
  )
}

function RouteBox({
  from,
  to,
  onFrom,
  onTo,
  right,
}: {
  from: string
  to: string
  onFrom?: () => void
  onTo?: () => void
  right?: ReactNode
}) {
  return (
    <div className="rounded-[14px] border border-solid border-go-line2 px-3">
      <RouteRow c="g" label={onFrom ? 'Qayerdan' : undefined} value={from} onClick={onFrom} />
      <div className="ml-[22px] h-px bg-go-line2" />
      <RouteRow
        c="r"
        label={onTo ? 'Qayerga' : undefined}
        value={to}
        onClick={onTo}
        end={right && <b className="text-[0.9375rem] text-go-ink">{right}</b>}
      />
    </div>
  )
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h2 className="m-0 text-[1.375rem] font-[900] tracking-[-0.3px] text-go-ink">{children}</h2>
      {sub && <p className="m-0 mt-1 text-[0.875rem] text-go-muted">{sub}</p>}
    </>
  )
}

/** Tarif kartasi (Yandex Go'dagidek gorizontal qator): 3D rasm, nomi, narx yoki izoh */
function TariffCard({
  code,
  name,
  price,
  note,
  active,
  dim,
  onClick,
}: {
  code: string
  name: string
  price?: string
  note: string
  active: boolean
  dim?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex w-[104px] shrink-0 cursor-pointer flex-col items-start rounded-[16px] border-2 border-solid px-2 pb-2 pt-1.5 text-left transition-colors',
        active ? 'border-go-ink bg-white' : 'border-transparent bg-[#F6F7F8] hover:bg-[#F0F1F3]',
        dim && !active && 'opacity-55'
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={tariffImage(code)}
        alt=""
        className="h-[46px] w-full object-contain mix-blend-multiply"
      />
      <span className="mt-0.5 text-[0.8125rem] font-[800] text-go-ink">{name}</span>
      {price && <span className="text-[0.9375rem] font-[900] text-go-ink">{price}</span>}
      <span className="text-[0.6875rem] text-go-muted">{note}</span>
    </button>
  )
}

const TariffRow = ({ children }: { children: ReactNode }) => (
  <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] lg:-mx-5 lg:px-5">
    {children}
  </div>
)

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
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[14px] border-0 px-3 py-2.5 text-[0.8125rem] font-[700]',
        on ? 'bg-go-soft text-go-green' : 'bg-go-chip text-go-ink',
        onClick && 'cursor-pointer'
      )}
    >
      {children}
    </Tag>
  )
}

const IconGps = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="3.5" fill="currentColor" />
    <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="2" />
    <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" stroke="currentColor" strokeWidth="2" />
  </svg>
)

/* ───────────────────────── 1–2. Chaqirish ───────────────────────── */

/* ─────────── Manzil tanlash: asosiy xaritaning o'zida belgi + qidiruv paneli ─────────── */

type Target = 'from' | 'to'

function askGps(ok: (p: LatLng) => void) {
  if (!navigator.geolocation) return message.error("Joylashuvni aniqlab bo'lmadi")
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => ok([coords.latitude, coords.longitude]),
    () => message.error("Joylashuvni aniqlab bo'lmadi — xaritani surib belgilang"),
    { timeout: 10000, enableHighAccuracy: true }
  )
}

/** Xaritani surib joy tanlash: markazda belgi, pastda manzil va «Tayyor» */
function PinPicker({
  target,
  start,
  onDone,
  onBack,
  onSearch,
}: {
  target: Target
  start: Place
  onDone: (p: Place) => void
  onBack: () => void
  onSearch: () => void
}) {
  const ymaps = useYMaps(['geocode'])
  const [pos, setPos] = useState<LatLng>([start.lat, start.lng])
  const [addr, setAddr] = useState(start.address)
  const [moving, setMoving] = useState(false)
  const isTo = target === 'to'

  useEffect(() => {
    if (addr) return
    let live = true
    const t = setTimeout(() => {
      placeName(pos[0], pos[1], ymaps).then((a) => {
        if (live) setAddr(a)
      })
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [addr, pos, ymaps])

  const ready = !moving && !!addr
  return (
    <Screen
      onBack={onBack}
      map={(inset) => (
        <TaxiMap
          insetLeft={inset}
          pick={{
            center: pos,
            onMove: () => setMoving(true),
            onIdle: (c) => {
              setMoving(false)
              if (distKm(c, pos) > 0.005) {
                setPos(c)
                setAddr('')
              }
            },
          }}
        />
      )}
      overlay={<CenterPin moving={moving} to={isTo} />}
      right={
        <RoundBtn
          label="Mening joylashuvim"
          onClick={() =>
            askGps((p) => {
              setPos(p)
              setAddr('')
            })
          }
        >
          <IconGps />
        </RoundBtn>
      }
    >
      <Title sub="Xaritani suring — belgi turgan joy tanlanadi">
        {isTo ? 'Qayerga borasiz?' : 'Qayerdan olib ketamiz?'}
      </Title>
      <button
        type="button"
        onClick={onSearch}
        className="mt-3 flex w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 bg-go-chip px-4 py-3.5 text-left"
      >
        <Dot c={isTo ? 'r' : 'g'} />
        <span
          className={cx(
            'min-w-0 flex-1 truncate text-[1rem] font-[700]',
            ready ? 'text-go-ink' : 'text-go-hint'
          )}
        >
          {moving ? 'Joy tanlanmoqda…' : addr || 'Manzil aniqlanmoqda…'}
        </span>
        <IconSearch size={18} />
      </button>
      <button
        type="button"
        disabled={!ready}
        onClick={() => onDone({ address: addr, lat: pos[0], lng: pos[1] })}
        className={cx(
          'mt-3 flex min-h-[56px] w-full cursor-pointer items-center justify-center rounded-[16px] border-0 bg-go-gold px-5 text-[1.0625rem] font-[900] text-go-ink transition-colors hover:bg-[#E5A800]',
          !ready && 'pointer-events-none opacity-50'
        )}
      >
        Tayyor
      </button>
    </Screen>
  )
}

function PlaceRow({
  icon,
  title,
  sub,
  end,
  onClick,
}: {
  icon: ReactNode
  title: string
  sub?: string
  end?: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-go-line bg-transparent px-0.5 py-3 text-left"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-chip text-[1rem]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.9375rem] font-[600] text-go-ink">{title}</span>
        {sub && <span className="block truncate text-[0.8125rem] text-go-muted">{sub}</span>}
      </span>
      {end && <span className="shrink-0 text-[0.75rem] text-go-hint">{end}</span>}
    </button>
  )
}

/** Manzilni yozib topish: mashhur joylar (bazadan), topilmasa Yandex qidiruvi */
function SearchPanel({
  target,
  here,
  recent,
  onPick,
  onMap,
  onGps,
  onClose,
}: {
  target: Target
  here: LatLng
  recent: Place[]
  onPick: (p: Place) => void
  onMap: () => void
  onGps: () => void
  onClose: () => void
}) {
  const ymaps = useYMaps(['geocode'])
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{
    term: string
    list: Place[]
    hints: SuggestHit[]
  } | null>(null)
  const term = q.trim()

  useEffect(() => {
    if (term.length < 2) return
    let live = true
    const t = setTimeout(async () => {
      let list: Place[] = []
      const hintsP = suggestPlaces(term, here)
      try {
        const r = await LocationService.getPopularLocations({ search: term })
        list = (r?.data?.locations || [])
          .map((l) => ({
            address: l.name,
            sub: l.orientir ? `${l.address} (${l.orientir})` : l.address,
            lat: parseFloat(l.latitude),
            lng: parseFloat(l.longitude),
          }))
          .filter(validPlace)
      } catch {
        /* Yandex'ga o'tamiz */
      }
      const hints = await hintsP
      if (!list.length && !hints.length && ymaps?.geocode) {
        try {
          const g: any = await ymaps.geocode(term, {
            results: 6,
            boundedBy: [
              [HOME[0] - 0.25, HOME[1] - 0.35],
              [HOME[0] + 0.25, HOME[1] + 0.35],
            ],
          })
          g.geoObjects.each((o: any) => {
            const [lat, lng] = o.geometry.getCoordinates()
            list.push({
              address: o.properties.get('name'),
              sub: o.properties.get('description'),
              lat,
              lng,
            })
          })
        } catch {
          /* topilmadi */
        }
      }
      if (live) setFound({ term, list: list.filter(validPlace), hints })
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [term, ymaps]) // eslint-disable-line react-hooks/exhaustive-deps

  const searching = term.length >= 2
  const loading = searching && found?.term !== term
  const list = searching
    ? found?.term === term
      ? found.list
      : []
    : recent.filter((p) => distKm(here, [p.lat, p.lng]) > 0.15).slice(0, 6)
  const hints = (searching && found?.term === term ? found.hints : []).filter(
    (h) => !list.some((p) => p.address === h.address)
  )
  const pickHint = async (h: SuggestHit) => {
    const c = await resolveHit(h, ymaps)
    if (!c) return message.error("Bu joyni xaritada topib bo'lmadi — xaritadan belgilang")
    onPick({ address: h.address, sub: h.sub, lat: c[0], lng: c[1] })
  }

  return (
    <div className="absolute inset-0 z-[30] flex flex-col bg-white lg:bottom-4 lg:left-4 lg:right-auto lg:top-4 lg:w-[400px] lg:rounded-[20px] lg:shadow-[0_6px_28px_rgba(0,0,0,0.14)]">
      <div
        className="flex items-center gap-2 px-3 pb-2 lg:px-4 lg:pt-4"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          aria-label="Orqaga"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-go-ink"
        >
          <IconBack size={22} />
        </button>
        <div className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[14px] bg-go-chip px-3">
          <Dot c={target === 'to' ? 'r' : 'g'} />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={target === 'to' ? 'Qayerga borasiz?' : 'Qayerdan olib ketamiz?'}
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[1rem] font-[600] text-go-ink outline-none"
          />
          {q && (
            <button
              type="button"
              aria-label="Tozalash"
              onClick={() => setQ('')}
              className="cursor-pointer border-0 bg-transparent p-1 text-[1rem] text-go-hint"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 lg:px-5">
        <PlaceRow icon="📍" title="Xaritadan tanlash" onClick={onMap} />
        {target === 'from' && <PlaceRow icon="🎯" title="Mening joylashuvim" onClick={onGps} />}
        {loading && (
          <div className="mt-3 space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full rounded-[12px]" />
            ))}
          </div>
        )}
        {list.map((p) => (
          <PlaceRow
            key={`${p.lat},${p.lng},${p.address}`}
            icon={searching ? '📌' : '🕘'}
            title={p.address}
            sub={p.sub}
            end={fmtKm(distKm(here, [p.lat, p.lng]))}
            onClick={() => onPick(p)}
          />
        ))}
        {hints.map((h) => (
          <PlaceRow
            key={h.uri}
            icon="📌"
            title={h.address}
            sub={h.sub}
            onClick={() => pickHint(h)}
          />
        ))}
        {searching && !loading && !list.length && !hints.length && (
          <p className="m-0 mt-4 text-center text-[0.875rem] text-go-muted">
            Hech narsa topilmadi — «Xaritadan tanlash» orqali belgilang
          </p>
        )}
      </div>
    </div>
  )
}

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
  const [mode, setMode] = useState<{ kind: 'map' | 'search'; target: Target } | null>(null)
  const [moving, setMoving] = useState(false)
  const [tariff, setTariff] = useState(ECONOMY)
  const [women, setWomen] = useState(false)
  const [comment, setComment] = useState('')
  const [editComment, setEditComment] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [recent] = useState<Place[]>(loadRecent)

  // Olib ketish joyining ko'cha nomi (xarita to'xtaganda)
  const needAddr = !from.address
  useEffect(() => {
    if (!needAddr) return
    let live = true
    const t = setTimeout(() => {
      placeName(from.lat, from.lng, ymaps).then((a) => {
        if (live) setFromSel({ address: a, lat: from.lat, lng: from.lng })
      })
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [needAddr, from.lat, from.lng, ymaps])

  const quoteQ = useQuery({
    queryKey: ['go', 'rides', 'quote', from.lat, from.lng, to?.lat, to?.lng, women],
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

  const choose = (target: Target, p: Place) => {
    if (target === 'from') setFromSel(p)
    else setTo(p)
    setMode(null)
  }

  const gps = () => askGps(([lat, lng]) => setFromSel({ address: '', lat, lng }))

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

  const fromText = from.address || 'Manzil aniqlanmoqda…'

  // Xaritada belgi bilan tanlash — alohida oyna emas, shu xaritaning o'zi
  if (mode?.kind === 'map') {
    const t = mode.target
    const start: Place = t === 'to' ? (to ?? { address: '', lat: from.lat, lng: from.lng }) : from
    return (
      <PinPicker
        key={t}
        target={t}
        start={start}
        onDone={(p) => choose(t, p)}
        onBack={() => setMode(null)}
        onSearch={() => setMode({ kind: 'search', target: t })}
      />
    )
  }

  const picker = mode?.kind === 'search' && (
    <SearchPanel
      target={mode.target}
      here={[from.lat, from.lng]}
      recent={recent}
      onPick={(p) => {
        if (mode.target === 'to') saveRecent(p)
        choose(mode.target, p)
      }}
      onMap={() => setMode({ kind: 'map', target: mode.target })}
      onGps={() => {
        gps()
        setMode(null)
      }}
      onClose={() => setMode(null)}
    />
  )

  /* ── 1. Qayerga? ── */
  if (!to) {
    const here: LatLng = [from.lat, from.lng]
    const places = recent.filter((p) => distKm(here, [p.lat, p.lng]) > 0.15).slice(0, 4)
    return (
      <>
        <Screen
          map={(inset) => (
            <TaxiMap
              insetLeft={inset}
              pick={{
                center: here,
                onMove: () => setMoving(true),
                onIdle: (c) => {
                  setMoving(false)
                  if (distKm(c, here) > 0.005) setFromSel({ address: '', lat: c[0], lng: c[1] })
                },
              }}
            />
          )}
          overlay={<CenterPin moving={moving} />}
          right={
            <RoundBtn label="Mening joylashuvim" onClick={gps}>
              <IconGps />
            </RoundBtn>
          }
        >
          <div className="mb-3 flex items-center gap-2.5 px-0.5 text-[0.875rem]">
            <Dot c="g" />
            <b className="min-w-0 flex-1 truncate font-[600] text-go-ink">{fromText}</b>
            <button
              type="button"
              onClick={() => setMode({ kind: 'search', target: 'from' })}
              className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[0.8125rem] font-[700] text-go-blue"
            >
              O&apos;zgartirish
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMode({ kind: 'search', target: 'to' })}
            className="flex w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 bg-go-chip px-4 py-4 text-left"
          >
            <IconSearch size={20} />
            <span className="text-[1.0625rem] font-[700] text-go-hint">Qayerga borasiz?</span>
          </button>
          <div className="mt-1.5">
            {places.map((p) => (
              <button
                key={`${p.lat},${p.lng}`}
                type="button"
                onClick={() => setTo(p)}
                className="flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-go-line bg-transparent px-0.5 py-3 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-chip text-[1rem]">
                  🕘
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.9375rem] font-[600] text-go-ink">
                    {p.address}
                  </span>
                  {p.sub && (
                    <span className="block truncate text-[0.8125rem] text-go-muted">{p.sub}</span>
                  )}
                </span>
                <span className="shrink-0 text-[0.75rem] text-go-hint">
                  {fmtKm(distKm(here, [p.lat, p.lng]))}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMode({ kind: 'map', target: 'to' })}
              className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-0.5 py-3 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-chip text-[1rem]">
                📍
              </span>
              <span className="text-[0.9375rem] font-[600] text-go-ink">Xaritadan tanlash</span>
            </button>
          </div>
          <TariffRow>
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
          </TariffRow>
        </Screen>
        {picker}
      </>
    )
  }

  /* ── 2. Narx va chaqirish ── */
  return (
    <>
      <Screen
        onBack={() => setTo(null)}
        map={(inset) => (
          <TaxiMap
            insetLeft={inset}
            from={[from.lat, from.lng]}
            to={[to.lat, to.lng]}
            line={{ a: [from.lat, from.lng], b: [to.lat, to.lng] }}
          />
        )}
      >
        <RouteBox
          from={fromText}
          to={
            to.address === from.address
              ? `${to.address} · ${fmtKm(distKm([from.lat, from.lng], [to.lat, to.lng]))} nariroqda`
              : to.address
          }
          onFrom={() => setMode({ kind: 'map', target: 'from' })}
          onTo={() => setMode({ kind: 'map', target: 'to' })}
        />
        {quote && (
          <p className="m-0 mt-2 px-0.5 text-[0.8125rem] text-go-muted">
            {fmtKm(quote.distance_km)} · ~{quote.duration_min} daqiqa yo&apos;l
          </p>
        )}

        {quoteQ.error ? (
          <div className="mt-3 rounded-[14px] bg-[#FFF1F0] p-3.5 text-[0.9375rem] font-[600] text-[#C2410C]">
            {(quoteQ.error as Error).message}
          </div>
        ) : !tariffs.length ? (
          <div className="mt-3 flex gap-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[118px] w-[104px] rounded-[16px]" />
            ))}
          </div>
        ) : (
          <TariffRow>
            {tariffs.map((t) => (
              <TariffCard
                key={t.code}
                code={t.code}
                name={t.name}
                price={fmtSum(t.price)}
                note={
                  t.nearby_drivers === 0
                    ? "Hozir yo'q"
                    : t.eta_min != null
                      ? `${t.eta_min} daq`
                      : `${t.seats} o'rin`
                }
                active={chosen?.code === t.code}
                dim={t.nearby_drivers === 0}
                onClick={() => setTariff(t.code)}
              />
            ))}
          </TariffRow>
        )}

        <div className="-mx-4 mt-2.5 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-5 lg:px-5">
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
            className="mt-2.5 h-12 w-full rounded-[12px] border-0 bg-go-chip px-4 text-[0.9375rem] outline-none"
          />
        )}

        {chosen && chosen.nearby_drivers === 0 && (
          <p className="m-0 mt-2.5 rounded-[10px] bg-[#FFF7ED] px-3 py-2 text-[0.8125rem] text-[#B45309]">
            Bu tarifda hozir yaqinda bo&apos;sh haydovchi yo&apos;q — baribir chaqirib
            ko&apos;rishingiz yoki boshqa tarifni tanlashingiz mumkin.
          </p>
        )}

        <button
          type="button"
          disabled={!chosen || quoteQ.isFetching || ordering || !from.address}
          onClick={order}
          className={cx(
            'mt-3 flex min-h-[56px] w-full cursor-pointer flex-col items-center justify-center rounded-[16px] border-0 bg-go-gold px-5 leading-tight text-go-ink transition-colors hover:bg-[#E5A800]',
            (!chosen || quoteQ.isFetching || ordering || !from.address) &&
              'pointer-events-none opacity-50'
          )}
        >
          <span className="flex items-center gap-2 text-[1.0625rem] font-[900]">
            {ordering && (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-t-transparent" />
            )}
            Chaqirish
          </span>
          {chosen && (
            <span className="text-[0.8125rem] font-[600] opacity-75">
              {chosen.name} · {fmtSum(chosen.price)}
            </span>
          )}
        </button>
        <p className="m-0 mt-2 text-center text-[0.75rem] text-go-hint">
          Narx oldindan ma&apos;lum — yo&apos;lda o&apos;zgarmaydi
        </p>
      </Screen>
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
    'flex flex-col items-center justify-center gap-1 rounded-[14px] border-0 px-1 py-2.5 text-center text-[0.8125rem] font-[600] no-underline',
    tone === 'gold' ? 'bg-go-gold text-go-ink' : 'bg-go-chip',
    tone === 'red' ? 'text-go-red' : 'text-go-ink',
    busy && 'pointer-events-none opacity-50',
    'cursor-pointer'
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

  const d = o.driver
  const car: LatLng | null = d && d.lat != null && d.lng != null ? [d.lat, d.lng] : null
  const from = pt(o.from)
  const to = pt(o.to)
  const active =
    !!d && (o.status === 'ACCEPTED' || o.status === 'ARRIVED' || o.status === 'IN_PROGRESS')

  let mapProps: Omit<Parameters<typeof TaxiMap>[0], 'insetLeft'>
  if (o.status === 'SEARCHING')
    mapProps = {
      from,
      pulse: from,
      searchSince: o.search
        ? Date.parse(o.search.started_at)
        : o.created_at
          ? Date.parse(o.created_at)
          : null,
    }
  else if (o.status === 'ACCEPTED')
    mapProps = { from, car, line: car && from ? { a: car, b: from, dashed: true } : null }
  else if (o.status === 'ARRIVED') mapProps = { from, car }
  else if (o.status === 'IN_PROGRESS')
    mapProps = { to, car, line: car && to ? { a: car, b: to, dashed: true } : null }
  else mapProps = { from, to, line: from && to ? { a: from, b: to } : null }

  let body: ReactNode
  if (o.status === 'SEARCHING') {
    const started = o.search ? new Date(o.search.started_at).getTime() : Date.now()
    const total = o.search?.timeout_sec || 180
    const secs = Math.max(0, Math.floor((Date.now() - started) / 1000))
    const pct = Math.max(4, Math.min(100, (secs / total) * 100))
    const stage =
      secs < 25
        ? 'Eng yaqin haydovchilarga yubordik'
        : secs < 70
          ? 'Qidiruv radiusini kengaytiryapmiz…'
          : "Haydovchilar ko'rib chiqyapti — biroz sabr qiling"
    body = (
      <>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 text-[1.375rem] font-[900] tracking-[-0.3px] text-go-ink">
              Haydovchi qidirilmoqda
            </h2>
            <p className="m-0 mt-1 text-[0.875rem] text-go-muted">{stage}</p>
          </div>
          <span className="mt-0.5 shrink-0 rounded-full bg-go-chip px-3 py-1.5 text-[0.875rem] font-[800] tabular-nums text-go-ink">
            {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-go-chip">
          <div
            className="go-progress-run h-full rounded-full bg-go-gold transition-[width] duration-1000"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-go-chip px-3 py-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={tariffImage(o.tariff?.code || ECONOMY)}
            alt=""
            className="h-[40px] w-[64px] shrink-0 object-contain mix-blend-multiply"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-[800] text-go-ink">
              {o.tariff?.name || 'Oddiy'}
            </span>
            <span className="block text-[0.8125rem] text-go-muted">
              💵 Naqd{o.women_only ? ' · 👩 ayol haydovchi' : ''}
            </span>
          </span>
          <b className="shrink-0 text-[1.0625rem] font-[900] text-go-ink">{fmtSum(o.price)}</b>
        </div>

        <div className="mt-3 px-1">
          <div className="flex gap-3">
            <span className="flex w-2.5 flex-col items-center pt-[5px]">
              <Dot c="g" />
              <span className="my-1 w-px flex-1 bg-go-line2" />
            </span>
            <span className="min-w-0 flex-1 pb-3">
              <span className="block text-[0.6875rem] font-[600] text-go-hint">Qayerdan</span>
              <span className="line-clamp-2 text-[0.9375rem] font-[600] text-go-ink">
                {o.from.address}
              </span>
            </span>
          </div>
          <div className="flex gap-3">
            <span className="w-2.5 pt-[5px]">
              <Dot c="r" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] font-[600] text-go-hint">Qayerga</span>
              <span className="line-clamp-2 text-[0.9375rem] font-[600] text-go-ink">
                {o.to.address}
              </span>
            </span>
          </div>
        </div>
        {o.comment && (
          <p className="m-0 mt-2.5 rounded-[10px] bg-go-chip px-3 py-2 text-[0.8125rem] text-go-muted">
            💬 {o.comment}
          </p>
        )}

        <p className="m-0 mt-3 text-center text-[0.75rem] text-go-hint">
          Odatda 1–3 daqiqa ichida topiladi. Topilishi bilan shu yerda ko&apos;rasiz.
        </p>
        <Button block variant="ghost" className="mt-2.5" loading={busy} onClick={cancel}>
          Bekor qilish
        </Button>
      </>
    )
  } else if (active && d) {
    const [title, sub] =
      o.status === 'ACCEPTED'
        ? [
            d.eta_min != null ? `${d.eta_min} daqiqada keladi` : "Haydovchi yo'lda",
            `${o.tariff?.name || 'Oddiy'} · ${d.car_color} ${d.car_model}`,
          ]
        : o.status === 'ARRIVED'
          ? ['Haydovchi yetib keldi', `Sizni kutmoqda — ${d.car_color} ${d.car_model}`]
          : ["Yo'ldamiz", `Manzil: ${o.to.address}`]
    body = (
      <>
        <Title sub={sub}>{title}</Title>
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
          {o.can_cancel && <Action icon="✕" label="Bekor qilish" onClick={cancel} busy={busy} />}
        </div>
        <div className="mt-3.5 flex items-center justify-between border-0 border-t border-solid border-go-line pt-3 text-[0.875rem]">
          <span className="text-go-muted">To&apos;lov naqd</span>
          <b className="text-go-ink">{fmtSum(o.price)}</b>
        </div>
      </>
    )
  } else if (o.status === 'COMPLETED') {
    body = (
      <>
        <Title sub={`To'lov: ${fmtSum(o.price)} naqd. MilliyGo bilan yurganingiz uchun rahmat!`}>
          Yetib keldingiz! 🎉
        </Title>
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
    body = (
      <>
        <Title
          sub={
            expired
              ? "Hamma haydovchilar band. Bir-ikki daqiqadan keyin yana urinib ko'ring."
              : o.cancelled_by === 'ADMIN'
                ? "Operator safarni bekor qildi. Savol bo'lsa, qo'llab-quvvatlashga yozing."
                : "Kerak bo'lsa, qayta chaqirasiz."
          }
        >
          {expired ? "Hozircha bo'sh haydovchi topilmadi 😔" : 'Safar bekor qilindi'}
        </Title>
        <Button block variant="gold" className="mt-4" onClick={onNew}>
          Qayta chaqirish
        </Button>
      </>
    )
  }

  return <Screen map={(inset) => <TaxiMap insetLeft={inset} {...mapProps} />}>{body}</Screen>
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
      <Screen map={(inset) => <TaxiMap insetLeft={inset} />}>
        <Skeleton className="h-[52px] rounded-[14px]" />
        <Skeleton className="mt-3 h-[120px] rounded-[14px]" />
      </Screen>
    )

  if (!isAuthenticated)
    return (
      <Screen map={(inset) => <TaxiMap insetLeft={inset} />}>
        <div className="py-2 text-center">
          <div className="text-[2.5rem] leading-none">🚕</div>
          <h2 className="m-0 mt-2 text-[1.25rem] font-[900] text-go-ink">
            Taksi chaqirish uchun kiring
          </h2>
          <p className="m-0 mt-1 text-[0.875rem] text-go-muted">
            Haydovchi siz bilan bog&apos;lanishi uchun telefon raqamingiz kerak.
          </p>
          <Button block variant="gold" className="mt-4" onClick={openLogin}>
            Kirish
          </Button>
        </div>
      </Screen>
    )

  return ride ? (
    <RideView key={ride.uuid} initial={ride} onNew={() => setPicked(null)} />
  ) : (
    <OrderView onCreated={setPicked} />
  )
}
