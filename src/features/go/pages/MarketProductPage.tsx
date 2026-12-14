import { message } from 'antd'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import MarketProductCard from '../components/market/MarketProductCard'
import VariantPicker, { summaryOf, variantMembers } from '../components/market/VariantPicker'
import {
  BuyControl,
  GoldCartButton,
  PackagingPicker,
  ProductOptionsBlock,
  discountLabel,
  useProductPurchase,
  type ProductPurchase,
} from '../components/store/StoreKit'
import { cartCount, useCart } from '../lib/cart'
import { useBaseCategories, useMarketProducts, useMenu, usePartner } from '../lib/queries'
import { useHydrated } from '../lib/session'
import type { BaseCategory, MarketProduct, Partner, Product } from '../lib/types'
import { cx, dealBadge, formatSum, marketDeliveryLabel } from '../lib/utils'
import {
  IconBack,
  IconBag,
  IconBasket,
  IconCheck,
  IconChevronRight,
  IconCopy,
  IconReturn,
  IconShare,
  IconShield,
  IconStar,
  IconStore,
  IconTruck,
  IconWalk,
} from '../ui/icons'
import { Button, EmptyState, Img, Skeleton } from '../ui/primitives'

const WRAP = 'mx-auto w-full max-w-[720px] lg:max-w-[1240px] lg:px-6'

/** Tovar rasmlari (asosiy + qo'shimcha), takrorsiz */
const imagesOf = (p: Product) =>
  Array.from(new Set([p.image, ...p.images].filter((x): x is string => !!x)))

/** Sotuvchi ma'lumotidan lenta kartasi uchun MarketProduct */
const asMarket = (p: Product, s: Partner): MarketProduct => ({
  ...p,
  seller: {
    uuid: s.uuid,
    name: s.name,
    logo: s.logo,
    rating: s.rating,
    is_open: s.is_open,
    supports_pickup: s.supports_pickup,
    delivery_days: s.delivery_days,
    delivery_time_minutes: s.delivery_time_minutes,
    delivery_fee: s.delivery_fee,
  },
})

/* ───────────────────────── Galereya ───────────────────────── */

/**
 * Telefonda — surib ko'riladi, pastda nuqtalar.
 * Kompyuterda — chapda kichik rasmlar ustuni, rasm ustida ‹ › tugmalari.
 */
