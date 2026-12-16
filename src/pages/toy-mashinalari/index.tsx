import Seo from '@/components/common/Seo'
import WeddingCarsPage from '@/features/go/pages/WeddingCarsPage'

/** /toy-mashinalari/ — ZAGS va to'y kortejiga chiqadigan mashinalar (katalog + qo'ng'iroq) */
export default function WeddingCarsRoute() {
  return (
    <>
      <Seo
        title="To'y mashinalari"
        description="G'allaorolda to'y va ZAGS uchun mashinalar: rasmini ko'ring va egasiga to'g'ridan-to'g'ri qo'ng'iroq qiling."
        path="/toy-mashinalari/"
        noindex
      />
      <WeddingCarsPage />
    </>
  )
}
