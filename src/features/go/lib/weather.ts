import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { API_BASE } from './utils'

/**
 * Ob-havo — faqat G'allaorol (`/weather/`). Server ma'lumotni keshda saqlaydi;
 * ob-havo yo'q bo'lsa `null` keladi va qator chiqmaydi.
 */
export type WeatherKind =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm'

export interface WeatherDay {
  date: string
  weekday: string
  kind: WeatherKind
  text: string
  min: number | null
  max: number | null
  /** Yog'ingarchilik ehtimoli, % */
  rain_chance: number | null
}

export interface Weather {
  place: string
  updated_at: string
  current: {
    temp: number
    feels_like: number | null
    kind: WeatherKind
    text: string
    is_day: boolean
    /** m/s */
    wind: number | null
    humidity: number | null
  }
  today: WeatherDay
  days: WeatherDay[]
}

export async function fetchWeather(): Promise<Weather | null> {
  const res = await axios.get(`${API_BASE}/weather/`, { timeout: 10000 })
  const d = res.data?.data
  return d && d.current && typeof d.current.temp === 'number' ? (d as Weather) : null
}

export const useWeather = (enabled = true) =>
  useQuery({
    queryKey: ['go', 'weather'],
    queryFn: fetchWeather,
    enabled,
    staleTime: 10 * 60_000,
    refetchInterval: 20 * 60_000,
    retry: false,
  })
