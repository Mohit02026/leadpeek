import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { GoogleSuggestion } from '../lib/seoTypes'

// City box that searches Google's place list (ARIA combobox). Typing only searches: the value that counts is the pick,
// which reaches the parent through onPick. A failed request just means no list.

const MIN_CHARS = 2
const DEBOUNCE_MS = 200
const LIMIT = 10
export const NO_MATCH = "No place by that name in Google's list"

interface Props {
  value: string
  onType: (text: string) => void
  onPick: (s: GoogleSuggestion) => void
  ariaLabel: string
  placeholder: string
  inputClass: string
}

const LIST_MAX = 352
const LIST_MIN = 240

// The list is as wide as its longest line but never leaves the screen: it opens to the right of the box, or to the left when the box
// sits near the right edge (the form can be squeezed narrow beside the sidebar).
function listBox(el: HTMLElement): { side: 'left' | 'right'; max: number } {
  const r = el.getBoundingClientRect()
  const right = window.innerWidth - r.left - 8
  const left = r.right - 8
  return right >= LIST_MIN || right >= left ? { side: 'left', max: Math.max(r.width, Math.min(LIST_MAX, right)) } : { side: 'right', max: Math.max(r.width, Math.min(LIST_MAX, left)) }
}

export default function CityCombobox({ value, onType, onPick, ariaLabel, placeholder, inputClass }: Props) {
  const listId = useId()
  const noteId = `${listId}-note`
  const [items, setItems] = useState<GoogleSuggestion[]>([])
  const [open, setOpen] = useState(false)
  const [noMatch, setNoMatch] = useState(false)
  const [active, setActive] = useState(-1)
  // Suggestions follow what the person types, not a value set by the form (a lead prefill, a pick, a removed location).
  const typing = useRef(false)
  const wrap = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ side: 'left' | 'right'; max: number }>({ side: 'left', max: LIST_MAX })

  useLayoutEffect(() => { if (open && wrap.current) setBox(listBox(wrap.current)) }, [open, items])

  useEffect(() => {
    if (!typing.current) return
    const text = value.trim()
    if (text.length < MIN_CHARS) { setItems([]); setOpen(false); setNoMatch(false); return }
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => {
      api.get<{ suggestions: GoogleSuggestion[] }>(`/seo/cities?q=${encodeURIComponent(text)}&limit=${LIMIT}`, ctrl.signal)
        .then(r => {
          if (!typing.current) return
          setItems(r.suggestions); setActive(-1); setOpen(r.suggestions.length > 0); setNoMatch(r.suggestions.length === 0)
        })
        .catch(() => { if (!ctrl.signal.aborted) { setItems([]); setOpen(false); setNoMatch(false) } })
    }, DEBOUNCE_MS)
    return () => { window.clearTimeout(timer); ctrl.abort() }
  }, [value])

  function close(): void { setOpen(false); setActive(-1) }

  function pick(s: GoogleSuggestion): void {
    typing.current = false
    setItems([])
    setNoMatch(false)
    close()
    onPick(s)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return
      e.preventDefault()
      if (!open) { setOpen(true); return }
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive(a => (a < 0 ? (step > 0 ? 0 : items.length - 1) : (a + step + items.length) % items.length))
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault()
      pick(items[active])
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
    } else if (e.key === 'Enter') {
      // The form submits as it always did; a late answer must not reopen the list behind the estimate.
      typing.current = false
      close()
    }
  }

  return (
    <div ref={wrap} className="relative">
      <input
        role="combobox" aria-label={ariaLabel} aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-describedby={noMatch ? noteId : undefined}
        autoComplete="off" value={value} placeholder={placeholder} className={inputClass}
        onChange={e => { typing.current = true; onType(e.target.value) }}
        onKeyDown={onKeyDown}
        onBlur={() => { typing.current = false; close() }}
      />
      <span role="status" className="sr-only">{open ? `${items.length} suggestions, use the arrow keys` : ''}</span>
      {noMatch && !open && <span id={noteId} className="mt-1 block text-xs text-red-600">{NO_MATCH}</span>}
      {open && (
        <ul id={listId} role="listbox" aria-label={`${ariaLabel} suggestions`}
          onMouseDown={e => e.preventDefault()}
          style={{ maxWidth: box.max, minWidth: Math.min(LIST_MIN, box.max) }}
          className={`absolute ${box.side === 'left' ? 'left-0' : 'right-0'} top-full z-20 mt-1 max-h-72 w-max overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg`}>
          {items.map((s, i) => (
            <li key={`${s.googleCode}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onClick={() => pick(s)} onMouseEnter={() => setActive(i)}
              className={`flex min-h-[44px] cursor-pointer items-center px-3 text-sm text-slate-800 ${i === active ? 'bg-sky-50 ring-2 ring-inset ring-sky-500/40' : 'hover:bg-slate-50'}`}>
              <span className="min-w-0 truncate font-medium">{s.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
