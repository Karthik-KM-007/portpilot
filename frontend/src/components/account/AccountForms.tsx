import React, { useState } from 'react';
import { errorText, useApi } from '../../lib/api';
import { passwordProblem } from '../../lib/password';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { Notice } from '../ui/Notice';
import { SectionHeader } from '../ui/SectionHeader';

export interface Account {
  name: string;
  email: string;
  company_name: string | null;
  phone: string | null;
  port_name: string | null;
  is_active: boolean;
  created_at: string;
}

export const DetailsForm: React.FC<{ account: Account; onSaved: () => Promise<void>; onClose: () => void }> = ({ account, onSaved, onClose }) => {
  const send = useApi();
  const [form, setForm] = useState({ name: account.name, company_name: account.company_name ?? '', phone: account.phone ?? '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await send('patch', '/api/auth/me', form);
      await onSaved();
      onClose();
    } catch (err) {
      setError(errorText(err, 'Your details could not be saved.'));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <Notice tone="bad" title="Not saved">
          {error}
        </Notice>
      )}
      <Input label="Name" id="name" required minLength={2} maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Input label="Company" id="company" maxLength={160} value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
      <Input label="Phone" id="phone" type="tel" maxLength={40} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      <div className="flex gap-2 pt-1">
        <Button type="submit" loading={saving}>
          Save details
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

export const PasswordCard: React.FC = () => {
  const send = useApi();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const weak = passwordProblem(next);
    if (weak) return setError(weak);
    setState('saving');
    setError('');
    try {
      await send('post', '/api/auth/password', { current_password: current, password: next });
      setCurrent('');
      setNext('');
      setState('saved');
    } catch (err) {
      setError(errorText(err, 'The password could not be changed.'));
      setState('idle');
    }
  };

  return (
    <Card>
      <SectionHeader title="Password" />
      <form onSubmit={submit} className="space-y-4">
        {error && (
          <Notice tone="bad" title="Not changed">
            {error}
          </Notice>
        )}
        {state === 'saved' && (
          <Notice tone="good" title="Password changed">
            Use the new one the next time you sign in.
          </Notice>
        )}
        <Input label="Current password" id="current" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Input
          label="New password"
          id="next"
          type="password"
          required
          autoComplete="new-password"
          helperText="At least 8 characters, with a letter and a number"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <Button type="submit" variant="secondary" loading={state === 'saving'}>
          Change password
        </Button>
      </form>
    </Card>
  );
};
