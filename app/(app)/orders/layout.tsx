import { ArchiveAccessProvider } from "@/components/orders/archive-access"

export default function OrdersLayout({ children }: { children: React.ReactNode }) {
  return <ArchiveAccessProvider>{children}</ArchiveAccessProvider>
}
