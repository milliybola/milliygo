import Link from 'next/link'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import FoodHeader from '../components/FoodHeader'
import PromoCarousel from '../components/PromoCarousel'
import { useBanners, useBaseCategories, useMarketProducts, usePartners } from '../lib/queries'
import type { MarketProduct, MarketSort } from '../lib/types'
import { cx, formatSum, marketDeliveryLabel } from '../lib/utils'
import {
  IconArrowRight,
  IconBag,
  IconCart,
  IconChevronDown,
  IconClose,
  IconGrid,
  IconSearch,
  IconSliders,
  IconStar,
  IconTag,
  IconWalk,
} from '../ui/icons'
import { Button, EmptyState, Img, Page, Skeleton } from '../ui/primitives'

const SORTS: { value: MarketSort; label: string; title: string }[] = [
  { value: 'popular', label: 'Ommabop', title: 'Mashhur mahsulotlar' },
  { value: 'cheap', label: 'Arzonroq', title: 'Arzon narxlar' },
  { value: 'expensive', label: 'Qimmatroq', title: 'Qimmatroq tovarlar' },
  { value: 'new', label: 'Yangilari', title: 'Yangi tovarlar' },
]

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/** Filtr tugmasi — Taomlardagi PartnerFilterBar uslubida */
function FilterChip({
  active,
  onClick,
  icon,
  children,
}: {
  active?: boolean
  onClick?: () => void
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[20px] border-0 px-3.5 text-[0.844rem] font-[600] transition-colors',
        active ? 'bg-go-green text-white' : 'bg-[#F2F3F5] text-[#1F2937]'
      )}
    >
      {icon}
      {children}
    </button>
  )
}

