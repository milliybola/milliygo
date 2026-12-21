import { message } from 'antd'
import { useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useHydrated, useSession, useUserLocation } from '../lib/session'
import {
  FINAL_STATUSES,
  SEAT_LABELS,
  TaxiError,
  cancelBooking,
  cancelRide,
  createBooking,
  createTripRequest,
  fetchBooking,
  fetchBookings,
  fetchRide,
  fetchTrip,
  fetchTrips,
  fmtSum,
  rateBooking,
  useRidesConfig,
  type IntercityBooking,
  type IntercityTrip,
  type Luggage,
  type RideCity,
  type RideOrder,
} from '../lib/taxi'
import { cx } from '../lib/utils'
import { IconBack } from '../ui/icons'
import { Button, Skeleton } from '../ui/primitives'
import { Dot, Screen, TaxiMap, Title, fmtKm } from './TaxiPage'

/*
 * /shaharlararo/ — alohida xizmat (docs/taksi-sayt-v2-maket.html, 2a–2c; egasi tasdiqlagan 2026-12-20).
 * 1) qidiruv: shahar → shahar, sana, necha kishi  2) qatnovlar ro'yxati (topilmasa — so'rov qoldirish)
 * 3) joy tanlash va band qilish  4) band qilish holati (tasdiq, haydovchi telefoni, bekor qilish, baho)
 * Narx va bo'sh joylarni sayt hisoblamaydi — doim serverdan.
 */

const TITLE = 'Shaharlararo'

type View =
  | { k: 'search' }
  | { k: 'list' }
  | { k: 'trip'; uuid: string }
  | { k: 'booking'; uuid: string }
  | { k: 'request' }
  | { k: 'requested'; uuid: string }

/* ───────────────────────── Yordamchilar ───────────────────────── */

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const MONTHS = [
  'yan',
  'fev',
  'mar',
  'apr',
  'may',
  'iyun',
  'iyul',
  'avg',
  'sen',
  'okt',
  'noy',
  'dek',
]

function dayLabel(date: string) {
  const today = ymd(new Date())
  const tomorrow = ymd(addDays(new Date(), 1))
  const [, m, d] = date.split('-').map(Number)
  const short = `${d}-${MONTHS[m - 1]}`
  return date === today ? `Bugun, ${short}` : date === tomorrow ? `Ertaga, ${short}` : short
}

const dayOf = (iso: string) => ymd(new Date(iso))

const hm = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const durText = (min: number | null | undefined) => {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `~${h} soat${m ? ` ${m} daq` : ''}` : `~${m} daq`
}

const LUGGAGE: { code: Luggage; label: string }[] = [
  { code: 'NONE', label: 'Yuksiz' },
  { code: 'SMALL', label: 'Kichik sumka' },
  { code: 'LARGE', label: 'Katta sumka' },
]

const SEAT_NAMES: Record<string, string> = {
  FRONT: 'Old',
  FRONT_MIDDLE: "Old o'rta",
  BACK_LEFT: 'Chap',
  BACK_MIDDLE: "O'rta",
  BACK_RIGHT: "O'ng",
  THIRD_LEFT: '3-qator chap',
  THIRD_MIDDLE: "3-qator o'rta",
  THIRD_RIGHT: "3-qator o'ng",
}

function Chip({
  on,
  onClick,
  children,
}: {
  on?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'shrink-0 cursor-pointer whitespace-nowrap rounded-full border-[1.5px] border-solid px-3.5 py-2 text-[0.875rem] font-[700]',
        on ? 'border-go-ink bg-go-ink text-white' : 'border-go-line2 bg-white text-go-ink'
      )}
    >
      {children}
    </button>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <p className="m-0 mb-2 mt-4 text-[0.8125rem] font-[700] text-go-muted">{children}</p>
}

function GoldButton({
  disabled,
  loading,
  onClick,
  children,
  sub,
}: {
  disabled?: boolean
  loading?: boolean
  onClick: () => void
  children: ReactNode
  sub?: ReactNode
}) {
  const off = disabled || loading
  return (
    <button
      type="button"
      disabled={off}
      onClick={onClick}
      className={cx(
        'mt-4 flex min-h-[56px] w-full cursor-pointer flex-col items-center justify-center rounded-[16px] border-0 bg-go-gold px-5 leading-tight text-go-ink transition-colors hover:bg-[#E5A800]',
        off && 'pointer-events-none opacity-50'
      )}
    >
      <span className="flex items-center gap-2 text-[1.0625rem] font-[900]">
        {loading && (
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-solid border-current border-t-transparent" />
        )}
        {children}
      </span>
      {sub && <span className="text-[0.8125rem] font-[600] opacity-75">{sub}</span>}
    </button>
  )
}

function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number
  min: number
  max: number
  onChange: (n: number) => void
  label: string
}) {
  const btn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-white text-[1.25rem] font-[800] text-go-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)] disabled:opacity-40'
  return (
    <div className="flex items-center justify-between rounded-[14px] bg-go-chip px-4 py-2.5">
      <span className="text-[0.9375rem] font-[700] text-go-ink">{label}</span>
      <span className="flex items-center gap-4">
        <button
          type="button"
          className={btn}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <b className="w-4 text-center text-[1.0625rem] text-go-ink">{value}</b>
        <button
          type="button"
          className={btn}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </span>
    </div>
  )
}

