import Seo from '@/components/common/Seo'
import AtmsPage from '@/features/go/pages/AtmsPage'

/** /bankomatlar/ — G'allaoroldagi bankomatlar: manzil, ish vaqti, yo'l ko'rsatish */
export default function AtmsRoute() {
  return (
    <>
      <Seo
        title="Bankomatlar"
        description="G'allaoroldagi bankomatlar: manzili, ish vaqti, qaysi kartalarni qabul qilishi va xaritada yo'l ko'rsatish."
        path="/bankomatlar/"
        noindex
      />
      <AtmsPage />
    </>
  )
}
