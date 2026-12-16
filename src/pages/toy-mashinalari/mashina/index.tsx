import Seo from '@/components/common/Seo'
import WeddingCarPage from '@/features/go/pages/WeddingCarPage'

/** /toy-mashinalari/mashina/?id=<uuid> — to'y mashinasi sahifasi */
export default function WeddingCarRoute() {
  return (
    <>
      <Seo
        title="To'y mashinasi"
        description="To'y va ZAGS uchun mashina"
        path="/toy-mashinalari/mashina/"
        noindex
      />
      <WeddingCarPage />
    </>
  )
}
