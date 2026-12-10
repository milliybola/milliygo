import { message } from 'antd'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BuyControl,
  GoldCartButton,
  PackagingPicker,
  ProductOptionsBlock,
  discountLabel,
  useProductPurchase,
} from '../components/store/StoreKit'
import { cartCount, useCart } from '../lib/cart'
import { useMarketProducts, useMenu, usePartner } from '../lib/queries'
import { useHydrated } from '../lib/session'
import type { MarketProduct, Partner, Product } from '../lib/types'
import { cx, dealBadge, formatSum, marketDeliveryLabel } from '../lib/utils'
import {
  IconBack,
  IconBasket,
  IconChevronRight,
  IconShare,
  IconStar,
  IconStore,
  IconTruck,
  IconWalk,
} from '../ui/icons'
import { Button, EmptyState, Img, Skeleton } from '../ui/primitives'

const productHref = (productUuid: string, sellerUuid: string) =>
  `/market/product/?id=${productUuid}&seller=${sellerUuid}`

/** Rasm(lar): surib ko'riladi, pastda nuqtalar */
function Gallery({ product }: { product: Product }) {
  const images = useMemo(() => {
    const all = [product.image, ...product.images].filter((x): x is string => !!x)
    return Array.from(new Set(all))
  }, [product.image, product.images])
  const [idx, setIdx] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const badge = discountLabel(product)
  const deal = dealBadge(product)

  return (
    <div className="relative overflow-hidden rounded-[24px] bg-[#F4F5F7]">
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget
          setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
        }}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
      >
        {(images.length ? images : [null]).map((src, i) => (
          <div key={src ?? i} className="w-full shrink-0 snap-center">
            <Img
              src={src}
              alt={product.name}
              className="aspect-square w-full bg-[#F4F5F7] [&_img]:object-contain"
            />
          </div>
        ))}
      </div>
      {(badge || deal) && (
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1">
          {badge && (
            <span className="rounded-[9px] bg-go-bright px-2.5 py-1 text-[0.875rem] font-[800] text-white">
              {badge}
            </span>
          )}
          {deal && (
            <span className="rounded-[9px] bg-go-gold px-2.5 py-1 text-[0.875rem] font-[900] text-go-ink">
              {deal}
            </span>
          )}
        </div>
      )}
      {images.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={`${i + 1}-rasm`}
              onClick={() =>
                ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' })
              }
              className={cx(
                'h-2 cursor-pointer rounded-full border-0 p-0 transition-all',
                i === idx ? 'w-5 bg-go-green' : 'w-2 bg-black/20'
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Yetkazish / olib ketish shartlari */
function DeliveryCard({ partner }: { partner: Partner }) {
  const when = marketDeliveryLabel(partner) || 'Sotuvchi yetkazib beradi'
  return (
    <div className="rounded-[18px] border border-solid border-go-line2 bg-white">
      <div className="flex items-center gap-3 px-3.5 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-go-soft text-go-green">
          <IconTruck size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.938rem] font-[800] text-go-ink">{when}</div>
          <div className="text-[0.813rem] text-go-muted">
            {partner.delivery_fee > 0
              ? `Yetkazish ${formatSum(partner.delivery_fee)} so'mdan`
              : 'Narxi manzilingizga qarab hisoblanadi'}
          </div>
        </div>
      </div>
      {partner.supports_pickup && (
        <div className="flex items-center gap-3 border-0 border-t border-solid border-go-line2 px-3.5 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-go-bluesoft text-go-blue">
            <IconWalk size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[0.938rem] font-[800] text-go-ink">Do&apos;kondan olib ketish</div>
            <div className="truncate text-[0.813rem] text-go-muted">
              Bepul{partner.address ? ` · ${partner.address}` : ''}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SellerCard({ partner }: { partner: Partner }) {
  return (
    <Link
      href={`/store/?id=${partner.uuid}`}
      className="flex items-center gap-3 rounded-[18px] border border-solid border-go-line2 bg-white px-3.5 py-3 no-underline hover:bg-[#FAFAFB]"
    >
      <Img src={partner.logo} alt="" className="h-12 w-12 shrink-0 rounded-[14px]" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[1rem] font-[800] text-go-ink">{partner.name}</div>
        <div className="mt-0.5 flex items-center gap-1 text-[0.813rem] text-go-muted">
          {partner.rating > 0 && (
            <>
              <IconStar size={14} className="text-go-gold" />
              <span className="font-[700] text-go-ink">{partner.rating.toFixed(1)}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <IconStore size={14} />
          <span>Do&apos;konga o&apos;tish</span>
        </div>
      </div>
      <IconChevronRight size={20} className="shrink-0 text-go-hint" />
    </Link>
  )
}

/** Kichik tovar kartasi (o'xshash / shu do'kondan) */
function MiniCard({ href, product, seller }: { href: string; product: Product; seller?: string }) {
  const sale = product.final_price < product.price
  return (
    <Link
      href={href}
      className="flex w-[148px] shrink-0 flex-col overflow-hidden rounded-[16px] border border-solid border-go-line2 bg-white no-underline lg:w-auto"
    >
      <Img src={product.image} alt={product.name} className="aspect-square w-full bg-[#F4F5F7]" />
      <div className="p-2">
        <div className="line-clamp-2 min-h-[2.5em] text-[0.813rem] leading-[1.25] text-[#111827]">
          {product.name}
        </div>
        {seller && <div className="mt-0.5 truncate text-[0.719rem] text-go-muted">{seller}</div>}
        <div
          className={cx('mt-1 text-[0.938rem] font-[900]', sale ? 'text-go-red' : 'text-go-ink')}
        >
          {formatSum(product.final_price)} so&apos;m
        </div>
      </div>
    </Link>
  )
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="m-0 mb-2.5 px-4 text-[1.25rem] font-[800] tracking-[-0.4px] text-[#1B1F2E] lg:px-0">
        {title}
      </h2>
      <div className="no-scrollbar flex gap-2.5 overflow-x-auto px-4 pb-1 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible lg:px-0">
        {children}
      </div>
    </section>
  )
}

function ProductView({
  partner,
  product,
  sameSeller,
  baseCategory,
}: {
  partner: Partner
  product: Product
  sameSeller: Product[]
  baseCategory?: string
}) {
  const purchase = useProductPurchase(partner, product)
  const { line, pack, anyCount } = purchase
  const sale = product.final_price < product.price
  const desc = product.description.trim()
  const showDesc = !!desc && desc.toLowerCase() !== product.name.toLowerCase()

  // O'xshash tovarlar: shu platforma kategoriyasidan, boshqa sotuvchilar ham
  const similarQ = useMarketProducts({ category: baseCategory }, !!baseCategory)
  const similar: MarketProduct[] = (similarQ.data?.pages[0]?.products || [])
    .filter((p) => p.uuid !== product.uuid)
    .slice(0, 10)
  const more = sameSeller.filter((p) => p.uuid !== product.uuid).slice(0, 10)

  return (
    <>
      <div className="mx-auto w-full max-w-[720px] lg:grid lg:max-w-[1180px] lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:px-6">
        <div className="px-3 lg:px-0">
          <Gallery product={product} />
        </div>

        <div className="px-4 pt-4 lg:px-0 lg:pt-0">
          <div className="flex items-baseline gap-2">
            <span
              className={cx(
                'text-[1.75rem] font-[900] tracking-[-0.6px]',
                sale ? 'text-go-red' : 'text-go-ink'
              )}
            >
              {formatSum(line.price)} so&apos;m
            </span>
            {sale && (
              <span className="text-[0.938rem] text-go-hint line-through">
                {formatSum(line.old_price ?? product.price)} so&apos;m
              </span>
            )}
          </div>
          <h1 className="m-0 mt-1 text-[1.25rem] font-[700] leading-[1.25] text-go-ink lg:text-[1.5rem]">
            {product.name}
          </h1>
          {product.brand && (
            <div className="mt-1 text-[0.875rem] text-go-muted">Brend: {product.brand}</div>
          )}
          {product.stock_quantity != null &&
            product.stock_quantity > 0 &&
            product.stock_quantity <= 5 && (
              <div className="mt-2 text-[0.875rem] font-[800] text-[#B45309]">
                Faqat {product.stock_quantity} ta qoldi
              </div>
            )}

          <div className="-mx-4 lg:mx-0">
            <PackagingPicker p={purchase} />
            <ProductOptionsBlock p={purchase} />
          </div>

          <div className="mt-4">
            <DeliveryCard partner={partner} />
          </div>
          <div className="mt-3">
            <SellerCard partner={partner} />
          </div>

          {showDesc && (
            <div className="mt-5">
              <h2 className="m-0 text-[1.125rem] font-[800] text-go-ink">Tovar haqida</h2>
              <p className="m-0 mt-1.5 whitespace-pre-line text-[0.906rem] leading-[1.5] text-[#4B5563]">
                {desc}
              </p>
            </div>
          )}

          {/* Kompyuterda — narx va tugma shu yerda */}
          <div className="mt-5 hidden items-center gap-3 lg:flex">
            <BuyControl p={purchase} className="!w-[240px]" />
            {anyCount > 0 && <GoldCartButton partner={partner} compact />}
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
        {similar.length > 0 && (
          <Row title="O'xshash tovarlar">
            {similar.map((p) => (
              <MiniCard
                key={`${p.seller.uuid}-${p.uuid}`}
                href={productHref(p.uuid, p.seller.uuid)}
                product={p}
                seller={p.seller.name}
              />
            ))}
          </Row>
        )}
        {more.length > 0 && (
          <Row title="Shu do'kondan yana">
            {more.map((p) => (
              <MiniCard key={p.uuid} href={productHref(p.uuid, partner.uuid)} product={p} />
            ))}
          </Row>
        )}
      </div>

      {/* Telefonda — pastki panel: narx + "Savatga" */}
      <div className="sticky bottom-0 z-40 mt-6 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-3px_14px_rgba(0,0,0,0.06)] lg:hidden">
        {anyCount > 0 && (
          <div className="pointer-events-none absolute bottom-full right-4 mb-3">
            <span className="pointer-events-auto">
              <GoldCartButton partner={partner} compact />
            </span>
          </div>
        )}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className={cx('text-[1.375rem] font-[900]', sale ? 'text-go-red' : 'text-go-ink')}>
              {formatSum(line.price)} so&apos;m
            </div>
            {sale && (
              <div className="text-[0.8125rem] text-go-hint line-through">
                {formatSum(line.old_price ?? product.price)} so&apos;m
              </div>
            )}
            {pack && <div className="text-[0.75rem] text-go-muted">{pack.name}</div>}
          </div>
          <BuyControl p={purchase} />
        </div>
      </div>
    </>
  )
}

/** Tepa panel: orqaga, ulashish, savat */
function TopBar({ partner }: { partner?: Partner }) {
  const router = useRouter()
  const hydrated = useHydrated()
  const cart = useCart((s) => (partner ? s.carts[partner.uuid] : undefined))
  const count = hydrated ? cartCount(cart) : 0
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ url, title: document.title })
      else {
        await navigator.clipboard.writeText(url)
        message.success('Havola nusxalandi')
      }
    } catch {
      /* bekor qilindi */
    }
  }
  const icon =
    'flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-[#F2F3F5] text-[#111] no-underline'
  return (
    <div className="sticky top-0 z-50 bg-white/[0.97] backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[720px] items-center gap-2 px-3 lg:max-w-[1180px] lg:px-6">
        <button
          type="button"
          aria-label="Orqaga"
          onClick={() => (window.history.length > 1 ? router.back() : router.push('/market/'))}
          className={icon}
        >
          <IconBack size={22} />
        </button>
        <Link
          href="/market/"
          className="min-w-0 flex-1 truncate text-center text-[1.0625rem] font-[900] tracking-[-0.3px] text-go-ink no-underline"
        >
          MilliyMarket
        </Link>
        <button type="button" aria-label="Ulashish" onClick={share} className={icon}>
          <IconShare size={20} />
        </button>
        {partner && (
          <Link
            href={`/cart/?partner=${partner.uuid}`}
            aria-label="Savat"
            className={cx(icon, 'relative')}
          >
            <IconBasket size={21} />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-go-red px-1 text-[0.6875rem] font-[800] text-white">
                {count > 99 ? '99+' : Math.round(count)}
              </span>
            )}
          </Link>
        )}
      </div>
    </div>
  )
}

/** /market/product/?id=<tovar>&seller=<sotuvchi> — MilliyMarket tovar sahifasi */
export default function MarketProductPage() {
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : undefined
  const seller = typeof router.query.seller === 'string' ? router.query.seller : undefined
  const partnerQ = usePartner(seller)
  const menuQ = useMenu(seller)

  // React Compiler o'zi yodlab qoladi — qo'lda useMemo kerak emas
  const categories = menuQ.data?.categories || []
  let found: { product: Product; base?: string } | null = null
  for (const c of categories) {
    const p = c.products.find((x) => x.uuid === id)
    if (p) {
      found = { product: p, base: c.base_uuid }
      break
    }
  }
  const sameSeller = categories.flatMap((c) => c.products)

  const loading = !router.isReady || partnerQ.isLoading || menuQ.isLoading
  const partner = partnerQ.data

  return (
    <div className="min-h-screen bg-white lg:pb-10">
      <TopBar partner={partner} />
      {loading ? (
        <div className="mx-auto w-full max-w-[720px] px-3 lg:grid lg:max-w-[1180px] lg:grid-cols-2 lg:gap-8 lg:px-6">
          <Skeleton className="aspect-square w-full !rounded-[24px]" />
          <div className="px-1 pt-4 lg:pt-0">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="mt-2 h-5 w-full" />
            <Skeleton className="mt-1.5 h-5 w-2/3" />
            <Skeleton className="mt-5 h-[120px] w-full" />
          </div>
        </div>
      ) : partnerQ.isError || menuQ.isError ? (
        <EmptyState
          emoji="📡"
          title="Tovarni yuklab bo'lmadi"
          text="Internetni tekshirib, qaytadan urinib ko'ring"
          action={
            <Button
              onClick={() => {
                partnerQ.refetch()
                menuQ.refetch()
              }}
            >
              Qayta urinish
            </Button>
          }
        />
      ) : !partner || !found ? (
        <EmptyState
          emoji="🔍"
          title="Tovar topilmadi"
          text="U sotuvdan olingan yoki havola eskirgan bo'lishi mumkin."
          action={<Button href="/market/">MilliyMarket&apos;ga qaytish</Button>}
        />
      ) : (
        <ProductView
          key={found.product.uuid}
          partner={partner}
          product={found.product}
          sameSeller={sameSeller}
          baseCategory={found.base}
        />
      )}
    </div>
  )
}
