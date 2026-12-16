import { SearchX } from "lucide-react"

import { ErrorPage } from "@/components/error-page"

export default function NotFoundPage() {
  return (
    <ErrorPage
      code="404"
      title="Page Not Found"
      description="The page you are looking for does not exist or may have been moved."
      icon={SearchX}
    />
  )
}
