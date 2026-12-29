import React, { useState } from 'react';
import { DetailsForm, PasswordCard, type Account } from '../components/account/AccountForms';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { usePort } from '../context/PortContext';
import { AppLayout } from '../components/layout/AppLayout';
import { Card } from '../components/ui/Card';
import { LoadingState } from '../components/ui/LoadingState';
import { Notice } from '../components/ui/Notice';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionHeader } from '../components/ui/SectionHeader';
import { Stat } from '../components/ui/Stat';
import { useLive } from '../lib/api';
import { formatDate } from '../lib/format';

/** The signed-in person's own account, for agents and for the port. */
export const ProfilePage: React.FC = () => {
  const { data: account, loading, error, reload } = useLive<Account>('/api/auth/me');
  const { reports } = usePort();
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const agent = user?.role === 'SHIPPING_AGENT';

  // One line for each vessel this agent has reported, with how many times
  const vessels = new Map<string, { name: string; imo: string; reports: number }>();
  reports.forEach((r) => {
    const seen = vessels.get(r.imo_number);
    vessels.set(r.imo_number, { name: seen?.name ?? r.vessel_name, imo: r.imo_number, reports: (seen?.reports ?? 0) + 1 });
  });

  return (
    <AppLayout pageTitle="Profile">
      {loading ? (
        <LoadingState label="Loading your profile…" />
      ) : !account ? (
        <Notice tone="bad" title="Profile could not be loaded">
          {error}
        </Notice>
      ) : (
        <>
          <PageHeader title={account.name} subtitle={account.company_name ?? undefined} />
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <Card>
              <SectionHeader
                title="Account"
                actions={
                  !editing && (
                    <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                      Edit
                    </Button>
                  )
                }
              />
              {editing ? (
                <DetailsForm account={account} onSaved={reload} onClose={() => setEditing(false)} />
              ) : (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
                <Stat label="Email" value={account.email} />
                <Stat label="Phone" value={account.phone} />
                <Stat label="Role" value={agent ? 'Shipping agent' : `Port authority, ${account.port_name ?? 'Rotterdam'}`} />
                <Stat label="Account" value={account.is_active ? 'Active' : 'Inactive'} />
                <Stat label="Member since" value={formatDate(account.created_at)} />
              </dl>
              )}
            </Card>
            <PasswordCard />
            {agent && (
            <Card>
              <SectionHeader title="Vessels you have reported" />
              {vessels.size === 0 ? (
                <p className="text-ink-2">None yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {[...vessels.values()].map((v) => (
                    <li key={v.imo} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                      <span>
                        <span className="font-semibold">{v.name}</span> <span className="num text-sm text-ink-2">{v.imo}</span>
                      </span>
                      <span className="num text-sm whitespace-nowrap text-ink-2">
                        {v.reports} {v.reports === 1 ? 'report' : 'reports'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            )}
          </div>
        </>
      )}
    </AppLayout>
  );
};
