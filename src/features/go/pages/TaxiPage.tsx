import { Map, Placemark } from '@pbe/react-yandex-maps'
import { message } from 'antd'
import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import LocationPicker, { type PickedPlace } from '../components/LocationPicker'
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
  type RideOrder,
  type RidePlace,
  type TaxiQuote,
} from '../lib/taxi'
import { cx } from '../lib/utils'
import { BackButton, Button, EmptyState, Page, Skeleton } from '../ui/primitives'

const HOME: [number, number] = [39.995353, 67.578836] // G'allaorol

const pt = (p: RidePlace | null | undefined): [number, number] | null =>
  p && p.lat != null && p.lng != null ? [p.lat, p.lng] : null

/** Xarita: olish (yashil), borish (qizil) va haydovchi mashinasi; hammasi sig'adi */
function TaxiMap({
  from,
  to,
  car,
}: {
  from: [number, number] | null
  to: [number, number] | null
  car: [number, number] | null
}) {
  const pts = [from, to, car].filter(Boolean) as [number, number][]
  const state = useMemo(() => {
    if (pts.length >= 2) {
      const lats = pts.map((p) => p[0])
      const lngs = pts.map((p) => p[1])
      return {
        bounds: [
          [Math.min(...lats), Math.min(...lngs)],
          [Math.max(...lats), Math.max(...lngs)],
        ],
        margin: 60,
      }
    }
    return { center: pts[0] || HOME, zoom: 15 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(pts)])
  return (
    <div className="relative h-[38vh] min-h-[240px] overflow-hidden lg:h-[420px] lg:rounded-[20px]">
      <Map
        state={state as any}
        width="100%"
        height="100%"
        options={{ suppressMapOpenBlock: true, maxZoom: 17 } as any}
      >
        {from && (
          <Placemark
            geometry={from}
            options={{ preset: 'islands#greenCircleDotIcon' }}
            properties={{ hintContent: 'Qayerdan' }}
          />
        )}
        {to && (
          <Placemark
            geometry={to}
            options={{ preset: 'islands#redCircleDotIcon' }}
            properties={{ hintContent: 'Qayerga' }}
          />
        )}
        {car && (
          <Placemark
            geometry={car}
            options={{ preset: 'islands#yellowAutoCircleIcon' }}
            properties={{ hintContent: 'Haydovchi' }}
          />
        )}
      </Map>
    </div>
  )
}

function PlaceRow({
  dot,
  label,
  value,
  placeholder,
  onClick,
}: {
  dot: string
  label: string
  value?: string | null
  placeholder: string
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-3.5 border-0 bg-transparent px-0 py-2.5 text-left',
        onClick && 'cursor-pointer'
      )}
    >
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: dot }} />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.75rem] font-[600] text-go-muted">{label}</span>
        <span
          className={cx(
            'block truncate text-[1rem] font-[700]',
            value ? 'text-go-ink' : 'text-go-muted'
          )}
        >
          {value || placeholder}
        </span>
      </span>
      {onClick && <span className="text-[1.25rem] text-go-muted">›</span>}
    </Tag>
  )
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: 'green' | 'amber' }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[0.8125rem] font-[700] text-go-ink',
        tone === 'green' ? 'bg-[#E8F6EE]' : tone === 'amber' ? 'bg-[#FFF6E0]' : 'bg-go-chip'
      )}
    >
      {children}
    </span>
  )
}

/* ───────────────────────── Chaqirish ───────────────────────── */

