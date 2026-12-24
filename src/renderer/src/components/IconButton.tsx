import type { ReactNode } from 'react'
import clsx from 'clsx'

export function IconButton({
  icon,
  label,
  onClick,
  className,
  active
}: {
  icon: ReactNode
  label: string
  onClick?: () => void
  className?: string
  active?: boolean
}) {
  return (
    <button
      type="button"
      className={clsx('icon-btn', active && 'active', className)}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  )
}
