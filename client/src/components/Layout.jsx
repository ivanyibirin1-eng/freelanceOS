import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.jsx';

const navItems = [
  { to: '/', label: 'Resumen', end: true },
  { to: '/clientes', label: 'Clientes' },
  { to: '/sesiones', label: 'Sesiones de uso' },
  { to: '/facturas', label: 'Facturas' },
  { to: '/ajustes', label: 'Ajustes' },
];

export default function Layout() {
  const { email, signOut } = useAuth();
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto flex max-w-6xl gap-8 px-6 py-8">
        <aside className="no-print flex w-48 shrink-0 flex-col">
          <div className="mb-8 px-2">
            <div className="text-lg font-semibold tracking-tight text-slate-900">FreelanceOS</div>
            <div className="text-xs text-slate-500">Horas → Facturas</div>
          </div>
          <nav className="flex flex-col gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-200/60'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-8 border-t border-slate-200 px-2 pt-4">
            {email && <div className="mb-2 truncate text-xs text-slate-400" title={email}>{email}</div>}
            <button onClick={signOut} className="text-sm font-medium text-slate-500 hover:text-slate-900">
              Cerrar sesión
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 pb-16">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
