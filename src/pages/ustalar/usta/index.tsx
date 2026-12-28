import Seo from '@/components/common/Seo'
import MasterPage from '@/features/go/pages/MasterPage'

/** /ustalar/usta/?id=<uuid> — usta sahifasi */
export default function MasterRoute() {
  return (
    <>
      <Seo title="Usta" description="Usta haqida ma'lumot" path="/ustalar/usta/" noindex />
      <MasterPage />
    </>
  )
}
