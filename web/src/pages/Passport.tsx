import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Copy, Download, ExternalLink, IdCard, MessageCircle } from 'lucide-react'
import QRCode from 'qrcode'
import { api, type Me } from '../auth'
import { contact } from '../data'

export function PassportPanel({ me }: { me: Me }) {
  const [slug, setSlug] = useState<string | null>()
  const [qr, setQr] = useState('')
  const [message, setMessage] = useState<{ ok: boolean; text: string }>()
  const url = slug ? `${location.origin}/p/${slug}` : ''

  useEffect(() => {
    api<{ slug: string | null }>('/me/passport').then((r) => setSlug(r.slug), () => {})
  }, [])
  useEffect(() => {
    if (url) QRCode.toDataURL(url, { width: 480, margin: 2, color: { dark: '#112241' } }).then(setQr)
  }, [url])

  if (slug === undefined) return null

  async function toggle(on: boolean) {
    if (!window.confirm(on
      ? 'Créer votre Passeport Emploi ? Toute personne ayant le lien verra votre nom, votre poste, votre ville, votre parcours et vos compétences. Votre téléphone, votre e-mail et votre CV restent privés.'
      : 'Désactiver votre Passeport Emploi ? Le lien et le QR code déjà partagés ne fonctionneront plus.')) return
    setMessage(undefined)
    try {
      setSlug((await api<{ slug: string | null }>('/me/passport', { method: on ? 'POST' : 'DELETE' })).slug)
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage({ ok: true, text: 'Lien copié.' })
    } catch {
      setMessage({ ok: false, text: `Copiez ce lien : ${url}` })
    }
  }
  const share = `Découvrez mon Passeport Emploi RH EXPERT${me.profile.jobTitle ? ` (${me.profile.jobTitle})` : ''} : ${url}`

  return (
    <div className="panel passport-panel">
      <h3><IdCard size={20} /> Mon Passeport Emploi</h3>
      {slug ? (
        <>
          {qr && <img className="qr" src={qr} alt="QR code de mon Passeport Emploi" />}
          <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(share)}`}><MessageCircle size={19} /> Partager sur WhatsApp</a>
          <button type="button" className="btn btn-outline" onClick={copy}><Copy size={19} /> Copier le lien</button>
          {qr && <a className="btn btn-outline" href={qr} download="mon-passeport-emploi.png"><Download size={19} /> Télécharger le QR code</a>}
          <Link className="btn btn-outline" to={`/p/${slug}`}><ExternalLink size={19} /> Voir ma page</Link>
          <button type="button" className="link-btn" onClick={() => toggle(false)}>Désactiver mon passeport</button>
        </>
      ) : (
        <>
          <p className="muted">Une page à votre nom, avec un QR code, à envoyer sur WhatsApp ou à montrer à un recruteur.</p>
          <button type="button" className="btn" onClick={() => toggle(true)}>Créer mon passeport</button>
        </>
      )}
      {message && <p className={message.ok ? 'notice' : 'alert'} role="status">{message.text}</p>}
    </div>
  )
}

export default function PassportPage() {
  const { slug } = useParams()
  const [p, setP] = useState<Record<string, string>>()
  const [error, setError] = useState('')
  useEffect(() => {
    api<Record<string, string>>(`/passport/${encodeURIComponent(slug ?? '')}`).then(setP, (e: Error) => setError(e.message))
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [slug])

  if (error) return <div className="section wrap narrow"><p className="alert" role="alert">{error}</p></div>
  if (!p) return <div className="section wrap" aria-busy="true">Chargement…</div>
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ')
  const skills = p.skills.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
  const facts = [['Ville', p.city], ['Secteur', p.sector], ['Études', p.education], ['Expérience', p.experience], ['Disponibilité', p.availability]].filter(([, v]) => v)
  return (
    <section className="section soft">
      <div className="wrap passport">
        <header>
          <span className="passport-kicker">Passeport Emploi · RH EXPERT</span>
          <div className="passport-avatar" aria-hidden="true">{(p.firstName[0] ?? '') + (p.lastName[0] ?? '')}</div>
          <h1>{name}</h1>
          <p>{p.jobTitle}</p>
        </header>
        <div className="passport-body">
          {p.about && <p className="pre">{p.about}</p>}
          <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {skills.length > 0 && <><h2>Compétences</h2><div className="tags">{skills.map((s, i) => <span key={i}>{s}</span>)}</div></>}
          <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(`Bonjour RH EXPERT, ce profil m’intéresse : ${name} (${location.href})`)}`}><MessageCircle size={19} /> Ce profil m’intéresse</a>
          <small>Informations déclarées par le candidat. La mise en relation passe par RH EXPERT.</small>
        </div>
      </div>
    </section>
  )
}
