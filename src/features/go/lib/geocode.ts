import { YANDEX_GEOCODER_KEY, YANDEX_SUGGEST_KEY } from '@/constants/api-keys'
import { LocationService } from '@/services/location-service'

/** Koordinata → manzil matni (superapp `getAddressFromCoords` o'rnida): Yandex → OpenStreetMap → zaxira */
export interface AddressText {
  title: string
  subtitle: string
}

async function viaYandex(ymaps: any, lat: number, lng: number): Promise<string | null> {
  if (!ymaps?.geocode) return null
  try {
    const res: any = await ymaps.geocode([lat, lng], { results: 1 })
    return res.geoObjects.get(0)?.getAddressLine?.() || null
  } catch {
    return null
  }
}

async function viaNominatim(lat: number, lng: number): Promise<string | null> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 6000)
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=uz`,
      { signal: ctrl.signal }
    )
    if (!res.ok) return null
    const j = await res.json()
    const a = j?.address || {}
    const city = a.city || a.town || a.village || a.suburb || a.county || ''
    const street = [a.road, a.house_number].filter(Boolean).join(' ')
    const title = [city, street].filter(Boolean).join(', ')
    return title || null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function reverseGeocode(lat: number, lng: number, ymaps?: any): Promise<string> {
  return (await viaYandex(ymaps, lat, lng)) || (await viaNominatim(lat, lng)) || "Noma'lum joy"
}

/* ───────────── Aniq manzil (taksi): uy → mashhur joy yonida → ko'cha → mahalla ───────────── */

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = Math.PI / 180
  const h =
    Math.sin(((bLat - aLat) * r) / 2) ** 2 +
    Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(((bLng - aLng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

interface GeoHit {
  kind: string
  name: string
  lat: number
  lng: number
}

/** Geokoder kaliti bo'lsa — HTTP Geokoder; bo'lmasa — xarita kutubxonasi (JS API) orqali */
async function geocodeAt(
  lat: number,
  lng: number,
  kind: string | undefined,
  ymaps?: any
): Promise<GeoHit | null> {
  try {
    if (YANDEX_GEOCODER_KEY) {
      const res = await fetch(
        `https://geocode-maps.yandex.ru/1.x/?apikey=${YANDEX_GEOCODER_KEY}&format=json&lang=uz_UZ&results=1` +
          `&geocode=${lng},${lat}${kind ? `&kind=${kind}` : ''}`
      )
      if (!res.ok) return null
      const g = (await res.json())?.response?.GeoObjectCollection?.featureMember?.[0]?.GeoObject
      if (!g) return null
      const [gLng, gLat] = String(g.Point?.pos || '')
        .split(' ')
        .map(Number)
      return {
        kind: g.metaDataProperty?.GeocoderMetaData?.kind || '',
        name: g.name || '',
        lat: gLat,
        lng: gLng,
      }
    }
    if (!ymaps?.geocode) return null
    const res: any = await ymaps.geocode([lat, lng], kind ? { kind, results: 1 } : { results: 1 })
    const o = res.geoObjects.get(0)
    if (!o) return null
    const [gLat, gLng] = o.geometry.getCoordinates()
    return {
      kind: o.properties.get('metaDataProperty')?.GeocoderMetaData?.kind || '',
      name: o.properties.get('name') || '',
      lat: gLat,
      lng: gLng,
    }
  } catch {
    return null
  }
}

let popular: Promise<{ name: string; lat: number; lng: number }[]> | null = null
function popularPlaces() {
  popular ??= LocationService.getPopularLocations()
    .then((r) =>
      (r?.data?.locations || [])
        .map((l) => ({ name: l.name, lat: parseFloat(l.latitude), lng: parseFloat(l.longitude) }))
        .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    )
    .catch(() => {
      popular = null
      return []
    })
  return popular
}

/**
 * G'allaorolda Yandex ko'p nuqtaga faqat «G'allaorol» deydi — shunda ikki manzil bir xil
 * ko'rinadi. Navbat bilan aniqrog'ini qidiramiz; hech biri bo'lmasa — null.
 */
export async function preciseAddress(lat: number, lng: number, ymaps?: any) {
  const first = await geocodeAt(lat, lng, undefined, ymaps)
  if (first && (first.kind === 'house' || first.kind === 'street')) return first.name

  const house = await geocodeAt(lat, lng, 'house', ymaps)
  if (house && km(lat, lng, house.lat, house.lng) < 0.08) return house.name

  const near = (await popularPlaces())
    .map((p) => ({ ...p, d: km(lat, lng, p.lat, p.lng) }))
    .filter((p) => p.d < 0.25)
    .sort((a, b) => a.d - b.d)[0]
  if (near) return `${near.name} yonida`

  const street = await geocodeAt(lat, lng, 'street', ymaps)
  if (street?.name && km(lat, lng, street.lat, street.lng) < 0.8) return street.name

  const district = await geocodeAt(lat, lng, 'district', ymaps)
  return district?.name || null
}

/* ───────────── Geosajest: yozilayotgan matn bo'yicha takliflar (kalit bo'lsa) ───────────── */

export interface SuggestHit {
  address: string
  sub?: string
  uri: string
}

export async function suggestPlaces(text: string, near: [number, number]): Promise<SuggestHit[]> {
  if (!YANDEX_SUGGEST_KEY) return []
  try {
    const res = await fetch(
      `https://suggest-maps.yandex.ru/v1/suggest?apikey=${YANDEX_SUGGEST_KEY}&text=${encodeURIComponent(text)}` +
        `&lang=uz&results=7&attrs=uri&ll=${near[1]},${near[0]}&spn=0.3,0.3&print_address=1`
    )
    if (!res.ok) return []
    const j = await res.json()
    return (j?.results || [])
      .filter((r: any) => r?.uri && r?.title?.text)
      .map((r: any) => ({ address: r.title.text, sub: r.subtitle?.text, uri: r.uri }))
  } catch {
    return []
  }
}

/** Taklif tanlanganda koordinata: Geokoder (uri bo'yicha), bo'lmasa matn bo'yicha */
export async function resolveHit(h: SuggestHit, ymaps?: any): Promise<[number, number] | null> {
  try {
    if (YANDEX_GEOCODER_KEY) {
      const res = await fetch(
        `https://geocode-maps.yandex.ru/1.x/?apikey=${YANDEX_GEOCODER_KEY}&format=json&results=1&uri=${encodeURIComponent(h.uri)}`
      )
      const pos = (await res.json())?.response?.GeoObjectCollection?.featureMember?.[0]?.GeoObject
        ?.Point?.pos
      if (pos) {
        const [lng, lat] = String(pos).split(' ').map(Number)
        return [lat, lng]
      }
    }
    if (!ymaps?.geocode) return null
    const r: any = await ymaps.geocode([h.sub, h.address].filter(Boolean).join(', '), {
      results: 1,
    })
    return r.geoObjects.get(0)?.geometry.getCoordinates() || null
  } catch {
    return null
  }
}
