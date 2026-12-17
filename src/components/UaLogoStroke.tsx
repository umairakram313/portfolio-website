/**
 * Centreline version of the "UA" logo for the entry cover's draw-on
 * animation. The main stroke has pathLength="1", so CSS can animate
 * stroke-dashoffset from 1 to 0; `.ua-bar` is the crossbar.
 * Paths from the design handoff's ua-logo-stroke.svg (December 2026).
 */

type UaLogoStrokeProps = {
  className?: string
}

export default function UaLogoStroke({ className }: UaLogoStrokeProps) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="182 31.79 388 272.65"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="ua-stroke"
        d="M210.00,60.00 V216.44 A60,60 0 0 0 316.63,254.20 L460.25,76.84 A46,46 0 0 1 542,105.79 V254.00"
        strokeWidth="56"
        pathLength={1}
      />
      <line
        className="ua-bar"
        x1="459.50"
        y1="155.00"
        x2="487.50"
        y2="155.00"
        strokeWidth="22"
      />
    </svg>
  )
}
