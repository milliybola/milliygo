import Seo from '@/components/common/Seo'
import IntercityPage from '@/features/go/pages/IntercityPage'

/** /shaharlararo/ — shaharlararo qatnovlar: joy band qilish yoki so'rov qoldirish, to'lov naqd */
export default function IntercityRoute() {
  return (
    <>
      <Seo
        title="Shaharlararo"
        description="G'allaorol va boshqa shaharlar orasida qatnovlar: joy band qiling, narx oldindan ma'lum."
        path="/shaharlararo/"
        noindex
      />
      <IntercityPage />
    </>
  )
}
