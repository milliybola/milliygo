import { useRouter } from 'next/router'
import { useState, type ReactNode } from 'react'
import { WeddingContact, WeddingImage, WeddingTags } from '../components/wedding/WeddingBits'
import { formatWeddingPrice, useWeddingCar } from '../lib/wedding'
import { BackButton, Button, EmptyState, Page, Skeleton, StickyBar } from '../ui/primitives'

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mt-3 rounded-[20px] border border-solid border-go-line bg-white px-4 py-3.5">
      {title && <h2 className="m-0 mb-1.5 text-[0.9375rem] font-[800] text-go-ink">{title}</h2>}
      {children}
    </div>
  )
}

function PriceRow({
  title,
  sub,
  value,
  first,
}: {
  title: string
  sub: string
  value: number | null
  first?: boolean
}) {
  return (
    <div
      className={
        'flex items-center gap-3 py-2.5' +
        (first ? '' : ' border-0 border-t border-solid border-go-line')
      }
    >
      <div className="min-w-0 flex-1">
        <div className="text-[0.875rem] text-go-ink">{title}</div>
        <div className="text-[0.75rem] text-go-muted">{sub}</div>
      </div>
      <div className="whitespace-nowrap text-[0.9375rem] font-[800] text-go-ink">
        {formatWeddingPrice(value)}
      </div>
    </div>
  )
}

/** /toy-mashinalari/mashina/?id=<uuid> — mashina sahifasi */
export default function WeddingCarPage() {
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : undefined
  const q = useWeddingCar(id)
  const [shown, setShown] = useState(0)
  const car = q.data

  if (q.isLoading || (!router.isReady && !car)) {
    return (
      <Page className="pt-3">
        <Skeleton className="aspect-video w-full" />
        <Skeleton className="mt-3 h-24" />
      </Page>
    )
  }
  if (!car) {
    return (
      <EmptyState
        emoji="🚗"
        title="Mashina topilmadi"
        text="Bu mashina olib tashlangan yoki havola noto'g'ri."
        action={<Button href="/toy-mashinalari/">Barcha mashinalar</Button>}
      />
    )
  }
  const images = car.images && car.images.length ? car.images : [car.image]

  return (
    <>
      <Page className="pb-28 pt-3 lg:max-w-[820px]">
        <div className="mb-3">
          <BackButton fallback="/toy-mashinalari/" />
        </div>
        <div className="relative overflow-hidden rounded-[20px]">
          <WeddingImage src={images[shown]} alt={car.model_name} className="aspect-video w-full" />
          {images.length > 1 && (
            <span className="absolute bottom-3 right-3 rounded-[8px] bg-[rgba(18,20,23,0.7)] px-2 py-1 text-[0.75rem] font-[600] text-white">
              {shown + 1} / {images.length}
            </span>
          )}
        </div>
        {images.length > 1 && (
          <div className="mt-2.5 flex gap-2 overflow-x-auto">
            {images.map((src, i) => (
              <button
                key={`${src}-${i}`}
                type="button"
                onClick={() => setShown(i)}
                className={
                  'shrink-0 cursor-pointer overflow-hidden rounded-[10px] border-2 border-solid p-0 ' +
                  (i === shown ? 'border-go-ink' : 'border-transparent')
                }
              >
                <WeddingImage src={src} alt="" className="h-12 w-16" />
              </button>
            ))}
          </div>
        )}

        <Section>
          <h1 className="m-0 text-[1.3125rem] font-[800] tracking-[-0.3px] text-go-ink">
            {car.model_name}
          </h1>
          <div className="mt-1 text-[0.8125rem] text-go-muted">
            {[car.color_label, car.year, car.city].filter(Boolean).join(' · ')}
          </div>
          <div className="mt-2.5">
            <WeddingTags car={car} />
          </div>
        </Section>

        <Section title="Narxlar">
          <PriceRow
            title="To'y kuni"
            sub="ZAGS va kortej, 4–5 soat"
            value={car.price_wedding_day}
            first
          />
          <PriceRow title="Faqat ZAGS" sub="1–2 soat" value={car.price_zags_only} />
          {car.travels_outside && (
            <PriceRow
              title="Shahar tashqarisi"
              sub="Boshqa tuman va shaharlar"
              value={car.price_outside}
            />
          )}
        </Section>

        <Section title="Haydovchi">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-go-gold font-[800] text-go-ink">
              {(car.owner_name || '?').charAt(0).toUpperCase()}
            </span>
            <span className="text-[0.9375rem] font-[700] text-go-ink">{car.owner_name}</span>
          </div>
          {car.description && (
            <p className="mb-0 mt-2.5 whitespace-pre-line text-[0.875rem] leading-relaxed text-[#3A3F47]">
              {car.description}
            </p>
          )}
        </Section>

        <Section>
          <p className="m-0 text-[0.8125rem] leading-relaxed text-[#3A3F47]">
            💛 Narx va sanani egasi bilan o&apos;zingiz kelishasiz. MilliyGo sizni tanishtiradi,
            pulga aralashmaydi.
          </p>
        </Section>
      </Page>
      <StickyBar>
        <div className="mx-auto w-full max-w-[820px]">
          <WeddingContact car={car} block />
        </div>
      </StickyBar>
    </>
  )
}
