import { useState, type FormEvent } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { Loader2, Lock, Waves } from 'lucide-react';
import { useAuth } from '../lib/auth';

/**
 * LoginPage — email + password form posting to /api/auth/login via the
 * AuthProvider. The whole app sits behind sign-in, so this is the landing
 * page for logged-out visitors. It renders its own full-screen shell (no
 * <App> nav) to keep the sign-in focus clean.
 *
 * After a successful sign-in it redirects back to the route the user was
 * trying to reach (ProtectedRoute passes `state.from`), defaulting to the
 * home page. We default to "/" rather than "/management" because the entire
 * app is auth-gated and "/management" adds a second agent:read permission
 * gate — a signed-in user lacking that perm shouldn't land on "Access denied".
 */
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center py-12 px-4 relative overflow-hidden">
      {/* Ambient orbs — match the app shell so the page feels native. */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/20 blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-purple-600/20 blur-[120px] pointer-events-none"></div>

      <div className="w-full max-w-md relative z-10">
        {/* Brand header — the app nav isn't rendered here, so show the mark. */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3 bg-slate-800/50 rounded-2xl mb-4 border border-slate-700/50 shadow-lg backdrop-blur-sm">
            <Waves className="w-8 h-8 text-blue-400" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            Talk to AI
          </h1>
        </div>

        <form onSubmit={onSubmit} className="glass-panel rounded-3xl p-8">
          <h2 className="text-xl font-bold text-slate-100 mb-1 flex items-center gap-2">
            <Lock className="w-5 h-5 text-blue-400" />
            Sign in
          </h2>
          <p className="text-slate-400 text-sm mb-6">
            Sign in to access the voice agents, bookings, and drive-thru demos.
          </p>

        <label className="block text-slate-300 font-medium mb-2 text-sm" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full bg-slate-800/50 border border-slate-700 rounded-xl p-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all mb-4"
          placeholder="you@example.com"
        />

        <label className="block text-slate-300 font-medium mb-2 text-sm" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="w-full bg-slate-800/50 border border-slate-700 rounded-xl p-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all mb-6"
          placeholder="••••••••"
        />

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 text-red-200 px-4 py-3 text-sm mb-4">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-medium rounded-xl py-3 transition-colors"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
        </form>
      </div>
    </div>
  );
}
