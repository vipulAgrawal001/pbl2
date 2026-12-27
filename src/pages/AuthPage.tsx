import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, KeyRound, UserPlus, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';

const SAMPLE_ACCOUNTS = [
  { role: 'Patient', email: 'patient@smartcare.demo', pass: 'Patient123!', route: '/dashboard' },
  { role: 'Doctor', email: 'doctor@smartcare.demo', pass: 'Doctor123!', route: '/doctor-portal' },
  { role: 'Hospital Admin', email: 'admin@smartcare.demo', pass: 'Admin123!', route: '/admin' },
  { role: 'Super Admin', email: 'superadmin@smartcare.demo', pass: 'Super123!', route: '/super-admin' },
];

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const { showToast } = useToast();

  const redirectTo = searchParams.get('redirect');
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [reg, setReg] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    emergencyContact: '',
    savedAddress: '',
  });

  const routeForRole = (role: string) => {
    if (redirectTo && redirectTo.startsWith('/')) return redirectTo;
    if (role === 'super_admin') return '/super-admin';
    if (role === 'hospital_admin') return '/admin';
    if (role === 'doctor') return '/doctor-portal';
    return '/dashboard';
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Signed in as ${user.fullName}.`, 'success');
      navigate(routeForRole(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (acct: (typeof SAMPLE_ACCOUNTS)[number]) => {
    setError(null);
    setEmail(acct.email);
    setPassword(acct.pass);
    setSubmitting(true);
    try {
      const user = await login(acct.email, acct.pass);
      showToast(`Signed in to sample ${acct.role} account.`, 'success');
      navigate(redirectTo && redirectTo.startsWith('/') ? redirectTo : acct.route);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (reg.fullName.trim().length < 2) {
      setError('Full name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reg.email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (reg.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (reg.phone.trim().length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register(reg);
      showToast('Account created. You can verify your email anytime in your dashboard.', 'success');
      navigate(routeForRole(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Auth Card */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfoMessage(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                mode === 'login' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A]'
              }`}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfoMessage(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                mode === 'register' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A]'
              }`}
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Create Account</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
                setInfoMessage(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors ${
                mode === 'forgot' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A]'
              }`}
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>Reset Password</span>
            </button>
          </div>

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <h1 className="text-xl font-bold text-[#172B4D]">Sign in to SmartCare AI</h1>
              <div>
                <label htmlFor="login-email" className="block text-sm font-medium text-[#172B4D] mb-1">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D]"
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-[#172B4D] mb-1">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D]"
                  placeholder="••••••••"
                />
              </div>
              {error && (
                <p role="alert" className="text-sm font-medium text-[#DC2626]">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4" noValidate>
              <h1 className="text-xl font-bold text-[#172B4D]">Create Patient Account</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Full Name *
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={reg.fullName}
                    onChange={(e) => setReg({ ...reg, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Email *
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-phone" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Phone *
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={reg.phone}
                    onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Password (min 6 chars) *
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    value={reg.password}
                    onChange={(e) => setReg({ ...reg, password: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-dob" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Date of Birth
                  </label>
                  <input
                    id="reg-dob"
                    type="date"
                    value={reg.dateOfBirth}
                    onChange={(e) => setReg({ ...reg, dateOfBirth: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-gender" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Gender (optional)
                  </label>
                  <select
                    id="reg-gender"
                    value={reg.gender}
                    onChange={(e) => setReg({ ...reg, gender: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="">Prefer not to say</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Non-binary">Non-binary</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-em" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Emergency Contact (optional)
                  </label>
                  <input
                    id="reg-em"
                    type="text"
                    value={reg.emergencyContact}
                    onChange={(e) => setReg({ ...reg, emergencyContact: e.target.value })}
                    placeholder="Name & phone"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="reg-addr" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Saved Address (optional)
                  </label>
                  <input
                    id="reg-addr"
                    type="text"
                    value={reg.savedAddress}
                    onChange={(e) => setReg({ ...reg, savedAddress: e.target.value })}
                    placeholder="Street, area, city"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              {error && (
                <p role="alert" className="text-sm font-medium text-[#DC2626]">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {submitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4" noValidate>
              <h1 className="text-xl font-bold text-[#172B4D]">Reset Your Password</h1>
              <p className="text-sm text-[#4A5D7A]">
                Enter the email address associated with your SmartCare AI account.
              </p>
              <div>
                <label htmlFor="forgot-email" className="block text-sm font-medium text-[#172B4D] mb-1">
                  Email Address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              {error && <p role="alert" className="text-sm text-[#DC2626]">{error}</p>}
              {infoMessage && <p className="text-sm text-[#0F8F81] font-medium">{infoMessage}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
              >
                {submitting ? 'Sending...' : 'Send Reset Instructions'}
              </button>
            </form>
          )}
        </div>

        {/* Role Access Reference Panel (Sample Seeded Accounts) */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-[#172B4D] mb-2">
            <ShieldCheck className="w-5 h-5 text-[#14B8A6]" aria-hidden="true" />
            <span>Sample Role Accounts</span>
          </div>
          <p className="text-xs text-[#4A5D7A] leading-relaxed mb-4">
            Test role-isolated portals immediately using these seeded sample accounts, or register a brand-new patient account on the left.
          </p>
          <div className="space-y-2.5">
            {SAMPLE_ACCOUNTS.map((acct) => (
              <div
                key={acct.role}
                className="rounded-xl bg-[#F7FAFC] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#172B4D]">{acct.role}</div>
                  <div className="text-xs font-mono text-[#4A5D7A] truncate">{acct.email}</div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickLogin(acct)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#1769AA] text-xs font-semibold text-[#1769AA] whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
