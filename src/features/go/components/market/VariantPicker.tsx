import type { Product, VariantSummary } from '../../lib/types'
import { cx, formatSum } from '../../lib/utils'
import { Img } from '../../ui/primitives'

/** Variant sotib olinadimi: sotuvda va qoldig'i bor (qoldiq kuzatilmasa — bor) */
export const purchasable = (p: Product) =>
  p.is_available && (p.stock_quantity == null || p.stock_quantity > 0)

/** Shu tovar guruhidagi variantlar (guruh yo'q bo'lsa — faqat o'zi) */
export function variantMembers(product: Product, list: Product[]): Product[] {
  if (!product.variant_group) return [product]
  const members = list.filter((p) => p.variant_group === product.variant_group)
  return members.some((p) => p.uuid === product.uuid) ? members : [product, ...members]
}

/** Do'kon menyusidan karta xulosasi ("3 rang", "… so'mdan") — lentadagi variant_summary bilan bir xil */
export function summaryOf(members: Product[]): VariantSummary | null {
  if (members.length < 2) return null
  const axes = members[0].variant_axes
  const options: Record<string, string[]> = {}
  for (const a of axes) {
    options[a] = []
    for (const m of members) {
      const v = m.variant_values[a]
      if (v && !options[a].includes(v)) options[a].push(v)
    }
  }
  const prices = members.map((m) => m.final_price)
  return {
    count: members.length,
    axes,
    options,
    price_from: Math.min(...prices),
    price_to: Math.max(...prices),
  }
}

/** Kartadagi qisqa yozuv: "3 rang" yoki "2 ta variant" */
export function variantHint(s: VariantSummary): string {
  const first = s.axes[0]
  const n = first ? s.options[first]?.length || 0 : 0
  if (first && n > 1 && /rang/i.test(first)) return `${n} rang`
  return `${s.count} ta variant`
}

const same = (a?: string, b?: string) => (a || '').toLowerCase() === (b || '').toLowerCase()

/**
 * Variant tanlash (Uzum uslubida): 1-o'q (odatda rang) — rasm bilan, qolganlari — narxli tugmalar.
 * Tanlov — boshqa variant tovariga o'tish (har bir variant alohida tovar: o'z narxi, qoldig'i).
 */
export default function VariantPicker({
  product,
  members,
  onPick,
}: {
  product: Product
  members: Product[]
  onPick: (uuid: string) => void
}) {
  const axes = product.variant_axes
  if (!axes.length || members.length < 2) return null
  const cur = product.variant_values

  // o'q qiymatlari (variantlar tartibida)
  const values = axes.map((a) => {
    const out: string[] = []
    for (const m of members) {
      const v = m.variant_values[a]
      if (v && !out.some((x) => same(x, v))) out.push(v)
    }
    return out
  })

  /** i-o'qda v tanlansa — qaysi variantga o'tiladi: boshqa o'qlar saqlanadi, bo'lmasa — shu qiymatli mavjud biri */
  const target = (i: number, v: string): Product | undefined => {
    const withV = members.filter((m) => same(m.variant_values[axes[i]], v))
    const exact = withV.find((m) =>
      axes.every((a, j) => j === i || same(m.variant_values[a], cur[a]))
    )
    if (exact) return exact
    return withV.find(purchasable) || withV[0]
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      {axes.map((axis, i) => (
        <div key={axis}>
          <div className="mb-2 text-[0.875rem] text-go-muted">
            {axis}: <span className="font-[700] text-go-ink">{cur[axis]}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {values[i].map((v) => {
              const t = target(i, v)
              const on = same(cur[axis], v)
              if (i === 0) {
                const anyOk = members.some((m) => same(m.variant_values[axis], v) && purchasable(m))
                const pic =
                  members.find((m) => same(m.variant_values[axis], v) && m.image)?.image || null
                return (
                  <button
                    key={v}
                    type="button"
                    title={v}
                    aria-label={`${axis}: ${v}`}
                    aria-pressed={on}
                    onClick={() => t && !on && onPick(t.uuid)}
                    className={cx(
                      'relative w-[62px] cursor-pointer overflow-hidden rounded-[12px] border-2 border-solid bg-[#F4F5F7] p-0',
                      on
                        ? 'border-go-bright shadow-[0_0_0_3px_#E8F7EE]'
                        : 'border-go-line2 hover:border-[#D1D5DB]',
                      !anyOk && 'opacity-45'
                    )}
                  >
                    {pic ? (
                      <Img src={pic} alt={v} className="aspect-square w-full" />
                    ) : (
                      <span className="flex aspect-square w-full items-center justify-center px-1 text-[0.6875rem] font-[700] text-go-ink">
                        {v}
                      </span>
                    )}
                    {!anyOk && (
                      <span
                        aria-hidden
                        className="absolute left-[-10%] top-1/2 h-[2px] w-[120%] -rotate-[35deg] bg-[#9CA3AF]"
                      />
                    )}
                  </button>
                )
              }
              const exact = members.find((m) =>
                axes.every((a, j) =>
                  j === i ? same(m.variant_values[a], v) : same(m.variant_values[a], cur[a])
                )
              )
              const ok = !!exact && purchasable(exact)
              return (
                <button
                  key={v}
                  type="button"
                  aria-pressed={on}
                  disabled={!exact || (!ok && !on)}
                  onClick={() => exact && !on && onPick(exact.uuid)}
                  className={cx(
                    'min-w-[92px] rounded-[12px] border-2 border-solid px-3 py-2 text-center',
                    on
                      ? 'cursor-default border-go-bright bg-[#E8F7EE]'
                      : ok
                        ? 'cursor-pointer border-go-line2 bg-white hover:border-[#D1D5DB]'
                        : 'cursor-not-allowed border-go-line2 bg-[#FAFAFB] text-go-hint'
                  )}
                >
                  <span
                    className={cx('block text-[0.9rem] font-[700]', !ok && !on && 'line-through')}
                  >
                    {v}
                  </span>
                  <span
                    className={cx(
                      'mt-0.5 block text-[0.75rem]',
                      on ? 'text-go-green' : 'text-go-muted'
                    )}
                  >
                    {!exact
                      ? 'mavjud emas'
                      : !ok
                        ? 'tugagan'
                        : `${formatSum(exact.final_price)} so'm`}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
