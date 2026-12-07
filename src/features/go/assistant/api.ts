import axios from 'axios'
import { API_BASE } from '@/constants/env'
import { fetchMe, fetchPartner } from '../lib/api'
import { normalizeProduct } from '../lib/normalize'
import type { Partner, Product } from '../lib/types'

/**
 * AI yordamchi API — D:/Milliy/API_CONTRACT_ASSISTANT.md (SuperApp bilan bir xil).
 * Global axios interceptor ishlatilmaydi: 403/429/503 javoblarida ham `reply` bor, ular pufakchada ko'rsatiladi
 * (umumiy xato bildirishnomasi chiqmasin).
 */
const ai = axios.create({ baseURL: API_BASE, validateStatus: () => true })
ai.interceptors.request.use((config) => {
  const t = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null
  if (t && t !== 'undefined') config.headers.Authorization = `Bearer ${t}`
  config.headers['Accept-Language'] = 'uz'
  return config
})

async function call(method: 'get' | 'post', url: string, data?: unknown, timeout = 15000) {
  const send = () => ai.request({ method, url, data, timeout })
  let res = await send()
  if (res.status === 401 && localStorage.getItem('refresh_token')) {
    // Token eskirgan: umumiy klient (fetchMe) tokenni bir martada yangilaydi — keyin qayta so'raymiz
    await fetchMe().catch(() => null)
    res = await send()
  }
  return res
}

export type AssistantCardData = { type: string; [key: string]: any }

export interface AssistantSuggestion {
  title: string
  subtitle: string
  message: string
}

export interface AssistantConfig {
  enabled: boolean
  daily_limit: number
  remaining: number
  greeting: string
  suggestions: AssistantSuggestion[]
}

export interface AssistantMessage {
  fromUser: boolean
  text: string
  cards: AssistantCardData[]
  /** Xato/limit javobi — kulrang matn */
  notice?: boolean
}

const cardsFrom = (raw: any): AssistantCardData[] =>
  Array.isArray(raw) ? raw.filter((c) => c && typeof c.type === 'string') : []

/** null — yordamchi yo'q (kirmagan, o'chiq yoki xato): tugma ko'rinmaydi */
export async function fetchAssistantConfig(): Promise<AssistantConfig | null> {
  try {
    const res = await call('get', '/assistant/config/')
    if (res.status !== 200 || !res.data || typeof res.data !== 'object') return null
    const j = res.data
    return {
      enabled: j.enabled === true,
      daily_limit: Number(j.daily_limit) || 0,
      remaining: Number(j.remaining) || 0,
      greeting: String(j.greeting || ''),
      suggestions: (Array.isArray(j.suggestions) ? j.suggestions : []).map((s: any) => ({
        title: String(s?.title || ''),
        subtitle: String(s?.subtitle || ''),
        message: String(s?.message || s?.title || ''),
      })),
    }
  } catch {
    return null
  }
}

export interface AssistantReply {
  /** 200 — javob, 403 — o'chirilgan, 429 — limit, 503 — Gemini javob bermadi, 0 — tarmoq */
  status: number
  text: string
  cards: AssistantCardData[]
}

export async function sendAssistantMessage(
  message: string,
  lat?: number | null,
  lng?: number | null
): Promise<AssistantReply> {
  try {
    const body: Record<string, unknown> = { message }
    if (lat != null && lng != null) {
      body.latitude = lat
      body.longitude = lng
    }
    // Javob 40 soniyagacha olishi mumkin (Gemini + asboblar)
    const res = await call('post', '/assistant/chat/', body, 60000)
    const reply = String(res.data?.reply || '').trim()
    return {
      status: res.status,
      text: reply || "Kechirasiz, hozir javob bera olmadim. Birozdan keyin yana yozib ko'ring.",
      cards: cardsFrom(res.data?.cards),
    }
  } catch {
    return { status: 0, text: 'Internet aloqasini tekshiring va qaytadan yozing.', cards: [] }
  }
}

/** Oxirgi suhbat (eskisi birinchi) */
export async function fetchAssistantHistory(): Promise<AssistantMessage[]> {
  try {
    const res = await call('get', '/assistant/history/')
    const data = res.status === 200 ? (res.data?.data ?? res.data) : null
    if (!Array.isArray(data)) return []
    return data.flatMap((row: any) => [
      { fromUser: true, text: String(row?.question || ''), cards: [] },
      { fromUser: false, text: String(row?.answer || ''), cards: cardsFrom(row?.cards) },
    ])
  } catch {
    return []
  }
}

/** Savat rejasi uchun: hamkor va mahsulotlar (mahsulot endpointi ochiq — tokensiz) */
export async function fetchPlanItems(
  partnerUuid: string,
  productUuids: string[],
  lat?: number | null,
  lng?: number | null
): Promise<{ partner: Partner; products: (Product | null)[] }> {
  const near = lat != null && lng != null ? { latitude: lat, longitude: lng } : {}
  const [partner, products] = await Promise.all([
    fetchPartner(partnerUuid),
    Promise.all(
      productUuids.map(async (uuid) => {
        try {
          const res = await axios.get(`${API_BASE}/products/${uuid}/`, {
            params: near,
            timeout: 15000,
          })
          const j = res.data?.data ?? res.data
          return j && typeof j === 'object' ? normalizeProduct(j) : null
        } catch {
          return null
        }
      })
    ),
  ])
  return { partner, products }
}
