'use client'

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'

export function CodeInput({ value, onChange, invalid, onBlur, firstRef }: { value: string; onChange: (code: string) => void; invalid?: boolean; onBlur?: () => void; firstRef?: (node: HTMLInputElement | null) => void }) {
  const elements = useRef<(HTMLInputElement | null)[]>([])
  const focus = (index: number) => { elements.current[index]?.focus(); elements.current[index]?.select() }
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')
  function include(raw: string, index: number) {
    const entry = raw.replace(/\D/g, '').slice(0, 6)
    if (raw && !entry) return
    if (entry.length === 6) { onChange(entry); focus(5); return }
    const start = Math.min(index, value.length)
    onChange((value.slice(0, start) + entry + value.slice(start + Math.max(entry.length, 1))).slice(0, 6))
    if (entry) focus(Math.min(start + entry.length, 5))
  }
  function onPaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
    event.preventDefault()
    include(event.clipboardData.getData('text'), index)
  }
  function onKey(event: KeyboardEvent<HTMLInputElement>, index: number) {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      focus(index + (event.key === 'ArrowLeft' ? -1 : 1))
    }
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      onChange(value.slice(0, index - 1))
      focus(index - 1)
    }
  }
  return <div role="group" aria-label="Verification code" className="code-inputs">
    {digits.map((digit, index) => <input key={index} aria-label={'Digit ' + (index + 1)} aria-invalid={invalid} aria-describedby={invalid ? 'code-error' : undefined}
      ref={(node) => { elements.current[index] = node; if (!index) firstRef?.(node) }} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
      value={digit} onFocus={(event) => event.currentTarget.select()} onChange={(event) => include(event.target.value, index)} onBlur={onBlur}
      onPaste={(event) => onPaste(event, index)} onKeyDown={(event) => onKey(event, index)}/>)}
  </div>
}

