import { useEffect, useRef, useState } from "react"
import { NAV_LINKS } from "../content"

type Theme = "light" | "dark"

/** Mobile browser bar colour per theme; matches --background. */
const THEME_COLORS: Record<Theme, string> = {
  dark: "#0b0b0c",
  light: "#f5f4f0",
}

type SiteHeaderProps = {
  soundEnabled: boolean
  onToggleSound: () => void
}

const HEADER_LINKS = [...NAV_LINKS, { label: "Contact", href: "#contact" }]

const SECTION_TARGETS = [
  { id: "about", href: "#about" },
  { id: "projects", href: "#projects" },
  { id: "thoughts", href: "#thoughts" },
  { id: "experience", href: "#experience" },
  { id: "currently", href: null },
  { id: "contact", href: "#contact" },
] as const

function getCurrentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark"
}

export default function SiteHeader({
  soundEnabled,
  onToggleSound,
}: SiteHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(getCurrentTheme)
  const [isScrolled, setIsScrolled] = useState(false)
  const [activeHref, setActiveHref] = useState<string | null>("#about")
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const nextTheme = theme === "dark" ? "light" : "dark"

  useEffect(() => {
    let frame = 0

    function updateHeaderState() {
      frame = 0
      setIsScrolled(window.scrollY > 32)

      const readingLine = window.scrollY + window.innerHeight * 0.3
      let currentHref: string | null = null

      for (const target of SECTION_TARGETS) {
        const section = document.getElementById(target.id)
        if (section && section.offsetTop <= readingLine) {
          currentHref = target.href
        }
      }

      setActiveHref(currentHref)
    }

    function handleScroll() {
      if (!frame) frame = window.requestAnimationFrame(updateHeaderState)
    }

    updateHeaderState()
    window.addEventListener("scroll", handleScroll, { passive: true })
    window.addEventListener("resize", handleScroll)

    return () => {
      window.removeEventListener("scroll", handleScroll)
      window.removeEventListener("resize", handleScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false)
        menuTriggerRef.current?.focus()
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [mobileMenuOpen])

  function toggleTheme() {
    document.documentElement.dataset.theme = nextTheme
    document.documentElement.style.colorScheme = nextTheme
    for (const meta of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    )) {
      meta.content = THEME_COLORS[nextTheme]
    }
    try {
      localStorage.setItem("theme", nextTheme)
    } catch {
      // The theme still applies for this session when storage is unavailable.
    }
    setTheme(nextTheme)
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false)
  }

  const themeToggle = (
    <button
      type="button"
      className="theme-toggle site-header-theme"
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} theme`}
      title={`Switch to ${nextTheme} theme`}
    >
      <span className="theme-toggle-mark" aria-hidden="true" />
      {theme}
    </button>
  )

  const soundToggle = (
    <button
      type="button"
      className={`sound-toggle site-header-sound${
        soundEnabled ? " is-on" : " is-muted"
      }`}
      onClick={onToggleSound}
      aria-label={
        soundEnabled ? "Mute background music" : "Play background music"
      }
      aria-pressed={soundEnabled}
      title={soundEnabled ? "Mute background music" : "Play background music"}
      data-audio-control
    >
      <span className="sound-toggle-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="sound-toggle-label">Sound</span>
    </button>
  )

  return (
    <header
      className={`site-header${isScrolled ? " is-scrolled" : ""}${
        mobileMenuOpen ? " menu-open" : ""
      }`}
    >
      <div className="site-header-shell">
        <nav className="site-header-nav" aria-label="Primary navigation">
          <a
            href="#about"
            className="site-mark"
            aria-label="Umair Akram — home"
          >
            <span
              className="archive-registration-mark site-mark-registration"
              aria-hidden="true"
            />
            <span className="site-mark-name">Umair Akram</span>
          </a>

          <div className="site-header-desktop-nav">
            {HEADER_LINKS.map((link) => {
              const isActive = activeHref === link.href

              return (
                <a
                  key={link.label}
                  href={link.href}
                  className={`nav-link${isActive ? " is-active" : ""}`}
                  aria-current={isActive ? "location" : undefined}
                >
                  {link.label}
                </a>
              )
            })}
            <div className="site-header-utilities">
              {soundToggle}
              {themeToggle}
            </div>
          </div>

          <div className="site-header-mobile-actions">
            {soundToggle}
            {themeToggle}
            <button
              ref={menuTriggerRef}
              type="button"
              className="site-menu-trigger"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={
                mobileMenuOpen
                  ? "Close navigation menu"
                  : "Open navigation menu"
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
            >
              <span aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div id="mobile-navigation" className="site-mobile-navigation">
            {HEADER_LINKS.map((link) => {
              const isActive = activeHref === link.href

              return (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={closeMobileMenu}
                  className={`site-mobile-link${isActive ? " is-active" : ""}`}
                  aria-current={isActive ? "location" : undefined}
                >
                  <span>{link.label}</span>
                  <span aria-hidden="true">{isActive ? "●" : "—"}</span>
                </a>
              )
            })}
          </div>
        )}
      </div>
    </header>
  )
}
