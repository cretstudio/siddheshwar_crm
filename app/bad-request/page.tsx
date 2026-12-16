import { AlertTriangle } from "lucide-react"

import { ErrorPage } from "@/components/error-page"

export default function BadRequestPage() {
  return (
    <ErrorPage
      code="400"
      title="Bad Request"
      description="The request could not be processed. Please check the page link or return to the dashboard."
      icon={AlertTriangle}
    />
  )
}
