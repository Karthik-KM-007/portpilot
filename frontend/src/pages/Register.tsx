import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import axios from 'axios';
import { Logo } from '../components/layout/Logo';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Notice } from '../components/ui/Notice';
import { useAuth } from '../context/AuthContext';
import { API, errorText } from '../lib/api';
import { passwordProblem } from '../lib/password';

const EMPTY = { name: '', company_name: '', email: '', phone: '', password: '' };

const Register: React.FC = () => {
  const { login, isAuthenticated } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    document.title = 'Open an agent account | PortPilot AI';
  }, []);

  if (isAuthenticated) return <Navigate to="/" replace />;

  const field = (key: keyof typeof EMPTY) => ({
    id: key,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }),
  });
  const weak = passwordProblem(form.password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (weak) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/api/auth/register`, form);
      login(data.access_token);
    } catch (err) {
      setError(errorText(err, 'Check the details, then try again.'));
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas">
      <main className="mx-auto max-w-[560px] px-5 py-8 sm:px-8 sm:py-12">
        <Logo />
        <h1 className="hull mt-10 text-[34px] leading-[1.1] sm:text-[44px]">Open an agent account</h1>
        <p className="mt-3 text-ink-2">Report your ships to the port, and follow each one until it sails.</p>
        <form onSubmit={submit} className="card mt-7 space-y-4 p-7">
          {error && (
            <Notice tone="bad" title="Account not made">
              {error}
            </Notice>
          )}
          <Input label="Your name" required minLength={2} maxLength={120} autoComplete="name" {...field('name')} />
          <Input label="Company" required minLength={2} maxLength={160} autoComplete="organization" {...field('company_name')} />
          <Input label="Email" type="email" required autoComplete="email" {...field('email')} />
          <Input label="Phone" type="tel" maxLength={40} autoComplete="tel" {...field('phone')} />
          <Input
            label="Password"
            type="password"
            required
            autoComplete="new-password"
            helperText="At least 8 characters, with a letter and a number"
            error={tried && weak ? weak : undefined}
            {...field('password')}
          />
          <Button type="submit" size="lg" loading={saving} className="!mt-6 w-full">
            Open account
          </Button>
        </form>
        <p className="mt-5 text-ink-2">
          Already have one?{' '}
          <Link to="/login" className="text-accent underline underline-offset-2">
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
};

export default Register;
