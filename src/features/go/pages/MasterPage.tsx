import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  MasterAvatar,
  MasterCategoryPill,
  MasterContact,
  MasterQuickCall,
} from '../components/masters/MasterBits'
import { SUPPORT_TELEGRAM } from '../layout/GoFooter'
import {
  masterExperience,
  masterHref,
  masterServices,
  masterSince,
  useMaster,
  useMasters,
  type Master,
} from '../lib/masters'
import { cx } from '../lib/utils'
import {
  IconBack,
  IconCar,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconClose,
  IconPhone,
  IconPin,
  IconShare,
} from '../ui/icons'
import { Button, EmptyState, Page, Skeleton } from '../ui/primitives'

function Section({
  title,
  aside,
  children,
}: {
  title?: string
  aside?: string
  children: ReactNode
}) {
  return (
    <section className="mt-6">
      {title && (
        <h2 className="m-0 mb-2.5 flex items-baseline justify-between text-[1.031rem] font-[800] tracking-[-0.2px] text-go-ink lg:text-[1.125rem]">
          {title}
          {aside && <span className="text-[0.781rem] font-[600] text-[#6B7280]">{aside}</span>}
        </h2>
      )}
      {children}
    </section>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="min-w-0 rounded-[16px] bg-[#F6F7F9] px-2 py-3 text-center">
      <span className="mx-auto mb-1.5 flex justify-center text-go-green">{icon}</span>
      <b className="block truncate text-[0.938rem] font-[800] tracking-[-0.2px] text-go-ink">
        {value}
      </b>
      <span className="block text-[0.719rem] text-[#6B7280]">{label}</span>
    </div>
  )
}

const floatBtn =
  'flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-white/95 text-[#111] shadow-[0_2px_8px_rgba(0,0,0,0.14)]'

