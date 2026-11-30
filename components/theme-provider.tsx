"use client"

import * as React from "react"

type Theme = "light" | "dark" | "system"
type ResolvedTheme = "light" | "dark"

type ThemeContextValue = {
  theme: Theme
  resolvedTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "dark",
  resolvedTheme: "dark",
  setTheme: () => undefined,
})

function resolveTheme(theme: Theme, enableSystem: boolean): ResolvedTheme {
  if (theme === "system" && enableSystem && typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  }
  return theme === "light" ? "light" : "dark"
}

function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(theme)
  root.style.colorScheme = theme
}

export function ThemeProvider({
  children,
  defaultTheme = "dark",
  enableSystem = true,
}: {
  children: React.ReactNode
  defaultTheme?: Theme
  enableSystem?: boolean
}) {
  const [theme, setThemeState] = React.useState<Theme>(defaultTheme)
  const [resolvedTheme, setResolvedTheme] = React.useState<ResolvedTheme>(defaultTheme === "light" ? "light" : "dark")

  React.useEffect(() => {
    let initialTheme = defaultTheme
    try {
      const savedTheme = window.localStorage.getItem("theme")
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "system") initialTheme = savedTheme
    } catch {
      // Keep the configured default when storage is unavailable.
    }
    const resolved = resolveTheme(initialTheme, enableSystem)
    setThemeState(initialTheme)
    setResolvedTheme(resolved)
    applyTheme(resolved)
  }, [defaultTheme, enableSystem])

  React.useEffect(() => {
    if (theme !== "system" || !enableSystem) return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const update = () => {
      const resolved = media.matches ? "dark" : "light"
      setResolvedTheme(resolved)
      applyTheme(resolved)
    }
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [theme, enableSystem])

  const setTheme = React.useCallback((nextTheme: Theme) => {
    const resolved = resolveTheme(nextTheme, enableSystem)
    setThemeState(nextTheme)
    setResolvedTheme(resolved)
    try {
      window.localStorage.setItem("theme", nextTheme)
    } catch {
      // The selected theme still applies for this page view.
    }
    applyTheme(resolved)
  }, [enableSystem])

  const value = React.useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return React.useContext(ThemeContext)
}
