import { useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api, json } from '../auth'

type Question = { text: string; options: string[]; answer: number }
export type TestItem = { id: number; title: string; duration: number; questions: Question[] }
export type TestData = {
  tests: TestItem[]
  links: { offerId: number; testId: number }[]
  personal: { applicationId: number; testId: number }[]
  results: { applicationId: number; done: boolean; correct: number; total: number; leftCount: number }[]
}

export function Result({ data, applicationId }: { data: TestData; applicationId: number }) {
  const r = data.results.find((x) => x.applicationId === applicationId)
  if (!r) return null
  if (!r.done) return <p className="exam-result">Test en cours de passage</p>
  return (
    <p className="exam-result">
      Test : <strong>{r.correct} / {r.total}</strong> ({Math.round((r.correct / r.total) * 100)} %)
      {r.leftCount > 0 && <span> · a quitté la page {r.leftCount} fois</span>}
    </p>
  )
}

export type Draft = { title: string; duration: number; questions: Question[]; attachTo: string }

const blank = (): Question => ({ text: '', options: ['', ''], answer: -1 })

export function TestsTab({ data, reload, draft }: { data: TestData; reload: () => Promise<void>; draft: Draft | null }) {
  const [editing, setEditing] = useState<{ id?: number; title: string; duration: number; questions: Question[]; attachTo?: string } | null>(draft)
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editing) return
    setError('')
    try {
      const saved = await api<{ id?: number }>(`/admin/tests${editing.id ? `/${editing.id}` : ''}`, json(editing.id ? 'PUT' : 'POST', editing))
      if (editing.attachTo && saved.id) await api(editing.attachTo, json('PUT', { testId: saved.id }))
      await reload()
      setEditing(null)
    } catch (err) {
      setError((err as Error).message)
    }
  }
  async function remove(t: TestItem) {
    if (!window.confirm(`Supprimer définitivement le test « ${t.title} » ? Les résultats déjà obtenus restent sur les candidatures.`)) return
    setError('')
    try {
      await api(`/admin/tests/${t.id}`, { method: 'DELETE' })
      await reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  const patch = (i: number, q: Partial<Question>) => editing && setEditing({ ...editing, questions: editing.questions.map((x, j) => (j === i ? { ...x, ...q } : x)) })

  if (editing) return (
    <form className="form panel editor" onSubmit={save}>
      <h2>{editing.id ? 'Modifier le test' : 'Nouveau test'}</h2>
      {editing.attachTo && <p className="notice">Proposé par l’IA. Relisez chaque question et vérifiez la bonne réponse : le test ne sera attaché qu’une fois enregistré.</p>}
      <label>Titre du test<input value={editing.title} maxLength={190} required onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
      <label>Durée en minutes<input type="number" min={1} max={180} required value={editing.duration || ''} onChange={(e) => setEditing({ ...editing, duration: Number(e.target.value) })} /></label>
      {editing.questions.map((q, i) => (
        <fieldset key={i} className="question-edit">
          <legend>Question {i + 1}</legend>
          <label>Énoncé<textarea rows={2} value={q.text} maxLength={1500} onChange={(e) => patch(i, { text: e.target.value })} /></label>
          <small>Cochez la bonne réponse.</small>
          {q.options.map((o, j) => (
            <div key={j} className="option-edit">
              <input type="radio" name={`answer${i}`} aria-label={`La réponse ${j + 1} est la bonne`} checked={q.answer === j} onChange={() => patch(i, { answer: j })} />
              <input aria-label={`Réponse ${j + 1}`} placeholder={`Réponse ${j + 1}`} value={o} maxLength={500} onChange={(e) => patch(i, { options: q.options.map((x, k) => (k === j ? e.target.value : x)) })} />
              {q.options.length > 2 && <button type="button" aria-label={`Retirer la réponse ${j + 1}`} onClick={() => patch(i, { options: q.options.filter((_, k) => k !== j), answer: q.answer === j ? -1 : q.answer > j ? q.answer - 1 : q.answer })}><Trash2 size={17} /></button>}
            </div>
          ))}
          <div className="actions">
            {q.options.length < 8 && <button type="button" className="btn btn-outline" onClick={() => patch(i, { options: [...q.options, ''] })}><Plus size={17} /> Ajouter une réponse</button>}
            {editing.questions.length > 1 && <button type="button" className="btn btn-outline" onClick={() => setEditing({ ...editing, questions: editing.questions.filter((_, j) => j !== i) })}><Trash2 size={17} /> Retirer la question</button>}
          </div>
        </fieldset>
      ))}
      <div><button type="button" className="btn btn-outline" onClick={() => setEditing({ ...editing, questions: [...editing.questions, blank()] })}><Plus size={17} /> Ajouter une question</button></div>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn">Enregistrer le test</button>
        <button type="button" className="btn btn-outline" onClick={() => { setEditing(null); setError('') }}>Annuler</button>
      </div>
    </form>
  )

  return (
    <>
      <div className="toolbar"><button className="btn" onClick={() => setEditing({ title: '', duration: 20, questions: [blank()] })}><Plus size={19} /> Créer un test</button></div>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="list">
        {data.tests.length ? data.tests.map((t) => (
          <article key={t.id} className="item">
            <div className="item-head"><h3>{t.title}</h3><span className="badge">{t.duration} min</span></div>
            <p>{t.questions.length} {t.questions.length > 1 ? 'questions' : 'question'}</p>
            <div className="actions">
              <button className="btn btn-outline" onClick={() => setEditing(t)}><Pencil size={17} /> Modifier</button>
              <button className="btn btn-outline" onClick={() => remove(t)}><Trash2 size={17} /> Supprimer</button>
            </div>
          </article>
        )) : <p className="empty">Aucun test pour l’instant. Créez-en un, puis attachez-le à une offre depuis l’onglet Offres.</p>}
      </div>
    </>
  )
}
