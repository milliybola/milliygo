import Link from 'next/link'
import { useRouter } from 'next/router'
import { useState } from 'react'
import {
  MasterAvatar,
  MasterCategoryIcon,
  MasterCategoryPill,
  MasterQuickCall,
} from '../components/masters/MasterBits'
import { SUPPORT_TELEGRAM } from '../layout/GoFooter'
import { masterExperience, masterHref, useMasters, type Master } from '../lib/masters'
import { cx } from '../lib/utils'
import { IconBack, IconCar, IconClock, IconPin, IconPlus } from '../ui/icons'
import { Button, EmptyState, Page, Skeleton } from '../ui/primitives'

function Fact({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-go-chip px-2.5 py-1.5 text-[0.781rem] font-[600] text-[#3A3F47]">
      <span className="flex text-[#9CA3AF]">{icon}</span>
      {children}
    </span>
  )
}

/** Usta kartasi: surat, yo'nalish, ishlari, tajriba/hudud, narx va darhol qo'ng'iroq */
function MasterCard({ master }: { master: Master }) {
  const router = useRouter()
  const href = masterHref(master.uuid)
  const exp = masterExperience(master.experience_years)
  return (
    <div
      onClick={() => router.push(href)}
      className="flex min-w-0 cursor-pointer flex-col rounded-[22px] bg-white p-3.5 shadow-[0_1px_3px_rgba(16,24,40,0.05),0_6px_18px_rgba(16,24,40,0.04)] transition-shadow hover:shadow-[0_2px_6px_rgba(16,24,40,0.06),0_12px_28px_rgba(16,24,40,0.09)]"
    >
      <div className="flex gap-3">
        <MasterAvatar master={master} className="h-[84px] w-[84px] rounded-[20px] text-[2rem]" />
        <div className="min-w-0 flex-1">
          <Link
            href={href}
            onClick={(e) => e.stopPropagation()}
            className="block truncate text-[1.063rem] font-[800] leading-tight tracking-[-0.25px] text-[#111] no-underline"
          >
            {master.full_name}
          </Link>
          <MasterCategoryPill master={master} className="mt-1.5" />
          {master.services && (
            <p className="m-0 mt-1.5 line-clamp-2 text-[0.844rem] leading-snug text-[#3A3F47]">
              {master.services}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {exp && <Fact icon={<IconClock size={14} />}>{exp}</Fact>}
        {master.city && <Fact icon={<IconPin size={14} />}>{master.city}</Fact>}
        {master.travels_outside && <Fact icon={<IconCar size={14} />}>Qishloqlarga boradi</Fact>}
      </div>

      <div className="mt-auto flex items-center gap-2.5 pt-3">
        <div className="mt-0 flex min-w-0 flex-1 items-center gap-2.5 border-0 border-t border-solid border-go-line2 pt-3">
          <div className="min-w-0 flex-1">
            <span className="block text-[0.719rem] font-[600] text-[#9CA3AF]">Narxi</span>
            <span className="block truncate text-[0.906rem] font-[800] text-[#111]">
              {master.price_note || 'Kelishiladi'}
            </span>
          </div>
          <MasterQuickCall master={master} />
        </div>
      </div>
    </div>
  )
}

/** /ustalar/ — yo'nalishlar ikonka bilan, usta kartalari, pastda «Siz ham ustamisiz?» */
export default function MastersPage() {
  const [category, setCategory] = useState<string | null>(null)
  const q = useMasters(category || undefined)
  const masters = q.data?.masters || []
  const categories = q.data?.categories || []
  const total = categories.reduce((n, c) => n + c.count, 0)
  const current = categories.find((c) => c.code === category)

  return (
    <div className="min-h-screen bg-[#F6F7F9] pb-8">
      {/* Telefon sarlavhasi (kompyuterda umumiy sayt sarlavhasi turadi) */}
      <div className="sticky top-0 z-[60] bg-white/[0.97] backdrop-blur lg:hidden">
        <div className="mx-auto flex h-[60px] w-full max-w-[720px] items-center gap-3 px-4">
          <Link
            href="/"
            aria-label="Bosh sahifa"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-go-chip text-[#1F2937] no-underline"
          >
            <IconBack size={22} />
          </Link>
          <h1 className="m-0 text-[1.375rem] font-[800] tracking-[-0.4px] text-[#111]">Ustalar</h1>
        </div>
      </div>

      <div className="bg-white pb-4 lg:bg-transparent lg:pb-0 lg:pt-7">
        <Page>
          <h1 className="m-0 mb-4 hidden text-[2.125rem] font-[900] tracking-[-0.6px] text-go-ink lg:block">
            Ustalar
          </h1>
          <div className="flex items-center gap-3 rounded-[20px] bg-gradient-to-br from-[#FFF6C2] to-[#FFE566] py-4 pl-[18px] pr-4 lg:px-7 lg:py-6">
            <div className="min-w-0 flex-1">
              <b className="block text-[1.063rem] font-[800] leading-tight tracking-[-0.2px] text-[#111] lg:text-[1.375rem]">
                Uyingizga kerakli usta — bir qo&apos;ng&apos;iroqda
              </b>
              <span className="mt-1 block text-[0.813rem] leading-snug text-[#5B4A00] lg:text-[0.938rem]">
                Ish va narxni usta bilan o&apos;zingiz kelishasiz
              </span>
            </div>
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] bg-white text-[#111] shadow-[0_4px_12px_rgba(120,90,0,0.18)]">
              <MasterCategoryIcon code="OTHER" size={32} />
            </span>
          </div>
        </Page>

        {categories.length > 0 && (
          <div className="mx-auto mt-4 w-full max-w-[720px] lg:max-w-[1180px] lg:px-6">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 lg:flex-wrap lg:gap-2 lg:px-0">
              {[{ code: '', label: 'Hammasi', count: total }, ...categories].map((c) => {
                const on = (c.code || null) === category
                return (
                  <button
                    key={c.code || 'all'}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setCategory(c.code || null)}
                    className={cx(
                      'flex w-[76px] shrink-0 cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent p-0 text-center text-[0.75rem] leading-tight lg:w-[92px]',
                      on ? 'font-[800] text-go-green' : 'font-[600] text-[#3A3F47]'
                    )}
                  >
                    <span
                      className={cx(
                        'flex h-14 w-14 items-center justify-center rounded-[18px] transition-colors',
                        on
                          ? 'bg-go-green text-white shadow-[0_6px_14px_rgba(21,128,61,0.28)]'
                          : 'bg-go-chip text-[#1F2937] lg:bg-white'
                      )}
                    >
                      <MasterCategoryIcon code={c.code || null} size={26} />
                    </span>
                    <span className="line-clamp-2 w-full">{c.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <Page className="mt-4 lg:mt-7">
        {q.isLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[214px] rounded-[22px]" />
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
          <>
            <div className="mb-3 flex items-baseline justify-between px-0.5">
              <b className="text-[1rem] font-[800] text-[#111] lg:text-[1.25rem]">
                {current ? current.label : 'Barcha ustalar'}
              </b>
              <span className="text-[0.813rem] text-[#6B7280]">{masters.length} ta</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {masters.map((m) => (
                <MasterCard key={m.uuid} master={m} />
              ))}
            </div>
          </>
        )}

        {!q.isLoading && !q.isError && (
          <a
            href={SUPPORT_TELEGRAM}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex items-center gap-3 rounded-[20px] border-[1.5px] border-dashed border-[#D5D8DD] px-4 py-3.5 text-[0.844rem] leading-snug text-[#3A3F47] no-underline lg:mx-auto lg:mt-7 lg:max-w-[560px]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#6B7280]">
              <IconPlus size={20} />
            </span>
            <span>
              <b className="block text-[0.906rem] font-[800] text-[#111]">Siz ham ustamisiz?</b>
              Ro&apos;yxatga qo&apos;shilish bepul — bizga yozing
            </span>
          </a>
        )}
      </Page>
    </div>
  )
}
