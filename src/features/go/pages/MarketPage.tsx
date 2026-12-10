import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useBaseCategories, useMarketProducts, usePartners } from '../lib/queries'
import type { MarketProduct, MarketSort } from '../lib/types'
import { cx, formatSum, marketDeliveryLabel } from '../lib/utils'
import { IconBag, IconClose, IconSearch, IconStar, IconTag, IconWalk } from '../ui/icons'
import { Button, Chip, EmptyState, Img, Page, Skeleton } from '../ui/primitives'

const SORTS: { value: MarketSort; label: string }[] = [
  { value: 'popular', label: 'Ommabop' },
  { value: 'cheap', label: 'Arzonroq' },
  { value: 'expensive', label: 'Qimmatroq' },
  { value: 'new', label: 'Yangilari' },
]

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function ProductCard({ p }: { p: MarketProduct }) {
  const hasDiscount = p.final_price < p.price
  const pct = hasDiscount ? Math.round((1 - p.final_price / p.price) * 100) : 0
  const delivery = marketDeliveryLabel(p.seller)
  return (
    <Link
      href={`/store/?id=${p.seller.uuid}&product=${p.uuid}`}
      className="group flex min-w-0 flex-col no-underline"
    >
      <div className="relative">
        <Img
          src={p.image}
          alt={p.name}
          className="aspect-[3/4] w-full rounded-[16px] bg-[#F4F5F7] [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.03]"
        />
        {pct > 0 && (
          <span className="absolute left-2 top-2 rounded-[8px] bg-go-red px-1.5 py-[3px] text-[0.719rem] font-[800] text-white">
            −{pct}%
          </span>
        )}
        {!p.seller.is_open && (
          <span className="absolute inset-x-2 bottom-2 rounded-[8px] bg-black/60 px-2 py-1 text-center text-[0.719rem] font-[700] text-white">
            Sotuvchi hozir yopiq
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span
          className={cx(
            'text-[1rem] font-[900] tracking-[-0.3px]',
            hasDiscount ? 'text-go-red' : 'text-go-ink'
          )}
        >
          {formatSum(p.final_price)} so&apos;m
        </span>
        {hasDiscount && (
          <span className="truncate text-[0.75rem] text-go-hint line-through">
            {formatSum(p.price)}
          </span>
        )}
      </div>
      <div className="mt-0.5 line-clamp-2 text-[0.844rem] font-[500] leading-[1.25] text-[#1F2937]">
        {p.name}
      </div>
      <div className="mt-1 flex items-center gap-1 text-[0.75rem] text-go-muted">
        {p.seller.rating > 0 && (
          <>
            <IconStar size={13} className="shrink-0 text-go-gold" />
            <span className="font-[700] text-go-ink">{p.seller.rating.toFixed(1)}</span>
            <span aria-hidden>·</span>
          </>
        )}
        <span className="truncate">{p.seller.name}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {delivery && (
          <span className="rounded-[7px] bg-go-soft px-1.5 py-[2px] text-[0.688rem] font-[700] text-go-green">
            {delivery}
          </span>
        )}
        {p.seller.supports_pickup && (
          <span className="rounded-[7px] bg-go-bluesoft px-1.5 py-[2px] text-[0.688rem] font-[700] text-go-blue">
            Olib ketsa bo&apos;ladi
          </span>
        )}
      </div>
    </Link>
  )
}

export default function MarketPage() {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  const [category, setCategory] = useState<string | null>(null)
  const [pickup, setPickup] = useState(false)
  const [discount, setDiscount] = useState(false)
  const [sort, setSort] = useState<MarketSort>('popular')

  const categoriesQ = useBaseCategories('SHOP', 'MARKET')
  const sellersQ = usePartners('SHOP', undefined, {}, 'MARKET')
  const query = useMemo(
    () => ({ category, q: q.length >= 2 ? q : undefined, pickup, discount, sort }),
    [category, q, pickup, discount, sort]
  )
  const productsQ = useMarketProducts(query)

  const categories = (categoriesQ.data || []).filter((c) => c.partner_uuids.length > 0)
  const sellers = sellersQ.data || []
  const products = productsQ.data?.pages.flatMap((pg) => pg.products) || []
  const total = productsQ.data?.pages[0]?.count ?? 0
  const filtered = !!(category || query.q || pickup || discount)

  const reset = () => {
    setText('')
    setCategory(null)
    setPickup(false)
    setDiscount(false)
  }

  return (
    <div className="pb-10 pt-3 lg:pt-6">
      <Page>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="m-0 text-[1.75rem] font-[900] tracking-[-0.8px] text-go-ink lg:text-[2.125rem]">
              MilliyMarket
            </h1>
            <p className="m-0 mt-0.5 text-[0.875rem] text-go-muted">
              Telefon, aksessuar, kiyim va uy uchun kerakli narsalar — shahar do&apos;konlaridan
            </p>
          </div>
        </div>

        <label className="mt-3.5 flex h-[50px] items-center gap-2.5 rounded-[20px] bg-[#F2F3F5] pl-4 pr-2">
          <IconSearch size={22} className="shrink-0 text-[#4B5563]" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Telefon, quloqchin, futbolka..."
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[0.938rem] font-[500] text-go-ink outline-none placeholder:text-[#8A919C]"
            inputMode="search"
            enterKeyHint="search"
          />
          {text && (
            <button
              type="button"
              aria-label="Tozalash"
              onClick={() => setText('')}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-go-muted"
            >
              <IconClose size={18} />
            </button>
          )}
        </label>
      </Page>

      {/* Kategoriyalar */}
      {categoriesQ.isLoading ? (
        <Page className="mt-4">
          <div className="flex gap-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[84px] w-[72px] shrink-0" />
            ))}
          </div>
        </Page>
      ) : categories.length > 0 ? (
        <div className="mx-auto mt-4 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 lg:px-0">
            {categories.map((c) => {
              const on = category === c.uuid
              return (
                <button
                  key={c.uuid}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(on ? null : c.uuid)}
                  className="flex w-[76px] shrink-0 cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent p-0"
                >
                  <span
                    className={cx(
                      'flex h-[64px] w-[64px] items-center justify-center rounded-[20px] transition-colors',
                      on ? 'bg-go-soft ring-2 ring-go-green' : 'bg-[#F4F5F7]'
                    )}
                  >
                    <Img
                      src={c.logo}
                      alt=""
                      className="h-11 w-11 bg-transparent [&_img]:object-contain"
                    />
                  </span>
                  <span
                    className={cx(
                      'w-full truncate text-center text-[0.75rem] leading-[1.15]',
                      on ? 'font-[800] text-go-green' : 'font-[600] text-[#374151]'
                    )}
                  >
                    {c.name}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      {/* Sotuvchilar */}
      {sellers.length > 0 && (
        <section className="mt-5">
          <Page>
            <h2 className="m-0 text-[1.125rem] font-[800] tracking-[-0.3px] text-go-ink">
              Sotuvchilar
            </h2>
          </Page>
          <div className="mx-auto mt-2 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 pb-1 lg:px-0">
              {sellers.map((s) => (
                <Link
                  key={s.uuid}
                  href={`/store/?id=${s.uuid}`}
                  className="flex w-[220px] shrink-0 items-center gap-2.5 rounded-[18px] border border-solid border-go-line2 bg-white p-2.5 no-underline transition-shadow hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]"
                >
                  <Img src={s.logo} alt="" className="h-11 w-11 shrink-0 rounded-[14px]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.875rem] font-[800] text-go-ink">{s.name}</div>
                    <div className="mt-0.5 truncate text-[0.75rem] text-go-muted">
                      {marketDeliveryLabel(s) || 'Yetkazib beradi'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Filtrlar */}
      <div className="mx-auto mt-4 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-1.5 lg:px-0">
          <Chip active={pickup} onClick={() => setPickup((v) => !v)} icon={<IconWalk size={16} />}>
            Olib ketsa bo&apos;ladi
          </Chip>
          <Chip
            active={discount}
            onClick={() => setDiscount((v) => !v)}
            icon={<IconTag size={16} />}
          >
            Chegirmada
          </Chip>
          <span className="mx-0.5 w-px shrink-0 self-stretch bg-go-line2" aria-hidden />
          {SORTS.map((s) => (
            <Chip key={s.value} active={sort === s.value} onClick={() => setSort(s.value)}>
              {s.label}
            </Chip>
          ))}
        </div>
      </div>

      <Page className="mt-3">
        {productsQ.isLoading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i}>
                <Skeleton className="aspect-[3/4] w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
                <Skeleton className="mt-1.5 h-3.5 w-full" />
              </div>
            ))}
          </div>
        ) : productsQ.isError ? (
          <EmptyState
            emoji="📶"
            title="Tovarlarni yuklab bo'lmadi"
            text="Internetni tekshirib, qayta urinib ko'ring."
            action={<Button onClick={() => productsQ.refetch()}>Qayta urinish</Button>}
          />
        ) : products.length === 0 ? (
          filtered ? (
            <EmptyState
              emoji="🔍"
              title="Hech narsa topilmadi"
              text="Boshqa so'z bilan qidirib ko'ring yoki filtrlarni olib tashlang."
              action={
                <Button variant="ghost" onClick={reset}>
                  Filtrlarni tozalash
                </Button>
              }
            />
          ) : (
            <EmptyState
              emoji="🛍️"
              title="Tez orada shu yerda"
              text="Do'konlar tovarlarini qo'shishmoqda. Birozdan keyin qaytib keling!"
            />
          )
        ) : (
          <>
            {filtered && (
              <p className="m-0 mb-2.5 text-[0.813rem] text-go-muted">{total} ta tovar topildi</p>
            )}
            <div
              className={cx(
                'grid grid-cols-2 gap-x-3 gap-y-5 transition-opacity sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-4',
                productsQ.isPlaceholderData && 'opacity-60'
              )}
            >
              {products.map((p) => (
                <ProductCard key={`${p.seller.uuid}-${p.uuid}`} p={p} />
              ))}
            </div>
            {productsQ.hasNextPage && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="ghost"
                  loading={productsQ.isFetchingNextPage}
                  onClick={() => productsQ.fetchNextPage()}
                  className="min-w-[220px]"
                >
                  <IconBag size={18} /> Yana ko&apos;rsatish
                </Button>
              </div>
            )}
          </>
        )}
      </Page>
    </div>
  )
}
