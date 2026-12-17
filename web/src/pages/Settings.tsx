import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import QRCode from 'qrcode'
import { Camera, KeyRound, LogOut, Mail, MonitorSmartphone, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { api, json, useAuth, type Me } from '../auth'
import { PasswordInput } from '../PasswordInput'

type Msg = { ok: boolean; text: string }
const Note = ({ msg }: { msg?: Msg }) => (msg ? <p className={msg.ok ? 'notice' : 'alert'} role="status">{msg.text}</p> : null)

export function Avatar({ me, size = 40 }: { me: Me; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      {me.avatar ? <img src={`/api/me/avatar?v=${me.avatar}`} alt="" /> : <UserRound size={Math.round(size * .5)} />}
    </span>
  )
}

function Card({ icon: Icon, title, children }: { icon: typeof Mail; title: string; children: ReactNode }) {
  return (
    <section className="settings-card">
      <h3><span><Icon size={19} /></span> {title}</h3>
      {children}
    </section>
  )
}

/** Recadre la photo au carré et la réduit avant envoi : quelques dizaines de Ko au lieu de plusieurs Mo. */
async function square(file: File) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Cette image n’a pas pu être lue. Choisissez une photo JPG ou PNG.') })
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 400 })
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 400, 400)
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 400, 400)
  return new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Cette image n’a pas pu être préparée.'))), 'image/jpeg', .85))
}

