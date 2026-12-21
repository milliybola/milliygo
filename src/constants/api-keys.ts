// Xarita (JavaScript API) — shu kalit qoladi: yangi kalitda JS API kuniga atigi 100 so'rov.
export const YANDEX_API_KEY = 'fe54f19b-c408-41e7-8b01-925206263595'

/*
 * Yandex kabinetidagi yangi kalitlar (developer.tech.yandex.ru → kalitni nusxalash).
 * Kalitni '' ichiga qo'ying. Bo'sh qolsa ham sayt ishlaydi:
 *   Geokoder bo'sh — manzil xarita kutubxonasi orqali aniqlanadi (JS API limitidan);
 *   Geosajest bo'sh — qidiruv faqat bazadagi mashhur joylar va xarita qidiruvi bo'yicha.
 * Kabinetda har bir kalitga «HTTP Referer» cheklovi qo'ying: milliygo.uz, *.milliygo.uz
 */
export const YANDEX_GEOCODER_KEY = '982160fc-980b-4d26-bab3-4404a63da487' // «API Геокодера»
export const YANDEX_SUGGEST_KEY = '982160fc-980b-4d26-bab3-4404a63da487' // «API Геосаджеста»
