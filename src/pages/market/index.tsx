import { useRouter } from 'next/router'
import { useEffect } from 'react'
import Seo from '@/components/common/Seo'
import MarketPage from '@/features/go/pages/MarketPage'
import {
  MARKET_PREVIEW_CODE,
  MARKET_PREVIEW_KEY,
  useHydrated,
  useMarketEnabled,
  writeStorage,
} from '@/features/go/lib/session'
import { Button, EmptyState } from '@/features/go/ui/primitives'

/**
 * /market/ — MilliyMarket: ovqat bo'lmagan tovarlar lentasi (telefon, aksessuar, kiyim...).
 * Hozircha yopiq ko'rinish: /market/?preview=milliy — shu qurilmada yoqadi, ?preview=off — o'chiradi.
 */
export default function MarketRoute() {
  const router = useRouter()
  const hydrated = useHydrated()
  const enabled = useMarketEnabled()
  const preview = typeof router.query.preview === 'string' ? router.query.preview : null

  useEffect(() => {
    if (preview === MARKET_PREVIEW_CODE) writeStorage(MARKET_PREVIEW_KEY, '1')
    else if (preview === 'off') writeStorage(MARKET_PREVIEW_KEY, null)
  }, [preview])

  return (
    <>
      <Seo
        title="MilliyMarket"
        description="Telefon, aksessuar, kiyim va uy uchun kerakli narsalar — G'allaorol do'konlaridan."
        path="/market/"
        noindex
      />
      {!hydrated ? null : enabled ? (
        <MarketPage />
      ) : (
        <EmptyState
          emoji="🔍"
          title="Sahifa topilmadi"
          text="Bunday sahifa yo'q yoki hali ochilmagan."
          action={<Button href="/">Bosh sahifaga</Button>}
        />
      )}
    </>
  )
}
