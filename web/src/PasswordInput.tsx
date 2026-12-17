import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [shown, setShown] = useState(false)
  return (
    <span className="password-field">
      <input {...props} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} />
      <button type="button" aria-label={shown ? 'Masquer la saisie' : 'Afficher la saisie'} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </span>
  )
}
