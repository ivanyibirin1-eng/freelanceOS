import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider.jsx';
import ErrorBanner from '../components/ErrorBanner.jsx';

export default function LoginPage() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'login') {
        const { error } = await signIn(email, password);
        if (error) throw error;
      } else {
        const { data, error } = await signUp(email, password);
        if (error) throw error;
        // Si Supabase exige confirmación por correo, no habrá sesión todavía.
        if (!data.session) {
          setInfo('Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.');
          setMode('login');
        }
      }
    } catch (err) {
      setError(traducir(err.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-semibold tracking-tight text-slate-900">FreelanceOS</div>
          <div className="text-sm text-slate-500">Horas → Facturas</div>
        </div>
        <div className="card p-6">
          <h1 className="mb-4 text-lg font-semibold text-slate-900">
            {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
          </h1>
          <ErrorBanner message={error} onDismiss={() => setError('')} />
          {info && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{info}</div>}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label" htmlFor="login-email">Correo</label>
              <input id="login-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </div>
            <div>
              <label className="label" htmlFor="login-password">Contraseña</label>
              <input id="login-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? 'Procesando…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}
            </button>
          </form>
          <div className="mt-4 text-center text-sm text-slate-500">
            {mode === 'login' ? (
              <button className="hover:underline" onClick={() => { setMode('signup'); setError(''); }}>
                ¿No tienes cuenta? Crear una
              </button>
            ) : (
              <button className="hover:underline" onClick={() => { setMode('login'); setError(''); }}>
                ¿Ya tienes cuenta? Iniciar sesión
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function traducir(msg) {
  if (/Invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(msg)) return 'Ya existe una cuenta con ese correo.';
  if (/Password should be at least/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/Email not confirmed/i.test(msg)) return 'Debes confirmar tu correo antes de iniciar sesión.';
  return msg;
}
