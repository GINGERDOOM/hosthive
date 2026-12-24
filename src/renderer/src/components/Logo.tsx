import { useId } from 'react'

interface LogoProps {
  size?: number
  className?: string
  glow?: boolean
}

/**
 * The HostHive mark: a hexagonal hive built from server cells, wrapped around a
 * game controller. Amber on the left, violet on the right — the same story as
 * the wordmark.
 */
export function LogoMark({ size = 32, className, glow = true }: LogoProps) {
  const raw = useId()
  const id = raw.replace(/[:]/g, '')
  const edge = `edge-${id}`
  const cell = `cell-${id}`
  const glowId = `glow-${id}`
  const halo = `halo-${id}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="HostHive"
      role="img"
    >
      <defs>
        <linearGradient id={edge} x1="8" y1="18" x2="56" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFC24B" />
          <stop offset="0.48" stopColor="#F6A623" />
          <stop offset="0.78" stopColor="#B98BEF" />
          <stop offset="1" stopColor="#8B78F6" />
        </linearGradient>
        <linearGradient id={cell} x1="20" y1="18" x2="46" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F6A623" stopOpacity="0.9" />
          <stop offset="0.65" stopColor="#F6A623" stopOpacity="0.42" />
          <stop offset="1" stopColor="#9B8AFB" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id={halo} cx="50%" cy="46%" r="55%">
          <stop offset="0" stopColor="#F6A623" stopOpacity="0.22" />
          <stop offset="0.6" stopColor="#F6A623" stopOpacity="0.05" />
          <stop offset="1" stopColor="#F6A623" stopOpacity="0" />
        </radialGradient>
        <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <circle cx="32" cy="32" r="30" fill={`url(#${halo})`} />

      {/* outer hive */}
      <path
        d="M32 3.8 56.2 17.9v28.2L32 60.2 7.8 46.1V17.9L32 3.8Z"
        stroke={`url(#${edge})`}
        strokeWidth="2.1"
        strokeLinejoin="round"
        filter={glow ? `url(#${glowId})` : undefined}
      />
      <path
        d="M32 8.2 52.4 20v23.9L32 55.8 11.6 43.9V20L32 8.2Z"
        stroke="#F6A623"
        strokeOpacity="0.14"
        strokeWidth="0.9"
      />

      {/* honeycomb server cells */}
      <g stroke={`url(#${cell})`} strokeWidth="1.15" strokeLinejoin="round">
        <path d="M32 13.4 37.4 16.5v6.2L32 25.8 26.6 22.7v-6.2L32 13.4Z" />
        <path d="M22.5 18.9 27.9 22v6.2l-5.4 3.1-5.4-3.1V22l5.4-3.1Z" />
        <path d="M41.5 18.9 46.9 22v6.2l-5.4 3.1-5.4-3.1V22l5.4-3.1Z" />
        <path d="M32 24.4 37.4 27.5v6.2L32 36.8l-5.4-3.1v-6.2L32 24.4Z" />
        <path d="M22.5 29.9 27.9 33v6.2l-5.4 3.1-5.4-3.1V33l5.4-3.1Z" />
        <path d="M41.5 29.9 46.9 33v6.2l-5.4 3.1-5.4-3.1V33l5.4-3.1Z" />
      </g>

      {/* rack lights */}
      <g fill="#F6A623" opacity="0.8">
        <rect x="30.2" y="16" width="3.6" height="0.75" rx="0.35" />
        <rect x="30.2" y="18" width="2.1" height="0.75" rx="0.35" />
        <rect x="30.2" y="27" width="3.6" height="0.75" rx="0.35" />
        <rect x="30.2" y="29" width="2.1" height="0.75" rx="0.35" />
      </g>
      <g fill="#9B8AFB" opacity="0.8">
        <rect x="39.7" y="21.5" width="3.2" height="0.7" rx="0.3" />
        <rect x="39.7" y="23.4" width="1.9" height="0.7" rx="0.3" />
        <rect x="39.7" y="32.5" width="3.2" height="0.7" rx="0.3" />
      </g>

      {/* controller */}
      <g filter={glow ? `url(#${glowId})` : undefined}>
        <path
          d="M17.6 39.6c2.4-3.1 6.5-2.8 9.2-2.8h10.4c2.7 0 6.8-.3 9.2 2.8 3.2 4.1 2.2 13.1-2.6 13.1-3 0-3.7-4.7-6.4-4.7h-10.8c-2.7 0-3.4 4.7-6.4 4.7-4.8 0-5.8-9-2.6-13.1Z"
          fill="#0B0D12"
          stroke={`url(#${edge})`}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path
          d="M20.4 40.7c1.8-1.6 4.3-1.5 6.4-1.5h10.4c2.1 0 4.6-.1 6.4 1.5"
          stroke="#FFC24B"
          strokeOpacity="0.32"
          strokeWidth="0.8"
          strokeLinecap="round"
        />
        {/* d-pad */}
        <g fill="#F6A623">
          <rect x="22.9" y="41.1" width="1.5" height="6.4" rx="0.6" />
          <rect x="20.5" y="43.5" width="6.4" height="1.5" rx="0.6" />
        </g>
        {/* buttons */}
        <g fill="#F6A623">
          <circle cx="40.1" cy="42.6" r="1.12" />
          <circle cx="42.7" cy="45.1" r="1.12" />
          <circle cx="37.5" cy="45.1" r="1.12" />
          <circle cx="40.1" cy="47.6" r="1.12" />
        </g>
        <circle cx="40.1" cy="45.1" r="1.9" fill="#F6A623" fillOpacity="0.16" />
      </g>
    </svg>
  )
}

export function Wordmark({ beta = false }: { beta?: boolean }) {
  return (
    <div className="brand-word" aria-label="HostHive">
      <span>Host</span>
      <span className="hive">Hive</span>
      {beta && <span className="brand-beta">BETA</span>}
    </div>
  )
}
