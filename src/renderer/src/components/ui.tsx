import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import clsx from 'clsx'
import type { ServerStatus } from '@shared/types'
import { statusLabel } from '../lib/format'

/** ---------- Button ---------- */

export function Button({
  children,
  variant = 'default',
  size,
  loading,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'soft' | 'ghost' | 'danger'
  size?: 'sm' | 'xs' | 'lg'
  loading?: boolean
}) {
  return (
    <button
      {...props}
      className={clsx(
        'btn',
        variant === 'primary' && 'btn-primary',
        variant === 'soft' && 'btn-soft',
        variant === 'ghost' && 'btn-ghost',
        variant === 'danger' && 'btn-danger',
        size && `btn-${size}`,
        className
      )}
      disabled={props.disabled || loading}
    >
      {loading && <span className="spinner" />}
      {children}
    </button>
  )
}

/** ---------- Status ---------- */

export function StatusDot({ status }: { status: ServerStatus }) {
  return <i className="status-dot" data-status={status} aria-hidden="true" />
}

export function StatusLabel({ status, dot = true }: { status: ServerStatus; dot?: boolean }) {
  return (
    <span className="status-label" data-status={status}>
      {dot && <StatusDot status={status} />}
      {statusLabel(status)}
    </span>
  )
}

export function Badge({
  children,
  tone,
  className
}: {
  children: ReactNode
  tone?: 'amber' | 'green' | 'purple' | 'red' | 'blue'
  className?: string
}) {
  return <span className={clsx('badge', tone && `badge-${tone}`, className)}>{children}</span>
}

/** ---------- Modal ---------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size,
  className,
  bodyClassName
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'xl'
  className?: string
  bodyClassName?: string
}) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.activeElement as HTMLElement | null
    const timer = setTimeout(() => {
      const target = panelRef.current?.querySelector<HTMLElement>('input, select, textarea, button')
      target?.focus()
    }, 40)
    return () => {
      document.removeEventListener('keydown', onKey)
      clearTimeout(timer)
      previous?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={clsx('modal', size && size !== 'md' && size, className)} ref={panelRef} role="dialog" aria-modal="true">
        {(title || description) && (
          <div className="modal-head">
            <div>
              {title && <h2>{title}</h2>}
              {description && <p>{description}</p>}
            </div>
            <button className="icon-btn sm" onClick={onClose} aria-label="Close">
              <X />
            </button>
          </div>
        )}
        <div className={clsx('modal-body', bodyClassName)}>{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

/** ---------- Toasts ---------- */

export interface ToastData {
  id: string
  tone: 'success' | 'error' | 'info'
  title: string
  message?: string
}

const TOAST_ICONS = {
  success: CheckCircle2,
  error: XCircle,
  info: Info
}

export function ToastStack({ toasts, onDismiss }: { toasts: ToastData[]; onDismiss: (id: string) => void }) {
  if (!toasts.length) return null
  return createPortal(
    <div className="toast-stack">
      {toasts.map((toast) => {
        const Icon = TOAST_ICONS[toast.tone]
        return (
          <div className="toast" data-tone={toast.tone} key={toast.id}>
            <div className="toast-icon">
              <Icon />
            </div>
            <div className="toast-body">
              <div className="toast-title">{toast.title}</div>
              {toast.message && <div className="toast-message">{toast.message}</div>}
            </div>
            <button className="toast-close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">
              <X />
            </button>
          </div>
        )
      })}
    </div>,
    document.body
  )
}

/** ---------- Empty state ---------- */

export function EmptyState({
  icon,
  title,
  description,
  actions
}: {
  icon: ReactNode
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <div className="empty">
      <div className="empty-visual">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {actions && <div className="empty-actions">{actions}</div>}
    </div>
  )
}

/** ---------- Form bits ---------- */

export function Switch({
  checked,
  onChange,
  disabled
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="switch"
      data-on={checked}
      onClick={() => !disabled && onChange(!checked)}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
    />
  )
}

export function Field({
  label,
  hint,
  help,
  error,
  children
}: {
  label?: ReactNode
  hint?: ReactNode
  help?: ReactNode
  error?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="field">
      {label && (
        <label className="field-label">
          <span>{label}</span>
          {hint && <span className="hint">{hint}</span>}
        </label>
      )}
      {children}
      {error && <span className="field-error">{error}</span>}
      {help && !error && <span className="field-help">{help}</span>}
    </div>
  )
}

export function SettingsRow({
  title,
  description,
  children
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-text">
        <div className="settings-row-title">{title}</div>
        {description && <div className="settings-row-desc">{description}</div>}
      </div>
      <div className="settings-row-control">{children}</div>
    </div>
  )
}

/** ---------- Confirm dialog ---------- */

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger,
  busy
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className={clsx('callout', danger && 'danger')}>
        {danger ? <AlertTriangle /> : <Info />}
        <div>{message}</div>
      </div>
    </Modal>
  )
}

/** ---------- Copy button ---------- */

export function CopyButton({ value, label, className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useStateBool()
  return (
    <button
      className={clsx('copy-address', className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied()
        } catch {
          /* clipboard may be unavailable */
        }
      }}
      title="Copy to clipboard"
    >
      <span>{label ?? value}</span>
      {copied ? <Check size={12} /> : <CopyIcon />}
    </button>
  )
}

function CopyIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

function useStateBool(): [boolean, () => void] {
  const [value, setValue] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  return [
    value,
    () => {
      setValue(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setValue(false), 1600)
    }
  ]
}

