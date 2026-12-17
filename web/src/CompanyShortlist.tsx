import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck, X } from 'lucide-react'
import { api, json } from './auth'

// Présélection choisie par RH EXPERT, vue par l'entreprise : candidats anonymes, réponse en un clic.
type Pick = { code: string; jobTitle: string; city: string; education: string; experience: string; availability: string; skills: string; test: { correct: number; total: number } | null; answer: string; comment: string }

export function CompanyShortlist({ needId }: { needId: string }) {
  const [picks, setPicks] = useState<Pick[]>()
  const [error, setError] = useState('')
  const [comments, setComments] = useState<Record<string, string>>({})
  const load = useCallback(() => api<Pick[]>(`/me/company/needs/${needId}/shortlist`).then(setPicks, () => setPicks([])), [needId])
  useEffect(() => { void load() }, [load])

  async function answer(p: Pick, value: 'rencontrer' | 'non') {
    setError('')
    try {
      await api(`/me/company/needs/${needId}/shortlist/${p.code}`, json('POST', { answer: value, comment: comments[p.code] ?? p.comment }))
      await load()
    } catch (e) { setError((e as Error).message) }
  }

  if (!picks?.length) return null
  return (
    <section className="shortlist">
      <h2>Présélection RH EXPERT</h2>
      <p className="muted">Les candidats que notre consultant vous recommande, après évaluation. Dites-nous lesquels vous voulez rencontrer : nous organisons l’entretien.</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="list">
        {picks.map((p) => (
          <article key={p.code} className="item shortlist-item">
            <div className="item-head">
              <h3>{p.code}{p.jobTitle && ` · ${p.jobTitle}`}</h3>
              {p.answer && <span className={`badge ${p.answer === 'rencontrer' ? 'retenue' : 'refusee'}`}>{p.answer === 'rencontrer' ? 'Entretien demandé' : 'Pas retenu'}</span>}
            </div>
            <div className="tags">
              {[p.city, p.education, p.experience, p.availability, p.test && `Test : ${p.test.correct} / ${p.test.total}`].filter(Boolean).map((t, i) => <span key={i}>{t}</span>)}
            </div>
            {p.skills && <p>{p.skills}</p>}
            <label className="status-select">Votre commentaire (facultatif)
              <input value={comments[p.code] ?? p.comment} maxLength={1000} onChange={(e) => setComments((c) => ({ ...c, [p.code]: e.target.value }))} placeholder="Disponibilités, questions…" />
            </label>
            <div className="actions">
              <button className={p.answer === 'rencontrer' ? 'btn' : 'btn btn-outline'} onClick={() => void answer(p, 'rencontrer')}><CalendarCheck size={18} /> Je veux le rencontrer</button>
              <button className="btn btn-outline" onClick={() => void answer(p, 'non')}><X size={18} /> Pas retenu</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
