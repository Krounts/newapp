import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { authService } from '../../features/auth/authService'
import { clearCart } from '../../features/shop/cartSlice'
import { createCodOrder, type CheckoutCustomer } from '../../features/shop/checkoutWebservice'
import { wsRequest } from '../../shared/http/prestashopWebserviceClient'
import { parseXml } from '../../shared/xml/xml'

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return value.toFixed(2)
}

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

export default function CheckoutPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const wsConfig = useAppSelector((s) => s.auth.wsConfig)
  const items = useAppSelector((s) => s.cart.items)
  const [connectedCustomerId, setConnectedCustomerId] = useState<number | null>(null)

  const [form, setForm] = useState<CheckoutCustomer>({
    firstname: '',
    lastname: '',
    email: '',
    address1: '',
    city: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orderId, setOrderId] = useState<number | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [customersLoading, setCustomersLoading] = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)

  const total = useMemo(() => items.reduce((sum, item) => sum + item.price * item.qty, 0), [items])

  useEffect(() => {
    const connectedCustomer = authService.getStoredCustomerUser()
    const id = Number(connectedCustomer?.id)
    setConnectedCustomerId(Number.isFinite(id) && id > 0 ? id : null)

    if (connectedCustomer) {
      setForm((prev) => ({
        ...prev,
        firstname: String(connectedCustomer.firstname ?? prev.firstname ?? ''),
        lastname: String(connectedCustomer.lastname ?? prev.lastname ?? ''),
        email: String(connectedCustomer.email ?? prev.email ?? ''),
      }))
    }
  }, [])

  useEffect(() => {
    async function loadCustomers() {
      if (!wsConfig || connectedCustomerId !== null) return
      setCustomersLoading(true)
      try {
        const response = await wsRequest(wsConfig, {
          method: 'GET',
          path: 'customers',
          query: {
            display: '[id,firstname,lastname,email]',
            limit: '0,500',
          },
        })

        if (!response.ok) {
          setError(`Impossible de charger les clients (HTTP ${response.status}).`)
          setCustomers([])
          return
        }

        const parsed = parseXml<any>(response.xml)
        const list = parsed?.prestashop?.customers?.customer
        const arr = Array.isArray(list) ? list : list ? [list] : []
        const rows: Customer[] = []

        for (const customer of arr) {
          const id = Number(customer?.id ?? customer?.['@_id'])
          const firstname = nodeText(customer?.firstname)
          const lastname = nodeText(customer?.lastname)
          const email = nodeText(customer?.email)
          if (Number.isFinite(id) && id > 0 && email) {
            rows.push({ id, firstname, lastname, email })
          }
        }

        setCustomers(rows.sort((a, b) => a.lastname.localeCompare(b.lastname)))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors du chargement des clients')
      } finally {
        setCustomersLoading(false)
      }
    }

    void loadCustomers()
  }, [connectedCustomerId, wsConfig])

  function handleSelectCustomer(customer: Customer) {
    setSelectedCustomerId(customer.id)
    setConnectedCustomerId(customer.id)
    setForm({
      firstname: customer.firstname,
      lastname: customer.lastname,
      email: customer.email,
      address1: '',
      city: '',
    })
  }

  async function handleSubmit() {
    if (!wsConfig) {
      setError('Cle webservice manquante. Ouvre le backoffice pour configurer l acces API.')
      return
    }

    if (connectedCustomerId === null) {
      setError('Choisissez un utilisateur avant de valider la commande.')
      return
    }

    if (!form.firstname || !form.lastname || !form.email || !form.address1 || !form.city) {
      setError('Merci de remplir tous les champs.')
      return
    }

    setBusy(true)
    setError(null)

    try {
      const result = await createCodOrder(wsConfig, form, items, {
        existingCustomerId: connectedCustomerId ?? undefined,
      })
      setOrderId(result.orderId)
      dispatch(clearCart())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setBusy(false)
    }
  }

  if (orderId) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(16,185,129,0.2),_transparent_60%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] text-slate-100">
        <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400 text-lg font-bold text-slate-900 shadow-lg shadow-emerald-400/30">
              FO
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight">Commande validee</div>
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Boutique</div>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm font-semibold">
            <Link className="rounded-full border border-slate-700 px-4 py-2 text-slate-200 transition-colors hover:bg-slate-900" to="/products">
              Retour accueil
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-6 pb-16">
          <section className="rounded-[32px] border border-slate-800/70 bg-slate-900/70 p-8 shadow-xl shadow-slate-950/40 backdrop-blur">
            <h1 className="text-3xl font-bold text-slate-100">Merci pour votre commande</h1>
            <p className="mt-2 text-sm text-slate-400">
              Votre commande a ete enregistree. Paiement a la livraison uniquement.
            </p>
            <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-200">
              Numero de commande: <strong>{orderId}</strong>
            </div>
            <button
              type="button"
              className="mt-6 rounded-2xl bg-emerald-400 px-6 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/20"
              onClick={() => navigate('/products')}
            >
              Continuer
            </button>
          </section>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(16,185,129,0.2),_transparent_60%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] text-slate-100">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400 text-lg font-bold text-slate-900 shadow-lg shadow-emerald-400/30">
            FO
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Validation commande</div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Boutique</div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Link className="rounded-full border border-slate-700 px-4 py-2 text-slate-200 transition-colors hover:bg-slate-900" to="/cart">
            Retour panier
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 pb-16">
        <section className="grid gap-8 rounded-[32px] border border-slate-800/70 bg-slate-900/70 p-8 shadow-xl shadow-slate-950/40 backdrop-blur lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-100">Informations client</h1>
              <p className="text-sm text-slate-400">Paiement a la livraison uniquement. Livraison gratuite.</p>
            </div>

            <div className="grid gap-4">
              <div className="grid gap-2">
                <label className="text-sm font-semibold text-slate-200">Prenom</label>
                <input
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100"
                  value={form.firstname}
                  onChange={(e) => setForm({ ...form, firstname: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-semibold text-slate-200">Nom</label>
                <input
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100"
                  value={form.lastname}
                  onChange={(e) => setForm({ ...form, lastname: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-semibold text-slate-200">Email</label>
                <input
                  type="email"
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  readOnly={connectedCustomerId !== null}
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-semibold text-slate-200">Adresse</label>
                <input
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100"
                  value={form.address1}
                  onChange={(e) => setForm({ ...form, address1: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-semibold text-slate-200">Ville</label>
                <input
                  className="rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-sm text-slate-100"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            ) : null}
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-800/70 bg-slate-900 p-6 shadow-lg shadow-slate-950/40">
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Recapitulatif</div>
              <div className="mt-4 grid gap-2 text-sm text-slate-400">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between">
                    <span>
                      {item.name} x{item.qty}
                    </span>
                    <span className="font-semibold text-slate-200">{formatPrice(item.price * item.qty)}</span>
                  </div>
                ))}
                {items.length === 0 ? <div>Panier vide.</div> : null}
              </div>
              <div className="mt-4 flex items-center justify-between text-sm font-semibold text-slate-100">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
              <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
                Paiement a la livraison uniquement. Livraison gratuite.
              </div>
              {connectedCustomerId === null ? (
                <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Choisir un utilisateur</div>
                  <div className="mt-3 max-h-56 overflow-auto space-y-2">
                    {customersLoading ? (
                      <div className="text-sm text-slate-500">Chargement des clients...</div>
                    ) : customers.length === 0 ? (
                      <div className="text-sm text-slate-500">Aucun client disponible.</div>
                    ) : (
                      customers.map((customer) => (
                        <button
                          key={customer.id}
                          type="button"
                          onClick={() => handleSelectCustomer(customer)}
                          className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition-colors ${selectedCustomerId === customer.id ? 'border-emerald-400 bg-emerald-400/10 text-emerald-100' : 'border-slate-800 bg-slate-900 hover:bg-slate-800'}`}
                        >
                          <div className="font-semibold">{customer.firstname} {customer.lastname}</div>
                          <div className={selectedCustomerId === customer.id ? 'text-emerald-100/80' : 'text-slate-500'}>{customer.email}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
              <button
                type="button"
                disabled={busy || items.length === 0 || connectedCustomerId === null}
                onClick={handleSubmit}
                className="mt-5 w-full rounded-2xl bg-emerald-400 px-6 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/20 disabled:opacity-50"
              >
                {busy ? 'Validation...' : connectedCustomerId === null ? 'Choisissez un utilisateur' : 'Valider la commande'}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
