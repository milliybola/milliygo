import Link from 'next/link'
import type { MarketProduct } from '../../lib/types'
import { cx, formatSum, marketDeliveryLabel } from '../../lib/utils'
import { IconCart, IconStar } from '../../ui/icons'
import { Img } from '../../ui/primitives'
import { variantHint } from './VariantPicker'

export const marketProductHref = (productUuid: string, sellerUuid: string) =>
  `/market/product/?id=${productUuid}&seller=${sellerUuid}`

/** MilliyMarket tovar kartasi: lenta, "O'xshash tovarlar" va "Shu do'kondan yana" uchun umumiy */
export default function MarketProductCard({
  p,
  className,
}: {
  p: MarketProduct
  className?: string
}) {
  const hasDiscount = p.final_price < p.price
  const pct = hasDiscount ? Math.round((1 - p.final_price / p.price) * 100) : 0
  const delivery = marketDeliveryLabel(p.seller)
  // Variantli tovar: sarlavha, "3 rang" va eng arzon variant narxi ("… so'mdan")
  const vs = p.variant_summary
  const fromPrice = vs && vs.price_from < vs.price_to ? vs.price_from : null
  return (
    <Link
      href={marketProductHref(p.uuid, p.seller.uuid)}
      className={cx(
        'group flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-solid border-go-line2 bg-white no-underline shadow-[0_2px_12px_rgba(17,24,39,0.04)] transition-shadow hover:shadow-[0_6px_20px_rgba(17,24,39,0.08)]',
        className
      )}
    >
      <div className="relative bg-[#F4F5F7]">
        <Img
          src={p.image}
          alt={p.name}
          className="aspect-square w-full bg-[#F4F5F7] [&_img]:transition-transform [&_img]:duration-300 group-hover:[&_img]:scale-[1.04]"
        />
        {pct > 0 && fromPrice == null && (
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
          {vs ? p.variant_title || p.name : p.name}
        </div>
        {vs && (
          <div className="mt-1 text-[0.75rem] font-[600] text-go-muted">{variantHint(vs)}</div>
        )}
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
              {formatSum(fromPrice ?? p.final_price)} so&apos;m
            </div>
            {fromPrice != null && (
              <div className="truncate text-[0.75rem] text-go-muted">eng arzon variant</div>
            )}
            {hasDiscount && fromPrice == null && (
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
