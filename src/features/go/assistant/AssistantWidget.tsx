import { useQuery, useQueryClient } from '@tanstack/react-query'
import { message as toast } from 'antd'
import { useRouter } from 'next/router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { partnerHref } from '../components/PartnerCard'
import { fetchPartner } from '../lib/api'
import { productLine, useCart } from '../lib/cart'
import { useSession, useUserLocation } from '../lib/session'
import { statusInfo } from '../lib/status'
import { cx, som } from '../lib/utils'
import { IconChevronRight, IconClose } from '../ui/icons'
import { Img } from '../ui/primitives'
import {
  fetchAssistantConfig,
  fetchAssistantHistory,
  fetchPlanItems,
  sendAssistantMessage,
  type AssistantCardData,
  type AssistantConfig,
  type AssistantMessage,
} from './api'

const CONFIG_KEY = ['go', 'assistant-config'] as const
const MAX_LENGTH = 500
const YELLOW = '#FFD54A'
const DEFAULT_GREETING =
  "Assalomu alaykum! Bugun nima yeymiz? Necha kishisiz va qancha pul ketsa bo'ladi — yozing, birga tanlaymiz."

const Sparkle = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 2.5l1.9 5.1 5.1 1.9-5.1 1.9L12 16.5l-1.9-5.1L5 9.5l5.1-1.9L12 2.5z" />
    <path d="M18.5 14l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4z" />
    <path d="M6 15.5l.7 1.8 1.8.7-1.8.7L6 20.5l-.7-1.8-1.8-.7 1.8-.7.7-1.8z" />
  </svg>
)

/**
 * O'ng pastki burchakdagi sariq AI yordamchi tugmasi va suhbat oynasi (SuperApp bilan bir xil).
 * Faqat kirgan mijozga va superadmin yoqqanda ko'rinadi. Narx/summa faqat server kartalaridan.
 */
export default function AssistantWidget({ raised }: { raised: boolean }) {
  const { isAuthenticated } = useSession()
  const [open, setOpen] = useState(false)
  const cfg = useQuery({
    queryKey: CONFIG_KEY,
    queryFn: fetchAssistantConfig,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  })
  const config = isAuthenticated ? (cfg.data ?? null) : null

  // Chiqib ketsa oyna ham yopiladi; superadmin o'chirsa — ochiq suhbat oxirgi javobgacha qoladi
  if (!isAuthenticated || (!config?.enabled && !open)) return null

  return (
    <>
      {!open && (
        <button
          type="button"
          aria-label="Yordamchi"
          title="Yordamchi"
          onClick={() => setOpen(true)}
          className={cx(
            'fixed right-4 z-[70] flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full border-0 text-go-ink shadow-[0_6px_20px_rgba(0,0,0,0.18)] transition-transform hover:scale-105 lg:bottom-6 lg:right-6',
            raised
              ? 'bottom-[calc(84px+env(safe-area-inset-bottom))]'
              : 'bottom-[calc(20px+env(safe-area-inset-bottom))]'
          )}
          style={{ background: YELLOW }}
        >
          <Sparkle size={28} />
        </button>
      )}
      {open && <AssistantPanel config={config} onClose={() => setOpen(false)} />}
    </>
  )
}

