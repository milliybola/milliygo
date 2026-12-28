import Seo from '@/components/common/Seo'
import MastersPage from '@/features/go/pages/MastersPage'

/** /ustalar/ — santexnik, elektrik va boshqa ustalar (katalog + qo'ng'iroq) */
export default function MastersRoute() {
  return (
    <>
      <Seo
        title="Ustalar"
        description="G'allaorolda santexnik, elektrik, payvandchi va boshqa ustalar: kerakli ustani toping va to'g'ridan-to'g'ri qo'ng'iroq qiling."
        path="/ustalar/"
        noindex
      />
      <MastersPage />
    </>
  )
}
