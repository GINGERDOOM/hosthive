import { useId, type ReactNode } from 'react'
import type { ArtStyle } from '@shared/types'

/**
 * Procedural cover art. Every scene is generated locally — no copyrighted
 * screenshots, no remote images, and it stays crisp at any size.
 */

export function GameArt({ style, className }: { style: ArtStyle; className?: string }) {
  const raw = useId()
  const id = raw.replace(/[:]/g, '')
  const sky = `sky-${id}`
  const ground = `ground-${id}`
  const glow = `glow-${id}`

  const frame = (children: ReactNode) => (
    <svg
      viewBox="0 0 160 160"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      role="presentation"
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      {children}
      <rect width="160" height="160" fill={`url(#vig-${id})`} opacity="0.36" />
      <defs>
        <radialGradient id={`vig-${id}`} cx="50%" cy="42%" r="72%">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.6" />
        </radialGradient>
      </defs>
    </svg>
  )

  switch (style) {
    case 'blocks':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6FC2F2" />
              <stop offset="0.62" stopColor="#B9E5F7" />
              <stop offset="1" stopColor="#DFF3E3" />
            </linearGradient>
            <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5FAE55" />
              <stop offset="1" stopColor="#2E6B34" />
            </linearGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="124" cy="30" r="15" fill="#FFF4C4" opacity="0.95" />
          <circle cx="124" cy="30" r="26" fill="#FFF4C4" opacity="0.18" />
          <g fill="#fff" opacity="0.82">
            <rect x="16" y="24" width="26" height="9" rx="4" />
            <rect x="22" y="18" width="16" height="9" rx="4" />
            <rect x="96" y="52" width="22" height="8" rx="4" opacity="0.7" />
          </g>
          <path d="M0 96 20 78l18 12 15-18 22 22 18-14 24 18 22-12 21 16v58H0Z" fill="#8BCB7A" opacity="0.55" />
          <path d="M0 106 26 88l20 16 18-14 20 20 22-16 20 18 20-10 14 10v48H0Z" fill={`url(#${ground})`} />
          <g stroke="#234E28" strokeWidth="1" opacity="0.5">
            <path d="M0 120h160M0 136h160M0 152h160M24 106v54M56 96v64M88 110v50M120 104v56M146 112v48" />
          </g>
          <g>
            <rect x="44" y="72" width="5" height="26" fill="#5E3B22" />
            <rect x="33" y="52" width="27" height="24" fill="#3F8B3C" />
            <rect x="38" y="45" width="17" height="10" fill="#4E9E47" />
            <rect x="115" y="80" width="4" height="20" fill="#54351F" />
            <rect x="105" y="62" width="24" height="20" fill="#357A38" />
          </g>
          <g opacity="0.8">
            <circle cx="20" cy="112" r="2" fill="#E9D36A" />
            <circle cx="98" cy="124" r="1.6" fill="#E9D36A" />
            <circle cx="138" cy="132" r="1.8" fill="#E9D36A" />
          </g>
        </>,
      )

    case 'forest':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0B1B22" />
              <stop offset="0.55" stopColor="#173A38" />
              <stop offset="1" stopColor="#1D4B3C" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="30%" r="60%">
              <stop offset="0" stopColor="#CFE8D0" stopOpacity="0.35" />
              <stop offset="1" stopColor="#CFE8D0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="112" cy="34" r="34" fill={`url(#${glow})`} />
          <circle cx="112" cy="34" r="13" fill="#E9F0D8" opacity="0.9" />
          <g fill="#0A1D1B" opacity="0.85">
            <path d="M8 126 28 60l20 66z" />
            <path d="M32 132 50 72l18 60z" />
            <path d="M120 128 138 58l20 70z" />
            <path d="M96 132 112 76l18 56z" />
          </g>
          <g fill="#123129">
            <path d="M0 128 18 82l18 46z" />
            <path d="M58 136 78 70l20 66z" />
            <path d="M84 138 104 88l20 50z" />
            <path d="M136 138 152 88l12 50z" />
          </g>
          <g stroke="#0C221D" strokeWidth="2">
            <path d="M78 102v40M104 108v34M18 104v38M138 108v32" />
          </g>
          <rect y="132" width="160" height="28" fill="#0C2422" />
          <g stroke="#9DC7A4" strokeOpacity="0.22" strokeWidth="1">
            <path d="M0 140h160M0 148h160M22 134v26M70 136v24M118 135v25" />
          </g>
          <g fill="#A9D2AE" opacity="0.5">
            <circle cx="24" cy="122" r="1.1" />
            <circle cx="60" cy="116" r="0.9" />
            <circle cx="146" cy="122" r="1.2" />
          </g>
          <ellipse cx="80" cy="128" rx="86" ry="12" fill="#D7E8D9" opacity="0.05" />
        </>,
      )

    case 'dust':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3A2115" />
              <stop offset="0.5" stopColor="#A05C2C" />
              <stop offset="1" stopColor="#E2A45E" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#FFD9A0" />
              <stop offset="1" stopColor="#FFD9A0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="118" cy="48" r="44" fill={`url(#${glow})`} opacity="0.7" />
          <circle cx="118" cy="48" r="16" fill="#FFE0B0" opacity="0.85" />
          <g fill="#6E3D1F" opacity="0.8">
            <rect x="0" y="92" width="30" height="48" />
            <rect x="24" y="82" width="18" height="58" />
            <rect x="124" y="88" width="36" height="52" />
            <rect x="112" y="98" width="16" height="42" />
          </g>
          <path d="M0 124c16-10 30-10 44 0v36H0Z" fill="#C98745" opacity="0.55" />
          <path d="M160 118c-18-8-30-8-44 0v42h44Z" fill="#B8763A" opacity="0.45" />
          <g fill="#5C321A">
            <path d="M62 106h20v18H62z" />
            <path d="M76 100h8v6h-8z" />
            <path d="M100 112h14v14h-14z" opacity="0.9" />
            <path d="M44 118h12v12H44z" opacity="0.75" />
          </g>
          <g stroke="#F7D19B" strokeOpacity="0.3" strokeWidth="1">
            <path d="M20 92h16M28 100h8M130 96h18M136 104h6" />
          </g>
          <rect y="132" width="160" height="28" fill="#3B2114" opacity="0.65" />
        </>,
      )

    case 'factory':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#160F0A" />
              <stop offset="0.55" stopColor="#3A1F0E" />
              <stop offset="1" stopColor="#8A4713" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#FFB347" stopOpacity="0.8" />
              <stop offset="1" stopColor="#FFB347" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="84" cy="104" r="58" fill={`url(#${glow})`} opacity="0.5" />
          <g fill="#120C08">
            <rect x="0" y="86" width="160" height="74" />
            <rect x="12" y="62" width="10" height="40" />
            <rect x="30" y="72" width="7" height="32" />
            <rect x="122" y="58" width="12" height="46" />
            <rect x="142" y="74" width="8" height="30" />
          </g>
          <g fill="#23160D">
            <rect x="46" y="94" width="42" height="66" />
            <rect x="96" y="88" width="30" height="72" />
          </g>
          <g fill="#F5A623" opacity="0.85">
            <rect x="52" y="104" width="6" height="5" />
            <rect x="64" y="104" width="6" height="5" />
            <rect x="76" y="104" width="6" height="5" />
            <rect x="52" y="116" width="6" height="5" />
            <rect x="76" y="116" width="6" height="5" />
            <rect x="103" y="98" width="5" height="5" />
            <rect x="114" y="98" width="5" height="5" />
            <rect x="103" y="112" width="5" height="5" />
          </g>
          <g fill="#3B2818" opacity="0.85">
            <rect x="18" y="126" width="34" height="8" />
            <rect x="60" y="140" width="50" height="6" />
            <rect x="118" y="128" width="30" height="8" />
          </g>
          <g stroke="#FFB347" strokeOpacity="0.3" strokeWidth="1">
            <path d="M20 126h30M62 140h46M120 128h26" />
          </g>
          <g fill="#D7D0C3" opacity="0.08">
            <circle cx="36" cy="48" r="12" />
            <circle cx="50" cy="40" r="9" />
            <circle cx="132" cy="44" r="14" />
          </g>
          <circle cx="80" cy="132" r="11" stroke="#F5A623" strokeOpacity="0.35" strokeWidth="2" fill="none" />
          <circle cx="80" cy="132" r="3" fill="#F5A623" opacity="0.55" />
        </>,
      )

    case 'space':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0A0A1E" />
              <stop offset="0.55" stopColor="#221B4A" />
              <stop offset="1" stopColor="#3B2A66" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#B8A7FF" stopOpacity="0.8" />
              <stop offset="0.6" stopColor="#7E6BD6" stopOpacity="0.25" />
              <stop offset="1" stopColor="#7E6BD6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <g fill="#fff">
            <circle cx="18" cy="26" r="1" opacity="0.8" />
            <circle cx="42" cy="14" r="0.8" opacity="0.6" />
            <circle cx="70" cy="28" r="1.1" opacity="0.9" />
            <circle cx="118" cy="16" r="0.7" opacity="0.7" />
            <circle cx="144" cy="42" r="1" opacity="0.8" />
            <circle cx="24" cy="64" r="0.7" opacity="0.5" />
            <circle cx="132" cy="76" r="0.8" opacity="0.6" />
            <circle cx="94" cy="20" r="0.6" opacity="0.5" />
            <circle cx="58" cy="48" r="0.8" opacity="0.7" />
          </g>
          <circle cx="106" cy="102" r="56" fill={`url(#${glow})`} />
          <circle cx="106" cy="102" r="26" fill="#7F6BD0" />
          <circle cx="106" cy="102" r="26" fill="none" stroke="#C6B8FF" strokeOpacity="0.4" />
          <ellipse cx="106" cy="102" rx="43" ry="9" fill="none" stroke="#C8B9FF" strokeOpacity="0.55" strokeWidth="3" transform="rotate(-18 106 102)" />
          <ellipse cx="106" cy="102" rx="52" ry="14" fill="none" stroke="#9C89F2" strokeOpacity="0.2" transform="rotate(-18 106 102)" />
          <circle cx="48" cy="118" r="8" fill="#5B4A9E" />
          <circle cx="48" cy="118" r="8" fill="none" stroke="#A99AEB" strokeOpacity="0.35" />
          <path d="M0 146c30-18 54-18 80-4s48 12 80-6v24H0Z" fill="#14112E" opacity="0.8" />
        </>,
      )

    case 'city':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#241718" />
              <stop offset="0.55" stopColor="#5A3030" />
              <stop offset="1" stopColor="#9C5A42" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="60%" r="55%">
              <stop offset="0" stopColor="#E8A06B" stopOpacity="0.35" />
              <stop offset="1" stopColor="#E8A06B" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="80" cy="80" r="58" fill={`url(#${glow})`} />
          <g fill="#2A1A1B">
            <rect x="0" y="72" width="18" height="88" />
            <rect x="18" y="90" width="14" height="70" />
            <rect x="34" y="62" width="20" height="98" />
            <rect x="58" y="84" width="12" height="76" />
            <rect x="74" y="56" width="24" height="104" />
            <rect x="102" y="78" width="16" height="82" />
            <rect x="122" y="66" width="22" height="94" />
            <rect x="146" y="88" width="14" height="72" />
          </g>
          <g fill="#ECB078" opacity="0.45">
            <rect x="38" y="72" width="3" height="4" />
            <rect x="46" y="72" width="3" height="4" />
            <rect x="38" y="84" width="3" height="4" />
            <rect x="46" y="96" width="3" height="4" />
            <rect x="78" y="66" width="4" height="5" />
            <rect x="88" y="66" width="4" height="5" />
            <rect x="78" y="82" width="4" height="5" />
            <rect x="88" y="98" width="4" height="5" />
            <rect x="126" y="78" width="3" height="4" />
            <rect x="134" y="92" width="3" height="4" />
            <rect x="8" y="84" width="3" height="4" />
          </g>
          <path d="M0 140c30-8 54-6 80 0s50 6 80 0v20H0Z" fill="#3A2324" opacity="0.9" />
          <g fill="#D7A07C" opacity="0.16">
            <ellipse cx="40" cy="130" rx="40" ry="7" />
            <ellipse cx="122" cy="126" rx="46" ry="6" />
          </g>
        </>,
      )

    case 'swamp':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0B1512" />
              <stop offset="0.6" stopColor="#1D3830" />
              <stop offset="1" stopColor="#315143" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="40%" r="55%">
              <stop offset="0" stopColor="#C9D8A6" stopOpacity="0.18" />
              <stop offset="1" stopColor="#C9D8A6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="80" cy="52" r="52" fill={`url(#${glow})`} />
          <circle cx="80" cy="48" r="12" fill="#DCE4BB" opacity="0.25" />
          <g stroke="#0B201C" strokeWidth="3" fill="none">
            <path d="M30 128V44m0 16-12-14m12 28-16-12m16 26 14-16" />
            <path d="M124 132V50m0 18 14-14m-14 30 16-12" />
          </g>
          <g fill="#0A1E1A" opacity="0.85">
            <ellipse cx="18" cy="38" rx="22" ry="12" />
            <ellipse cx="134" cy="44" rx="24" ry="13" />
          </g>
          <g stroke="#6D8E6A" strokeOpacity="0.35" strokeWidth="1">
            <path d="M18 58v36M30 62v30M124 64v38M136 58v32" />
          </g>
          <rect y="126" width="160" height="34" fill="#10231E" />
          <g stroke="#9BBB93" strokeOpacity="0.18" strokeWidth="1">
            <path d="M0 136h160M0 146h160M0 154h160M28 128v30M74 128v30M118 128v30" />
          </g>
          <g fill="#D6E8A9" opacity="0.65">
            <circle cx="46" cy="118" r="1.2" />
            <circle cx="104" cy="112" r="1" />
            <circle cx="88" cy="124" r="1.1" />
            <circle cx="138" cy="118" r="0.9" />
          </g>
          <ellipse cx="80" cy="130" rx="76" ry="8" fill="#C4D8B9" opacity="0.05" />
        </>,
      )

    case 'snow':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0E1A2B" />
              <stop offset="0.6" stopColor="#2C4C68" />
              <stop offset="1" stopColor="#7FA2B8" />
            </linearGradient>
            <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#DDEAF2" />
              <stop offset="1" stopColor="#9BB6C8" />
            </linearGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="120" cy="34" r="11" fill="#E8F2F8" opacity="0.7" />
          <path d="M0 104 34 46l30 48 22-34 26 44 18-24 30 36v44H0Z" fill="#8FAEC2" opacity="0.65" />
          <path d="M0 118 30 66l26 40 24-28 30 46 20-26 30 32v30H0Z" fill={`url(#${ground})`} />
          <g fill="#223B4B">
            <path d="M22 118 32 92l10 26z" />
            <path d="M52 122 60 98l9 24z" />
            <path d="M112 120 121 94l10 26z" />
            <path d="M136 124 143 104l8 20z" />
          </g>
          <g fill="#fff" opacity="0.8">
            <circle cx="18" cy="30" r="1.2" />
            <circle cx="46" cy="18" r="1" />
            <circle cx="72" cy="42" r="1.3" />
            <circle cx="98" cy="22" r="0.9" />
            <circle cx="142" cy="54" r="1.1" />
            <circle cx="58" cy="72" r="0.9" />
            <circle cx="24" cy="78" r="1" />
            <circle cx="120" cy="72" r="1.2" />
          </g>
          <rect y="138" width="160" height="22" fill="#E7F1F6" opacity="0.25" />
        </>,
      )

    case 'island':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7FD5F0" />
              <stop offset="0.55" stopColor="#BDEFF4" />
              <stop offset="1" stopColor="#F7E8C6" />
            </linearGradient>
            <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#39B6C4" />
              <stop offset="1" stopColor="#106B85" />
            </linearGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="34" cy="30" r="13" fill="#FFF4C9" opacity="0.9" />
          <g fill="#fff" opacity="0.7">
            <ellipse cx="118" cy="30" rx="18" ry="6" />
            <ellipse cx="104" cy="26" rx="10" ry="5" />
          </g>
          <rect y="92" width="160" height="68" fill={`url(#${ground})`} />
          <path d="M40 96c12-12 26-16 44-16s32 5 42 16c-12 10-28 14-44 14s-30-4-42-14Z" fill="#F2DEAE" />
          <path d="M52 92c10-6 20-8 31-8s22 3 30 8c-10 5-20 6-30 6s-21-1-31-6Z" fill="#8CCB67" />
          <g>
            <path d="M74 86c-2-12 2-24 10-32" stroke="#7A5130" strokeWidth="3" fill="none" />
            <path d="M84 54c6-8 16-10 24-8-8 2-14 6-18 12m-6-4c-8-4-16-2-20 2 8-2 12-1 16 2" fill="#3C9B58" />
            <path d="M84 54c2-9 2-16-2-22" stroke="#3C9B58" strokeWidth="3" fill="none" />
          </g>
          <g fill="#0E6178" opacity="0.45">
            <path d="M0 118c14-5 24-5 38 0s24 5 38 0 24-5 38 0 24 5 46 0v12H0Z" />
            <path d="M0 140c14-5 24-5 38 0s24 5 38 0 24-5 38 0 24 5 46 0v12H0Z" opacity="0.6" />
          </g>
          <g fill="#fff" opacity="0.75">
            <circle cx="126" cy="74" r="1.1" />
            <circle cx="140" cy="66" r="0.8" />
          </g>
        </>,
      )

    case 'arena':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1C0D0C" />
              <stop offset="0.55" stopColor="#4A1B18" />
              <stop offset="1" stopColor="#8E3A24" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#FF8A4A" stopOpacity="0.6" />
              <stop offset="1" stopColor="#FF8A4A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="80" cy="104" r="54" fill={`url(#${glow})`} />
          <g fill="#2B1513">
            <path d="M0 60h160v100H0z" />
            <rect x="6" y="46" width="14" height="14" />
            <rect x="140" y="46" width="14" height="14" />
          </g>
          <g fill="#180C0B">
            <path d="M18 80h22v80H18zM44 80h22v80H44zM94 80h22v80H94zM120 80h22v80h-22z" />
          </g>
          <g fill="#4A201A">
            <path d="M18 74c0-12 22-12 22 0v6H18zM44 74c0-12 22-12 22 0v6H44zM94 74c0-12 22-12 22 0v6H94zM120 74c0-12 22-12 22 0v6h-22z" />
          </g>
          <rect y="132" width="160" height="28" fill="#3A1813" />
          <g stroke="#E8955F" strokeOpacity="0.35" strokeWidth="1">
            <path d="M0 140h160M0 150h160M28 134v26M76 134v26M124 134v26" />
          </g>
          <g fill="#F2A15C" opacity="0.85">
            <circle cx="30" cy="88" r="2.4" />
            <circle cx="130" cy="88" r="2.4" />
          </g>
          <circle cx="30" cy="88" r="8" fill="#FFB36B" opacity="0.1" />
          <circle cx="130" cy="88" r="8" fill="#FFB36B" opacity="0.1" />
          <path d="M18 80h22v14H18zM120 80h22v14h-22z" fill="#7E2C22" opacity="0.5" />
        </>,
      )

    case 'crimson':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#140810" />
              <stop offset="0.55" stopColor="#3F1524" />
              <stop offset="1" stopColor="#7A2534" />
            </linearGradient>
            <radialGradient id={glow} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#FF9A9A" stopOpacity="0.65" />
              <stop offset="1" stopColor="#FF9A9A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="108" cy="48" r="40" fill={`url(#${glow})`} opacity="0.55" />
          <circle cx="108" cy="48" r="19" fill="#E7A0A0" opacity="0.85" />
          <g fill="#1A0B12">
            <path d="M0 122h160v38H0z" />
            <path d="M10 100h18v22H10zM28 88h12v34H28zM48 104h16v18H48zM104 96h16v26h-16zM126 86h12v36h-12zM142 106h14v16h-14z" />
          </g>
          <g fill="#2D1119">
            <path d="M58 72h44v50H58z" />
            <path d="M54 72l8-12h36l8 12z" />
            <path d="M66 54h8v18h-8zM86 54h8v18h-8z" />
          </g>
          <g fill="#FFB3B3" opacity="0.6">
            <rect x="70" y="82" width="4" height="7" />
            <rect x="86" y="82" width="4" height="7" />
            <rect x="70" y="98" width="4" height="7" />
            <rect x="86" y="98" width="4" height="7" />
          </g>
          <g fill="#0E070B">
            <path d="M40 40c6-4 12-4 16 0-6 0-10 2-16 6zM126 34c5-3 10-3 14 0-5 0-8 2-14 5zM58 26c4-2 8-2 11 0-4 0-7 1-11 4z" />
          </g>
          <g fill="#E7A0A0" opacity="0.25">
            <circle cx="30" cy="30" r="1" />
            <circle cx="62" cy="44" r="0.8" />
            <circle cx="140" cy="22" r="1.1" />
          </g>
        </>,
      )

    case 'ocean':
      return frame(
        <>
          <defs>
            <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#182238" />
              <stop offset="0.45" stopColor="#7B4A58" />
              <stop offset="0.75" stopColor="#E39B6E" />
              <stop offset="1" stopColor="#F7D3A0" />
            </linearGradient>
            <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#25415A" />
              <stop offset="1" stopColor="#0E2030" />
            </linearGradient>
          </defs>
          <rect width="160" height="160" fill={`url(#${sky})`} />
          <circle cx="80" cy="110" r="16" fill="#FFE2B0" opacity="0.9" />
          <rect y="112" width="160" height="48" fill={`url(#${ground})`} />
          <g stroke="#F4C28E" strokeOpacity="0.45" strokeWidth="1">
            <path d="M60 118h40M54 126h52M66 134h28M48 142h64" />
          </g>
          <g fill="#0C1722">
            <path d="M132 112V52l7-9 7 9v60z" />
            <path d="M129 52h20l-3-8h-14z" />
            <path d="M136 30h6v10h-6z" />
          </g>
          <circle cx="139" cy="26" r="12" fill="#FFD79A" opacity="0.12" />
          <circle cx="139" cy="26" r="4" fill="#FFD79A" opacity="0.8" />
          <g fill="#0E1B27" opacity="0.8">
            <path d="M0 112c14-8 26-8 40 0v10H0zM108 112c14-8 26-8 40 0v10h-40z" />
          </g>
          <g stroke="#9FC4D8" strokeOpacity="0.2" strokeWidth="1">
            <path d="M0 126h160M0 136h160M0 148h160" />
          </g>
        </>,
      )

    default:
      return frame(<rect width="160" height="160" fill="#11141b" />)
  }
}