/** Tepadagi suratlar: barmoq bilan suriladi, bosilsa butun ekranda ochiladi */
function Cover({
  master,
  images,
  onOpen,
  className,
}: {
  master: Master
  images: string[]
  onOpen: (i: number) => void
  className?: string
}) {
  const [at, setAt] = useState(0)
  if (images.length === 0) {
    return (
      <div
        className={cx(
          'flex items-center justify-center bg-gradient-to-br from-[#FFF1A8] to-go-gold',
          className
        )}
      >
        <span className="flex h-28 w-28 items-center justify-center rounded-full bg-white/70 text-[3.25rem] font-[800] text-go-ink">
          {(master.full_name || '?').charAt(0).toUpperCase()}
        </span>
      </div>
    )
  }
  return (
    <div className={cx('relative bg-[#E5E7EB]', className)}>
      <div
        onScroll={(e) => {
          const el = e.currentTarget
          setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
        }}
        className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto"
      >
        {images.map((src, i) => (
          <button
            key={`${src}-${i}`}
            type="button"
            aria-label="Rasmni kattalashtirish"
            onClick={() => onOpen(i)}
            className="h-full w-full shrink-0 cursor-zoom-in snap-center border-0 bg-transparent p-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={i === 0 ? master.full_name : ''}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="h-full w-full object-cover"
            />
          </button>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-black/25" />
      {images.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-9 flex justify-center gap-[5px] lg:bottom-4">
          {images.map((_, i) => (
            <i
              key={i}
              className={cx(
                'h-1.5 rounded-full transition-all',
                i === at ? 'w-[18px] bg-white' : 'w-1.5 bg-white/55'
              )}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Butun ekranli rasm: ← → tugmalar, Esc yoki ✕ bilan yopiladi */
function Lightbox({
  images,
  index,
  onChange,
  onClose,
}: {
  images: string[]
  index: number
  onChange: (i: number) => void
  onClose: () => void
}) {
  const n = images.length
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onChange((index + 1) % n)
      if (e.key === 'ArrowLeft') onChange((index - 1 + n) % n)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [index, n, onChange, onClose])

  const arrow =
    'absolute top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white hover:bg-white/25'
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={images[index]}
        alt=""
        onClick={(e) => e.stopPropagation()}
        className="max-h-full max-w-full object-contain"
      />
      <span className="absolute left-4 top-[max(16px,env(safe-area-inset-top))] rounded-full bg-white/15 px-3 py-1.5 text-[0.813rem] font-[700] text-white">
        {index + 1} / {n}
      </span>
      <button
        type="button"
        aria-label="Yopish"
        onClick={onClose}
        className="absolute right-4 top-[max(16px,env(safe-area-inset-top))] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-white/15 text-white hover:bg-white/25"
      >
        <IconClose size={22} />
      </button>
      {n > 1 && (
        <>
          <button
            type="button"
            aria-label="Oldingi rasm"
            onClick={(e) => {
              e.stopPropagation()
              onChange((index - 1 + n) % n)
            }}
            className={cx(arrow, 'left-3')}
          >
            <IconBack size={22} />
          </button>
          <button
            type="button"
            aria-label="Keyingi rasm"
            onClick={(e) => {
              e.stopPropagation()
              onChange((index + 1) % n)
            }}
            className={cx(arrow, 'right-3')}
          >
            <IconChevronRight size={22} />
          </button>
        </>
      )}
    </div>
  )
}

/** Ustani tanishga yuborish: telefonda ulashish oynasi, bo'lmasa havola nusxalanadi */
function useShare(master: Master | undefined) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])
  const share = async () => {
    if (!master) return
    const url = window.location.href
    const title = `${master.full_name} — ${master.category_label}`
    try {
      if (navigator.share) return await navigator.share({ title, text: title, url })
      await navigator.clipboard.writeText(url)
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false), 2200)
    } catch {
      /* foydalanuvchi ulashishni bekor qildi */
    }
  }
  return { share, copied }
}

/** Shu yo'nalishdagi boshqa ustalar (ko'pi bilan 3 ta) */
function OtherMasters({ master }: { master: Master }) {
  const q = useMasters(master.category)
  const others = (q.data?.masters || []).filter((x) => x.uuid !== master.uuid).slice(0, 3)
  if (others.length === 0) return null
  return (
    <Section title="Shu yo'nalishdagi boshqa ustalar">
      <div className="flex flex-col gap-2">
        {others.map((o) => (
          <Link
            key={o.uuid}
            href={masterHref(o.uuid)}
            className="flex items-center gap-3 rounded-[18px] border border-solid border-go-line2 bg-white p-2.5 text-inherit no-underline hover:bg-[#FAFBFC]"
          >
            <MasterAvatar master={o} className="h-14 w-14 rounded-[15px] text-[1.375rem]" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.969rem] font-[800] text-go-ink">
                {o.full_name}
              </span>
              <span className="mt-0.5 block truncate text-[0.781rem] text-[#6B7280]">
                {[masterExperience(o.experience_years), o.price_note || 'Narxi kelishiladi']
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <MasterQuickCall master={o} compact />
          </Link>
        ))}
      </div>
    </Section>
  )
}

const STEPS = [
  ["Qo'ng'iroq qiling", 'Ustaga nima ish kerakligini ayting'],
  ['Ish va narxni kelishing', "Narxni usta bilan o'zingiz kelishasiz"],
  ['Usta keladi', "To'lov ham to'g'ridan-to'g'ri ustaga"],
]

/** /ustalar/usta/?id=<uuid> — usta sahifasi */
export default function MasterPage() {
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : undefined
  const q = useMaster(id)
  const [shown, setShown] = useState<number | null>(null)
  const m = q.data
  const { share, copied } = useShare(m)

  if (q.isLoading || (!router.isReady && !m)) {
    return (
      <div className="min-h-screen bg-white lg:bg-[#F6F7F9]">
        <Skeleton className="h-[300px] w-full rounded-none lg:hidden" />
        <Page className="pt-5 lg:pt-8">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="mt-4 h-20" />
          <Skeleton className="mt-4 h-32" />
        </Page>
      </div>
    )
  }
  if (!m) {
    return (
      <EmptyState
        emoji="🛠️"
        title="Usta topilmadi"
        text="Bu usta ro'yxatdan olib tashlangan yoki havola noto'g'ri."
        action={<Button href="/ustalar/">Barcha ustalar</Button>}
      />
    )
  }

  // Birinchi rasm — ustaning surati, qolganlari — bajargan ishlari
  const images = (m.images && m.images.length ? m.images : m.image ? [m.image] : []).filter(Boolean)
  const works = images.slice(1)
  const services = masterServices(m.services)
  const since = masterSince(m.member_since)
  const back = () => {
    if (window.history.length > 1) window.history.back()
    else router.push('/ustalar/')
  }

  const heading = (
    <>
      <h1 className="m-0 text-[1.5rem] font-[800] leading-tight tracking-[-0.5px] text-go-ink lg:text-[1.625rem]">
        {m.full_name}
      </h1>
      <MasterCategoryPill master={m} className="mt-2 px-3 py-1 text-[0.813rem]" />
      {since && (
        <div className="mt-2 flex items-center gap-1.5 text-[0.781rem] text-[#9CA3AF]">
          <IconCheck size={13} className="text-go-green" />
          MilliyGo&apos;da {since}
        </div>
      )}
    </>
  )

  const details = (
    <>
      <div
        className={cx(
          'grid gap-2',
          m.experience_years ? 'grid-cols-3' : 'grid-cols-2',
          'mt-4 lg:mt-0'
        )}
      >
        {!!m.experience_years && (
          <Stat
            icon={<IconClock size={20} />}
            value={`${m.experience_years} yil`}
            label="tajriba"
          />
        )}
        <Stat icon={<IconPin size={20} />} value={m.city || "G'allaorol"} label="shahar" />
        <Stat
          icon={<IconCar size={20} />}
          value={m.travels_outside ? 'Boradi' : 'Shaharda'}
          label={m.travels_outside ? 'qishloqlarga' : 'ishlaydi'}
        />
      </div>

      {services.length > 0 && (
        <Section title="Nima ishlar qiladi">
          {services.length === 1 ? (
            <p className="m-0 text-[0.938rem] font-[600] leading-snug text-go-ink">{services[0]}</p>
          ) : (
            <div className="flex flex-wrap gap-[7px]">
              {services.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-solid border-[#ECEEF1] bg-white px-[11px] py-2 text-[0.844rem] font-[600] text-go-ink"
                >
                  <IconCheck size={14} className="shrink-0 text-go-green" />
                  {s}
                </span>
              ))}
            </div>
          )}
        </Section>
      )}

      {m.description && (
        <Section title="Usta haqida">
          <p className="m-0 whitespace-pre-line text-[0.906rem] leading-relaxed text-[#3A3F47]">
            {m.description}
          </p>
        </Section>
      )}

      <Section title="Narxi">
        <div className="flex items-center gap-3 rounded-[16px] border border-solid border-[#FFE98A] bg-[#FFFBE6] px-3.5 py-3">
          <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] bg-go-gold text-go-ink">
            <IconPhone size={19} />
          </span>
          <span className="min-w-0">
            <b className="block text-[0.969rem] font-[800] text-go-ink">
              {m.price_note || 'Kelishiladi'}
            </b>
            <span className="block text-[0.781rem] text-[#6B5A00]">
              {m.price_note
                ? 'Aniq narxni usta bilan kelishasiz'
                : "Ishni ko'rib yoki telefonda aytadi"}
            </span>
          </span>
        </div>
      </Section>

      {works.length > 0 && (
        <Section title="Bajargan ishlari" aside={`${works.length} ta rasm`}>
          <div className="no-scrollbar -mr-4 flex gap-2 overflow-x-auto pr-4 lg:mr-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:pr-0">
            {works.map((src, i) => (
              <button
                key={`${src}-${i}`}
                type="button"
                aria-label={`${i + 1}-rasmni ochish`}
                onClick={() => setShown(i + 1)}
                className="h-[136px] w-[136px] shrink-0 cursor-zoom-in overflow-hidden rounded-[16px] border-0 bg-go-chip p-0 lg:aspect-square lg:h-auto lg:w-full"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Qanday ishlaydi">
        <div className="flex flex-col gap-3">
          {STEPS.map(([title, text], i) => (
            <div key={title} className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F7EE] text-[0.813rem] font-[800] text-go-green">
                {i + 1}
              </span>
              <span className="text-[0.844rem] leading-snug text-[#3A3F47]">
                <b className="block text-[0.906rem] text-go-ink">{title}</b>
                {text}
              </span>
            </div>
          ))}
        </div>
      </Section>

      <div className="mt-6 rounded-[16px] bg-[#F6F7F9] px-3.5 py-3 text-[0.813rem] leading-relaxed text-[#3A3F47]">
        💛 MilliyGo sizni usta bilan tanishtiradi, pulga aralashmaydi. Usta bilan muammo bo&apos;lsa
        —{' '}
        <a
          href={SUPPORT_TELEGRAM}
          target="_blank"
          rel="noopener noreferrer"
          className="font-[700] text-go-green no-underline"
        >
          bizga yozing
        </a>
        .
      </div>

      <OtherMasters master={m} />
    </>
  )

  return (
    <div className="min-h-screen bg-white lg:bg-[#F6F7F9]">
      {/* ——— Telefon ——— */}
      <div className="pb-[104px] lg:hidden">
        <div className="relative">
          <Cover
            master={m}
            images={images}
            onOpen={setShown}
            className={images.length ? 'h-[min(88vw,380px)]' : 'h-[220px]'}
          />
          <button
            type="button"
            aria-label="Orqaga"
            onClick={back}
            className={cx(floatBtn, 'absolute left-3.5 top-3.5')}
          >
            <IconBack size={22} />
          </button>
          <button
            type="button"
            aria-label="Ulashish"
            onClick={share}
            className={cx(floatBtn, 'absolute right-3.5 top-3.5')}
          >
            <IconShare size={19} />
          </button>
        </div>
        <div className="relative z-[1] mx-auto -mt-[22px] w-full max-w-[720px] rounded-t-[26px] bg-white px-4 pt-[18px]">
          {heading}
          {details}
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-[60] border-0 border-t border-solid border-go-line2 bg-white/[0.97] px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-6px_20px_rgba(0,0,0,0.05)] backdrop-blur lg:hidden">
        <div className="mx-auto w-full max-w-[720px]">
          <MasterContact master={m} />
        </div>
      </div>

      {/* ——— Kompyuter ——— */}
      <Page className="hidden pb-12 pt-6 lg:block">
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={back}
            className="flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-[0.938rem] font-[700] text-[#3A3F47] hover:text-go-ink"
          >
            <IconBack size={20} /> Ustalar
          </button>
          <button
            type="button"
            onClick={share}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-full border-0 bg-white px-4 text-[0.875rem] font-[700] text-go-ink shadow-[0_1px_3px_rgba(16,24,40,0.08)] hover:bg-[#FAFBFC]"
          >
            <IconShare size={17} /> Ulashish
          </button>
        </div>
        <div className="grid grid-cols-[400px_minmax(0,1fr)] items-start gap-7">
          <div className="sticky top-[146px] overflow-hidden rounded-[24px] bg-white shadow-[0_6px_18px_rgba(16,24,40,0.05)]">
            <Cover
              master={m}
              images={images}
              onOpen={setShown}
              className={images.length ? 'h-[400px]' : 'h-[240px]'}
            />
            <div className="p-[18px]">
              {heading}
              <div className="mt-4">
                <MasterContact master={m} />
              </div>
            </div>
          </div>
          <div className="rounded-[24px] bg-white px-7 py-[26px] shadow-[0_6px_18px_rgba(16,24,40,0.05)]">
            {details}
          </div>
        </div>
      </Page>

      {copied && (
        <div className="fixed inset-x-0 bottom-[110px] z-[120] flex justify-center lg:bottom-8">
          <span className="rounded-full bg-[#111]/90 px-4 py-2 text-[0.844rem] font-[700] text-white">
            Havola nusxalandi
          </span>
        </div>
      )}
      {shown !== null && images[shown] && (
        <Lightbox
          images={images}
          index={shown}
          onChange={setShown}
          onClose={() => setShown(null)}
        />
      )}
    </div>
  )
}
