import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { setWsConfig } from '../../features/auth/authSlice'
import { wsRequest } from '../../shared/http/prestashopWebserviceClient'
import { parseXml } from '../../shared/xml/xml'
import { DEFAULT_WS_KEY } from '../../config/webservice'

type Customer = {
  id: number
  firstname: string
  lastname: string
  email: string
}

function nodeText(value: any): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object') {
    if (typeof value['#text'] === 'string' || typeof value['#text'] === 'number') return String(value['#text'])
    if (typeof value[''] === 'string' || typeof value[''] === 'number') return String(value[''])
  }
  return ''
}

export default function UserSelectorPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const reduxWsConfig = useAppSelector((s) => s.auth.wsConfig)
  const [shopUrl, setShopUrl] = useState(reduxWsConfig?.shopBaseUrl ?? '')
  const [wsKey, setWsKey] = useState(reduxWsConfig?.wsKey ?? DEFAULT_WS_KEY)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(!reduxWsConfig)

  async function loadCustomers(url: string, key: string) {
    setLoading(true)
    setError(null)
    setCustomers([])

    try {
      const config = { shopBaseUrl: url, wsKey: key.trim() }
      const response = await wsRequest(config, {
        method: 'GET',
        path: 'customers',
        query: {
          display: '[id,firstname,lastname,email]',
          limit: '1000',
        },
      })
      
      if (!response.ok) {
        console.error('WS Error Response:', response)
        setError(`Erreur API (HTTP ${response.status}): Vérifiez l'URL et la clé webservice.`)
        setLoading(false)
        return
      }

      const parsed = parseXml<any>(response.xml)

      const customerList: Customer[] = []

      if (Array.isArray(parsed.customers?.customer)) {
        for (const customer of parsed.customers.customer) {
          const id = Number(nodeText(customer.id))
          const firstname = nodeText(customer.firstname)
          const lastname = nodeText(customer.lastname)
          const email = nodeText(customer.email)
          if (id > 0 && email) {
            customerList.push({ id, firstname, lastname, email })
          }
        }
      } else if (parsed.customers?.customer) {
        const customer = parsed.customers.customer
        const id = Number(nodeText(customer.id))
        const firstname = nodeText(customer.firstname)
        const lastname = nodeText(customer.lastname)
        const email = nodeText(customer.email)
        if (id > 0 && email) {
          customerList.push({ id, firstname, lastname, email })
        }
      }

      // Fallback: try prestashop wrapper
      if (customerList.length === 0 && parsed.prestashop?.customers?.customer) {
        const customerNode = parsed.prestashop.customers.customer
        const customers = Array.isArray(customerNode) ? customerNode : [customerNode]
        for (const customer of customers) {
          const id = Number(nodeText(customer.id))
          const firstname = nodeText(customer.firstname)
          const lastname = nodeText(customer.lastname)
          const email = nodeText(customer.email)
          if (id > 0 && email) {
            customerList.push({ id, firstname, lastname, email })
          }
        }
      }

      console.log('Customers found:', customerList.length)
      console.log('Response OK:', response.ok)
      console.log('Parsed result:', parsed)

      if (customerList.length === 0) {
        setError('Aucun utilisateur trouvé avec ces identifiants. Vérifiez l\'URL et la clé webservice.')
      } else {
        dispatch(setWsConfig(config))
        setCustomers(customerList.sort((a, b) => a.lastname.localeCompare(b.lastname)))
        setShowForm(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement des clients')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (reduxWsConfig && !showForm && customers.length === 0) {
      loadCustomers(reduxWsConfig.shopBaseUrl, reduxWsConfig.wsKey)
    }
  }, [reduxWsConfig, showForm])

  function handleSelectCustomer(email: string) {
    navigate('/front-login', { state: { prefilledEmail: email } })
  }

  function handleAnonymous() {
    const config = {
      shopBaseUrl: shopUrl.trim() || reduxWsConfig?.shopBaseUrl || '',
      wsKey: wsKey.trim() || reduxWsConfig?.wsKey || DEFAULT_WS_KEY,
    }

    if (!config.shopBaseUrl || !config.wsKey) {
      setError('Renseignez l URL boutique et la cle webservice avant de continuer en anonyme.')
      return
    }

    dispatch(setWsConfig(config))

    navigate('/products')
  }

  function handleSubmitConfig(e: React.FormEvent) {
    e.preventDefault()
    if (!shopUrl.trim() || !wsKey.trim()) return
    loadCustomers(shopUrl.trim(), wsKey.trim())
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.18),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(56,189,248,0.2),_transparent_60%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] text-slate-100">
      <div className="container mx-auto px-4 py-12">
        <div className="mb-10 text-center">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-400 text-slate-900 font-bold text-2xl shadow-lg shadow-emerald-400/30">
            FO
          </div>
          <h1 className="mt-6 text-4xl font-bold tracking-tight">Bienvenue</h1>
          <p className="mt-3 text-lg text-slate-300">
            {showForm ? 'Configurez votre accès boutique' : 'Choisir un utilisateur'}
          </p>
        </div>

        {showForm ? (
          <div className="mx-auto max-w-lg">
            <form
              className="grid gap-5 rounded-2xl border border-emerald-500/20 bg-slate-900/70 p-6 shadow-2xl shadow-slate-950/40 backdrop-blur-sm"
              onSubmit={handleSubmitConfig}
            >
              <div>
                <label className="grid gap-2">
                  <span className="text-sm font-semibold text-slate-200">URL boutique</span>
                  <input
                    type="url"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                    value={shopUrl}
                    onChange={(e) => setShopUrl(e.target.value)}
                    placeholder="http://localhost/eval"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={loading}
                  />
                </label>
              </div>

              <div>
                <label className="grid gap-2">
                  <span className="text-sm font-semibold text-slate-200">Cle webservice</span>
                  <input
                    type="text"
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                    value={wsKey}
                    onChange={(e) => setWsKey(e.target.value)}
                    placeholder="Votre cle webservice PrestaShop"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={loading}
                  />
                </label>
              </div>

              {error ? (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-emerald-300 disabled:opacity-60"
                disabled={!shopUrl.trim() || !wsKey.trim() || loading}
              >
                {loading ? 'Chargement...' : 'Charger la liste des utilisateurs'}
              </button>

              <button
                type="button"
                onClick={handleAnonymous}
                className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-400/20"
              >
                Ou continuer en tant que client anonyme
              </button>
            </form>
          </div>
        ) : loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="text-lg text-slate-300">Chargement des utilisateurs...</div>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200">
            <p className="font-semibold">Erreur</p>
            <p className="mt-2 text-sm">{error}</p>
            <div className="mt-4 max-h-64 overflow-auto rounded border border-rose-500/30 bg-rose-500/10 p-2 text-xs font-mono text-rose-100">
              <p>Vérifiez la console du navigateur (F12) pour plus de détails.</p>
            </div>
            <button
              onClick={() => setShowForm(true)}
              className="mt-4 rounded-lg bg-rose-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-rose-400"
            >
              Réessayer
            </button>
          </div>
        ) : customers.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-emerald-500/20 bg-slate-900/70 p-6 text-center text-slate-300 shadow-lg shadow-slate-950/30">
            <p>Aucun utilisateur trouvé</p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-300"
            >
              Changer de configuration
            </button>
          </div>
        ) : (
          <div className="mx-auto grid max-w-4xl gap-3">
            {customers.map((customer) => (
              <button
                key={customer.id}
                onClick={() => handleSelectCustomer(customer.email)}
                className="group rounded-2xl border border-emerald-500/20 bg-slate-900/70 px-6 py-4 text-left shadow-sm shadow-slate-950/30 transition-all hover:border-emerald-400/50 hover:bg-emerald-500/10 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-100">
                      {customer.firstname} {customer.lastname}
                    </p>
                    <p className="mt-1 text-sm text-slate-400">{customer.email}</p>
                  </div>
                  <svg
                    className="h-5 w-5 text-slate-500 group-hover:text-emerald-300 transition-colors"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </div>
              </button>
            ))}

            <button
              onClick={() => setShowForm(true)}
              className="mt-4 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-900"
            >
              ← Changer de configuration
            </button>

            <button
              onClick={handleAnonymous}
              className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-400/20"
            >
              Continuer en tant que client anonyme
            </button>
          </div>
        )}

        {!showForm && customers.length > 0 && (
          <div className="mt-12 text-center">
            <p className="text-sm text-slate-400">
              Pas d'utilisateur sélectionné?{' '}
              <button
                onClick={() => navigate('/front-login')}
                className="font-semibold text-emerald-300 hover:text-emerald-200 underline"
              >
                Entrez vos identifiants directement
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
