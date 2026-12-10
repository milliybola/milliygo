import Seo from '@/components/common/Seo'
import { useHydrated, useMarketEnabled } from '@/features/go/lib/session'
import MarketProductPage from '@/features/go/pages/MarketProductPage'
import { Button, EmptyState } from '@/features/go/ui/primitives'

/** /market/product/?id=<tovar>&seller=<sotuvchi> — MilliyMarket tovar sahifasi (hozircha yopiq ko'rinish) */
export default function MarketProductRoute() {
  const hydrated = useHydrated()
  const enabled = useMarketEnabled()
  return (
    <>
      <Seo title="MilliyMarket" description="MilliyMarket tovari" path="/market/product/" noindex />
      {!hydrated ? null : enabled ? (
        <MarketProductPage />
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