/** Banner yo'q bo'lsa — MilliyMarket'ning o'z kirish banneri */
function MarketHero() {
  return (
    <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#FFF4CC] via-[#FFF8E1] to-[#FDE68A] px-5 py-5 lg:px-8 lg:py-7">
      <div className="relative z-[1] max-w-[62%]">
        <div className="text-[1.25rem] font-[900] leading-[1.15] tracking-[-0.5px] text-[#14281D] lg:text-[1.75rem]">
          Sizga kerak bo&apos;lgan hamma narsa{' '}
          <span className="text-go-green">MilliyGo&apos;da!</span>
        </div>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-go-gold px-3 py-1.5 text-[0.78rem] font-[800] text-[#14281D]">
          <IconWalk size={15} /> Yetkazib beradi yoki olib ketasiz
        </span>
      </div>
      <span
        className="absolute -right-3 bottom-[-18px] flex h-[150px] w-[150px] rotate-[-8deg] items-center justify-center rounded-[36px] bg-go-green text-white shadow-[0_12px_30px_rgba(21,128,61,0.35)] lg:right-10 lg:h-[170px] lg:w-[170px]"
        aria-hidden
      >
        <IconBag size={78} />
      </span>
    </div>
  )
}

function ProductCard({ p }: { p: MarketProduct }) {
  const hasDiscount = p.final_price < p.price
  const pct = hasDiscount ? Math.round((1 - p.final_price / p.price) * 100) : 0
  const delivery = marketDeliveryLabel(p.seller)
  return (
    <Link
      href={`/market/product/?id=${p.uuid}&seller=${p.seller.uuid}`}
      className="group flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-solid border-go-line2 bg-white no-underline shadow-[0_2px_12px_rgba(17,24,39,0.04)] transition-shadow hover:shadow-[0_6px_20px_rgba(17,24,39,0.08)]"
    >
      <div className="relative bg-[#F4F5F7]">
        <Img
          src={p.image}
          alt={p.name}
          className="aspect-square w-full bg-[#F4F5F7] [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
        />
        {pct > 0 && (
          <span className="absolute left-2 top-2 rounded-[8px] bg-go-bright px-2 py-[3px] text-[0.75rem] font-[800] text-white">
            −{pct}%
          </span>
        )}
        {!p.seller.is_open && (
          <span className="absolute inset-x-2 bottom-2 rounded-[8px] bg-black/60 px-2 py-1 text-center text-[0.719rem] font-[700] text-white">
            Sotuvchi hozir yopiq
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-2.5 pt-2">
        <div className="line-clamp-2 min-h-[2.5em] text-[0.875rem] font-[500] leading-[1.25] text-[#111827]">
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
        {delivery && (
          <div className="mt-1 truncate text-[0.719rem] font-[700] text-go-green">{delivery}</div>
        )}
        <div className="mt-auto flex items-end gap-2 pt-2">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[1rem] font-[900] tracking-[-0.3px] text-go-ink">
              {formatSum(p.final_price)} so&apos;m
            </div>
            {hasDiscount && (
              <div className="truncate text-[0.75rem] text-go-hint line-through">
                {formatSum(p.price)} so&apos;m
              </div>
            )}
          </div>
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-go-bright text-white transition-colors group-hover:bg-go-green"
            aria-hidden
          >
            <IconCart size={19} />
          </span>
        </div>
      </div>
    </Link>
  )
}

export default function MarketPage() {
  const [text, setText] = useState('')
  const q = useDebounced(text.trim())
  // Asosiy kategoriya va (ixtiyoriy) uning subkategoriyasi; lenta eng ichkisini oladi
  const [parentCat, setParentCat] = useState<string | null>(null)
  const [subCat, setSubCat] = useState<string | null>(null)
  const category = subCat ?? parentCat
  const [pickup, setPickup] = useState(false)
  const [discount, setDiscount] = useState(false)
  const [sort, setSort] = useState<MarketSort>('popular')

  const categoriesQ = useBaseCategories('SHOP', 'MARKET')
  const sellersQ = usePartners('SHOP', undefined, {}, 'MARKET')
  const bannersQ = useBanners('SHOP')
  const query = useMemo(
    () => ({ category, q: q.length >= 2 ? q : undefined, pickup, discount, sort }),
    [category, q, pickup, discount, sort]
  )
  const productsQ = useMarketProducts(query)

  // Hamkor soniga qaramaymiz: ko'rinishini superadmin'dagi "faol" belgisi hal qiladi
  // (ro'yxat hamma uchun keshlanadi, test sotuvchilar u yerda hisobga olinmaydi)
  const allCats = categoriesQ.data || []
  const categories = allCats.filter((c) => !c.parent)
  const subcategories = parentCat ? allCats.filter((c) => c.parent === parentCat) : []
  const sellers = useMemo(() => sellersQ.data || [], [sellersQ.data])
  // Do'kon bannerlaridan faqat MilliyMarket sotuvchilariniki
  const banners = useMemo(() => {
    const ids = new Set(sellers.map((s) => s.uuid))
    return (bannersQ.data || []).filter((b) => b.partner && ids.has(b.partner.uuid))
  }, [bannersQ.data, sellers])
  const products = productsQ.data?.pages.flatMap((pg) => pg.products) || []
  const total = productsQ.data?.pages[0]?.count ?? 0
  const filtered = !!(category || query.q || pickup || discount)
  const sortInfo = SORTS.find((s) => s.value === sort) || SORTS[0]
  const activeCat = allCats.find((c) => c.uuid === category)
  const sectionTitle = query.q ? 'Qidiruv natijalari' : activeCat?.name || sortInfo.title

  const pickCategory = (id: string | null) => {
    setParentCat(id)
    setSubCat(null)
  }

  const reset = () => {
    setText('')
    pickCategory(null)
    setPickup(false)
    setDiscount(false)
  }

  return (
    <div className="pb-10">
      <FoodHeader title="MilliyMarket" />

      <Page className="pt-2.5 lg:pt-6">
        <h1 className="m-0 mb-4 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
          MilliyMarket
        </h1>
        {/* Taomlardagi qidiruv maydoni: lupa + matn + o'ngda saralash belgisi */}
        <div className="flex h-[50px] items-center gap-2.5 rounded-[20px] bg-[#F2F3F5] pl-4 pr-1.5 lg:max-w-[560px]">
          <IconSearch size={22} className="shrink-0 text-[#4B5563]" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Qidiruv: masalan, quloqchin, kabel..."
            aria-label="Tovar qidirish"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[0.906rem] font-[500] text-go-ink outline-none placeholder:text-[#8A919C]"
            inputMode="search"
            enterKeyHint="search"
          />
          {text ? (
            <button
              type="button"
              aria-label="Tozalash"
              onClick={() => setText('')}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[#4B5563]"
            >
              <IconClose size={20} />
            </button>
          ) : (
            <label
              className="relative flex h-10 w-10 cursor-pointer items-center justify-center text-[#4B5563]"
              aria-label="Saralash"
            >
              <IconSliders size={21} />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as MarketSort)}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Saralash"
              >
                {SORTS.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </Page>

      {/* Banner: sotuvchilar banneri bo'lsa — karusel, bo'lmasa o'zimizniki */}
      <div className="mx-auto mt-3 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
        {banners.length > 0 ? (
          <PromoCarousel banners={banners} />
        ) : (
          <div className="px-4 lg:px-0">
            <MarketHero />
          </div>
        )}
      </div>

      {/* Kategoriyalar: "Barchasi" + platforma kategoriyalari (dumaloq belgi, ostida nom) */}
      {(categoriesQ.isLoading || categories.length > 0) && (
        <div className="mx-auto mt-4 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
          <div className="no-scrollbar flex gap-1 overflow-x-auto px-3 lg:px-0">
            {categoriesQ.isLoading
              ? [0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex w-[78px] shrink-0 flex-col items-center gap-1.5">
                    <Skeleton className="h-[58px] w-[58px] !rounded-full" />
                    <Skeleton className="h-3 w-12" />
                  </div>
                ))
              : [null, ...categories].map((c) => {
                  const id = c?.uuid ?? null
                  const on = parentCat === id
                  return (
                    <button
                      key={id ?? 'all'}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pickCategory(id)}
                      className="flex w-[78px] shrink-0 cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent px-0 pb-1 pt-0"
                    >
                      <span
                        className={cx(
                          'flex h-[58px] w-[58px] items-center justify-center rounded-full transition-colors',
                          on ? 'bg-go-soft text-go-green' : 'bg-[#F4F5F7] text-[#1F2937]'
                        )}
                      >
                        {c ? (
                          <Img
                            src={c.logo}
                            alt=""
                            className="h-9 w-9 bg-transparent [&_img]:object-contain"
                          />
                        ) : (
                          <IconGrid size={26} />
                        )}
                      </span>
                      <span
                        className={cx(
                          'line-clamp-2 w-full text-center text-[0.75rem] leading-[1.15]',
                          on ? 'font-[800] text-go-green' : 'font-[500] text-[#374151]'
                        )}
                      >
                        {c ? c.name : 'Barchasi'}
                      </span>
                      <span
                        className={cx(
                          'h-[3px] w-10 rounded-full transition-colors',
                          on ? 'bg-go-green' : 'bg-transparent'
                        )}
                      />
                    </button>
                  )
                })}
          </div>
        </div>
      )}

      {/* Subkategoriyalar — asosiy kategoriya tanlanganda */}
      {subcategories.length > 0 && (
        <div className="mx-auto mt-2 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 lg:px-0">
            {[null, ...subcategories].map((s) => {
              const on = subCat === (s?.uuid ?? null)
              return (
                <button
                  key={s?.uuid ?? 'all'}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSubCat(s?.uuid ?? null)}
                  className={cx(
                    'flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-solid px-3 text-[0.813rem] font-[600] transition-colors',
                    on
                      ? 'border-go-green bg-go-soft text-go-green'
                      : 'border-go-line2 bg-white text-[#374151]'
                  )}
                >
                  {s?.logo && (
                    <Img
                      src={s.logo}
                      alt=""
                      className="h-5 w-5 bg-transparent [&_img]:object-contain"
                    />
                  )}
                  {s ? s.name : 'Hammasi'}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Filtrlar — Taomlardagi qator uslubida; oxirida sotuvchilar */}
      <div className="mx-auto mt-3 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
        <div className="no-scrollbar flex h-10 gap-2 overflow-x-auto px-4 lg:px-0">
          <label className="relative flex h-10 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[20px] bg-[#F2F3F5] pl-3.5 pr-2.5 text-[0.844rem] font-[600] text-[#1F2937]">
            {sortInfo.label}
            <IconChevronDown size={17} />
            <select
              aria-label="Saralash"
              value={sort}
              onChange={(e) => setSort(e.target.value as MarketSort)}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {SORTS.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <FilterChip
            active={pickup}
            onClick={() => setPickup((v) => !v)}
            icon={<IconWalk size={17} />}
          >
            Olib ketsa bo&apos;ladi
          </FilterChip>
          <FilterChip
            active={discount}
            onClick={() => setDiscount((v) => !v)}
            icon={<IconTag size={17} />}
          >
            Chegirmada
          </FilterChip>
          {sellers.map((s) => (
            <Link
              key={s.uuid}
              href={`/store/?id=${s.uuid}`}
              className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[20px] bg-[#F2F3F5] pl-1 pr-3.5 text-[0.844rem] font-[600] text-[#1F2937] no-underline"
            >
              <Img src={s.logo} alt="" className="h-8 w-8 shrink-0 rounded-full" />
              <span className="max-w-[140px] truncate">{s.name}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* Tovarlar */}
      <Page className="mt-5">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="m-0 min-w-0 truncate text-[1.25rem] font-[800] tracking-[-0.4px] text-[#1B1F2E] lg:text-[1.5rem]">
            {sectionTitle}
          </h2>
          {filtered ? (
            <button
              type="button"
              onClick={reset}
              className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[0.875rem] font-[700] text-go-green"
            >
              Tozalash
            </button>
          ) : total > 0 ? (
            <span className="shrink-0 pb-[3px] text-[0.875rem] font-[600] text-[#9CA3AF]">
              {total} ta
            </span>
          ) : null}
        </div>

        {productsQ.isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-[18px] border border-solid border-go-line2"
              >
                <Skeleton className="aspect-square w-full !rounded-none" />
                <div className="p-2.5">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="mt-1.5 h-3.5 w-2/3" />
                  <Skeleton className="mt-3 h-5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : productsQ.isError ? (
          <EmptyState
            emoji="📡"
            title="Tovarlarni yuklab bo'lmadi"
            text="Internetni tekshirib, qaytadan urinib ko'ring"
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
            <div
              className={cx(
                'grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 lg:grid-cols-5 lg:gap-4',
                productsQ.isPlaceholderData && 'opacity-60'
              )}
            >
              {products.map((p) => (
                <ProductCard key={`${p.seller.uuid}-${p.uuid}`} p={p} />
              ))}
            </div>
            {productsQ.hasNextPage && (
              <button
                type="button"
                disabled={productsQ.isFetchingNextPage}
                onClick={() => productsQ.fetchNextPage()}
                className="mx-auto mt-5 flex h-[46px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-solid border-[#D7EBDD] bg-[#F3FAF5] text-[0.906rem] font-[700] text-go-green disabled:opacity-60 lg:max-w-[360px]"
              >
                {productsQ.isFetchingNextPage ? 'Yuklanmoqda...' : "Yana ko'rsatish"}
                <IconArrowRight size={18} />
              </button>
            )}
          </>
        )}
      </Page>
    </div>
  )
}