function AssistantPanel({
  config,
  onClose,
}: {
  config: AssistantConfig | null
  onClose: () => void
}) {
  const qc = useQueryClient()
  const { lat, lng } = useUserLocation()
  const [messages, setMessages] = useState<AssistantMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [input, setInput] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    fetchAssistantHistory().then((h) => {
      if (!alive) return
      setMessages(h)
      setLoading(false)
    })
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: loading ? 'auto' : 'smooth' })
  }, [messages, sending, loading])

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim()
    if (!text || sending) return
    if (preset === undefined) setInput('')
    setMessages((m) => [...m, { fromUser: true, text, cards: [] }])
    setSending(true)
    const reply = await sendAssistantMessage(text, lat, lng)
    if (reply.status === 403) qc.setQueryData(CONFIG_KEY, null)
    setMessages((m) => [
      ...m,
      { fromUser: false, text: reply.text, cards: reply.cards, notice: reply.status !== 200 },
    ])
    setSending(false)
  }

  const greeting = config?.greeting || DEFAULT_GREETING
  const canSend = !sending && input.trim().length > 0

  return (
    <div
      role="dialog"
      aria-label="Yordamchi"
      className="fixed inset-0 z-[90] flex flex-col bg-[#F6F7F9] lg:inset-auto lg:bottom-6 lg:right-6 lg:h-[min(680px,calc(100vh-48px))] lg:w-[400px] lg:overflow-hidden lg:rounded-2xl lg:shadow-[0_12px_40px_rgba(0,0,0,0.22)]"
    >
      {/* Sarlavha */}
      <div className="flex items-center gap-3 border-0 border-b border-solid border-[#E5E7EB] bg-white px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top))] lg:pt-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-go-ink"
          style={{ background: YELLOW }}
        >
          <Sparkle size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[17px] font-bold text-go-ink">Yordamchi</p>
          <p className="m-0 text-[13px] text-go-muted">Nima yeymiz? Birga tanlaymiz</p>
        </div>
        <button
          type="button"
          aria-label="Yopish"
          onClick={onClose}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-go-ink hover:bg-go-chip"
        >
          <IconClose size={22} />
        </button>
      </div>

      {/* Suhbat */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-solid border-go-ink border-t-transparent" />
          </div>
        ) : (
          <>
            <Bubble message={{ fromUser: false, text: greeting, cards: [] }} />
            {messages.length === 0 && !!config?.suggestions.length && (
              <div className="mb-3">
                <p className="mb-2 mt-1 text-[13px] font-medium text-go-muted">
                  Shulardan boshlasangiz bo&apos;ladi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {config.suggestions.map((s) => (
                    <button
                      key={s.title}
                      type="button"
                      onClick={() => send(s.message)}
                      className="min-h-[72px] cursor-pointer rounded-[14px] border border-solid border-[#E5E7EB] bg-white p-3 text-left hover:border-go-ink"
                    >
                      <span className="block text-[14px] font-semibold text-go-ink">{s.title}</span>
                      {s.subtitle && (
                        <span className="mt-1 block text-[12px] text-go-muted">{s.subtitle}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <Bubble key={i} message={m} onFollowUp={send} onNavigate={onClose} />
            ))}
            {sending && <Typing />}
          </>
        )}
      </div>

      {/* Yozish */}
      <form
        className="bg-white px-3 pb-[calc(8px+env(safe-area-inset-bottom))] pt-2.5"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_LENGTH))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            rows={1}
            maxLength={MAX_LENGTH}
            placeholder="Yozing, masalan: achchiqroq lavash"
            className="max-h-28 min-h-[44px] flex-1 resize-none rounded-[22px] border-0 bg-[#F6F7F9] px-4 py-3 text-[15px] text-go-ink outline-none placeholder:text-go-muted"
          />
          <button
            type="submit"
            aria-label="Yuborish"
            disabled={!canSend}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 text-go-ink disabled:cursor-default"
            style={{ background: canSend ? YELLOW : '#E5E7EB' }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </button>
        </div>
        <p className="m-0 mt-1.5 text-center text-[11px] text-go-muted">
          Narxlar kafe menyusidan. Buyurtmani o&apos;zingiz tasdiqlaysiz.
        </p>
      </form>
    </div>
  )
}

function Bubble({
  message,
  onFollowUp,
  onNavigate,
}: {
  message: AssistantMessage
  onFollowUp?: (text: string) => void
  onNavigate?: () => void
}) {
  const user = message.fromUser
  return (
    <div className={cx('mb-3 flex flex-col', user ? 'items-end' : 'items-start')}>
      {message.text && (
        <div
          className={cx(
            'max-w-[85%] whitespace-pre-line px-3.5 py-2.5 text-[15px] leading-[1.35]',
            user
              ? 'rounded-[18px] rounded-br-[4px] bg-go-ink text-white'
              : 'rounded-[18px] rounded-bl-[4px] border border-solid border-[#E5E7EB] bg-white',
            !user && (message.notice ? 'text-go-muted' : 'text-go-ink')
          )}
        >
          {message.text}
        </div>
      )}
      {message.cards.map((c, i) => (
        <div key={i} className="mt-2 w-full">
          <AssistantCard card={c} onFollowUp={onFollowUp} onNavigate={onNavigate} />
        </div>
      ))}
    </div>
  )
}

function Typing() {
  return (
    <div className="mb-3 inline-flex gap-1.5 rounded-[18px] border border-solid border-[#E5E7EB] bg-white px-4 py-3.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-[7px] w-[7px] animate-bounce rounded-full bg-go-muted"
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </div>
  )
}

// ───────────────────────── Kartalar ─────────────────────────

const list = (raw: any): Record<string, any>[] =>
  Array.isArray(raw) ? raw.filter((x) => x && typeof x === 'object') : []
const int = (v: any) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0)