function Photo({ me }: { me: Me }) {
  const { refresh } = useAuth()
  const [msg, setMsg] = useState<Msg>()
  const what = me.company && !me.admin ? 'logo' : 'photo'
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setMsg({ ok: true, text: 'Envoi en cours…' })
    try {
      await api('/me/avatar', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: await square(file) })
      await refresh()
      setMsg({ ok: true, text: 'Image enregistrée.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  async function remove() {
    if (!window.confirm('Retirer cette image ?')) return
    try {
      await api('/me/avatar', { method: 'DELETE' })
      await refresh()
      setMsg(undefined)
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  return (
    <Card icon={Camera} title={what === 'logo' ? 'Logo ou photo de profil' : 'Photo de profil'}>
      <div className="settings-photo">
        <Avatar me={me} size={104} />
        <div className="settings-actions">
          <label className="btn file-btn"><Camera size={18} /> {me.avatar ? 'Changer' : 'Ajouter une image'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} /></label>
          {me.avatar && <button type="button" className="btn btn-outline" onClick={remove}><Trash2 size={17} /> Retirer</button>}
        </div>
      </div>
      <Note msg={msg} />
    </Card>
  )
}

function TwoFactor({ me }: { me: Me }) {
  const { refresh } = useAuth()
  const [msg, setMsg] = useState<Msg>()
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string }>()
  const [recovery, setRecovery] = useState<string[]>()
  async function start(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMsg(undefined)
    try {
      const d = await api<{ secret: string; uri: string }>('/me/2fa/setup', json('POST', Object.fromEntries(new FormData(e.currentTarget))))
      setSetup({ ...d, qr: await QRCode.toDataURL(d.uri, { width: 400, margin: 2, color: { dark: '#112241' } }) })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  async function enable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMsg(undefined)
    try {
      const d = await api<{ recovery: string[] }>('/me/2fa/enable', json('POST', Object.fromEntries(new FormData(e.currentTarget))))
      setRecovery(d.recovery)
      setSetup(undefined)
      await refresh()
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  async function disable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setMsg(undefined)
    try {
      await api('/me/2fa/disable', json('POST', Object.fromEntries(new FormData(form))))
      form.reset()
      setRecovery(undefined)
      await refresh()
      setMsg({ ok: true, text: 'Double authentification désactivée.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  return (
    <Card icon={ShieldCheck} title="Double authentification (2FA)">
      {recovery ? (
        <>
          <p className="notice">C’est activé. Notez ces codes de secours maintenant : ils ne seront plus affichés. Chacun vous permet d’entrer une fois si vous perdez votre téléphone.</p>
          <ul className="settings-codes">{recovery.map((c) => <li key={c}>{c}</li>)}</ul>
          <button type="button" className="btn" onClick={() => setRecovery(undefined)}>J’ai noté mes codes</button>
        </>
      ) : me.twofa ? (
        <>
          <p className="settings-state on">Activée</p>
          <p className="muted">Un code de votre téléphone est demandé à chaque connexion.</p>
          <form className="form" onSubmit={disable}>
            <label>Votre mot de passe, pour la désactiver<PasswordInput name="password" required autoComplete="current-password" /></label>
            <div><button className="btn btn-outline">Désactiver la 2FA</button></div>
          </form>
        </>
      ) : setup ? (
        <form className="form" onSubmit={enable}>
          <p>1. Ouvrez <strong>Google Authenticator</strong> (ou une application équivalente) et scannez ce code.</p>
          <img className="settings-qr" src={setup.qr} alt="QR code à scanner avec votre application d’authentification" />
          <p>Vous êtes sur votre téléphone ? <a href={setup.uri}>Ouvrir dans l’application</a>, ou saisissez cette clé : <code className="settings-secret">{setup.secret}</code></p>
          <label>2. Saisissez le code à 6 chiffres affiché<input name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} /></label>
          <div className="settings-actions">
            <button className="btn">Activer</button>
            <button type="button" className="btn btn-outline" onClick={() => setSetup(undefined)}>Annuler</button>
          </div>
        </form>
      ) : (
        <>
          <p className="settings-state">Désactivée</p>
          <p className="muted">Ajoutez une deuxième protection : même avec votre mot de passe, personne n’entre sans votre téléphone.</p>
          <form className="form" onSubmit={start}>
            <label>Votre mot de passe, pour commencer<PasswordInput name="password" required autoComplete="current-password" /></label>
            <div><button className="btn">Activer la 2FA</button></div>
          </form>
        </>
      )}
      <Note msg={msg} />
    </Card>
  )
}

function Change({ kind, email }: { kind: 'password' | 'email'; email: string }) {
  const { refresh } = useAuth()
  const [msg, setMsg] = useState<Msg>()
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setMsg(undefined)
    try {
      await api(`/me/${kind}`, json('PUT', Object.fromEntries(new FormData(form))))
      form.reset()
      await refresh()
      setMsg({ ok: true, text: kind === 'email' ? 'Adresse e-mail modifiée.' : 'Mot de passe modifié. Vos autres appareils ont été déconnectés.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  return kind === 'email' ? (
    <Card icon={Mail} title="Adresse e-mail">
      <p className="muted settings-email">Actuelle : {email}</p>
      <form className="form" onSubmit={save}>
        <label>Nouvelle adresse<input name="email" type="email" required autoComplete="email" /></label>
        <label>Votre mot de passe<PasswordInput name="password" required autoComplete="current-password" /></label>
        <Note msg={msg} />
        <div><button className="btn">Changer mon e-mail</button></div>
      </form>
    </Card>
  ) : (
    <Card icon={KeyRound} title="Mot de passe">
      <form className="form" onSubmit={save}>
        <label>Mot de passe actuel<PasswordInput name="password" required autoComplete="current-password" /></label>
        <label>Nouveau mot de passe<PasswordInput name="newPassword" required minLength={8} autoComplete="new-password" /><small>8 caractères minimum</small></label>
        <Note msg={msg} />
        <div><button className="btn">Changer mon mot de passe</button></div>
      </form>
    </Card>
  )
}

function Devices() {
  const { refresh } = useAuth()
  const [count, setCount] = useState<number>()
  const [msg, setMsg] = useState<Msg>()
  useEffect(() => { api<{ count: number }>('/me/sessions').then((d) => setCount(d.count), (e: Error) => setMsg({ ok: false, text: e.message })) }, [])
  async function closeOthers() {
    if (!window.confirm('Déconnecter tous vos autres appareils ?')) return
    try {
      await api('/me/sessions', { method: 'DELETE' })
      setCount(1)
      setMsg({ ok: true, text: 'Vos autres appareils sont déconnectés.' })
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message })
    }
  }
  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    await refresh()
  }
  return (
    <Card icon={MonitorSmartphone} title="Appareils connectés">
      {count != null && <p className="muted">{count > 1 ? `Votre compte est ouvert sur ${count} appareils ou navigateurs.` : 'Votre compte n’est ouvert que sur cet appareil.'}</p>}
      <div className="settings-actions">
        {count != null && count > 1 && <button type="button" className="btn btn-outline" onClick={closeOthers}>Déconnecter les autres</button>}
        <button type="button" className="btn btn-outline" onClick={logout}><LogOut size={18} /> Me déconnecter</button>
      </div>
      <Note msg={msg} />
    </Card>
  )
}

function Danger() {
  const { refresh } = useAuth()
  const [error, setError] = useState('')
  async function remove(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    try {
      await api('/me', json('DELETE', { password: new FormData(e.currentTarget).get('password') }))
      await refresh()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <details className="danger">
      <summary>Supprimer mon compte</summary>
      <form className="form" onSubmit={remove}>
        <p>Votre compte et les données personnelles qui y sont rattachées seront effacés définitivement.</p>
        <label>Confirmez avec votre mot de passe<PasswordInput name="password" required autoComplete="current-password" /></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="btn btn-danger">Supprimer définitivement</button>
      </form>
    </details>
  )
}

export default function Settings({ me }: { me: Me }) {
  return (
    <div className="settings">
      <Photo me={me} />
      <TwoFactor me={me} />
      <Change kind="password" email={me.email} />
      <Change kind="email" email={me.email} />
      <Devices />
      {!me.admin && <Danger />}
    </div>
  )
}
