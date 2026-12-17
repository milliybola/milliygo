import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { API_BASE } from './utils'

/**
 * Taksi — mijoz API (`/rides/...`), SuperApp bilan bir xil.
 * Narxni sayt hisoblamaydi: doim `/rides/quote/` dan oladi; buyurtmada shu narx yuboriladi va server
 * o'z hisobi bilan solishtiradi (farq bo'lsa 409 PRICE_CHANGED + yangi narx).
 * Bo'lim yopiq paytda faqat platforma administratori ko'radi (`is_preview`).
 */

export interface RidesConfig {
  taxi_enabled: boolean
  is_preview: boolean
  sos_phone: string
}

export interface RidePlace {
  address: string
  lat: number | null
  lng: number | null
}

export interface TaxiTariff {
  code: string
  name: string
  description: string
  seats: number
  price: number
  nearby_drivers: number
  eta_min: number | null
}

export interface TaxiQuote {
  distance_km: number
  duration_min: number
  price: number
  nearby_drivers: number
  tariffs?: TaxiTariff[]
  women_available?: boolean
  women_surcharge?: number
}

/** Tarif rasmi (3D, Figma AI) — kod bo'yicha; noma'lum tarifga «Oddiy» rasmi */
export const TARIFF_IMAGES: Record<string, string> = {
  ECONOMY: '/go/taxi_economy.webp',
  comfort: '/go/taxi_comfort.webp',
  oilaviy: '/go/taxi_family.webp',
}
export const tariffImage = (code: string) => TARIFF_IMAGES[code] || TARIFF_IMAGES.ECONOMY

export interface RideDriver {
  name: string
  phone: string | null
  car_model: string
  car_color: string
  plate: string
  rating: number
  trips_count: number
  lat: number | null
  lng: number | null
  eta_min: number | null
}

export type RideStatus =
  | 'SEARCHING'
  | 'ACCEPTED'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'

export interface RideOrder {
  uuid: string
  number: number
  status: RideStatus
  status_label: string
  price: number
  distance_km: number | null
  duration_min: number | null
  from: RidePlace
  to: RidePlace
  comment: string
  driver: RideDriver | null
  search: { started_at: string; timeout_sec: number } | null
  can_cancel: boolean
  can_rate: boolean
  rating: number | null
  cancelled_by: string
  sos_phone: string
  tariff?: { code: string; name: string }
  women_only?: boolean
  created_at?: string | null
  accepted_at?: string | null
  arrived_at?: string | null
  started_at?: string | null
  completed_at?: string | null
}

export const FINAL_STATUSES: RideStatus[] = ['COMPLETED', 'CANCELLED', 'EXPIRED']

export class TaxiError extends Error {
  code: string
  data: any
  constructor(code: string, message: string, data?: any) {
    super(message)
    this.code = code
    this.data = data
  }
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

async function call<T>(method: 'get' | 'post', url: string, data?: any): Promise<T> {
  try {
    const res = await client.request({ method, url, data })
    return res.data?.data as T
  } catch (e: any) {
    const r = e?.response
    if (!r) throw new TaxiError('NETWORK', "Internet bilan aloqa yo'q. Qayta urinib ko'ring.")
    const b = r.data || {}
    throw new TaxiError(
      b.code || `HTTP_${r.status}`,
      b.message || b.detail || "Nimadir xato ketdi. Qayta urinib ko'ring.",
      b.data
    )
  }
}

export const fetchRidesConfig = () => call<RidesConfig>('get', '/rides/config/')

export const quoteTaxi = (from: RidePlace, to: RidePlace, womenOnly = false) =>
  call<TaxiQuote>('post', '/rides/quote/', {
    kind: 'CITY_TAXI',
    from: { lat: from.lat, lng: from.lng },
    to: { lat: to.lat, lng: to.lng },
    women_only: womenOnly,
  })

export const createTaxiOrder = (
  from: RidePlace,
  to: RidePlace,
  price: number,
  comment: string,
  tariff = 'ECONOMY',
  womenOnly = false
) =>
  call<RideOrder>('post', '/rides/orders/', {
    kind: 'CITY_TAXI',
    from,
    to,
    price,
    comment,
    tariff,
    women_only: womenOnly,
  })

export const fetchActiveRide = () => call<RideOrder | null>('get', '/rides/orders/active/')
export const fetchRide = (uuid: string) => call<RideOrder>('get', `/rides/orders/${uuid}/`)
export const cancelRide = (uuid: string, reason = '') =>
  call<RideOrder>('post', `/rides/orders/${uuid}/cancel/`, { reason })
export const rateRide = (uuid: string, rating: number) =>
  call<RideOrder>('post', `/rides/orders/${uuid}/rate/`, { rating })
export const sosRide = (uuid: string) =>
  call<{ sent: boolean; sos_phone: string }>('post', `/rides/orders/${uuid}/sos/`, {})

/** Bosh sahifa ikonkasi uchun: bo'lim ochiqmi (admin uchun — sinov rejimi) */
export function useRidesConfig() {
  return useQuery({
    queryKey: ['go', 'rides', 'config'],
    queryFn: fetchRidesConfig,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

export function fmtSum(v: number) {
  return `${Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`
}
