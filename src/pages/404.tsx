import { useEffect, useState } from 'react'
import NotFoundPage404 from '@/features/NotFoundPage'

export async function getStaticProps(context: any) {
  let messages = {}
  try {
    if (context && context.locale) {
      messages = (await import(`../locales/${context.locale}.json`)).default
    } else {
      messages = (await import(`../locales/uz.json`)).default
    }
  } catch (err) {
    console.warn('Failed to load locales for', context?.locale)
  }
  return { props: { messages } }
}

/**
 * Build'dan keyin qo'shilgan (yoki ommaviy ro'yxatda yo'q — masalan «Test») hamkorning
 * /restaurant/<slug>/ havolasi uchun statik fayl bo'lmaydi va hosting 404 sahifani beradi.
 * Shunda brauzerda /restaurant/?id=<slug> ga o'tamiz — u sahifa hamkorni API'dan o'zi topadi.
 */
function partnerFallbackUrl(): string | null {
  const m = window.location.pathname.match(/^\/(restaurant|store)\/([^/?#]+)\/?$/)
  if (!m || m[2] === 'index.html') return null
  const params = new URLSearchParams(window.location.search)
  if (params.has('id')) return null
  params.set('id', decodeURIComponent(m[2]))
  return `/${m[1]}/?${params.toString()}`
}

const Custom404 = () => {
  // Yo'naltirish tekshirilguncha «404» yozuvi ko'rsatilmaydi (miltillamasligi uchun)
  const [notFound, setNotFound] = useState(false)
  useEffect(() => {
    const url = partnerFallbackUrl()
    if (url) window.location.replace(url)
    else setNotFound(true)
  }, [])
  return notFound ? <NotFoundPage404 /> : null
}

export default Custom404
