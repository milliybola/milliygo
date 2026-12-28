import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { API_BASE } from './utils'

/**
 * Bankomatlar — ro'yxat (`/atms/`). Ochiq ma'lumot, kirish shart emas.
 * Masofa shu yerda hisoblanadi: mijoz joylashuvi serverga yuborilmaydi.
 */
export interface Atm {
  uuid: string
  bank: string
  address: string
  landmark: string
  latitude: number
  longitude: number
  is_24h: boolean
  /** is_24h=false bo'lganda: «09:00–18:00, yakshanba dam»; bo'sh bo'lishi mumkin */
  hours_note: string
  uzcard: boolean
  humo: boolean
  visa: boolean
  cash_in: boolean
  note: string
}

export interface AtmList {
  enabled: boolean
  banks: { name: string; count: number }[]
  atms: Atm[]
}

export async function fetchAtms(): Promise<AtmList> {
  const res = await axios.get(`${API_BASE}/atms/`, { timeout: 15000 })
  const d = res.data?.data || {}
  return {
    enabled: d.enabled === true,
    banks: Array.isArray(d.banks) ? d.banks : [],
    atms: Array.isArray(d.atms) ? d.atms : [],
  }
}

export const useAtms = () =>
  useQuery({ queryKey: ['go', 'atms'], queryFn: fetchAtms, staleTime: 10 * 60_000 })

/** Ikki nuqta orasidagi to'g'ri chiziq masofasi, metrda */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 6371000 * 2 * Math.asin(Math.sqrt(a))
}

/** «350 m» yoki «1,2 km» */
export function formatDistance(m: number): string {
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`
  return `${(m / 1000).toFixed(1).replace('.', ',')} km`
}

/** Xaritada yo'l ko'rsatish (Yandex Xaritalar; ilova o'rnatilgan bo'lsa o'shanda ochiladi) */
export const atmRouteHref = (a: Atm) =>
  `https://yandex.uz/maps/?rtext=~${a.latitude},${a.longitude}&rtt=pd&z=17`

export const atmHours = (a: Atm) => (a.is_24h ? 'Kecha-kunduz' : a.hours_note)
