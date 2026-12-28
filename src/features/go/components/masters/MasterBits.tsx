import { useState } from 'react'
import { Button } from '../../ui/primitives'
import { IconPhone, IconTelegram } from '../../ui/icons'
import { contactMaster, type Master } from '../../lib/masters'
import { cx } from '../../lib/utils'

/** Ustaning surati; rasm bo'lmasa — ismining bosh harfi */
export function MasterAvatar({ master, className }: { master: Master; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden bg-go-gold font-[800] text-go-ink',
        className
      )}
    >
      {master.image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={master.image}
          alt={master.full_name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        (master.full_name || '?').charAt(0).toUpperCase()
      )}
    </span>
  )
}

/**
 * «Qo'ng'iroq qilish» / Telegram: raqam serverdan bosilganda olinadi.
 * Telefonda darhol qo'ng'iroq oynasi ochiladi; kompyuterda raqam tugma ostida ko'rsatiladi.
 */
export function MasterContact({ master }: { master: Master }) {
  const [loading, setLoading] = useState<'call' | 'tg' | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [error, setError] = useState('')

  const go = async (telegram: boolean) => {
    setLoading(telegram ? 'tg' : 'call')
    setError('')
    const v = await contactMaster(master.uuid, telegram)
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
    <div className="w-full">
      <div className="flex gap-2.5">
        {master.has_telegram && (
          <Button
            variant="ghost"
            size="lg"
            onClick={() => go(true)}
            loading={loading === 'tg'}
            className="px-4"
          >
            <IconTelegram size={20} />
          </Button>
        )}
        <Button
          variant="gold"
          size="lg"
          block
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
