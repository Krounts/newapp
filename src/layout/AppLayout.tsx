import type { PropsWithChildren } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAppDispatch, useAppSelector } from '../app/hooks'
import { clearAll } from '../features/auth/authSlice'

export function AppLayout({ children }: PropsWithChildren) {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const wsConfig = useAppSelector((s) => s.auth.wsConfig)

  return (
    <div className="min-h-screen text-slate-100 selection:bg-amber-300 selection:text-slate-900">
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/75 shadow-[0_10px_30px_-20px_rgba(2,6,23,0.7)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 font-bold text-slate-900 shadow-lg shadow-emerald-400/30">
              BO
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight text-slate-100">Backoffice</div>
              <div className="text-xs font-medium text-slate-400">NewApp React</div>
            </div>
          </div>
          <nav className="flex items-center gap-3">
            <NavLink
              to="/backoffice"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-emerald-400 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Dashboard
            </NavLink>
            <NavLink
              to="/backoffice/reset"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-rose-500 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Reset
            </NavLink>
            <NavLink
              to="/backoffice/import"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-emerald-400 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Import
            </NavLink>
            <NavLink
              to="/"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-emerald-400 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Front Office
            </NavLink>
            <NavLink
              to="/backoffice/orders"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Commandes
            </NavLink>
            <NavLink
              to="/backoffice/stock"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-emerald-500 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Stock
            </NavLink>
            <NavLink
              to="/backoffice/stock-history"
              className={({ isActive }) =>
                [
                  'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                  isActive ? 'bg-emerald-500 text-slate-900' : 'text-slate-200 hover:bg-slate-900',
                ].join(' ')
              }
            >
              Historique stock
            </NavLink>
            <div className="hidden items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200 sm:flex">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>
              {wsConfig?.shopBaseUrl ? wsConfig.shopBaseUrl : 'Auto'}
            </div>
            <button
              type="button"
              className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm transition-colors hover:bg-emerald-300"
              onClick={() => {
                dispatch(clearAll())
                navigate('/login', { replace: true })
              }}
            >
              Deconnexion
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10">
        <div className="rounded-3xl border border-slate-800/70 bg-slate-900/70 p-6 shadow-xl shadow-slate-950/40 backdrop-blur-sm sm:p-8">
          {children}
        </div>
      </main>
    </div>
  )
}
