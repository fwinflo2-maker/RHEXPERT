import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bot, Check, Clock, Lightbulb, Send, Sparkles, Trash2, X } from 'lucide-react'
import { api, json } from '../auth'

type Item = { id: number; source: string; title: string; problem: string; steps: string[]; status: string; createdAt: number }
type Msg = { ok: boolean; text: string }
const examples = ['Comment répondre plus vite aux entreprises ?', 'Comment trouver plus de candidats à Pointe-Noire ?', 'Comment réduire le temps entre un besoin et une embauche ?']

export default function Improvements() {
  const [data, setData] = useState<{ available: boolean; items: Item[] }>()
  const [request, setRequest] = useState('')
  const [msg, setMsg] = useState<Msg>()
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api<{ available: boolean; items: Item[] }>('/admin/owner/improvements').then(setData, (e: Error) => setMsg({ ok: false, text: e.message })), [])
  useEffect(() => { load() }, [load])

  async function run(work: () => Promise<string>) {
    setBusy(true)
    setMsg(undefined)
    try {
      const text = await work()
      await load()
      setMsg({ ok: true, text })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  function ask(e: FormEvent) {
    e.preventDefault()
    run(async () => {
      const r = await api<{ answered: boolean }>('/admin/owner/improvements', json('POST', { request }))
      setRequest('')
      return r.answered ? 'Talia vous a fait une proposition, juste en dessous.' : 'Demande enregistrée. Talia y répondra dès qu’elle sera disponible.'
    })
  }
  const decide = (item: Item, status: 'acceptee' | 'refusee') => run(async () => {
    const r = await api<{ tasks: number }>(`/admin/owner/improvements/${item.id}`, json('PUT', { status }))
    if (status === 'refusee') return 'Proposition refusée.'
    return r.tasks ? `Proposition acceptée : ${r.tasks} ${r.tasks > 1 ? 'tâches ajoutées' : 'tâche ajoutée'} à l’Agenda, à faire sous 7 jours.` : 'Proposition acceptée.'
  })

  if (!data) return msg ? <p className="alert" role="alert">{msg.text}</p> : <p aria-busy="true">Chargement…</p>
  const open = data.items.filter((x) => x.status === 'proposee')
  const waiting = data.items.filter((x) => x.status === 'demande')
  const past = data.items.filter((x) => x.status === 'acceptee' || x.status === 'refusee')
  return (
    <div className="improve">
      <form className="improve-ask" onSubmit={ask}>
        <h3><span><Bot size={20} /></span> Demander à Talia</h3>
        <label htmlFor="improve-request">Quel processus voulez-vous améliorer ?</label>
        <textarea id="improve-request" value={request} onChange={(e) => setRequest(e.target.value)} rows={3} maxLength={2000} required minLength={5} />
        <div className="improve-examples">{examples.map((x) => <button key={x} type="button" onClick={() => setRequest(x)}>{x}</button>)}</div>
        <div><button className="btn" disabled={busy}><Send size={17} /> Envoyer à Talia</button></div>
        {!data.available && <p className="improve-hint">Talia n’est pas encore branchée : vos demandes sont gardées en attente. Les constats automatiques ci-dessous fonctionnent déjà.</p>}
      </form>
      {msg && <p className={msg.ok ? 'notice' : 'alert'} role="status">{msg.text}</p>}

      {waiting.length > 0 && (
        <section>
          <h2>Vos demandes en attente</h2>
          <ul className="improve-list">
            {waiting.map((x) => (
              <li key={x.id}>
                <span className="improve-tag"><Clock size={14} /> En attente</span>
                <p className="improve-text">{x.problem}</p>
                <div className="improve-actions">
                  {data.available && <button className="btn" disabled={busy} onClick={() => run(async () => { await api(`/admin/owner/improvements/${x.id}/answer`, { method: 'POST' }); return 'Talia a répondu.' })}><Sparkles size={17} /> Faire répondre Talia</button>}
                  <button className="btn btn-outline" disabled={busy} onClick={() => window.confirm('Retirer cette demande ?') && run(async () => { await api(`/admin/owner/improvements/${x.id}`, { method: 'DELETE' }); return 'Demande retirée.' })}><Trash2 size={16} /> Retirer</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Propositions de Talia</h2>
        {open.length ? (
          <ul className="improve-list">
            {open.map((x) => (
              <li key={x.id}>
                <span className="improve-tag">{x.source === 'observation' ? <><Lightbulb size={14} /> Repéré dans vos données</> : <><Sparkles size={14} /> Idée de Talia</>}</span>
                <h4>{x.title}</h4>
                <p className="improve-text">{x.problem}</p>
                {x.steps.length > 0 && <ol>{x.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}
                <div className="improve-actions">
                  <button className="btn" disabled={busy} onClick={() => decide(x, 'acceptee')}><Check size={17} /> Accepter</button>
                  <button className="btn btn-outline" disabled={busy} onClick={() => decide(x, 'refusee')}><X size={17} /> Refuser</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Aucune proposition pour le moment. Talia regarde vos offres, candidatures, entretiens, tâches et factures à chaque ouverture de cette page.</p>}
      </section>

      {past.length > 0 && (
        <details className="improve-past">
          <summary>Propositions déjà traitées ({past.length})</summary>
          <ul>{past.map((x) => <li key={x.id}><span>{x.title}</span><b className={x.status}>{x.status === 'acceptee' ? 'Acceptée' : 'Refusée'}</b></li>)}</ul>
        </details>
      )}
    </div>
  )
}
