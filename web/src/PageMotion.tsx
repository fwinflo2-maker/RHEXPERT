import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { animate } from 'motion'

const ease = [0.22, 1, 0.36, 1] as const
const intro = '.hero-text > *, .page-head .wrap > *'
const reveal = [
  '.section h2', '.section .kicker', '.section .section-lead',
  '.grid > *', '.timeline > li', '.split > *', '.faq > details', '.cta', '.promises > li',
].map((s) => `main ${s}`).join(', ')

/** Apparition des éléments de chaque page : en cascade pour l'en-tête, au défilement pour le reste. */
export default function PageMotion() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    // Rien pendant un test de recrutement, dans le back-office ou sur un document à imprimer.
    if (/^\/(test|admin|espace)/.test(pathname) || document.body.classList.contains('app-mode') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const touched: HTMLElement[] = []
    const stops: (() => void)[] = []
    const show = (el: HTMLElement, delay: number) => {
      const run = animate(el, { opacity: [0, 1], y: [22, 0] }, { duration: 0.6, delay, ease })
      // Aucun style ne reste après coup : un transform résiduel gênerait les éléments en position fixe.
      void run.then(() => { el.style.opacity = ''; el.style.transform = '' })
      stops.push(() => run.stop())
    }
    document.querySelectorAll<HTMLElement>(intro).forEach((el, i) => {
      el.style.opacity = '0'
      touched.push(el)
      show(el, i * 0.09)
    })
    const all = [...document.querySelectorAll<HTMLElement>(reveal)].filter((el) => !el.closest('form'))
    const targets = all.filter((el) => !all.some((other) => other !== el && other.contains(el)))
    const waiting = new Set(targets)
    for (const el of targets) {
      el.style.opacity = '0'
      touched.push(el)
    }
    // Position réelle plutôt qu’IntersectionObserver : un défilement rapide ne doit laisser aucun bloc invisible.
    const check = () => {
      for (const el of waiting) {
        if (el.getBoundingClientRect().top > innerHeight * 0.94) continue
        waiting.delete(el)
        const position = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0
        show(el, (position % 4) * 0.08)
      }
    }
    check()
    addEventListener('scroll', check, { passive: true })
    addEventListener('resize', check)
    stops.push(() => { removeEventListener('scroll', check); removeEventListener('resize', check) })
    return () => {
      stops.forEach((stop) => stop())
      touched.forEach((el) => { el.style.opacity = ''; el.style.transform = '' })
    }
  }, [pathname])
  return null
}
