import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { API_BASE } from './utils'

/**
 * To'y mashinalari — katalog + qo'ng'iroq (`/wedding-cars/`).
 * Egasining telefoni ro'yxatda yo'q: faqat `contactWeddingOwner` (bosish hisoblanadi).
 * Bo'lim ochilmagan bo'lsa (enabled=false) server bo'sh ro'yxat beradi; admin hisobida ro'yxat keladi.
 */
export interface WeddingCar {
  uuid: string
  model_name: string
  color: string
  color_label: string
  year: number | null
  role: 'LEAD' | 'CORTEGE' | 'BOTH'
  role_label: string
  decorated: boolean
  owner_name: string
  city: string
  travels_outside: boolean
  /** null — «Kelishiladi» */
  price_wedding_day: number | null
  price_zags_only: number | null
  price_outside: number | null
  image: string | null
  images?: string[]
  description?: string
  has_telegram: boolean
}

export interface WeddingList {
  enabled: boolean
  cars: WeddingCar[]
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

export async function fetchWeddingCars(
  params: { color?: string; role?: string } = {}
): Promise<WeddingList> {
  const res = await client.get('/wedding-cars/', { params })
  const d = res.data?.data || {}
  return { enabled: d.enabled === true, cars: Array.isArray(d.cars) ? d.cars : [] }
}

export async function fetchWeddingCar(uuid: string): Promise<WeddingCar> {
  const res = await client.get(`/wedding-cars/${uuid}/`)
  return res.data?.data
}

/** Qo'ng'iroq: telefon raqami; Telegram: t.me havolasi */
export async function contactWeddingOwner(uuid: string, telegram = false): Promise<string | null> {
  try {
    const res = await client.post(`/wedding-cars/${uuid}/contact/`, {
      channel: telegram ? 'telegram' : 'call',
    })
    const d = res.data?.data || {}
    const v = telegram ? d.telegram_url : d.phone
    return typeof v === 'string' && v ? v : null
  } catch {
    return null
  }
}

export const useWeddingCars = (params: { color?: string; role?: string } = {}) =>
  useQuery({
    queryKey: ['go', 'wedding-cars', params.color || '', params.role || ''],
    queryFn: () => fetchWeddingCars(params),
    staleTime: 2 * 60_000,
  })

export const useWeddingCar = (uuid?: string) =>
  useQuery({
    queryKey: ['go', 'wedding-car', uuid],
    queryFn: () => fetchWeddingCar(uuid!),
    enabled: !!uuid,
  })

export const formatWeddingPrice = (v: number | null | undefined) =>
  v === null || v === undefined
    ? 'Kelishiladi'
    : `${v.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`

export const weddingHref = (uuid: string) => `/toy-mashinalari/mashina/?id=${uuid}`
