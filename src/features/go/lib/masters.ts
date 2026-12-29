import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { API_BASE } from './utils'

/**
 * Ustalar — katalog + qo'ng'iroq (`/masters/`).
 * Ustaning telefoni ro'yxatda yo'q: faqat `contactMaster` (bosish hisoblanadi).
 * Bo'lim ochilmagan bo'lsa (enabled=false) server bo'sh ro'yxat beradi; admin hisobida ro'yxat keladi.
 */
export interface Master {
  uuid: string
  full_name: string
  category: string
  category_label: string
  services: string
  experience_years: number | null
  /** bo'sh — «Kelishiladi» */
  price_note: string
  city: string
  travels_outside: boolean
  image: string | null
  images?: string[]
  description?: string
  /** «2026-12-20» — ro'yxatga qo'shilgan kun (faqat usta sahifasida) */
  member_since?: string
  has_telegram: boolean
}

export interface MasterCategory {
  code: string
  label: string
  count: number
}

export interface MasterList {
  enabled: boolean
  categories: MasterCategory[]
  masters: Master[]
}

const client = axios.create({ baseURL: API_BASE, timeout: 15000 })
client.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const t = localStorage.getItem('access_token')
    if (t && t !== 'undefined') config.headers.Authorization = `Bearer ${t}`
  }
  config.headers['Accept-Language'] = 'uz'
  return config
})

export async function fetchMasters(category?: string): Promise<MasterList> {
  const res = await client.get('/masters/', { params: category ? { category } : {} })
  const d = res.data?.data || {}
  return {
    enabled: d.enabled === true,
    categories: Array.isArray(d.categories) ? d.categories : [],
    masters: Array.isArray(d.masters) ? d.masters : [],
  }
}

export async function fetchMaster(uuid: string): Promise<Master> {
  const res = await client.get(`/masters/${uuid}/`)
  return res.data?.data
}

/** Qo'ng'iroq: telefon raqami; Telegram: t.me havolasi */
export async function contactMaster(uuid: string, telegram = false): Promise<string | null> {
  try {
    const res = await client.post(`/masters/${uuid}/contact/`, {
      channel: telegram ? 'telegram' : 'call',
    })
    const d = res.data?.data || {}
    const v = telegram ? d.telegram_url : d.phone
    return typeof v === 'string' && v ? v : null
  } catch {
    return null
  }
}

export const useMasters = (category?: string) =>
  useQuery({
    queryKey: ['go', 'masters', category || ''],
    queryFn: () => fetchMasters(category),
    staleTime: 2 * 60_000,
  })

export const useMaster = (uuid?: string) =>
  useQuery({
    queryKey: ['go', 'master', uuid],
    queryFn: () => fetchMaster(uuid!),
    enabled: !!uuid,
  })

export const masterHref = (uuid: string) => `/ustalar/usta/?id=${uuid}`

/** «12 yil tajriba» — yil ko'rsatilmagan bo'lsa bo'sh */
export const masterExperience = (years: number | null | undefined) =>
  years ? `${years} yil tajriba` : ''

/** «Sim tortish, rozetka, chiroq» → alohida belgilar (vergul, nuqta-vergul yoki yangi qator bo'yicha) */
export const masterServices = (services: string | undefined) =>
  (services || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))

const MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
]

/** «2026-12-20» → «2026-yil dekabrdan» */
export const masterSince = (iso: string | undefined) => {
  const m = /^(\d{4})-(\d{2})/.exec(iso || '')
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined
  return m && month ? `${m[1]}-yil ${month}dan` : ''
}
