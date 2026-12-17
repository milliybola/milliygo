import Seo from '@/components/common/Seo'
import TaxiPage from '@/features/go/pages/TaxiPage'

/** /taksi/ — shahar taksisi: narx oldindan, naqd to'lov */
export default function TaxiRoute() {
  return (
    <>
      <Seo
        title="Taksi"
        description="G'allaorolda taksi: narx oldindan ma'lum, to'lov naqd."
        path="/taksi/"
        noindex
      />
      <TaxiPage />
    </>
  )
}