/** Shahar tanlash: butun ekran (kompyuterda — panel) ro'yxat */
function CityPicker({
  cities,
  exclude,
  title,
  onPick,
  onClose,
}: {
  cities: RideCity[]
  exclude?: number
  title: string
  onPick: (c: RideCity) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const list = cities.filter(
    (c) => c.id !== exclude && c.name.toLowerCase().includes(q.trim().toLowerCase())
  )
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
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={title}
          className="h-12 min-w-0 flex-1 rounded-[14px] border-0 bg-go-chip px-4 text-[1rem] font-[600] text-go-ink outline-none"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 lg:px-5">
        {list.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onPick(c)}
            className="flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-go-line bg-transparent px-0.5 py-3.5 text-left"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-chip text-[1rem]">
              🏙️
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-[700] text-go-ink">{c.name}</span>
              {c.region && <span className="block text-[0.8125rem] text-go-muted">{c.region}</span>}
            </span>
          </button>
        ))}
        {!list.length && (
          <p className="m-0 mt-6 text-center text-[0.875rem] text-go-muted">
            Bu shahar hozircha yo&apos;q
          </p>
        )}
      </div>
    </div>
  )
}

/* ───────────────────────── Qatnov kartasi ───────────────────────── */

function SeatDots({ total, free }: { total: number; free: number }) {
  return (
    <span className="flex gap-1" aria-label={`${free} ta bo'sh joy`}>
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          className={cx(
            'block h-2.5 w-2.5 rounded-[3px]',
            i < free ? 'bg-go-bright' : 'bg-[#D9DCE1]'
          )}
        />
      ))}
    </span>
  )
}

function Tag({ children, green }: { children: ReactNode; green?: boolean }) {
  return (
    <span
      className={cx(
        'rounded-md px-2 py-0.5 text-[0.75rem] font-[700]',
        green ? 'bg-[#E7F8EE] text-[#15803D]' : 'bg-go-chip text-go-muted'
      )}
    >
      {children}
    </span>
  )
}