function Gallery({ product }: { product: Product }) {
  const images = imagesOf(product)
  const [idx, setIdx] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const badge = discountLabel(product)
  const deal = dealBadge(product)
  const go = (i: number) => {
    const el = ref.current
    if (!el || images.length === 0) return
    const next = (i + images.length) % images.length
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
  }
  const arrow =
    'absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-white/95 text-go-ink shadow-[0_4px_14px_rgba(0,0,0,0.12)] hover:bg-white lg:flex'

  return (
    <div className="flex gap-3">
      {images.length > 1 && (
        <div className="no-scrollbar hidden max-h-[560px] w-[68px] shrink-0 flex-col gap-2 overflow-y-auto lg:flex">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={`${i + 1}-rasm`}
              onClick={() => go(i)}
              onMouseEnter={() => go(i)}
              className={cx(
                'shrink-0 cursor-pointer overflow-hidden rounded-[12px] border-2 border-solid bg-[#F4F5F7] p-0',
                i === idx ? 'border-go-green' : 'border-transparent hover:border-go-line2'
              )}
            >
              <Img src={src} alt="" className="aspect-[3/4] w-full [&_img]:object-cover" />
            </button>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1 overflow-hidden rounded-[24px] bg-[#F4F5F7]">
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
                className="aspect-square w-full bg-[#F4F5F7] lg:aspect-[4/5] [&_img]:object-contain"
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
          <>
            <button
              type="button"
              aria-label="Oldingi rasm"
              onClick={() => go(idx - 1)}
              className={cx(arrow, 'left-3 rotate-180')}
            >
              <IconChevronRight size={22} />
            </button>
            <button
              type="button"
              aria-label="Keyingi rasm"
              onClick={() => go(idx + 1)}
              className={cx(arrow, 'right-3')}
            >
              <IconChevronRight size={22} />
            </button>
            <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 lg:hidden">
              {images.map((src, i) => (
                <span
                  key={src}
                  className={cx(
                    'h-2 rounded-full transition-all',
                    i === idx ? 'w-5 bg-go-green' : 'w-2 bg-black/20'
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/* ───────────────────────── Xarid bloki ───────────────────────── */

function Price({ p, big }: { p: ProductPurchase; big?: boolean }) {
  const { line, item, pack } = p
  const sale = item.final_price < item.price
  const pct = sale && item.price > 0 ? Math.round((1 - item.final_price / item.price) * 100) : 0
  return (
    <div>
      {pct > 0 && (
        <span className="mb-1.5 inline-block rounded-[7px] bg-go-bright px-2 py-[3px] text-[0.75rem] font-[800] uppercase text-white">
          −{pct}% chegirma
        </span>
      )}
      <div
        className={cx(
          'font-[900] tracking-[-0.6px]',
          big ? 'text-[2rem] leading-[1.1]' : 'text-[1.75rem]',
          sale ? 'text-go-green' : 'text-go-ink'
        )}
      >
        {formatSum(line.price)} so&apos;m
        {!pack && item.unit === 'KG' && (
          <span className="text-[1rem] font-[700] text-go-muted"> / kg</span>
        )}
      </div>
      {sale && (
        <div className="mt-0.5 text-[0.9375rem] text-go-hint line-through">
          {formatSum(line.old_price ?? item.price)} so&apos;m
        </div>
      )}
    </div>
  )
}

/** Katta "Savatga qo'shish" tugmasi: ostida yetkazish muddati; savatda bo'lsa — − N + */
function BigBuyButton({ p, when }: { p: ProductPurchase; when: string | null }) {
  const { open, item, hasGroups, valid, missing, count, bump } = p
  if (!open || !item.is_available || (count > 0 && !hasGroups)) {
    return <BuyControl p={p} className="!h-[58px] !w-full" />
  }
  const ready = !hasGroups || valid
  return (
    <button
      type="button"
      onClick={() =>
        ready ? bump(1) : message.warning(`«${missing?.name}» bo'yicha tanlovni to'ldiring`)
      }
      className={cx(
        'flex h-[58px] w-full cursor-pointer flex-col items-center justify-center rounded-[16px] border-0 text-white transition-colors',
        ready ? 'bg-go-bright hover:bg-go-green' : 'bg-go-bright/60'
      )}
    >
      <span className="text-[1.0625rem] font-[800] leading-tight">
        {!ready
          ? 'Variantni tanlang'
          : count > 0
            ? `Yana qo'shish (${p.qtyShown})`
            : "Savatga qo'shish"}
      </span>
      {when && <span className="text-[0.75rem] font-[600] opacity-90">{when}</span>}
    </button>
  )
}

function BuyBox({ p, partner }: { p: ProductPurchase; partner: Partner }) {
  const { item, anyCount } = p
  const when = marketDeliveryLabel(partner)
  const stock = item.stock_quantity
  return (
    <div className="rounded-[22px] border border-solid border-go-line2 bg-white p-5 shadow-[0_6px_24px_rgba(17,24,39,0.06)]">
      <Price p={p} big />
      <div className="mt-4">
        <BigBuyButton p={p} when={when} />
      </div>
      {anyCount > 0 && (
        <Link
          href={`/cart/?partner=${partner.uuid}`}
          className="mt-2 flex h-11 items-center justify-center rounded-[14px] bg-go-soft text-[0.9375rem] font-[800] text-go-green no-underline hover:brightness-95"
        >
          Savatga o&apos;tish
        </Link>
      )}
      <div className="mt-4 flex flex-col gap-2.5 text-[0.875rem] text-go-ink">
        {item.is_available && (
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-go-soft text-go-green">
              <IconCheck size={16} />
            </span>
            {stock != null && stock > 0
              ? stock <= 5
                ? `Faqat ${stock} ta qoldi — shoshiling`
                : `${Math.floor(stock)} ta xarid qilish mumkin`
              : 'Sotuvda bor'}
          </div>
        )}
        {partner.supports_pickup && (
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-go-bluesoft text-go-blue">
              <IconWalk size={16} />
            </span>
            Do&apos;kondan o&apos;zingiz olib ketishingiz mumkin
          </div>
        )}
      </div>
    </div>
  )
}

/* ───────────────────────── Yon kartalar ───────────────────────── */

function DeliveryCard({ partner }: { partner: Partner }) {
  const when = marketDeliveryLabel(partner) || 'Sotuvchi yetkazib beradi'
  return (
    <div className="rounded-[22px] border border-solid border-go-line2 bg-white p-5">
      <h3 className="m-0 text-[1.1875rem] font-[800] text-go-ink">Yetkazish</h3>
      <div className="mt-3 flex gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-soft text-go-green">
          <IconTruck size={19} />
        </span>
        <div className="min-w-0">
          <div className="text-[0.9375rem] font-[800] text-go-ink">{when}</div>
          <div className="mt-0.5 text-[0.8125rem] leading-[1.4] text-go-muted">
            {partner.delivery_fee > 0
              ? `Sotuvchining o'zi olib keladi · ${formatSum(partner.delivery_fee)} so'mdan`
              : "Sotuvchining o'zi olib keladi · narxi manzilingizga qarab"}
          </div>
        </div>
      </div>
      {partner.supports_pickup && (
        <div className="mt-3.5 flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-bluesoft text-go-blue">
            <IconWalk size={19} />
          </span>
          <div className="min-w-0">
            <div className="text-[0.9375rem] font-[800] text-go-ink">Olib ketish — bepul</div>
            <div className="mt-0.5 text-[0.8125rem] leading-[1.4] text-go-muted">
              {partner.address || "Do'kon manzilidan o'zingiz olasiz"}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SellerCard({ partner }: { partner: Partner }) {
  return (
    <div className="rounded-[22px] border border-solid border-go-line2 bg-white p-5">
      <div className="flex items-center gap-3">
        <Img src={partner.logo} alt="" className="h-12 w-12 shrink-0 rounded-[14px]" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[1rem] font-[800] text-go-ink">{partner.name}</div>
          <div className="mt-0.5 flex items-center gap-1 text-[0.8125rem] text-go-muted">
            {partner.rating > 0 && (
              <>
                <IconStar size={14} className="text-go-gold" />
                <span className="font-[700] text-go-ink">{partner.rating.toFixed(1)}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <span className={partner.is_open ? 'text-go-green' : 'text-go-red'}>
              {partner.is_open ? 'Hozir ochiq' : 'Hozir yopiq'}
            </span>
          </div>
        </div>
      </div>
      <Link
        href={`/store/?id=${partner.uuid}`}
        className="mt-4 flex h-11 items-center justify-center gap-2 rounded-[14px] bg-[#F2F3F5] text-[0.9375rem] font-[700] text-go-ink no-underline hover:bg-[#E9EAED]"
      >
        <IconStore size={18} />
        Do&apos;konga o&apos;tish
      </Link>
    </div>
  )
}

/* ───────────────────────── Kafolat va qaytarish ───────────────────────── */

/** Mijozga: kafolat (sotuvchidan) va qaytarish qoidasi (do'konniki; tovar "qaytarilmaydi" bo'lsa — shu) */
function returnInfo(product: Product, partner: Partner): { title: string; text: string } | null {
  if (product.non_returnable || partner.return_days === 0) {
    return { title: 'Qaytarilmaydi', text: 'Olayotganda tovarni tekshirib oling.' }
  }
  if (partner.return_days == null) return null
  return {
    title: `${partner.return_days} kun ichida qaytarish`,
    text: `${partner.return_note ? `${partner.return_note}. ` : ''}Olayotganda tovarni tekshirib oling.`,
  }
}

function WarrantyCard({ product, partner }: { product: Product; partner: Partner }) {
  const ret = returnInfo(product, partner)
  if (!product.warranty_months && !ret) return null
  return (
    <div className="rounded-[22px] border border-solid border-go-line2 bg-white p-5">
      <h3 className="m-0 text-[1.1875rem] font-[800] text-go-ink">Kafolat va qaytarish</h3>
      {product.warranty_months ? (
        <div className="mt-3 flex gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-go-bluesoft text-go-blue">
            <IconShield size={19} />
          </span>
          <div className="min-w-0">
            <div className="text-[0.9375rem] font-[800] text-go-ink">
              {product.warranty_months} oylik kafolat
            </div>
            <div className="mt-0.5 text-[0.8125rem] leading-[1.4] text-go-muted">
              {product.warranty_note || 'Sotuvchidan'}
            </div>
          </div>
        </div>
      ) : null}
      {ret && (
        <div className={cx('flex gap-3', product.warranty_months ? 'mt-3.5' : 'mt-3')}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF1E6] text-[#C2410C]">
            <IconReturn size={19} />
          </span>
          <div className="min-w-0">
            <div className="text-[0.9375rem] font-[800] text-go-ink">{ret.title}</div>
            <div className="mt-0.5 text-[0.8125rem] leading-[1.4] text-go-muted">{ret.text}</div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── Tavsif tablari ───────────────────────── */

/** "**qalin**" → <b> (xavfsiz: faqat matn tugunlari) */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <b key={i} className="font-[700] text-go-ink">
        {part.slice(2, -2)}
      </b>
    ) : (
      part
    )
  )
}

/** Sotuvchi tavsifi: "# " — sarlavha, "• " / "- " — ro'yxat, bo'sh qator — xatboshi */
function RichDescription({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let para: string[] = []
  const flush = () => {
    if (para.length) {
      blocks.push(
        <p
          key={`p${blocks.length}`}
          className="m-0 mt-3 text-[0.9375rem] leading-[1.65] tracking-normal text-[#374151]"
        >
          {para.map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {inline(l)}
            </span>
          ))}
        </p>
      )
      para = []
    }
    if (list.length) {
      blocks.push(
        <ul key={`u${blocks.length}`} className="m-0 mt-2 list-disc pl-5 marker:text-go-green">
          {list.map((l, i) => (
            <li key={i} className="mt-1">
              {inline(l)}
            </li>
          ))}
        </ul>
      )
      list = []
    }
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) {
      flush()
    } else if (/^#{1,3}\s+/.test(line)) {
      flush()
      blocks.push(
        <h4 key={`h${blocks.length}`} className="m-0 mt-5 text-[1.0625rem] font-[800] text-go-ink">
          {inline(line.replace(/^#{1,3}\s+/, ''))}
        </h4>
      )
    } else if (/^[•\-*]\s+/.test(line)) {
      if (para.length) {
        const keep = list
        list = []
        flush()
        list = keep
      }
      list.push(line.replace(/^[•\-*]\s+/, ''))
    } else {
      if (list.length) flush()
      para.push(line)
    }
  }
  flush()
  return (
    <div className="text-[0.9375rem] leading-[1.65] text-[#374151] [&>*:first-child]:mt-0">
      {blocks}
    </div>
  )
}

type Spec = { name: string; value: string }

/** Barcha xususiyatlar guruhlab: avval asosiylari (brend, kategoriya, kafolat...), keyin sotuvchi to'ldirganlari */
function specGroups(product: Product, category?: string): [string, Spec[]][] {
  const unitWord = product.unit === 'KG' ? 'kg' : 'dona'
  const base: Spec[] = [
    ...(product.brand ? [{ name: 'Brend', value: product.brand }] : []),
    ...(category ? [{ name: 'Kategoriya', value: category }] : []),
    // Tanlangan variant: Rang, Xotira...
    ...product.variant_axes
      .filter((a) => product.variant_values[a])
      .map((a) => ({ name: a, value: product.variant_values[a] })),
  ]
  const groups = new Map<string, Spec[]>([['Asosiy', base]])
  for (const a of product.attributes) {
    const g = a.group.trim() || 'Asosiy'
    if (!groups.has(g)) groups.set(g, [])
    groups.get(g)!.push({ name: a.name, value: a.unit ? `${a.value} ${a.unit}` : a.value })
  }
  const extra: Spec[] = [
    ...(product.warranty_months
      ? [{ name: 'Kafolat', value: `${product.warranty_months} oy` }]
      : []),
    { name: 'Sotiladi', value: product.unit === 'KG' ? 'Kilogramm' : 'Dona' },
    ...product.packagings.map((pk) => ({ name: pk.name, value: `${pk.multiplier} ${unitWord}` })),
  ]
  groups.set('Boshqa', [...(groups.get('Boshqa') || []), ...extra])
  return [...groups.entries()].filter(([, rows]) => rows.length > 0)
}

/** Asosiy xususiyatlar — sahifa yuqorisida (shablondagi birinchi 5 tasi) */
function KeySpecs({ product, onAll }: { product: Product; onAll: () => void }) {
  const top = product.attributes.slice(0, 5)
  if (!top.length) return null
  return (
    <div className="mt-5 border-0 border-t border-solid border-go-line2 pt-4">
      <h3 className="m-0 mb-1.5 text-[0.9375rem] font-[800] text-go-ink">Asosiy xususiyatlar</h3>
      {top.map((a) => (
        <div key={a.name} className="flex gap-3 py-1 text-[0.875rem]">
          <span className="w-[46%] shrink-0 text-go-muted">{a.name}</span>
          <span className="min-w-0 font-[600] text-go-ink">
            {a.unit ? `${a.value} ${a.unit}` : a.value}
          </span>
        </div>
      ))}
      {product.attributes.length > 0 && (
        <button
          type="button"
          onClick={onAll}
          className="mt-1.5 flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-[0.875rem] font-[800] text-go-green"
        >
          Barcha xususiyatlar <IconChevronRight size={16} />
        </button>
      )}
    </div>
  )
}

type DetailsTab = 'desc' | 'specs'

function Details({
  product,
  category,
  tab,
  setTab,
}: {
  product: Product
  category?: string
  tab: DetailsTab
  setTab: (t: DetailsTab) => void
}) {
  const desc = product.description.trim()
  const hasDesc = !!desc && desc.toLowerCase() !== product.name.toLowerCase()
  const shown: DetailsTab = hasDesc ? tab : 'specs'
  const groups = specGroups(product, category)
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      message.success('Nusxalandi')
    } catch {
      /* ruxsat yo'q */
    }
  }
  const tabCls = (on: boolean) =>
    cx(
      'h-11 cursor-pointer rounded-full border-0 px-5 text-[0.9375rem] font-[700] transition-colors',
      on ? 'bg-go-ink text-white' : 'bg-[#F2F3F5] text-go-muted hover:text-go-ink'
    )
  const barcode = product.barcode

  return (
    <section id="tovar-tafsilot" className="scroll-mt-24 px-4 lg:px-0">
      <div className="flex gap-2">
        {hasDesc && (
          <button type="button" onClick={() => setTab('desc')} className={tabCls(shown === 'desc')}>
            Tovar haqida
          </button>
        )}
        <button type="button" onClick={() => setTab('specs')} className={tabCls(shown === 'specs')}>
          Xususiyatlar
        </button>
      </div>
      {barcode && (
        <div className="mt-4 flex items-center justify-between border-0 border-b border-solid border-go-line2 pb-3 text-[0.875rem]">
          <span className="text-go-muted">Shtrix-kod</span>
          <button
            type="button"
            onClick={() => copy(barcode)}
            className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 font-[600] text-go-green"
          >
            {barcode}
            <IconCopy size={15} />
          </button>
        </div>
      )}
      {shown === 'desc' ? (
        <div className="mt-4 max-w-[760px]">
          <RichDescription text={desc} />
        </div>
      ) : (
        <div className="mt-2 lg:grid lg:grid-cols-2 lg:gap-x-10">
          {groups.map(([title, rows]) => (
            <div key={title} className="lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-x-10">
              <h4 className="m-0 mb-1 mt-4 text-[0.9375rem] font-[800] text-go-ink lg:col-span-2">
                {title}
              </h4>
              {rows.map((r) => (
                <div
                  key={`${title}-${r.name}`}
                  className="flex gap-4 border-0 border-b border-dashed border-go-line2 py-2.5 text-[0.9375rem]"
                >
                  <span className="w-[45%] shrink-0 text-go-muted">{r.name}</span>
                  <span className="min-w-0 flex-1 font-[600] text-go-ink">{r.value}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="m-0 mb-3 px-4 text-[1.375rem] font-[800] tracking-[-0.4px] text-[#1B1F2E] lg:px-0 lg:text-[1.625rem]">
        {title}
      </h2>
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
        {children}
      </div>
    </section>
  )
}

/* ───────────────────────── Ixcham tepa panel (kompyuter) ───────────────────────── */

function StickyBar({ p, show }: { p: ProductPurchase; show: boolean }) {
  const { item } = p
  return (
    <div
      className={cx(
        'fixed inset-x-0 top-0 z-[60] hidden border-0 border-b border-solid border-go-line2 bg-white/[0.98] shadow-[0_4px_18px_rgba(0,0,0,0.06)] backdrop-blur transition-transform duration-200 lg:block',
        show ? 'translate-y-0' : '-translate-y-full'
      )}
      aria-hidden={!show}
    >
      <div className="mx-auto flex h-[76px] max-w-[1240px] items-center gap-4 px-6">
        <Img src={item.image} alt="" className="h-14 w-14 shrink-0 rounded-[12px] bg-[#F4F5F7]" />
        <div className="min-w-0 flex-1 truncate text-[1rem] font-[700] text-go-ink">
          {item.name}
        </div>
        <div className="shrink-0 text-[1.5rem] font-[900] tracking-[-0.5px] text-go-ink">
          {formatSum(p.line.price)} so&apos;m
        </div>
        <div className="w-[240px] shrink-0">
          <BigBuyButton p={p} when={null} />
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────── Sahifa ───────────────────────── */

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
  const { pack, anyCount } = purchase

  // Non kesimi: MilliyMarket › Asosiy kategoriya › Subkategoriya
  const cats: BaseCategory[] = useBaseCategories('SHOP', 'MARKET').data || []
  const cat = cats.find((c) => c.uuid === baseCategory)
  const parent = cat?.parent ? cats.find((c) => c.uuid === cat.parent) : undefined
  const crumbs = [parent?.name, cat?.name].filter((x): x is string => !!x)

  // O'xshash tovarlar: shu platforma kategoriyasidan, boshqa sotuvchilar ham
  const similarQ = useMarketProducts({ category: baseCategory }, !!baseCategory)
  const group = product.variant_group
  const similar: MarketProduct[] = (similarQ.data?.pages[0]?.products || [])
    .filter((p) => p.uuid !== product.uuid && (!group || p.variant_group !== group))
    .slice(0, 10)
  // Shu do'kondan yana: variantli tovar — bitta karta (asosiysi), joriy tovar guruhi chiqarilmaydi
  const more = sameSeller
    .filter(
      (p) =>
        p.uuid !== product.uuid &&
        p.is_available &&
        (!p.variant_group || p.variant_group === p.uuid) &&
        (!group || p.variant_group !== group)
    )
    .slice(0, 10)
    .map((p) => ({
      ...asMarket(p, partner),
      variant_summary: summaryOf(variantMembers(p, sameSeller)),
    }))

  // Variantlar (rang, o'lcham): tanlansa — shu variant tovariga o'tiladi (havola ham o'zgaradi)
  const router = useRouter()
  const members = variantMembers(product, sameSeller)
  const pickVariant = (uuid: string) =>
    router.replace(`/market/product/?id=${uuid}&seller=${partner.uuid}`, undefined, {
      shallow: true,
      scroll: false,
    })

  // Xarid bloki ekrandan chiqib ketsa — tepada ixcham panel chiqadi (kompyuter)
  const boxRef = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const [tab, setTab] = useState<DetailsTab>('desc')
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) =>
      setStuck(!e.isIntersecting && e.boundingClientRect.top < 0)
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <>
      <StickyBar p={purchase} show={stuck} />

      <nav
        aria-label="Bo'lim"
        className={cx(
          WRAP,
          'no-scrollbar flex items-center gap-1 overflow-x-auto whitespace-nowrap px-4 pb-3 text-[0.8125rem] text-go-muted'
        )}
      >
        <Link href="/market/" className="text-go-muted no-underline hover:text-go-green">
          MilliyMarket
        </Link>
        {crumbs.map((c) => (
          <span key={c} className="flex items-center gap-1">
            <IconChevronRight size={14} className="text-go-hint" />
            {c}
          </span>
        ))}
      </nav>

      <div
        className={cx(WRAP, 'lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8')}
      >
        {/* Chap: galereya + ma'lumot, ostida tavsif */}
        <div className="min-w-0">
          <div className="lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-7">
            <div className="px-3 lg:px-0">
              <Gallery product={product} />
            </div>

            <div className="px-4 pt-4 lg:px-0 lg:pt-1">
              <div className="lg:hidden">
                <Price p={purchase} />
              </div>
              <h1 className="m-0 mt-1.5 text-[1.25rem] font-[700] leading-[1.3] text-go-ink lg:mt-0 lg:text-[1.375rem]">
                {product.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.875rem] text-go-muted">
                {product.brand && (
                  <>
                    <span>
                      Brend: <span className="font-[700] text-go-ink">{product.brand}</span>
                    </span>
                    <span aria-hidden>·</span>
                  </>
                )}
                <Link
                  href={`/store/?id=${partner.uuid}`}
                  className="flex items-center gap-1 text-go-muted no-underline hover:text-go-green"
                >
                  {partner.rating > 0 && (
                    <>
                      <IconStar size={14} className="text-go-gold" />
                      <span className="font-[700] text-go-ink">{partner.rating.toFixed(1)}</span>
                    </>
                  )}
                  <span>{partner.name}</span>
                </Link>
              </div>
              {product.sold_label && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[0.8125rem] font-[700] text-go-green">
                  <IconBag size={14} /> {product.sold_label} ta sotildi
                </div>
              )}
              {product.stock_quantity != null &&
                product.stock_quantity > 0 &&
                product.stock_quantity <= 5 && (
                  <div className="mt-2 text-[0.875rem] font-[800] text-[#B45309] lg:hidden">
                    Faqat {product.stock_quantity} ta qoldi
                  </div>
                )}

              <div className="-mx-4">
                <PackagingPicker p={purchase} />
                <ProductOptionsBlock p={purchase} />
              </div>

              <VariantPicker product={product} members={members} onPick={pickVariant} />

              <KeySpecs
                product={product}
                onAll={() => {
                  setTab('specs')
                  document
                    .getElementById('tovar-tafsilot')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
              />

              {/* Telefonda — yetkazish va sotuvchi shu yerda */}
              <div className="mt-4 flex flex-col gap-3 lg:hidden">
                <WarrantyCard product={product} partner={partner} />
                <DeliveryCard partner={partner} />
                <SellerCard partner={partner} />
              </div>
            </div>
          </div>

          <div className="mt-8">
            <Details product={product} category={cat?.name} tab={tab} setTab={setTab} />
          </div>
        </div>

        {/* O'ng: yopishib turadigan xarid bloki (kompyuter) */}
        <aside className="hidden flex-col gap-4 lg:sticky lg:top-4 lg:flex">
          <div ref={boxRef}>
            <BuyBox p={purchase} partner={partner} />
          </div>
          <WarrantyCard product={product} partner={partner} />
          <DeliveryCard partner={partner} />
          <SellerCard partner={partner} />
        </aside>
      </div>

      <div className={WRAP}>
        {similar.length > 0 && (
          <Row title="O'xshash tovarlar">
            {similar.map((p) => (
              <MarketProductCard
                key={`${p.seller.uuid}-${p.uuid}`}
                p={p}
                className="w-[160px] shrink-0 lg:w-auto"
              />
            ))}
          </Row>
        )}
        {more.length > 0 && (
          <Row title="Shu do'kondan yana">
            {more.map((p) => (
              <MarketProductCard key={p.uuid} p={p} className="w-[160px] shrink-0 lg:w-auto" />
            ))}
          </Row>
        )}
      </div>

      {/* Telefonda — pastki panel: narx + "Savatga qo'shish" */}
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
            <div className="text-[1.375rem] font-[900] text-go-ink">
              {formatSum(purchase.line.price)} so&apos;m
            </div>
            {pack && <div className="text-[0.75rem] text-go-muted">{pack.name}</div>}
          </div>
          <div className="w-[190px] shrink-0">
            <BigBuyButton p={purchase} when={marketDeliveryLabel(partner)} />
          </div>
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
      <div className={cx(WRAP, 'flex h-14 items-center gap-2 px-3')}>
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
          className="min-w-0 flex-1 truncate text-center text-[1.0625rem] font-[900] tracking-[-0.3px] text-go-ink no-underline lg:text-left"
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
        <div className={cx(WRAP, 'px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8')}>
          <div className="lg:grid lg:grid-cols-2 lg:gap-7">
            <Skeleton className="aspect-square w-full !rounded-[24px]" />
            <div className="px-1 pt-4 lg:pt-0">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="mt-2 h-5 w-full" />
              <Skeleton className="mt-1.5 h-5 w-2/3" />
            </div>
          </div>
          <Skeleton className="hidden h-[260px] w-full !rounded-[22px] lg:block" />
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
