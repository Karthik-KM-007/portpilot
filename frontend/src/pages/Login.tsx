import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Notice } from '../components/ui/Notice';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Logo } from '../components/layout/Logo';
import { HarbourConditions } from '../components/port/HarbourConditions';
import { HarbourBackdrop } from '../scene/HarbourScene';
import { AFTER_DARK } from '../scene/themes';
import { API, errorText } from '../lib/api';
import { Eye, EyeOff } from 'lucide-react';

const VIEW = { x: 60, y: 12, z: 30, distance: 780, turn: -28, rise: 8 };

const Login: React.FC = () => {
  const [email, setEmail] = useState('authority@portpilot.ai');
  const [password, setPassword] = useState('admin123');
  const [selectedRole, setSelectedRole] = useState<'authority' | 'agent'>('authority');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [quickFilled, setQuickFilled] = useState<string | null>('authority');

  const { login, user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Sign in | PortPilot AI';
  }, []);

  // Redirect if already authenticated
  useEffect(() => {
    if (user) {
      if (user.role === 'SHIPPING_AGENT') navigate('/agent');
      else if (user.role === 'PORT_AUTHORITY') navigate('/authority');
    }
  }, [user, navigate]);

  const handleKeyModifier = (e: React.KeyboardEvent) => {
    if (e.getModifierState) {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const handleRoleSelect = (role: 'authority' | 'agent') => {
    setSelectedRole(role);
    setError('');
    if (role === 'authority') {
      setEmail('authority@portpilot.ai');
      setPassword('admin123');
    } else {
      setEmail('agent@portpilot.ai');
      setPassword('agent123');
    }
    setQuickFilled(role);
    setTimeout(() => setQuickFilled(null), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post(`${API}/api/auth/login`, {
        email: email.trim(),
        password
      });
      login(response.data.access_token);
    } catch (err) {
      console.error('Login error:', err);
      setError(errorText(err, 'Check the email and password, then try again.'));
      setLoading(false);
    }
  };

  return (
    <div className="relative isolate min-h-dvh overflow-hidden bg-canvas">
      <HarbourBackdrop theme={AFTER_DARK} view={VIEW} className="absolute inset-x-0 top-0 -z-10 h-[min(860px,100dvh)] w-full" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[min(860px,100dvh)] bg-gradient-to-b from-canvas/70 via-canvas/10 to-canvas" />
      <header className="mx-auto max-w-[1240px] px-5 pt-7 sm:px-8">
        <Logo />
        <h1 className="hull mt-9 max-w-[16ch] text-[38px] leading-[1.05] sm:text-[60px]">Every ship, berth and box in Rotterdam</h1>
      </header>

      <main className="mx-auto mt-9 grid w-full max-w-[1240px] grid-cols-1 items-start gap-6 px-5 pb-12 sm:px-8 lg:grid-cols-[420px_minmax(0,460px)] lg:justify-between">
        <section className="card p-7" aria-label="Sign in">
          <h2 className="mb-4 text-lg font-bold">Sign in</h2>
          <SegmentedControl
            fill
            label="Sign in as"
            value={selectedRole}
            onChange={handleRoleSelect}
            options={[
              { value: 'authority', label: 'Port authority' },
              { value: 'agent', label: 'Shipping agent' },
            ]}
          />
          <p className="mt-2 mb-5 min-h-6 text-sm text-ink-2" aria-live="polite">
            {quickFilled ? 'Demo sign-in filled for you' : selectedRole === 'authority' ? 'Arrivals, berths, cranes and yard' : 'Arrival reports and their status'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
            {error && (
              <Notice tone="bad" title="Could not sign in">
                {error}
              </Notice>
            )}
            <Input
              label="Email"
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
              autoComplete="username"
            />
            <Input
              label="Password"
              id="password"
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              onKeyDown={handleKeyModifier}
              onKeyUp={handleKeyModifier}
              autoComplete="current-password"
              helperText={capsLockOn ? 'Caps Lock is on' : undefined}
              suffixElement={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="-mr-1.5 grid h-7 w-7 place-items-center rounded-badge hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />
            <Button type="submit" size="lg" loading={loading} className="!mt-6 w-full">
              Sign in
            </Button>
          </form>
          {selectedRole === 'agent' && (
            <p className="mt-4 text-sm text-ink-2">
              New here?{' '}
              <Link to="/register" className="text-accent underline underline-offset-2">
                Open an agent account
              </Link>
            </p>
          )}
        </section>

        <section aria-labelledby="now" className="card p-7">
          <h2 id="now" className="mb-4 text-lg font-bold">
            At the harbour mouth now
          </h2>
          <HarbourConditions />
        </section>
      </main>
    </div>
  );
};

export default Login;
