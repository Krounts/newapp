import { useMemo, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { setFrontofficeLoggedIn, setWsConfig } from '../../features/auth/authSlice'
import { authService } from '../../features/auth/authService'
import type { WsConfig } from '../../shared/http/prestashopWebserviceClient'
import { DEFAULT_WS_KEY } from '../../config/webservice'

function suggestShopBaseUrl(): string {
  const fromEnv = String(import.meta.env.VITE_PS_SHOP_BASE_URL ?? '').trim()
  if (fromEnv) return fromEnv

  const origin = window.location.origin
  const path = window.location.pathname
  const adminMatch = path.match(/\/admin[^/]*\//)
  if (adminMatch?.index !== undefined) {
    const basePath = path.slice(0, adminMatch.index)
    return `${origin}${basePath}`
  }

  return ''
}

export default function FrontLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useAppDispatch()
  const wsConfig = useAppSelector((s) => s.auth.wsConfig)
  const [shopUrl, setShopUrl] = useState(wsConfig?.shopBaseUrl ?? suggestShopBaseUrl())

  const prefilledEmail = (location.state as any)?.prefilledEmail ?? ''
  const [email, setEmail] = useState(prefilledEmail)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(() => {
    return email.trim().length > 0 && password.trim().length > 0
  }, [email, password])

  async function handleSubmit() {
    setBusy(true)
    setNotice(null)
    setError(null)

    try {
      const config: WsConfig = { shopBaseUrl: shopUrl.trim(), wsKey: DEFAULT_WS_KEY }
      await authService.loginCustomer(config, email.trim(), password)
      dispatch(setWsConfig(config))
      dispatch(setFrontofficeLoggedIn(true))
      navigate('/products', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(16,185,129,0.2),_transparent_60%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] text-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-400 text-slate-900 font-bold shadow-lg shadow-emerald-400/30">
            FO
          </div>
          <h1 className="mt-5 text-3xl font-bold tracking-tight">Frontoffice Login</h1>
          <p className="mt-2 text-sm text-slate-400">
            Connexion locale (mot de passe accepte sans verification).
          </p>
        </div>

        <form
          className="grid gap-5 rounded-2xl border border-slate-800/70 bg-slate-900/70 p-6 shadow-2xl shadow-slate-950/40"
          onSubmit={(e) => {
            e.preventDefault()
            if (!canSubmit || busy) return
            handleSubmit()
          }}
        >
          <label className="grid gap-2">
            <span className="text-sm font-semibold text-slate-200">URL boutique</span>
            <input
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              value={shopUrl}
              onChange={(e) => setShopUrl(e.target.value)}
              placeholder="http://localhost/eval"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold text-slate-200">Email</span>
            <input
              type="email"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@exemple.com"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-sm font-semibold text-slate-200">Mot de passe</span>
            <input
              type="password"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mot de passe"
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
            />
          </label>

          {notice ? (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              {notice}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-emerald-300 disabled:opacity-60"
            disabled={!canSubmit || busy}
          >
            {busy ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  )
}