function TripCard({ t, onClick }: { t: IntercityTrip; onClick: () => void }) {
  const d = t.driver
  return (
    <button
      type="button"
      onClick={onClick}
      className="mb-2.5 block w-full cursor-pointer rounded-[16px] border-[1.5px] border-solid border-go-line2 bg-white p-3.5 text-left transition-colors hover:border-go-ink"
    >
      <div className="flex items-baseline gap-2">
        <b className="text-[1.25rem] font-[900] text-go-ink">{hm(t.departure_at)}</b>
        {t.arrival_at && (
          <span className="text-[0.8125rem] text-go-muted">→ ~{hm(t.arrival_at)}</span>
        )}
        <b className="ml-auto text-[1.0625rem] font-[900] text-go-ink">{fmtSum(t.seat_price)}</b>
      </div>
      <div className="mt-2.5 flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-goldsoft text-[0.9375rem] font-[900] text-go-ink">
          {(d.name || 'H').charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 truncate text-[0.875rem] text-go-ink">
          <b>{d.name}</b>
          {d.rating > 0 ? ` · ⭐ ${d.rating.toFixed(1).replace('.', ',')}` : ''} ·{' '}
          {[d.car_color, d.car_model].filter(Boolean).join(' ')}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <SeatDots total={t.seats_total} free={t.seats_free} />
          <span className="text-[0.6875rem] text-go-hint">{t.seats_free} bo&apos;sh</span>
        </span>
      </div>
      {(t.instant_booking || t.has_ac) && (
        <div className="mt-2.5 flex gap-1.5">
          {t.instant_booking && <Tag green>⚡ Darhol tasdiq</Tag>}
          {t.has_ac && <Tag>❄️ Konditsioner</Tag>}
        </div>
      )}
    </button>
  )
}

/* ───────────────────────── O'rindiqlar sxemasi ───────────────────────── */

function SeatMap({
  total,
  taken,
  picked,
  onToggle,
}: {
  total: number
  taken: string[]
  picked: string[]
  onToggle: (l: string) => void
}) {
  const labels = SEAT_LABELS.slice(0, Math.min(total, SEAT_LABELS.length))
  const rows = [
    ['DRIVER', ...['FRONT_MIDDLE', 'FRONT'].filter((l) => labels.includes(l))],
    ['BACK_LEFT', 'BACK_MIDDLE', 'BACK_RIGHT'].filter((l) => labels.includes(l)),
    ['THIRD_LEFT', 'THIRD_MIDDLE', 'THIRD_RIGHT'].filter((l) => labels.includes(l)),
  ].filter((r) => r.length)

  return (
    <div className="rounded-[22px] border-[1.5px] border-solid border-go-line2 bg-[#FAFAF8] p-3">
      {rows.map((r, i) => (
        <div key={i} className="mb-2 flex gap-2 last:mb-0">
          {r.map((l) => {
            if (l === 'DRIVER')
              return (
                <div
                  key={l}
                  className="flex h-[58px] flex-1 flex-col items-center justify-center rounded-[14px] bg-go-chip text-[0.75rem] font-[700] text-go-hint"
                >
                  <span className="text-[1.125rem]">🛞</span>Haydovchi
                </div>
              )
            const busy = taken.includes(l)
            const on = picked.includes(l)
            return (
              <button
                key={l}
                type="button"
                disabled={busy}
                onClick={() => onToggle(l)}
                className={cx(
                  'flex h-[58px] flex-1 cursor-pointer flex-col items-center justify-center rounded-[14px] border-[1.5px] border-solid text-[0.75rem] font-[700]',
                  busy
                    ? 'cursor-not-allowed border-transparent bg-[#E5E7EB] text-go-hint'
                    : on
                      ? 'border-go-ink bg-go-gold text-go-ink'
                      : 'border-go-line2 bg-white text-go-ink'
                )}
              >
                <span className="text-[1.125rem] leading-none">{busy ? '·' : on ? '✓' : '+'}</span>
                {busy ? 'Band' : SEAT_NAMES[l] || l}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/* ───────────────────────── Ekranlar ───────────────────────── */

type MapFor = (a?: number | null, b?: number | null) => (inset: number) => ReactNode

function TripView({
  uuid,
  mapFor,
  fromId,
  toId,
  seats,
  fromName,
  toName,
  onBack,
  onBooked,
}: {
  uuid: string
  mapFor: MapFor
  fromId: number
  toId: number
  seats: number
  fromName: string
  toName: string
  onBack: () => void
  onBooked: (b: IntercityBooking) => void
}) {
  const { isAuthenticated, openLogin } = useSession()
  const loc = useUserLocation()
  const q = useQuery({
    queryKey: ['go', 'rides', 'trip', uuid],
    queryFn: () => fetchTrip(uuid),
    retry: false,
  })
  const t = q.data
  const [picked, setPicked] = useState<string[]>([])
  const [whole, setWhole] = useState(false)
  const [luggage, setLuggage] = useState<Luggage>('SMALL')
  const [pickup, setPickup] = useState(loc.address || fromName)
  const [drop, setDrop] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)

  const count = t ? (whole ? t.seats_total : picked.length || seats) : 0
  const price = t ? (whole ? t.whole_car_price : count * t.seat_price) : 0
  const canWhole = !!t && t.seats_free === t.seats_total
  const fits = !!t && (whole ? canWhole : count >= 1 && count <= t.seats_free)
  const ready = fits && pickup.trim().length > 2 && drop.trim().length > 2

  const toggle = (l: string) => {
    setWhole(false)
    setPicked((p) => (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]))
  }

  const book = async () => {
    if (!t) return
    if (!isAuthenticated) return openLogin()
    setBusy(true)
    try {
      const b = await createBooking({
        trip: t.uuid,
        seats: count,
        seat_labels: !whole && picked.length ? picked : undefined,
        whole_car: whole,
        luggage,
        pickup_address: pickup.trim(),
        drop_address: drop.trim(),
        comment: comment.trim(),
      })
      onBooked(b)
    } catch (e: any) {
      if (e instanceof TaxiError && ['SEAT_TAKEN', 'NO_SEATS'].includes(e.code)) {
        setPicked([])
        q.refetch()
      }
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title={TITLE} onBack={onBack} map={mapFor(fromId, toId)}>
      {!t ? (
        q.error ? (
          <p className="m-0 py-6 text-center text-go-muted">{(q.error as Error).message}</p>
        ) : (
          <>
            <Skeleton className="h-[30px] w-2/3 rounded-[10px]" />
            <Skeleton className="mt-3 h-[150px] rounded-[18px]" />
          </>
        )
      ) : (
        <>
          <Title
            sub={`${dayLabel(dayOf(t.departure_at))} ${hm(t.departure_at)} · ${t.driver.name} · ${[
              t.driver.car_color,
              t.driver.car_model,
            ]
              .filter(Boolean)
              .join(' ')}`}
          >
            Joy tanlang
          </Title>
          <div className="mt-3">
            <SeatMap
              total={t.seats_total}
              taken={t.taken_labels || []}
              picked={whole ? [] : picked}
              onToggle={toggle}
            />
          </div>
          <p className="m-0 mt-2 text-[0.75rem] text-go-hint">
            O&apos;rindiq tanlash shart emas — tanlamasangiz, {seats} ta joy band qilinadi.
          </p>

          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-5 lg:px-5">
            {canWhole && (
              <Chip
                on={whole}
                onClick={() => {
                  setWhole((v) => !v)
                  setPicked([])
                }}
              >
                🚗 Butun mashina
              </Chip>
            )}
            {LUGGAGE.map((l) => (
              <Chip key={l.code} on={luggage === l.code} onClick={() => setLuggage(l.code)}>
                {l.label}
              </Chip>
            ))}
          </div>

          <Label>Qayerdan olib ketsin</Label>
          <div className="flex items-center gap-2.5 rounded-[14px] bg-go-chip px-3.5">
            <Dot c="g" />
            <input
              value={pickup}
              onChange={(e) => setPickup(e.target.value)}
              placeholder={`${fromName}, ko'cha yoki mo'ljal`}
              className="h-12 min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] font-[600] text-go-ink outline-none"
            />
          </div>
          <div className="mt-2 flex items-center gap-2.5 rounded-[14px] bg-go-chip px-3.5">
            <Dot c="r" />
            <input
              value={drop}
              onChange={(e) => setDrop(e.target.value)}
              placeholder={`${toName}da qayerga — ko'cha yoki mo'ljal`}
              className="h-12 min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] font-[600] text-go-ink outline-none"
            />
          </div>
          <input
            value={comment}
            maxLength={300}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Izoh haydovchiga (ixtiyoriy)"
            className="mt-2 h-12 w-full rounded-[14px] border-0 bg-go-chip px-4 text-[0.9375rem] outline-none"
          />
          {t.note && (
            <p className="m-0 mt-2.5 rounded-[10px] bg-[#FFF7ED] px-3 py-2 text-[0.8125rem] text-[#B45309]">
              Haydovchidan: {t.note}
            </p>
          )}
          {!fits && !whole && (
            <p className="m-0 mt-2.5 text-[0.8125rem] font-[600] text-[#C2410C]">
              Bu qatnovda {t.seats_free} ta bo&apos;sh joy bor.
            </p>
          )}

          <GoldButton
            disabled={!ready}
            loading={busy}
            onClick={book}
            sub={`${fmtSum(price)} · naqd haydovchiga`}
          >
            {whole ? 'Butun mashinani band qilish' : `${count} o'rin band qilish`}
          </GoldButton>
          <p className="m-0 mt-2 text-center text-[0.75rem] text-go-hint">
            {t.instant_booking
              ? 'Darhol tasdiqlanadi'
              : 'Haydovchi tasdiqlagach, telefon raqami ko‘rinadi'}
          </p>
        </>
      )}
    </Screen>
  )
}

const BOOKING_HERO: Record<string, [string, string]> = {
  PENDING: ['⏳', 'Haydovchi tasdiqlashini kutyapmiz'],
  CONFIRMED: ['🎉', 'Joyingiz band qilindi'],
  REJECTED: ['😔', 'Haydovchi bu safar ololmaydi'],
  CANCELLED: ['✖️', 'Band qilish bekor qilindi'],
  COMPLETED: ['🏁', 'Yetib keldingiz'],
  NO_SHOW: ['⚠️', 'Qatnovga kelmadingiz'],
}

function BookingView({
  uuid,
  mapFor,
  onBack,
  onNew,
}: {
  uuid: string
  mapFor: MapFor
  onBack: () => void
  onNew: () => void
}) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['go', 'rides', 'booking', uuid],
    queryFn: () => fetchBooking(uuid),
    refetchInterval: (query) => {
      const s = query.state.data?.status
      return s === 'PENDING' || s === 'CONFIRMED' ? 8000 : false
    },
  })
  const b = q.data
  const [busy, setBusy] = useState(false)
  const [stars, setStars] = useState(0)

  const set = (n: IntercityBooking) => {
    qc.setQueryData(['go', 'rides', 'booking', uuid], n)
    qc.invalidateQueries({ queryKey: ['go', 'rides', 'bookings'] })
  }
  const cancel = async () => {
    if (!window.confirm('Band qilishni bekor qilamizmi?')) return
    setBusy(true)
    try {
      set(await cancelBooking(uuid))
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }
  const rate = async () => {
    setBusy(true)
    try {
      set(await rateBooking(uuid, stars))
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }

  const t = b?.trip
  const [icon, head] = (b && BOOKING_HERO[b.status]) || ['🚗', b?.status_label || '']
  return (
    <Screen title={TITLE} onBack={onBack} map={mapFor(t?.from_city.id, t?.to_city.id)}>
      {!b || !t ? (
        <>
          <Skeleton className="h-[30px] w-2/3 rounded-[10px]" />
          <Skeleton className="mt-3 h-[140px] rounded-[18px]" />
        </>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <span className="text-[2rem] leading-none">{icon}</span>
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-[1.25rem] font-[900] text-go-ink">{head}</h2>
              <p className="m-0 mt-1 text-[0.875rem] text-go-muted">
                {b.status === 'PENDING' && b.confirm_deadline
                  ? `Odatda tez javob beradi · ${hm(b.confirm_deadline)} gacha`
                  : b.status === 'REJECTED' || b.status === 'CANCELLED'
                    ? b.cancel_reason || 'Boshqa qatnovni tanlab ko‘ring'
                    : `${t.from_city.name} → ${t.to_city.name}`}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-[16px] bg-go-chip p-3.5">
            <div className="flex items-baseline gap-2">
              <b className="text-[1.0625rem] font-[900] text-go-ink">
                {dayLabel(dayOf(t.departure_at))} · {hm(t.departure_at)}
              </b>
              <b className="ml-auto text-[1.0625rem] font-[900] text-go-ink">{fmtSum(b.price)}</b>
            </div>
            <p className="m-0 mt-1 text-[0.8125rem] text-go-muted">
              {t.from_city.name} → {t.to_city.name} ·{' '}
              {b.whole_car ? 'butun mashina' : `${b.seats} o'rin`}
              {b.seat_labels?.length
                ? ` (${b.seat_labels.map((l) => SEAT_NAMES[l] || l).join(', ')})`
                : ''}{' '}
              · 💵 naqd
            </p>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-go-goldsoft font-[900] text-go-ink">
                {(t.driver.name || 'H').charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 text-[0.875rem] text-go-ink">
                <b>{t.driver.name}</b>
                <span className="block text-[0.8125rem] text-go-muted">
                  {[t.driver.car_color, t.driver.car_model].filter(Boolean).join(' ')}
                  {b.plate ? ` · ${b.plate}` : ''}
                </span>
              </span>
              {b.driver_phone && (
                <a
                  href={`tel:${b.driver_phone}`}
                  className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-go-bright px-4 text-[0.875rem] font-[800] text-white no-underline"
                >
                  📞 Qo&apos;ng&apos;iroq
                </a>
              )}
            </div>
          </div>

          <div className="mt-3 px-1 text-[0.875rem] text-go-ink">
            <div className="flex items-center gap-2.5 py-1">
              <Dot c="g" />
              <span className="truncate">{b.pickup_address}</span>
            </div>
            <div className="flex items-center gap-2.5 py-1">
              <Dot c="r" />
              <span className="truncate">{b.drop_address}</span>
            </div>
          </div>

          {b.can_rate && (
            <div className="mt-3 rounded-[16px] border-[1.5px] border-solid border-go-line2 p-3.5 text-center">
              <p className="m-0 text-[0.9375rem] font-[800] text-go-ink">
                Safar qanday o&apos;tdi?
              </p>
              <div className="mt-2 flex justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setStars(n)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-[1.75rem] leading-none"
                  >
                    {n <= stars ? '⭐' : '☆'}
                  </button>
                ))}
              </div>
              <Button
                block
                variant="gold"
                className="mt-3"
                disabled={!stars}
                loading={busy}
                onClick={rate}
              >
                Baholash
              </Button>
            </div>
          )}

          {b.can_cancel ? (
            <Button block variant="ghost" className="mt-3" loading={busy} onClick={cancel}>
              Bekor qilish
            </Button>
          ) : (
            <Button block variant="ghost" className="mt-3" onClick={onNew}>
              Yangi qatnov qidirish
            </Button>
          )}
        </>
      )}
    </Screen>
  )
}

const WINDOWS = [
  { key: 'morning', label: 'Ertalab', sub: '06–10', from: 6, until: 10 },
  { key: 'day', label: 'Kunduzi', sub: '10–15', from: 10, until: 15 },
  { key: 'evening', label: 'Kechqurun', sub: '15–21', from: 15, until: 21 },
  { key: 'any', label: 'Farqi yo‘q', sub: '06–21', from: 6, until: 21 },
]

function RequestView({
  mapFor,
  from,
  to,
  date,
  seats,
  priceRange,
  onBack,
  onDone,
}: {
  mapFor: MapFor
  from: RideCity
  to: RideCity
  date: string
  seats: number
  priceRange: { min: number; max: number; rec: number } | null
  onBack: () => void
  onDone: (o: RideOrder) => void
}) {
  const { isAuthenticated, openLogin } = useSession()
  const loc = useUserLocation()
  const [win, setWin] = useState('any')
  const [n, setN] = useState(seats)
  const [luggage, setLuggage] = useState<Luggage>('SMALL')
  const [price, setPrice] = useState(String(priceRange?.rec || ''))
  const [pickup, setPickup] = useState(loc.address || '')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)

  const p = Number(price) || 0
  const inRange = !priceRange || (p >= priceRange.min && p <= priceRange.max)

  const send = async () => {
    if (!isAuthenticated) return openLogin()
    const w = WINDOWS.find((x) => x.key === win)!
    const [y, m, d] = date.split('-').map(Number)
    const now = new Date()
    let a = new Date(y, m - 1, d, w.from)
    const b = new Date(y, m - 1, d, w.until)
    if (a < now) a = new Date(now.getTime() + 10 * 60 * 1000)
    if (b <= a) return message.error('Bu vaqt oralig‘i o‘tib ketgan — boshqasini tanlang')
    setBusy(true)
    try {
      const o = await createTripRequest({
        from_city: from.id,
        to_city: to.id,
        window_from: a.toISOString(),
        window_until: b.toISOString(),
        seats: n,
        luggage,
        price: p,
        comment: comment.trim(),
        pickup_address: pickup.trim(),
      })
      onDone(o)
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen title={TITLE} onBack={onBack} map={mapFor(from.id, to.id)}>
      <Title sub={`${from.name} → ${to.name} · ${dayLabel(date)}`}>So&apos;rov qoldirish</Title>
      <p className="m-0 mt-2 text-[0.8125rem] text-go-muted">
        So&apos;rovingizni yo&apos;nalishdagi haydovchilar ko&apos;radi. Kimdir olsa — darhol xabar
        beramiz.
      </p>
      <Label>Qaysi vaqtda</Label>
      <div className="grid grid-cols-2 gap-2">
        {WINDOWS.map((w) => (
          <button
            key={w.key}
            type="button"
            onClick={() => setWin(w.key)}
            className={cx(
              'cursor-pointer rounded-[14px] border-[1.5px] border-solid px-3 py-2.5 text-left',
              win === w.key ? 'border-go-ink bg-go-goldsoft' : 'border-go-line2 bg-white'
            )}
          >
            <b className="block text-[0.9375rem] text-go-ink">{w.label}</b>
            <span className="text-[0.75rem] text-go-muted">{w.sub}</span>
          </button>
        ))}
      </div>
      <Label>Necha kishi</Label>
      <Stepper label="Yo'lovchilar" value={n} min={1} max={7} onChange={setN} />
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-5 lg:px-5">
        {LUGGAGE.map((l) => (
          <Chip key={l.code} on={luggage === l.code} onClick={() => setLuggage(l.code)}>
            {l.label}
          </Chip>
        ))}
      </div>
      <Label>Bir o&apos;rin uchun narxingiz</Label>
      <div className="flex items-center gap-2 rounded-[14px] bg-go-chip px-4">
        <input
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 7))}
          className="h-12 min-w-0 flex-1 border-0 bg-transparent text-[1.0625rem] font-[800] text-go-ink outline-none"
        />
        <span className="text-[0.875rem] font-[700] text-go-muted">so&apos;m</span>
      </div>
      {priceRange && (
        <p
          className={cx(
            'm-0 mt-1.5 text-[0.75rem]',
            inRange ? 'text-go-hint' : 'font-[700] text-[#C2410C]'
          )}
        >
          Ruxsat etilgan: {fmtSum(priceRange.min)} – {fmtSum(priceRange.max)}
        </p>
      )}
      <input
        value={pickup}
        onChange={(e) => setPickup(e.target.value)}
        placeholder={`${from.name}da qayerdan olib ketsin (ixtiyoriy)`}
        className="mt-3 h-12 w-full rounded-[14px] border-0 bg-go-chip px-4 text-[0.9375rem] outline-none"
      />
      <input
        value={comment}
        maxLength={300}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Izoh (ixtiyoriy)"
        className="mt-2 h-12 w-full rounded-[14px] border-0 bg-go-chip px-4 text-[0.9375rem] outline-none"
      />
      <GoldButton
        disabled={!p || !inRange}
        loading={busy}
        onClick={send}
        sub={p ? `${fmtSum(p * n)} · ${n} o'rin · naqd` : undefined}
      >
        So&apos;rovni yuborish
      </GoldButton>
    </Screen>
  )
}

function RequestedView({
  uuid,
  onBack,
  onNew,
}: {
  uuid: string
  onBack: () => void
  onNew: () => void
}) {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['go', 'ride', uuid],
    queryFn: () => fetchRide(uuid),
    refetchInterval: (query) =>
      query.state.data && FINAL_STATUSES.includes(query.state.data.status) ? false : 8000,
  })
  const o = q.data
  const [busy, setBusy] = useState(false)
  const cancel = async () => {
    if (!window.confirm("So'rovni bekor qilamizmi?")) return
    setBusy(true)
    try {
      qc.setQueryData(['go', 'ride', uuid], await cancelRide(uuid))
    } catch (e: any) {
      message.error(e?.message || 'Xatolik')
    } finally {
      setBusy(false)
    }
  }
  const d = o?.driver
  return (
    <Screen title={TITLE} onBack={onBack} map={(inset) => <TaxiMap insetLeft={inset} />}>
      {!o ? (
        <Skeleton className="h-[120px] rounded-[18px]" />
      ) : (
        <>
          <div className="flex items-start gap-3">
            <span className="text-[2rem] leading-none">
              {o.status === 'SEARCHING' ? '📣' : d ? '🎉' : '✖️'}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="m-0 text-[1.25rem] font-[900] text-go-ink">
                {o.status === 'SEARCHING' ? "So'rovingiz haydovchilarda" : o.status_label}
              </h2>
              <p className="m-0 mt-1 text-[0.875rem] text-go-muted">
                {o.status === 'SEARCHING'
                  ? 'Haydovchi olishi bilan xabar beramiz'
                  : `${fmtSum(o.price)} · naqd`}
              </p>
            </div>
          </div>
          {d && (
            <div className="mt-4 flex items-center gap-2.5 rounded-[16px] bg-go-chip p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-go-goldsoft font-[900] text-go-ink">
                {(d.name || 'H').charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 text-[0.875rem] text-go-ink">
                <b>{d.name}</b>
                <span className="block text-[0.8125rem] text-go-muted">
                  {d.car_color} {d.car_model} · {d.plate}
                </span>
              </span>
              {d.phone && (
                <a
                  href={`tel:${d.phone}`}
                  className="flex h-10 shrink-0 items-center rounded-full bg-go-bright px-4 text-[0.875rem] font-[800] text-white no-underline"
                >
                  📞
                </a>
              )}
            </div>
          )}
          {o.can_cancel ? (
            <Button block variant="ghost" className="mt-3" loading={busy} onClick={cancel}>
              So&apos;rovni bekor qilish
            </Button>
          ) : (
            <Button block variant="ghost" className="mt-3" onClick={onNew}>
              Yangi qidiruv
            </Button>
          )}
        </>
      )}
    </Screen>
  )
}

/* ───────────────────────── Sahifa ───────────────────────── */

/** /shaharlararo/ — qatnov qidirish, joy band qilish, so'rov qoldirish */
export default function IntercityPage() {
  const hydrated = useHydrated()
  const { isAuthenticated } = useSession()
  const cfgQ = useRidesConfig()
  const cfg = cfgQ.data
  const cities = cfg?.cities || []
  const routes = cfg?.routes || []

  const [view, setView] = useState<View>({ k: 'search' })
  const [fromId, setFromId] = useState<number | null>(null)
  const [toId, setToId] = useState<number | null>(null)
  const [date, setDate] = useState(() => ymd(new Date()))
  const [seats, setSeats] = useState(1)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [part, setPart] = useState<'all' | 'morning' | 'day' | 'evening'>('all')

  // Standart yo'nalish: uy shahri → u bilan yo'li bor birinchi shahar
  const homeId = cfg?.home_city?.id ?? cities[0]?.id ?? null
  const fId = fromId ?? homeId
  const linked = (a: number | null, b: number) =>
    routes.some((r) => (r.city_a === a && r.city_b === b) || (r.city_a === b && r.city_b === a))
  const tId = toId ?? cities.find((c) => c.id !== fId && linked(fId, c.id))?.id ?? null
  const from = cities.find((c) => c.id === fId) || null
  const to = cities.find((c) => c.id === tId) || null
  const route =
    from && to
      ? routes.find(
          (r) =>
            (r.city_a === from.id && r.city_b === to.id) ||
            (r.city_a === to.id && r.city_b === from.id)
        ) || null
      : null

  const tripsQ = useQuery({
    queryKey: ['go', 'rides', 'trips', fId, tId, date, seats],
    queryFn: () => fetchTrips(fId!, tId!, date, seats),
    enabled: view.k === 'list' && !!fId && !!tId,
    retry: false,
  })
  const bookingsQ = useQuery({
    queryKey: ['go', 'rides', 'bookings'],
    queryFn: fetchBookings,
    enabled: hydrated && isAuthenticated,
    retry: false,
  })
  const activeBookings = (bookingsQ.data || []).filter((b) =>
    ['PENDING', 'CONFIRMED'].includes(b.status)
  )

  const mapFor: MapFor = (a, b) =>
    function MapView(inset: number) {
      const A = cities.find((c) => c.id === a)
      const B = cities.find((c) => c.id === b)
      return (
        <TaxiMap
          insetLeft={inset}
          from={A ? [A.lat, A.lng] : null}
          to={B ? [B.lat, B.lng] : null}
          line={A && B ? { a: [A.lat, A.lng], b: [B.lat, B.lng] } : null}
        />
      )
    }
  const map = mapFor(fId, tId)

  if (!hydrated || cfgQ.isLoading)
    return (
      <Screen title={TITLE} map={(inset) => <TaxiMap insetLeft={inset} />}>
        <Skeleton className="h-[96px] rounded-[14px]" />
        <Skeleton className="mt-3 h-[44px] rounded-[14px]" />
      </Screen>
    )

  if (cfg && !cfg.intercity_enabled)
    return (
      <Screen title={TITLE} map={(inset) => <TaxiMap insetLeft={inset} />}>
        <div className="py-3 text-center">
          <div className="text-[2.5rem] leading-none">🛣️</div>
          <h2 className="m-0 mt-2 text-[1.25rem] font-[900] text-go-ink">Tez orada ochiladi</h2>
          <p className="m-0 mt-1 text-[0.875rem] text-go-muted">
            Shaharlararo qatnovlar hali ishga tushmadi.
          </p>
        </div>
      </Screen>
    )

  const back = () => setView({ k: 'search' })

  if (view.k === 'trip' && from && to)
    return (
      <TripView
        uuid={view.uuid}
        mapFor={mapFor}
        fromId={from.id}
        toId={to.id}
        seats={seats}
        fromName={from.name}
        toName={to.name}
        onBack={() => setView({ k: 'list' })}
        onBooked={(b) => {
          bookingsQ.refetch()
          setView({ k: 'booking', uuid: b.uuid })
        }}
      />
    )
  if (view.k === 'booking')
    return <BookingView uuid={view.uuid} mapFor={mapFor} onBack={back} onNew={back} />
  if (view.k === 'request' && from && to)
    return (
      <RequestView
        mapFor={mapFor}
        from={from}
        to={to}
        date={date}
        seats={seats}
        priceRange={
          route
            ? {
                min: route.seat_price_min,
                max: route.seat_price_max,
                rec: route.seat_price_recommended,
              }
            : null
        }
        onBack={() => setView({ k: 'list' })}
        onDone={(o) => setView({ k: 'requested', uuid: o.uuid })}
      />
    )
  if (view.k === 'requested') return <RequestedView uuid={view.uuid} onBack={back} onNew={back} />

  /* ── 2b. Qatnovlar ── */
  if (view.k === 'list') {
    const all = tripsQ.data || []
    const hour = (t: IntercityTrip) => new Date(t.departure_at).getHours()
    const list = all.filter((t) =>
      part === 'all'
        ? true
        : part === 'morning'
          ? hour(t) < 10
          : part === 'day'
            ? hour(t) >= 10 && hour(t) < 16
            : hour(t) >= 16
    )
    return (
      <Screen title={TITLE} onBack={back} map={map}>
        <Title sub={`${dayLabel(date)} · ${seats} kishi`}>
          {from?.name} → {to?.name}
        </Title>
        <div className="-mx-4 mb-3 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-5 lg:px-5">
          {(
            [
              ['all', 'Hammasi'],
              ['morning', 'Erta tong'],
              ['day', 'Kunduzi'],
              ['evening', 'Kechqurun'],
            ] as const
          ).map(([k, l]) => (
            <Chip key={k} on={part === k} onClick={() => setPart(k)}>
              {l}
            </Chip>
          ))}
        </div>
        {tripsQ.isLoading ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="mb-2.5 h-[112px] rounded-[16px]" />)
        ) : tripsQ.error ? (
          <p className="m-0 py-4 text-center text-go-muted">{(tripsQ.error as Error).message}</p>
        ) : list.length ? (
          list.map((t) => (
            <TripCard key={t.uuid} t={t} onClick={() => setView({ k: 'trip', uuid: t.uuid })} />
          ))
        ) : (
          <div className="rounded-[16px] bg-go-chip px-4 py-5 text-center">
            <div className="text-[2rem] leading-none">🗓️</div>
            <p className="m-0 mt-2 text-[0.9375rem] font-[800] text-go-ink">
              {all.length ? 'Bu vaqtda qatnov yo‘q' : 'Bu kunga hali qatnov e’lon qilinmagan'}
            </p>
            <p className="m-0 mt-1 text-[0.8125rem] text-go-muted">
              So&apos;rov qoldiring — haydovchilar ko&apos;rib, o&apos;zlari olishadi.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => setView({ k: 'request' })}
          className="mt-2 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-go-ink bg-white text-[0.9375rem] font-[800] text-go-ink"
        >
          ✍️ Mos vaqt yo&apos;q — so&apos;rov qoldirish
        </button>
      </Screen>
    )
  }

  /* ── 2a. Qidiruv ── */
  const days = [0, 1, 2].map((n) => ymd(addDays(new Date(), n)))
  return (
    <>
      <Screen title={TITLE} map={map}>
        {activeBookings.map((b) => (
          <button
            key={b.uuid}
            type="button"
            onClick={() => setView({ k: 'booking', uuid: b.uuid })}
            className="mb-3 flex w-full cursor-pointer items-center gap-3 rounded-[14px] border-0 bg-go-goldsoft px-3.5 py-3 text-left"
          >
            <span className="text-[1.25rem]">{b.status === 'CONFIRMED' ? '🎫' : '⏳'}</span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[0.9375rem] text-go-ink">
                {b.trip.from_city.name} → {b.trip.to_city.name} · {hm(b.trip.departure_at)}
              </b>
              <span className="text-[0.8125rem] text-go-goldtext">
                {dayLabel(dayOf(b.trip.departure_at))} · {b.status_label}
              </span>
            </span>
            <span className="text-[1.125rem] text-go-hint">›</span>
          </button>
        ))}

        <div className="relative rounded-[14px] border border-solid border-go-line2 px-3">
          <button
            type="button"
            onClick={() => setPicking('from')}
            className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-0 py-3 pr-10 text-left"
          >
            <Dot c="g" />
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] font-[600] text-go-hint">Qayerdan</span>
              <span className="block truncate text-[1rem] font-[700] text-go-ink">
                {from?.name || 'Shaharni tanlang'}
              </span>
            </span>
          </button>
          <div className="ml-[22px] h-px bg-go-line2" />
          <button
            type="button"
            onClick={() => setPicking('to')}
            className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-0 py-3 pr-10 text-left"
          >
            <Dot c="r" />
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] font-[600] text-go-hint">Qayerga</span>
              <span className="block truncate text-[1rem] font-[700] text-go-ink">
                {to?.name || 'Shaharni tanlang'}
              </span>
            </span>
          </button>
          <button
            type="button"
            aria-label="Almashtirish"
            onClick={() => {
              setFromId(tId)
              setToId(fId)
            }}
            className="absolute right-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-solid border-go-line2 bg-white text-[1rem] text-go-ink"
          >
            ⇅
          </button>
        </div>
        {route && (
          <p className="m-0 mt-2 px-0.5 text-[0.8125rem] text-go-muted">
            {fmtKm(route.distance_km)} · {durText(route.duration_min)} yo&apos;l
          </p>
        )}

        <Label>Qachon</Label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-5 lg:px-5">
          {days.map((d) => (
            <Chip key={d} on={date === d} onClick={() => setDate(d)}>
              {dayLabel(d)}
            </Chip>
          ))}
          <label
            className={cx(
              'relative flex shrink-0 cursor-pointer items-center rounded-full border-[1.5px] border-solid px-3.5 py-2 text-[0.875rem] font-[700]',
              !days.includes(date)
                ? 'border-go-ink bg-go-ink text-white'
                : 'border-go-line2 bg-white text-go-ink'
            )}
          >
            📅 {!days.includes(date) ? dayLabel(date) : 'Boshqa kun'}
            <input
              type="date"
              min={days[0]}
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>

        <Label>Necha kishi</Label>
        <Stepper label="Yo'lovchilar" value={seats} min={1} max={7} onChange={setSeats} />

        <GoldButton
          disabled={!from || !to}
          onClick={() => setView({ k: 'list' })}
          sub={
            route
              ? `odatda ${fmtSum(route.seat_price_min)} – ${fmtSum(route.seat_price_max)} / o'rin`
              : undefined
          }
        >
          Qatnovlarni topish
        </GoldButton>
      </Screen>
      {picking && (
        <CityPicker
          cities={cities}
          exclude={picking === 'from' ? (tId ?? undefined) : (fId ?? undefined)}
          title={picking === 'from' ? 'Qayerdan?' : 'Qayerga?'}
          onPick={(c) => {
            if (picking === 'from') setFromId(c.id)
            else setToId(c.id)
            setPicking(null)
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  )
}
