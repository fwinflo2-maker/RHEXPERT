import { Check, Minus } from 'lucide-react'

export type MatchResult = { score: number; checks: { ok: boolean; label: string }[] } | null

export function Match({ value }: { value: MatchResult }) {
  if (!value) return null
  const level = value.score >= 70 ? 'high' : value.score >= 40 ? 'mid' : 'low'
  return (
    <details className={`match ${level}`}>
      <summary>
        <span className="match-ring" style={{ '--p': value.score } as React.CSSProperties}><b>{value.score}</b></span>
        <span className="match-text"><strong>Compatible à {value.score} %</strong><small>Voir pourquoi</small></span>
      </summary>
      <ul>
        {value.checks.map((c, i) => (
          <li key={i} className={c.ok ? 'yes' : 'no'}>{c.ok ? <Check size={17} /> : <Minus size={17} />} {c.label}</li>
        ))}
      </ul>
    </details>
  )
}
