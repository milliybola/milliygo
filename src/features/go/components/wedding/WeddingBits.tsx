import { useState } from 'react'
import { Button, Img } from '../../ui/primitives'
import { IconPhone, IconTelegram } from '../../ui/icons'
import { contactWeddingOwner, type WeddingCar } from '../../lib/wedding'

export function WeddingTags({ car }: { car: WeddingCar }) {
  const tags: { text: string; green?: boolean }[] = [
    ...(car.decorated ? [{ text: '🎀 Bezak bilan' }] : []),
    { text: car.color_label },
    ...(car.year ? [{ text: String(car.year) }] : []),
    { text: car.role_label },
    { text: 'Haydovchi bilan', green: true },
  ]
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span
          key={t.text}
          className={
            'rounded-[8px] px-2 py-1 text-[0.75rem] font-[600] ' +
            (t.green ? 'bg-go-soft text-go-green' : 'bg-go-chip text-[#3A3F47]')
          }
        >
          {t.text}
        </span>
      ))}
    </div>
  )
}

export function WeddingImage({
  src,
  alt,
  className,
}: {
  src: string | null | undefined
  alt: string
  className?: string
}) {
  return <Img src={src} alt={alt} className={className} />
}

/**
 * «Qo'ng'iroq qilish» / Telegram: raqam serverdan bosilganda olinadi.
 * Telefonda darhol qo'ng'iroq oynasi ochiladi; kompyuterda raqam tugma ostida ko'rsatiladi.
 */
export function WeddingContact({
  car,
  size = 'lg',
  block,
}: {
  car: WeddingCar
  size?: 'md' | 'lg'
  block?: boolean
}) {
  const [loading, setLoading] = useState<'call' | 'tg' | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [error, setError] = useState('')

  const go = async (telegram: boolean) => {
    setLoading(telegram ? 'tg' : 'call')
    setError('')
    const v = await contactWeddingOwner(car.uuid, telegram)
    setLoading(null)
    if (!v) return setError("Hozir ulanib bo'lmadi. Birozdan keyin yana urinib ko'ring.")
    if (telegram) {
      window.open(v, '_blank', 'noopener')
    } else {
      setPhone(v)
      window.location.href = `tel:${v}`
    }
  }

  return (
    <div className={block ? 'w-full' : undefined}>
      <div className="flex gap-2.5">
        {car.has_telegram && (
          <Button
            variant="ghost"
            size={size}
            onClick={() => go(true)}
            loading={loading === 'tg'}
            className="px-4"
          >
            <IconTelegram size={20} />
          </Button>
        )}
        <Button
          variant="gold"
          size={size}
          block={block}
          onClick={() => go(false)}
          loading={loading === 'call'}
        >
          <IconPhone size={20} /> Qo&apos;ng&apos;iroq qilish
        </Button>
      </div>
      {phone && (
        <a
          href={`tel:${phone}`}
          className="mt-2 block text-center text-[0.9375rem] font-[800] text-go-ink no-underline"
        >
          {phone}
        </a>
      )}
      {error && <p className="mb-0 mt-2 text-center text-[0.8125rem] text-[#B91C1C]">{error}</p>}
    </div>
  )
}
