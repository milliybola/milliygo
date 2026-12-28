import { useRouter } from 'next/router'
import { useState, type ReactNode } from 'react'
import { MasterAvatar, MasterContact } from '../components/masters/MasterBits'
import { masterExperience, useMaster } from '../lib/masters'
import { BackButton, Button, EmptyState, Img, Page, Skeleton, StickyBar } from '../ui/primitives'

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mt-3 rounded-[20px] border border-solid border-go-line bg-white px-4 py-3.5">
      {title && <h2 className="m-0 mb-1.5 text-[0.9375rem] font-[800] text-go-ink">{title}</h2>}
      {children}
    </div>
  )
}

/** /ustalar/usta/?id=<uuid> — usta sahifasi */
export default function MasterPage() {
  const router = useRouter()
  const id = typeof router.query.id === 'string' ? router.query.id : undefined
  const q = useMaster(id)
  const [shown, setShown] = useState<number | null>(null)
  const m = q.data

  if (q.isLoading || (!router.isReady && !m)) {
    return (
      <Page className="pt-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="mt-3 h-24" />
      </Page>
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
  // Birinchi rasm — ustaning surati (tepada), qolganlari — bajargan ishlari
  const works = (m.images || []).slice(1)
  const tags = [
    masterExperience(m.experience_years),
    m.city,
    m.travels_outside ? 'Qishloqlarga ham boradi' : '',
  ].filter(Boolean)

  return (
    <>
      <Page className="pb-28 pt-3 lg:max-w-[820px]">
        <div className="mb-3">
          <BackButton fallback="/ustalar/" />
        </div>

        <Section>
          <div className="flex items-center gap-3.5">
            <MasterAvatar master={m} className="h-[84px] w-[84px] rounded-[20px] text-[2rem]" />
            <div className="min-w-0">
              <h1 className="m-0 text-[1.3125rem] font-[800] tracking-[-0.3px] text-go-ink">
                {m.full_name}
              </h1>
              <div className="mt-0.5 text-[0.9375rem] font-[700] text-go-green">
                {m.category_label}
              </div>
            </div>
          </div>
          {tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span
                  key={t}
                  className="rounded-[8px] bg-go-chip px-2 py-1 text-[0.75rem] font-[600] text-[#3A3F47]"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </Section>

        {(m.services || m.description) && (
          <Section title="Nima ishlar qiladi">
            {m.services && (
              <p className="m-0 text-[0.9375rem] font-[600] leading-snug text-go-ink">
                {m.services}
              </p>
            )}
            {m.description && (
              <p className="mb-0 mt-2 whitespace-pre-line text-[0.875rem] leading-relaxed text-[#3A3F47]">
                {m.description}
              </p>
            )}
          </Section>
        )}

        <Section title="Narxi">
          <p className="m-0 text-[0.9375rem] font-[700] text-go-ink">
            {m.price_note || 'Kelishiladi'}
          </p>
        </Section>

        {works.length > 0 && (
          <Section title="Bajargan ishlari">
            <div className="grid grid-cols-3 gap-2">
              {works.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => setShown(shown === i ? null : i)}
                  className="cursor-pointer overflow-hidden rounded-[12px] border-0 bg-transparent p-0"
                >
                  <Img src={src} alt="" className="aspect-square w-full" />
                </button>
              ))}
            </div>
            {shown !== null && works[shown] && (
              <Img
                src={works[shown]}
                alt=""
                className="mt-2.5 aspect-[4/3] w-full rounded-[14px]"
              />
            )}
          </Section>
        )}

        <Section>
          <p className="m-0 text-[0.8125rem] leading-relaxed text-[#3A3F47]">
            💛 Ishni va narxni usta bilan o&apos;zingiz kelishasiz. MilliyGo sizni tanishtiradi,
            pulga aralashmaydi.
          </p>
        </Section>
      </Page>
      <StickyBar>
        <div className="mx-auto w-full max-w-[820px]">
          <MasterContact master={m} />
        </div>
      </StickyBar>
    </>
  )
}
