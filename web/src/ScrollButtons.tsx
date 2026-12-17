import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

// Remplace les barres de défilement : une pastille haut/bas pour la page, une autre pour le menu latéral.
function measure(el: Element | null) {
  if (!el || el.scrollHeight - el.clientHeight < 40) return { up: false, down: false }
  return { up: el.scrollTop > 20, down: el.scrollTop + el.clientHeight < el.scrollHeight - 20 }
}

function Pill({ side }: { side?: boolean }) {
  const [{ up, down }, setState] = useState({ up: false, down: false })
  const target = () => (side ? document.querySelector('.office-side') : document.scrollingElement)
  useEffect(() => {
    const update = () => {
      const next = measure(side && !window.matchMedia('(min-width: 1024px)').matches ? null : target())
      setState((s) => (s.up === next.up && s.down === next.down ? s : next))
    }
    update()
    document.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    const timer = window.setInterval(update, 500)
    return () => {
      document.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      window.clearInterval(timer)
    }
  }, [side])
  if (!up && !down) return null
  const go = (way: number) => {
    const el = target()
    el?.scrollBy({ top: way * el.clientHeight * 0.75, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const where = side ? ' le menu' : ''
  return (
    <div className={side ? 'scroll-pill scroll-pill-side' : 'scroll-pill'}>
      <button type="button" disabled={!up} onClick={() => go(-1)} aria-label={`Faire défiler${where} vers le haut`}><ChevronUp size={18} /></button>
      <button type="button" disabled={!down} onClick={() => go(1)} aria-label={`Faire défiler${where} vers le bas`}><ChevronDown size={18} /></button>
    </div>
  )
}

export default function ScrollButtons() {
  return <><Pill /><Pill side /></>
}
