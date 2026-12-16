import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertCircle } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function Unauthorized() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
      <Alert className="max-w-md w-full">
        <AlertCircle className="h-5 w-5" />
        <AlertTitle>Access Denied</AlertTitle>
        <AlertDescription className="mt-2">
          You don't have permission to access this page. Please contact an administrator if you believe this is an error.
        </AlertDescription>
        <div className="mt-4">
          <Button asChild>
            <Link href="/dashboard">
              Return to Dashboard
            </Link>
          </Button>
        </div>
      </Alert>
    </div>
  )
}
