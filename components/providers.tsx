"use client"

import type React from "react"
import { Provider as ReduxProvider } from "react-redux"

import { AuthProvider } from "@/hooks/use-auth"
import { ThemeProvider } from "@/components/theme-provider"
import { ImageErrorFallback } from "@/components/image-error-fallback"
import { store } from "@/lib/store"

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ReduxProvider store={store}>
      <AuthProvider>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <ImageErrorFallback />
          {children}
        </ThemeProvider>
      </AuthProvider>
    </ReduxProvider>
  )
}