function OrderView({ onCreated }: { onCreated: (o: RideOrder) => void }) {
  const loc = useUserLocation()
  const [from, setFrom] = useState<RidePlace | null>(null)
  const [to, setTo] = useState<RidePlace | null>(null)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const [quote, setQuote] = useState<TaxiQuote | null>(null)
  const [quoteErr, setQuoteErr] = useState<string | null>(null)
  const [quoting, setQuoting] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [comment, setComment] = useState('')
  const [editComment, setEditComment] = useState(false)

  useEffect(() => {
    if (!from && loc.lat != null && loc.lng != null) {
      setFrom({ address: loc.address || 'Joriy manzil', lat: loc.lat, lng: loc.lng })
    }
  }, [loc.lat, loc.lng, loc.address, from])

  useEffect(() => {
    if (!pt(from) || !pt(to)) return
    let alive = true
    setQuoting(true)
    setQuoteErr(null)
    setQuote(null)
    quoteTaxi(from!, to!)
      .then((q) => alive && setQuote(q))
      .catch((e: TaxiError) => alive && setQuoteErr(e.message))
      .finally(() => alive && setQuoting(false))
    return () => {
      alive = false
    }
  }, [from, to])

  const onPick = (p: PickedPlace) => {
    const place = { address: p.address, lat: p.lat, lng: p.lng }
    if (picking === 'from') setFrom(place)
    else setTo(place)
  }

  const order = async () => {
    if (!from || !to || !quote) return
    setOrdering(true)
    try {
      onCreated(await createTaxiOrder(from, to, quote.price, comment))
    } catch (e: any) {
      if (e instanceof TaxiError && e.code === 'PRICE_CHANGED' && e.data) {
        setQuote(e.data)
        message.info('Narx yangilandi — qarab chiqing va yana bosing')
      } else if (e instanceof TaxiError && e.code === 'HAS_ACTIVE' && e.data) {
        onCreated(e.data)
      } else {
        message.error(e?.message || 'Xatolik')
      }
    } finally {
      setOrdering(false)
    }
  }

  const ready = !!quote && !quoting
  const km = quote ? quote.distance_km.toFixed(1).replace('.', ',') : ''

  return (
    <>
      <TaxiMap from={pt(from)} to={pt(to)} car={null} />
      <Page className="relative -mt-5 lg:mt-5">
        <div className="rounded-[24px] bg-white p-5 shadow-[0_-4px_18px_rgba(0,0,0,0.08)] lg:mx-auto lg:max-w-[560px] lg:shadow-[0_4px_24px_rgba(0,0,0,0.08)]">
          <PlaceRow
            dot="#0F9D58"
            label="Qayerdan"
            value={from?.address}
            placeholder="Olib ketish joyi"
            onClick={() => setPicking('from')}
          />
          <div className="ml-[26px] h-px bg-go-line" />
          <PlaceRow
            dot="#E5484D"
            label="Qayerga"
            value={to?.address}
            placeholder="Qayerga borasiz?"
            onClick={() => setPicking('to')}
          />

          <div className="mt-3">
            {quoting ? (
              <Skeleton className="h-[68px] rounded-[16px]" />
            ) : quoteErr ? (
              <div className="rounded-[14px] bg-[#FFF1F0] p-3.5 text-[0.9375rem] font-[600] text-[#C2410C]">
                {quoteErr}
              </div>
            ) : quote ? (
              <div className="flex items-center gap-3 rounded-[16px] border-[1.5px] border-solid border-[#FFD54A] bg-[#FFF8DB] p-3.5">
                <span className="text-[1.75rem]">🚕</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[1rem] font-[800] text-go-ink">Oddiy</span>
                  <span className="block text-[0.8125rem] text-go-muted">
                    {km} km · ~{quote.duration_min} daqiqa
                  </span>
                </span>
                <span className="text-[1.125rem] font-[900] text-go-ink">
                  {fmtSum(quote.price)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Chip>💵 Naqd</Chip>
            <button
              type="button"
              onClick={() => setEditComment((v) => !v)}
              className="cursor-pointer border-0 bg-transparent p-0"
            >
              <Chip>💬 {comment ? 'Izoh ✓' : 'Izoh'}</Chip>
            </button>
            {quote && (
              <Chip tone={quote.nearby_drivers > 0 ? 'green' : 'amber'}>
                🚕{' '}
                {quote.nearby_drivers > 0
                  ? `Yaqinda: ${quote.nearby_drivers} haydovchi`
                  : "Yaqinda bo'sh haydovchi kam"}
              </Chip>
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

          <Button
            block
            variant="gold"
            className="mt-4"
            loading={ordering}
            disabled={!ready && !!to}
            onClick={ready ? order : () => setPicking('to')}
          >
            {ready
              ? `Taksi chaqirish · ${fmtSum(quote!.price)}`
              : to
                ? 'Taksi chaqirish'
                : 'Qayerga borasiz?'}
          </Button>
          <p className="m-0 mt-2 text-center text-[0.8125rem] text-go-muted">
            Narx oldindan ma&apos;lum — yo&apos;lda o&apos;zgarmaydi
          </p>
        </div>
      </Page>
      <LocationPicker
        open={picking !== null}
        onClose={() => setPicking(null)}
        onPick={onPick}
        initial={
          picking === 'to' && pt(to)
            ? { lat: to!.lat!, lng: to!.lng! }
            : pt(from)
              ? { lat: from!.lat!, lng: from!.lng! }
              : null
        }
      />
    </>
  )
}

/* ───────────────────────── Safar ───────────────────────── */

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
            : "Yuborib bo'lmadi — 102 ga qo'ng'iroq qiling"
        )
    } catch {
      /* qo'ng'iroq asosiy */
    }
  }

  const d = o.driver
  const car: [number, number] | null = d && d.lat != null && d.lng != null ? [d.lat, d.lng] : null
  const showTo =
    o.status === 'IN_PROGRESS' || o.status === 'SEARCHING' || FINAL_STATUSES.includes(o.status)

  let body: React.ReactNode
  if (o.status === 'SEARCHING') {
    const started = o.search ? new Date(o.search.started_at).getTime() : Date.now()
    const total = o.search?.timeout_sec || 180
    const pct = Math.min(100, ((Date.now() - started) / 1000 / total) * 100)
    body = (
      <>
        <h2 className="m-0 text-[1.375rem] font-[900] text-go-ink">Haydovchi qidirilmoqda…</h2>
        <p className="m-0 mt-1 text-[0.9375rem] text-go-muted">
          Yaqin atrofdagi haydovchilarga taklif yubordik. Odatda 1–2 daqiqa.
        </p>
        <div className="mt-4 h-1.5 overflow-hidden rounded bg-go-line">
          <div className="h-full bg-[#FFD54A] transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3">
          <PlaceRow dot="#0F9D58" label="Qayerdan" value={o.from.address} placeholder="" />
          <PlaceRow dot="#E5484D" label="Qayerga" value={o.to.address} placeholder="" />
        </div>
        <div className="mt-1 flex items-center text-[0.9375rem]">
          <span className="flex-1 text-go-muted">To&apos;lov naqd</span>
          <b>{fmtSum(o.price)}</b>
        </div>
        <Button block variant="outline" className="mt-4" loading={busy} onClick={cancel}>
          Bekor qilish
        </Button>
      </>
    )
  } else if (
    d &&
    (o.status === 'ACCEPTED' || o.status === 'ARRIVED' || o.status === 'IN_PROGRESS')
  ) {
    const [title, sub] =
      o.status === 'ACCEPTED'
        ? [
            d.eta_min != null ? `Haydovchi ${d.eta_min} daqiqada keladi` : "Haydovchi yo'lda",
            `${d.car_color} ${d.car_model} · ${o.from.address} ga`,
          ]
        : o.status === 'ARRIVED'
          ? ['Haydovchi yetib keldi', `Sizni kutmoqda — ${d.car_color} ${d.car_model}`]
          : ["Yo'ldamiz", `Manzil: ${o.to.address}`]
    body = (
      <>
        <h2 className="m-0 text-[1.375rem] font-[900] text-go-ink">{title}</h2>
        <p className="m-0 mt-1 text-[0.9375rem] text-go-muted">{sub}</p>
        <div className="mt-4 flex items-center gap-3 rounded-[18px] bg-[#F6F7F9] p-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFD54A] text-[1.125rem] font-[900]">
            {(d.name || 'H').charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[800]">{d.name}</span>
            <span className="block text-[0.8125rem] text-go-muted">
              {[d.rating > 0 ? `⭐ ${d.rating.toFixed(1)}` : null, `${d.trips_count} safar`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <span className="rounded-lg border-[1.5px] border-solid border-go-ink bg-white px-2.5 py-1.5 font-[800] tracking-[0.5px]">
            {d.plate}
          </span>
        </div>
        <div className="mt-3 flex gap-2.5">
          {d.phone && (
            <Button variant="gold" className="flex-1" href={`tel:${d.phone}`}>
              📞 Qo&apos;ng&apos;iroq
            </Button>
          )}
          {o.can_cancel && (
            <Button variant="outline" className="flex-1" loading={busy} onClick={cancel}>
              Bekor qilish
            </Button>
          )}
        </div>
        <div className="mt-3 flex items-center">
          <b className="flex-1 text-[0.9375rem]">To&apos;lov {fmtSum(o.price)} · naqd</b>
          <button
            type="button"
            onClick={sos}
            className="cursor-pointer border-0 bg-transparent text-[0.9375rem] font-[800] text-[#E5484D]"
          >
            🆘 Xavfsizlik
          </button>
        </div>
      </>
    )
  } else if (o.status === 'COMPLETED') {
    body = (
      <>
        <h2 className="m-0 text-[1.375rem] font-[900] text-go-ink">Yetib keldingiz! 🎉</h2>
        <p className="m-0 mt-1 text-[0.9375rem] text-go-muted">
          To&apos;lov: {fmtSum(o.price)} naqd. MilliyGo bilan yurganingiz uchun rahmat!
        </p>
        {o.can_rate ? (
          <>
            <p className="m-0 mt-4 text-center font-[700]">Safar qanday o&apos;tdi?</p>
            <div className="mt-1 flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i} yulduz`}
                  onClick={() => setStars(i)}
                  className={cx(
                    'cursor-pointer border-0 bg-transparent text-[2.25rem] leading-none',
                    i <= stars ? 'text-[#F5B400]' : 'text-[#E5E7EB]'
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
            <Button block variant="gold" className="mt-3" href="/">
              Bosh sahifa
            </Button>
          </>
        )}
      </>
    )
  } else {
    const expired = o.status === 'EXPIRED'
    body = (
      <>
        <h2 className="m-0 text-[1.375rem] font-[900] text-go-ink">
          {expired ? "Hozircha bo'sh haydovchi topilmadi 😔" : 'Safar bekor qilindi'}
        </h2>
        <p className="m-0 mt-1 text-[0.9375rem] text-go-muted">
          {expired
            ? "Hamma haydovchilar band. Bir-ikki daqiqadan keyin yana urinib ko'ring."
            : o.cancelled_by === 'ADMIN'
              ? "Operator safarni bekor qildi. Savol bo'lsa, qo'llab-quvvatlashga yozing."
              : "Kerak bo'lsa, qayta chaqirasiz."}
        </p>
        <Button block variant="gold" className="mt-4" onClick={onNew}>
          Qayta chaqirish
        </Button>
      </>
    )
  }

  return (
    <>
      <TaxiMap
        from={o.status === 'IN_PROGRESS' ? null : pt(o.from)}
        to={showTo ? pt(o.to) : null}
        car={car}
      />
      <Page className="relative -mt-5 lg:mt-5">
        <div className="rounded-[24px] bg-white p-5 shadow-[0_-4px_18px_rgba(0,0,0,0.08)] lg:mx-auto lg:max-w-[560px] lg:shadow-[0_4px_24px_rgba(0,0,0,0.08)]">
          {body}
        </div>
      </Page>
    </>
  )
}

/* ───────────────────────── Sahifa ───────────────────────── */

/** /taksi/ — shahar taksisi: chaqirish va safar kuzatish (SuperApp 2–3-ekranlari) */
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
  const setRide = (r: RideOrder | null) => setPicked(r)

  return (
    <div className="pb-8">
      <div className="sticky top-0 z-[60] bg-white/[0.97] backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[720px] items-center gap-3 px-4 lg:max-w-[1180px] lg:px-6">
          <BackButton />
          <span className="text-[1.625rem] font-[800] tracking-[-0.5px] text-[#111]">Taksi</span>
        </div>
      </div>
      {!hydrated || !checked ? (
        <Page className="pt-3">
          <Skeleton className="h-[38vh] rounded-[20px]" />
          <Skeleton className="mt-4 h-[220px] rounded-[20px]" />
        </Page>
      ) : !isAuthenticated ? (
        <EmptyState
          emoji="🚕"
          title="Taksi chaqirish uchun kiring"
          text="Haydovchi siz bilan bog'lanishi uchun telefon raqamingiz kerak."
          action={<Button onClick={openLogin}>Kirish</Button>}
        />
      ) : ride ? (
        <RideView key={ride.uuid} initial={ride} onNew={() => setRide(null)} />
      ) : (
        <OrderView onCreated={setRide} />
      )}
    </div>
  )
}
