import Link from 'next/link'
import { useState } from 'react'
import { WeddingContact, WeddingImage, WeddingTags } from '../components/wedding/WeddingBits'
import { formatWeddingPrice, useWeddingCars, weddingHref, type WeddingCar } from '../lib/wedding'
import { BackButton, Button, Chip, EmptyState, Notice, Page, Skeleton } from '../ui/primitives'

const FILTERS: { label: string; color?: string; role?: string; dot?: string }[] = [
  { label: 'Hammasi' },
  { label: 'Oq', color: 'WHITE', dot: '#fff' },
  { label: 'Qora', color: 'BLACK', dot: '#111' },
  { label: 'Bosh mashina', role: 'LEAD' },
  { label: 'Kortej', role: 'CORTEGE' },
]

function CarCard({ car }: { car: WeddingCar }) {
  const price = car.price_wedding_day ?? car.price_zags_only
  const priceLabel =
    car.price_wedding_day !== null ? "to'y kuni" : car.price_zags_only !== null ? 'ZAGS' : ''
  return (
    <div className="overflow-hidden rounded-[20px] border border-solid border-go-line bg-white">
      <Link href={weddingHref(car.uuid)} className="block no-underline">
        <WeddingImage src={car.image} alt={car.model_name} className="aspect-video w-full" />
      </Link>
      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={weddingHref(car.uuid)}
            className="text-[1.0625rem] font-[800] text-go-ink no-underline"
          >
            {car.model_name}
          </Link>
          <div className="text-right">
            <div className="whitespace-nowrap text-[0.9375rem] font-[800] text-go-ink">
              {formatWeddingPrice(price)}
            </div>
            {priceLabel && <div className="text-[0.6875rem] text-go-muted">{priceLabel}</div>}
          </div>
        </div>
        <div className="mt-2">
          <WeddingTags car={car} />
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-go-gold text-[0.875rem] font-[800] text-go-ink">
            {(car.owner_name || '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[0.875rem] font-[700] text-go-ink">{car.owner_name}</div>
            <div className="truncate text-[0.75rem] text-go-muted">
              {car.city}
              {car.travels_outside ? ' · boshqa joylarga ham boradi' : ''}
            </div>
          </div>
        </div>
        <div className="mt-3">
          <WeddingContact car={car} size="md" block />
        </div>
      </div>
    </div>
  )
}

export default function WeddingCarsPage() {
  const [filter, setFilter] = useState(0)
  const f = FILTERS[filter]
  const q = useWeddingCars({ color: f.color, role: f.role })
  const cars = q.data?.cars || []

  return (
    <Page className="pb-10 pt-3">
      <div className="mb-3 flex items-center gap-3">
        <BackButton />
        <h1 className="m-0 text-[1.375rem] font-[900] tracking-[-0.4px] text-go-ink">
          To&apos;y mashinalari
        </h1>
      </div>
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((x, i) => (
          <Chip
            key={x.label}
            active={i === filter}
            onClick={() => setFilter(i)}
            icon={
              x.dot ? (
                <span
                  className="inline-block h-3 w-3 rounded-full border border-solid border-[#CFD3D9]"
                  style={{ background: x.dot }}
                />
              ) : undefined
            }
          >
            {x.label}
          </Chip>
        ))}
      </div>
      <Notice tone="warn" className="mb-4">
        💛 Mashina egasi bilan o&apos;zingiz kelishasiz. Narx va sanani qo&apos;ng&apos;iroqda
        aniqlab oling.
      </Notice>

      {q.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[340px]" />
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
          text="Boshqa filtrni tanlab ko'ring."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cars.map((c) => (
            <CarCard key={c.uuid} car={c} />
          ))}
        </div>
      )}
    </Page>
  )
}
