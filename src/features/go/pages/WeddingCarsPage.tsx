import Link from 'next/link'
import { useState } from 'react'
import FoodHeader from '../components/FoodHeader'
import { formatWeddingPrice, useWeddingCars, weddingHref, type WeddingCar } from '../lib/wedding'
import { cx } from '../lib/utils'
import { IconClose, IconSliders } from '../ui/icons'
import { Button, EmptyState, Img, Page, Skeleton } from '../ui/primitives'

const FILTERS: { label: string; color?: string; role?: string; dot?: string }[] = [
  { label: 'Oq', color: 'WHITE', dot: '#fff' },
  { label: 'Qora', color: 'BLACK', dot: '#111' },
  { label: 'Bosh mashina', role: 'LEAD' },
  { label: 'Kortej', role: 'CORTEGE' },
]

/** «Taomlar» kartasi uslubida: 16:9 rasm, ostida nom · narx, keyin rang/yil/tur va egasi */
function CarCard({ car }: { car: WeddingCar }) {
  const price = car.price_wedding_day ?? car.price_zags_only
  const priceLabel =
    car.price_wedding_day !== null ? "to'y kuni" : car.price_zags_only !== null ? 'faqat ZAGS' : ''
  const info = [car.color_label, car.year, car.role_label].filter(Boolean).join(' · ')
  return (
    <Link
      href={weddingHref(car.uuid)}
      className="group block min-w-0 text-inherit no-underline"
      aria-label={car.model_name}
    >
      <div className="relative aspect-video overflow-hidden rounded-[16px] bg-[#F2F3F5]">
        <Img
          src={car.image}
          alt={car.model_name}
          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {car.decorated && (
          <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/95 px-2.5 py-[5px] text-[0.75rem] font-[800] text-[#111] shadow-[0_2px_6px_rgba(0,0,0,0.18)]">
            🎀 Bezak bilan
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <div className="min-w-0 flex-1 truncate text-[1.0625rem] font-[800] tracking-[-0.3px] text-[#111]">
          {car.model_name}
        </div>
        <span className="shrink-0 text-[0.938rem] font-[800] text-[#111]">
          {formatWeddingPrice(price)}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-[0.844rem] text-[#6B7280]">
        <span className="min-w-0 flex-1 truncate">
          {info}
          {car.owner_name ? ` · ${car.owner_name}` : ''}
        </span>
        {priceLabel && <span className="shrink-0">{priceLabel}</span>}
      </div>
    </Link>
  )
}

/** /toy-mashinalari/ — Taomlar sahifasi uslubida: o'z sarlavhasi, chiplar, kartalar to'ri */
export default function WeddingCarsPage() {
  const [filter, setFilter] = useState<number | null>(null)
  const f = filter === null ? undefined : FILTERS[filter]
  const q = useWeddingCars({ color: f?.color, role: f?.role })
  const cars = q.data?.cars || []

  return (
    <div className="pb-6">
      <FoodHeader title="To'y mashinalari" />

      <Page className="pt-2.5 lg:pt-6">
        <h1 className="m-0 mb-2 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
          To&apos;y mashinalari
        </h1>
        <p className="m-0 text-[0.875rem] leading-snug text-[#6B7280]">
          ZAGS va kortej uchun mashinalar. Narx va sanani egasi bilan qo&apos;ng&apos;iroqda
          kelishasiz.
        </p>
      </Page>

      <div className="mx-auto w-full max-w-[720px] pt-3 lg:max-w-[1180px] lg:px-6">
        <div className="no-scrollbar flex h-10 gap-2 overflow-x-auto px-4 lg:px-0">
          <button
            type="button"
            aria-label={filter !== null ? 'Filtrni tozalash' : 'Filtrlar'}
            onClick={() => setFilter(null)}
            className={cx(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 transition-colors',
              filter !== null
                ? 'cursor-pointer bg-go-green text-white'
                : 'cursor-default bg-[#F2F3F5] text-[#1F2937]'
            )}
          >
            {filter !== null ? <IconClose size={20} /> : <IconSliders size={20} />}
          </button>
          {FILTERS.map((x, i) => {
            const on = i === filter
            return (
              <button
                key={x.label}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(on ? null : i)}
                className={cx(
                  'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[20px] border-0 px-3.5 text-[0.844rem] font-[600] transition-colors',
                  on ? 'bg-go-green text-white' : 'bg-[#F2F3F5] text-[#1F2937]'
                )}
              >
                {x.dot && (
                  <span
                    className="inline-block h-3.5 w-3.5 rounded-full border border-solid border-[#CFD3D9]"
                    style={{ background: x.dot }}
                  />
                )}
                {x.label}
              </button>
            )
          })}
        </div>
      </div>

      <Page className="mt-[18px]">
        {q.isLoading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i}>
                <Skeleton className="aspect-video rounded-[16px]" />
                <Skeleton className="mt-2 h-5 w-1/2" />
              </div>
            ))}
          </div>
        ) : q.isError ? (
          <EmptyState
            emoji="📡"
            title="Yuklab bo'lmadi"
            text="Internetni tekshirib, qayta urinib ko'ring."
            action={<Button onClick={() => q.refetch()}>Qayta urinish</Button>}
          />
        ) : cars.length === 0 ? (
          <EmptyState
            emoji="🚗"
            title="Hozircha mashina yo'q"
            text={filter !== null ? "Boshqa filtrni tanlab ko'ring." : "Tez orada qo'shiladi."}
          />
        ) : (
          <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {cars.map((c) => (
              <CarCard key={c.uuid} car={c} />
            ))}
          </div>
        )}
      </Page>
    </div>
  )
}
