import { useState, type ReactNode, type SVGProps } from 'react'
import { contactMaster, type Master } from '../../lib/masters'
import { cx } from '../../lib/utils'
import { IconBolt, IconCar, IconGrid, IconPhone, IconTelegram } from '../../ui/icons'

/** Ustaning surati; rasm bo'lmasa — ismining bosh harfi */
export function MasterAvatar({ master, className }: { master: Master; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFE98A] to-go-gold font-[800] text-go-ink',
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

type IconProps = SVGProps<SVGSVGElement> & { size?: number }
const line = (d: ReactNode) =>
  function LineIcon({ size = 20, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        {...rest}
      >
        {d}
      </svg>
    )
  }

const IconDrop = line(<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z" />)
const IconFlame = line(
  <path d="M12 3c.8 3.600 5 5.400 5 10a5 5 0 0 1-10 0c0-1.900.9-3.400 2-4.500.2 1.600.9 2.500 2 2.800-.5-2.800 0-5.800 1-8.300z" />
)
const IconHammer = line(<path d="m14 6 4 4M5 20l8.500-8.500M11 5l3-2 7 7-2 3-3-1-4-4z" />)
const IconSofa = line(
  <path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12.500a1.500 1.500 0 0 1 3 0V15h12v-2.500a1.500 1.500 0 0 1 3 0V18H3zM6 18v2m12-2v2" />
)
const IconWasher = line(
  <>
    <rect x="5" y="3" width="14" height="18" rx="2.500" />
    <circle cx="12" cy="13.500" r="4" />
    <path d="M8.500 6.500h.01M11.500 6.500h.01" />
  </>
)
const IconSnow = line(
  <path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500" />
)
const IconDoor = line(
  <path d="M6 21V4.500A1.500 1.500 0 0 1 7.500 3h9A1.500 1.500 0 0 1 18 4.500V21M4 21h16M14.500 12.500h.01" />
)
const IconWrench = line(
  <path d="M15.500 3.500a5 5 0 0 0-4.700 6.700L4 17l3 3 6.800-6.800a5 5 0 0 0 6.700-4.700l-3 3-2.500-.5-.5-2.500z" />
)

const CATEGORY_ICONS: Record<string, (p: IconProps) => ReactNode> = {
  PLUMBER: IconDrop,
  ELECTRICIAN: IconBolt,
  WELDER: IconFlame,
  BUILDER: IconHammer,
  FURNITURE: IconSofa,
  APPLIANCE: IconWasher,
  CLIMATE: IconSnow,
  AUTO: IconCar,
  DOORS: IconDoor,
}

/** Yo'nalish ikonkasi; `code` berilmasa — «Hammasi» */
export function MasterCategoryIcon({ code, size = 20 }: { code?: string | null; size?: number }) {
  const Icon = code ? CATEGORY_ICONS[code] || IconWrench : IconGrid
  return <>{Icon({ size })}</>
}

/** «⚡ Elektrik» yashil belgi */
export function MasterCategoryPill({ master, className }: { master: Master; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex max-w-full items-center gap-1 rounded-full bg-[#E8F7EE] px-2.5 py-[3px] text-[0.75rem] font-[800] text-go-green',
        className
      )}
    >
      <MasterCategoryIcon code={master.category} size={12} />
      <span className="truncate">{master.category_label}</span>
    </span>
  )
}

/** Raqam serverdan bosilganda olinadi (bosish hisoblanadi) */
function useMasterContact(uuid: string) {
  const [loading, setLoading] = useState<'call' | 'tg' | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [error, setError] = useState('')

  const go = async (telegram: boolean) => {
    if (loading) return
    setLoading(telegram ? 'tg' : 'call')
    setError('')
    const v = await contactMaster(uuid, telegram)
    setLoading(null)
    if (!v) return setError("Hozir ulanib bo'lmadi. Birozdan keyin yana urinib ko'ring.")
    if (telegram) {
      window.open(v, '_blank', 'noopener')
    } else {
      setPhone(v)
      window.location.href = `tel:${v}`
    }
  }
  return { loading, phone, error, go }
}

/** «+998901234567» → «+998 90 123 45 67» */
const prettyPhone = (p: string) =>
  p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4')

/**
 * Usta sahifasidagi «Qo'ng'iroq qilish» / Telegram.
 * Telefonda darhol qo'ng'iroq oynasi ochiladi; kompyuterda raqam tugma ostida ko'rsatiladi.
 */
export function MasterContact({ master }: { master: Master }) {
  const { loading, phone, error, go } = useMasterContact(master.uuid)
  return (
    <div className="w-full">
      <div className="flex gap-2.5">
        {master.has_telegram && (
          <button
            type="button"
            aria-label="Telegram orqali yozish"
            title="Telegram orqali yozish"
            onClick={() => go(true)}
            className={cx(
              'flex h-[54px] w-[54px] shrink-0 cursor-pointer items-center justify-center rounded-[17px] border-0 bg-[#E7F3FB] text-[#229ED9] transition-opacity hover:opacity-85',
              loading === 'tg' && 'opacity-60'
            )}
          >
            <IconTelegram size={24} />
          </button>
        )}
        <button
          type="button"
          onClick={() => go(false)}
          className={cx(
            'flex h-[54px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[17px] border-0 bg-go-gold text-[1.031rem] font-[800] text-go-ink shadow-[0_6px_16px_rgba(245,180,0,0.32)] transition-opacity hover:opacity-90',
            loading === 'call' && 'opacity-60'
          )}
        >
          <IconPhone size={20} />
          {loading === 'call' ? 'Ulanmoqda…' : "Qo'ng'iroq qilish"}
        </button>
      </div>
      {phone && (
        <a
          href={`tel:${phone}`}
          className="mt-2.5 block text-center text-[1.063rem] font-[800] tracking-[0.2px] text-go-ink no-underline"
        >
          {prettyPhone(phone)}
        </a>
      )}
      {error && <p className="mb-0 mt-2 text-center text-[0.8125rem] text-[#B91C1C]">{error}</p>}
    </div>
  )
}

/**
 * Ro'yxatdagi kartada tezkor qo'ng'iroq. `compact` — faqat dumaloq ikonka.
 * Raqam olingach tugma o'rnida ko'rinadi (kompyuterda qo'ng'iroq oynasi ochilmasligi mumkin).
 */
export function MasterQuickCall({ master, compact }: { master: Master; compact?: boolean }) {
  const { loading, phone, error, go } = useMasterContact(master.uuid)
  const label = error
    ? 'Qayta urinish'
    : loading
      ? 'Ulanmoqda…'
      : phone
        ? prettyPhone(phone)
        : "Qo'ng'iroq"
  return (
    <button
      type="button"
      aria-label={`${master.full_name} — qo'ng'iroq qilish`}
      title={error || undefined}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (phone) window.location.href = `tel:${phone}`
        else go(false)
      }}
      className={cx(
        'flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] border-0 bg-go-gold text-[0.906rem] font-[800] text-go-ink transition-opacity hover:opacity-90',
        compact && !phone ? 'w-11' : 'px-4',
        loading && 'opacity-60'
      )}
    >
      <IconPhone size={18} />
      {(!compact || phone) && label}
    </button>
  )
}
