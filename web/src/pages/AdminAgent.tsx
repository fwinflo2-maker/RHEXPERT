import { useEffect, useState } from 'react'
import { Bot, MessageCircle } from 'lucide-react'
import { api } from '../auth'
import { openAssistant } from '../Assistant'

type Data = { available: boolean; actions: { id: number; label: string; email: string; createdAt: number }[] }

export function AgentTab() {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  useEffect(() => {
    api<Data>('/admin/assistant').then(setData, (e: Error) => setError(e.message))
  }, [])
  if (error) return <p className="alert" role="alert">{error}</p>
  if (!data) return <p aria-busy="true">Chargement…</p>
  return (
    <>
      <div className="panel agent-card">
        <div>
          <h2><Bot size={24} /> Talia <span className="badge">{data.available ? 'En service' : 'Bientôt'}</span></h2>
          <p className="muted">Votre consultante IA. Dans le back-office, elle valide les besoins, publie les offres, crée et attribue les tests, fait avancer les candidatures et rédige les dossiers de préférence nationale. Elle ne peut rien supprimer.</p>
          {!data.available && <p className="muted">Il s’activera dès que le serveur IA sera branché.</p>}
        </div>
        <button className="btn" onClick={openAssistant}><MessageCircle size={19} /> Parler à Talia</button>
      </div>
      <h2 className="agent-title">Journal de ses actions</h2>
      {data.actions.length ? (
        <div className="list">
          {data.actions.map((a) => (
            <article key={a.id} className="item">
              <div className="item-head">
                <h3>{a.label}</h3>
                <span className="badge">{new Date(a.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </div>
              <p className="muted">À la demande de {a.email}</p>
            </article>
          ))}
        </div>
      ) : <p className="empty">Aucune action pour l’instant. Tout ce que Talia fera apparaîtra ici, avec la date et la personne qui le lui a demandé.</p>}
    </>
  )
}
