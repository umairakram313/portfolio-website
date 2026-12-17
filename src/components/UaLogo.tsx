/**
 * The "UA" logo mark, filled with currentColor so it follows the theme.
 * Paths from public/brand/ua-logo-*.svg (design handoff, December 2026).
 * Decorative by default; pass a `title` to give it an accessible name.
 */

type UaLogoProps = {
  className?: string
  title?: string
}

export default function UaLogo({ className, title }: UaLogoProps) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="182 31.79 388 272.65"
      fill="currentColor"
      focusable="false"
      {...(title
        ? { role: "img", "aria-label": title }
        : { "aria-hidden": true })}
    >
      <path d="M182,60.00 V216.44 A88.0,88.0 0 0 0 338.39,271.82 L482.01,94.46 A18.0,18.0 0 0 1 514,105.79 V254.00 A28.0,28.0 0 0 0 570,254.00 V105.79 A74.0,74.0 0 0 0 438.49,59.22 L294.87,236.58 A32.0,32.0 0 0 1 238,216.44 V60.00 A28.0,28.0 0 0 0 182,60.00 Z" />
      <rect x="448.50" y="144.00" width="50.00" height="22.00" rx="11.00" />
    </svg>
  )
}