function AssistantCard({
  card,
  onFollowUp,
  onNavigate,
}: {
  card: AssistantCardData
  onFollowUp?: (text: string) => void
  onNavigate?: () => void
}) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const go = (href: string) => {
    onNavigate?.()
    router.push(href)
  }
  const openPartner = async (uuid?: string) => {
    if (!uuid || busy) return
    setBusy(true)
    try {
      go(partnerHref(await fetchPartner(uuid)))
    } catch {
      toast.error("Maskanni ochib bo'lmadi. Birozdan keyin urinib ko'ring.")
    } finally {
      setBusy(false)
    }
  }

  switch (card.type) {
    case 'cart_plan':
      return <CartPlanCard card={card} onFollowUp={onFollowUp} go={go} />
    case 'products': {
      const items = list(card.items)
      if (!items.length) return null
      return (
        <div className={cx('-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1', busy && 'opacity-60')}>
          {items.map((p, i) => {
            const open = p.partner_open !== false
            return (
              <button
                key={i}
                type="button"
                onClick={() => openPartner(p.partner_id)}
                className="w-[150px] shrink-0 cursor-pointer overflow-hidden rounded-2xl border border-solid border-[#E5E7EB] bg-white p-0 text-left"
              >
                <Img
                  src={p.image}
                  alt={String(p.name || '')}
                  grayscale={!open}
                  className="h-[100px] w-full"
                />
                <div className="px-2.5 pb-2.5 pt-2">
                  <p className="m-0 line-clamp-2 text-[14px] font-semibold text-go-ink">{p.name}</p>
                  <p className="m-0 mt-0.5 truncate text-[12px] text-go-muted">{p.partner_name}</p>
                  <p
                    className={cx(
                      'm-0 mt-1 text-[14px] font-bold',
                      open ? 'text-go-ink' : 'text-go-muted'
                    )}
                  >
                    {open ? som(int(p.price)) : 'Hozir yopiq'}
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      )
    }
    case 'places':
      return (
        <ListCard busy={busy}>
          {list(card.items).map((p, i) => {
            const open = p.open !== false
            const km = typeof p.distance_km === 'number' ? p.distance_km : null
            return (
              <RowButton key={i} onClick={() => openPartner(p.partner_id)}>
                <Img
                  src={p.logo}
                  alt={String(p.name || '')}
                  className="h-10 w-10 shrink-0 rounded-full"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-go-ink">
                    {p.name}
                  </span>
                  <span
                    className={cx('block text-[12px]', open ? 'text-go-bright' : 'text-go-muted')}
                  >
                    {open ? 'Ochiq' : 'Yopiq'}
                    {km != null && ` · ${km.toFixed(km < 10 ? 1 : 0)} km`}
                  </span>
                </span>
              </RowButton>
            )
          })}
        </ListCard>
      )
    case 'promotions':
      return (
        <ListCard busy={busy}>
          {list(card.items).map((p, i) => (
            <RowButton key={i} onClick={() => openPartner(p.partner_id)}>
              <span
                className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-extrabold text-go-ink"
                style={{ background: YELLOW }}
              >
                {p.label}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-go-ink">
                  {p.partner_name}
                  {p.partner_open === false && ' · yopiq'}
                </span>
                {Array.isArray(p.products) && p.products.length > 0 && (
                  <span className="line-clamp-2 block text-[12px] text-go-muted">
                    {p.products.join(', ')}
                  </span>
                )}
              </span>
            </RowButton>
          ))}
        </ListCard>
      )
    case 'order':
      return <OrderCard card={card} go={go} />
    default:
      return null
  }
}

function ListCard({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div
      className={cx(
        'divide-x-0 divide-y divide-solid divide-[#E5E7EB] overflow-hidden rounded-2xl border border-solid border-[#E5E7EB] bg-white',
        busy && 'opacity-60'
      )}
    >
      {children}
    </div>
  )
}

function RowButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-white px-3 py-2.5 text-left hover:bg-[#FAFAFB]"
    >
      {children}
      <IconChevronRight size={18} className="shrink-0 text-go-muted" />
    </button>
  )
}

const primaryBtn =
  'flex h-[46px] w-full cursor-pointer items-center justify-center rounded-xl border-0 text-[15px] font-bold text-go-ink disabled:opacity-60'

function CartPlanCard({
  card,
  onFollowUp,
  go,
}: {
  card: AssistantCardData
  onFollowUp?: (text: string) => void
  go: (href: string) => void
}) {
  const { lat, lng } = useUserLocation()
  const setQty = useCart((s) => s.setQty)
  const [busy, setBusy] = useState(false)
  const partner = (card.partner || {}) as Record<string, any>
  const items = list(card.items)
  const people = int(card.people)

  const addToCart = async () => {
    const partnerId = String(partner.partner_id || '')
    if (!partnerId || !items.length || busy) return
    setBusy(true)
    try {
      const { partner: p, products } = await fetchPlanItems(
        partnerId,
        items.map((it) => String(it.product_id)),
        lat,
        lng
      )
      const skipped: string[] = []
      items.forEach((it, i) => {
        const product = products[i]
        const qty = int(it.quantity)
        if (!product || qty <= 0 || !product.is_available) {
          skipped.push(String(it.name || ''))
          return
        }
        const line = productLine(product)
        // Savatda shu taom bo'lsa — reja miqdori qo'shiladi
        const current =
          useCart.getState().carts[p.uuid]?.lines.find((l) => l.key === line.key)?.quantity ?? 0
        setQty(p, line, current + qty)
      })
      if (skipped.length) toast.warning(`Qo'shilmadi: ${skipped.join(', ')}`)
      go(`/cart/?partner=${p.uuid}`)
    } catch {
      toast.error("Savatga qo'shib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="rounded-2xl border-2 border-solid bg-white p-3.5"
      style={{ borderColor: YELLOW }}
    >
      <div className="flex items-center gap-2.5">
        <Img
          src={partner.logo}
          alt={String(partner.name || '')}
          className="h-9 w-9 shrink-0 rounded-full"
        />
        <div className="min-w-0">
          <p className="m-0 truncate text-[15px] font-bold text-go-ink">{partner.name}</p>
          {people > 0 && <p className="m-0 text-[12px] text-go-muted">{people} kishiga</p>}
        </div>
      </div>
      <div className="mt-2.5 border-0 border-t border-solid border-[#E5E7EB]" />
      {items.map((it, i) => {
        const free = int(it.free_quantity)
        return (
          <div key={i} className="mt-2.5 flex items-center gap-2.5">
            <Img
              src={it.image}
              alt={String(it.name || '')}
              className="h-10 w-10 shrink-0 rounded-[10px]"
            />
            <div className="min-w-0 flex-1">
              <p className="m-0 line-clamp-2 text-[14px] text-go-ink">{it.name}</p>
              <p className="m-0 text-[12px] text-go-muted">
                {int(it.quantity)} × {som(int(it.unit_price))}
                {free > 0 && ` · ${free} tasi bepul`}
              </p>
            </div>
            <span className="shrink-0 text-[14px] font-semibold text-go-ink">
              {som(int(it.line_total))}
            </span>
          </div>
        )
      })}
      <div className="mt-3 flex items-center border-0 border-t border-solid border-[#E5E7EB] pt-2.5">
        <span className="flex-1 text-[15px] font-bold text-go-ink">Jami</span>
        <span className="text-[17px] font-bold text-go-ink">{som(int(card.subtotal))}</span>
      </div>
      {card.note && <p className="m-0 mt-1 text-[12px] text-go-muted">{card.note}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={addToCart}
        className={cx(primaryBtn, 'mt-3')}
        style={{ background: YELLOW }}
      >
        {busy ? "Qo'shilmoqda..." : "Savatga qo'shish"}
      </button>
      {onFollowUp && (
        <button
          type="button"
          onClick={() => onFollowUp('Boshqacha variant taklif qil')}
          className="mt-1.5 h-[42px] w-full cursor-pointer rounded-xl border-0 bg-transparent text-[14px] font-semibold text-go-ink hover:bg-go-chip"
        >
          Boshqacha qilay
        </button>
      )}
    </div>
  )
}

function OrderCard({ card, go }: { card: AssistantCardData; go: (href: string) => void }) {
  const pickup = String(card.delivery_type || '').toUpperCase() === 'PICKUP'
  const info = statusInfo(String(card.status || ''), pickup)
  const stage = info.stage
  const active = card.is_active === true || (info.tone !== 'done' && info.tone !== 'cancelled')
  const number = String(card.number || '')
  return (
    <div className="rounded-2xl border border-solid border-[#E5E7EB] bg-white p-3.5">
      <div className="flex items-center gap-2">
        <p className="m-0 min-w-0 flex-1 truncate text-[15px] font-bold text-go-ink">
          {card.partner_name}
          {number && ` · №${number}`}
        </p>
        {card.total != null && (
          <span className="text-[14px] font-semibold text-go-ink">{som(int(card.total))}</span>
        )}
      </div>
      <p className={cx('m-0 mt-1.5 text-[14px]', active ? 'text-go-ink' : 'text-go-muted')}>
        {card.status_label || info.label}
      </p>
      {active && (
        <div className="mt-2.5 flex gap-1">
          {[0, 1, 2, 3].map((s) => (
            <span
              key={s}
              className="h-1 flex-1 rounded-sm"
              style={{ background: s <= stage ? YELLOW : '#E5E7EB' }}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() =>
          go(active && card.order_id ? `/orders/track/?uuid=${card.order_id}` : '/orders/')
        }
        className={cx(
          primaryBtn,
          'mt-3',
          !active && 'border border-solid border-[#E5E7EB] bg-white font-semibold'
        )}
        style={active ? { background: YELLOW } : undefined}
      >
        {active ? (pickup ? "Buyurtmani ko'rish" : "Kuryerni xaritada ko'rish") : 'Buyurtmalarim'}
      </button>
    </div>
  )
}
