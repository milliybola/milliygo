import Link from 'next/link'
import { useState } from 'react'
import FoodHeader from '../components/FoodHeader'
import { MasterAvatar } from '../components/masters/MasterBits'
import { masterExperience, masterHref, useMasters, type Master } from '../lib/masters'
import { cx } from '../lib/utils'
import { IconChevronRight, IconClose, IconSliders } from '../ui/icons'
import { Button, EmptyState, Page, Skeleton } from '../ui/primitives'

/** Usta qatori: surat, ism, yo'nalish va ishlari, tajriba · narx. Qo'ng'iroq — ichki sahifada. */
function MasterRow({ master }: { master: Master }) {
  const meta = [masterExperience(master.experience_years), master.price_note || 'Narxi kelishiladi']
    .filter(Boolean)
    .join(' · ')
  return (
    <Link
      href={masterHref(master.uuid)}
      className="flex min-w-0 items-center gap-3 rounded-[18px] border border-solid border-go-line bg-white p-3 text-inherit no-underline transition-shadow hover:shadow-[0_4px_14px_rgba(0,0,0,0.06)]"
    >
      <MasterAvatar master={master} className="h-[68px] w-[68px] rounded-[16px] text-[1.5rem]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1rem] font-[800] tracking-[-0.2px] text-[#111]">
          {master.full_name}
        </span>
        <span className="block truncate text-[0.844rem] text-[#3A3F47]">
          <b className="font-[700] text-go-green">{master.category_label}</b>
          {master.services ? ` · ${master.services}` : ''}
        </span>
        <span className="block truncate text-[0.781rem] text-[#6B7280]">{meta}</span>
      </span>
      <IconChevronRight size={20} className="shrink-0 text-[#9CA3AF]" />
    </Link>
  )
}

/** /ustalar/ — Taomlar sahifasi uslubida: o'z sarlavhasi, yo'nalish chiplari, ustalar ro'yxati */
export default function MastersPage() {
  const [category, setCategory] = useState<string | null>(null)
  const q = useMasters(category || undefined)
  const masters = q.data?.masters || []
  const categories = q.data?.categories || []

  return (
    <div className="pb-6">
      <FoodHeader title="Ustalar" />

      <Page className="pt-2.5 lg:pt-6">
        <h1 className="m-0 mb-2 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
          Ustalar
        </h1>
        <p className="m-0 text-[0.875rem] leading-snug text-[#6B7280]">
          Uyingizga kerakli usta shu yerda. Ishni va narxni usta bilan qo&apos;ng&apos;iroqda
          kelishasiz.
        </p>
      </Page>

      {categories.length > 0 && (
        <div className="mx-auto w-full max-w-[720px] pt-3 lg:max-w-[1180px] lg:px-6">
          <div className="no-scrollbar flex h-10 gap-2 overflow-x-auto px-4 lg:px-0">
            <button
              type="button"
              aria-label={category ? 'Filtrni tozalash' : 'Filtrlar'}
              onClick={() => setCategory(null)}
              className={cx(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 transition-colors',
                category
                  ? 'cursor-pointer bg-go-green text-white'
                  : 'cursor-default bg-[#F2F3F5] text-[#1F2937]'
              )}
            >
              {category ? <IconClose size={20} /> : <IconSliders size={20} />}
            </button>
            {categories.map((c) => {
              const on = c.code === category
              return (
                <button
                  key={c.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(on ? null : c.code)}
                  className={cx(
                    'flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[20px] border-0 px-3.5 text-[0.844rem] font-[600] transition-colors',
                    on ? 'bg-go-green text-white' : 'bg-[#F2F3F5] text-[#1F2937]'
                  )}
                >
                  {c.label}
                  <span className={cx('text-[0.75rem]', on ? 'text-white/80' : 'text-[#9CA3AF]')}>
                    {c.count}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <Page className="mt-[18px]">
        {q.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[94px] rounded-[18px]" />
            ))}
          </div>
        ) : q.isError ? (
          <EmptyState
            emoji="📡"
            title="Yuklab bo'lmadi"
            text="Internetni tekshirib, qayta urinib ko'ring."
            action={<Button onClick={() => q.refetch()}>Qayta urinish</Button>}
          />
        ) : masters.length === 0 ? (
          <EmptyState
            emoji="🛠️"
            title="Hozircha usta yo'q"
            text={category ? "Boshqa yo'nalishni tanlab ko'ring." : "Tez orada qo'shiladi."}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {masters.map((m) => (
              <MasterRow key={m.uuid} master={m} />
            ))}
          </div>
        )}
      </Page>
    </div>
  )
}
