import { Link, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { removeItem, updateQty } from '../../features/shop/cartSlice'

function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return value.toFixed(2)
}

export default function CartPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const items = useAppSelector((s) => s.cart.items)

  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0)

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(16,185,129,0.2),_transparent_60%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] text-slate-100">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400 text-lg font-bold text-slate-900 shadow-lg shadow-emerald-400/30">
            FO
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Panier</div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Boutique</div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Link className="rounded-full border border-slate-700 px-4 py-2 text-slate-200 transition-colors hover:bg-slate-900" to="/products">
            Continuer
          </Link>
          <Link
            className="rounded-full border border-slate-700 px-4 py-2 text-slate-200 transition-colors hover:bg-slate-900"
            to="/login"
          >
            Backoffice
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 pb-16">
        <section className="rounded-[32px] border border-slate-800/70 bg-slate-900/70 p-8 shadow-xl shadow-slate-950/40 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-100">Votre panier</h1>
              <p className="text-sm text-slate-400">Paiement a la livraison, pas de frais de livraison.</p>
            </div>
            <div className="rounded-full bg-emerald-400/15 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">
              {items.length} articles
            </div>
          </div>

          <div className="mt-6 grid gap-4">
            {items.map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{item.name}</div>
                    <div className="text-xs text-slate-500">Ref {item.reference || item.id}</div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-sm font-semibold text-slate-200">{formatPrice(item.price)}</div>
                    <input
                      type="number"
                      min={1}
                      className="w-20 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-sm text-slate-100"
                      value={item.qty}
                      onChange={(e) => dispatch(updateQty({ id: item.id, qty: Number(e.target.value) }))}
                    />
                    <button
                      className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-300"
                      onClick={() => dispatch(removeItem(item.id))}
                      type="button"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 px-4 py-6 text-sm text-slate-500">
                Panier vide.
              </div>
            ) : null}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xl font-bold text-slate-100">Total: {formatPrice(total)}</div>
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              disabled={items.length === 0}
              className="rounded-2xl bg-emerald-400 px-6 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/20 disabled:opacity-50"
            >
              Valider la commande
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}
