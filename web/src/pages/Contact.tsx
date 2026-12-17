import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { PageHead } from '../components'
import { contact, services } from '../data'

const next = [
  ['Nous lisons votre message', 'Un consultant prend connaissance de votre demande.'],
  ['Nous vous rappelons', 'Pour préciser votre besoin, par téléphone ou WhatsApp.'],
  ['Nous vous proposons une solution', 'Une démarche et un devis adaptés à votre situation.'],
]

// Google ne connaît pas le n° 35 : l'adresse complète place le repère à l'ouest de l'aéroport.
// On vise l'avenue, reconnue par Google (-4.24999, 15.27878). À remplacer par les coordonnées exactes du bureau.
const map = 'https://www.google.com/maps?q=-4.2499932,15.2787824&z=16&output=embed'

export default function Contact() {
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = `Bonjour RH EXPERT,\n\nNom : ${f.get('name')}\nBesoin : ${f.get('need')}\n\n${f.get('message')}`
    const channel = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value
    if (channel === 'email') {
      window.location.href = `mailto:${contact.email}?subject=${encodeURIComponent(String(f.get('need')))}&body=${encodeURIComponent(text)}`
    } else {
      window.open(`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    }
  }

  return (
    <>
      <PageHead title="Contact" lead="Parlez-nous de votre besoin, ou passez nous voir à Brazzaville." />
      <section className="section">
        <div className="wrap split split-top">
          <form className="form" onSubmit={send}>
            <label>Nom ou entreprise<input name="name" required autoComplete="name" /></label>
            <label>Votre besoin
              <select name="need">
                {services.map((s) => <option key={s.id}>{s.title}</option>)}
                <option>Dossier de préférence nationale</option>
                <option>Autre demande</option>
              </select>
            </label>
            <label>Message<textarea name="message" rows={6} required /></label>
            <div className="actions">
              <button className="btn" value="whatsapp"><MessageCircle size={20} /> Envoyer par WhatsApp</button>
              <button className="btn btn-outline" value="email"><Mail size={20} /> Envoyer par e-mail</button>
            </div>
          </form>
          <aside className="contact-card">
            <h2>Nos coordonnées</h2>
            <p><MapPin /> <span>{contact.address}<br />{contact.office}<br />{contact.city}</span></p>
            <a href={contact.tel}><Phone /> {contact.phone}</a>
            <a href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>
            <a href={`mailto:${contact.email}`}><Mail /> {contact.email}</a>
          </aside>
        </div>
      </section>
      <section className="section soft">
        <div className="wrap">
          <h2>Après votre message</h2>
          <ol className="timeline">
            {next.map(([t, d]) => <li key={t}><h3>{t}</h3><p>{d}</p></li>)}
          </ol>
        </div>
      </section>
      <section className="section">
        <div className="wrap split split-top">
          <div>
            <h2>Venir nous voir</h2>
            <p>{contact.address}, {contact.office.toLowerCase()}, à Brazzaville.</p>
            <p>Vous cherchez un emploi ? Inutile de vous déplacer : créez votre compte en ligne et déposez votre CV.</p>
            <div className="actions">
              <Link className="btn" to="/inscription">Déposer mon CV</Link>
              <Link className="btn btn-outline" to="/entreprise">Déposer un besoin</Link>
            </div>
          </div>
          <iframe className="map" title="Plan d’accès à RH EXPERT" src={map} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        </div>
      </section>
    </>
  )
}
