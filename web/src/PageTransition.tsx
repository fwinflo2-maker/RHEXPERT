import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

const SHOWN = 320
const FADE = 180
let veil: HTMLDivElement | undefined
let timers: number[] = []

/** Cercles concentriques le temps de passer d'une page à l'autre, puis la nouvelle page arrive en fondu. */
export function pageIn(selector = '.office-main, .authx-main, main') {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (!veil) {
    veil = document.createElement('div')
    veil.className = 'page-veil'
    veil.setAttribute('aria-hidden', 'true')
    veil.innerHTML = '<div class="rings"><i></i><i></i><i></i><b></b></div>'
  }
  timers.forEach(clearTimeout)
  veil.classList.remove('out')
  document.body.append(veil)
  document.querySelector(selector)?.animate(
    [{ opacity: .35, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
    { duration: SHOWN, easing: 'cubic-bezier(.22, 1, .36, 1)' },
  )
  timers = [
    window.setTimeout(() => veil?.classList.add('out'), SHOWN),
    window.setTimeout(() => veil?.remove(), SHOWN + FADE),
  ]
}

export default function PageTransition() {
  const { pathname, search } = useLocation()
  // Seuls la page et l'onglet comptent : changer une option dans un formulaire ne déclenche rien.
  const key = pathname + '|' + (new URLSearchParams(search).get('onglet') ?? '')
  const last = useRef(key)
  useLayoutEffect(() => {
    if (last.current === key) return
    last.current = key
    pageIn()
  }, [key])
  return null
}
