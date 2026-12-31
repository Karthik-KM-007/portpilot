import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useLive } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { stepNote, stepTitle, type HistoryEntry } from '../../lib/history';
import type { Prediction } from '../../lib/ai';
import { vesselAt } from '../../lib/port';

type Kind = 'REPORT' | 'PORT' | 'PREDICTION';

interface Entry {
  key: string;
  at: string;
  kind: Kind;
  text: string;
  detail: string;
  to?: string;
}

const words = (status: string) =>
  ({ BERTHED: 'alongside', COMPLETED: 'departed' })[status] ?? status.replace(/_/g, ' ').toLowerCase();

export const HistoryView: React.FC = () => {
  const { berths, cranes, yard, loading } = usePort();
  const steps = useLive<HistoryEntry[]>('/api/reports/history?limit=500');
  const logs = useLive<Prediction[]>('/api/ml/predictions?limit=100');
  const [filter, setFilter] = useState<'ALL' | Kind>('ALL');

  if (loading || steps.loading || logs.loading)
    return (
      <AppLayout pageTitle="History">
        <LoadingState label="Loading history…" />
      </AppLayout>
    );

  const entries: Entry[] = [
    ...(steps.data ?? []).map((h) => ({
      key: `step-${h.id}`,
      at: h.created_at,
      kind: 'REPORT' as const,
      text: `${h.vessel_name}: ${stepTitle(h).charAt(0).toLowerCase()}${stepTitle(h).slice(1)}`,
      detail: [h.report_number, h.changed_by_name, stepNote(h)].filter(Boolean).join(', '),
      to: `/authority/vessels/${h.report_id}`,
    })),
    ...berths.map((b) => ({
      key: `berth-${b.id}`,
      at: b.updated_at,
      kind: 'PORT' as const,
      text: `${b.berth_code} last updated`,
      detail: vesselAt(b) ? `${vesselAt(b)}, ${b.status === 'IN_USE' ? 'alongside' : 'expected'}` : `No vessel, ${words(b.status)}`,
      to: '/authority/berths',
    })),
    ...cranes.map((c) => ({
      key: `crane-${c.id}`,
      at: c.updated_at,
      kind: 'PORT' as const,
      text: `${c.crane_code} last updated`,
      detail: `${words(c.status)}, ${c.assigned_berth_code || 'no berth'}`,
      to: '/authority/cranes',
    })),
    ...yard.map((y) => ({
      key: `yard-${y.id}`,
      at: y.updated_at,
      kind: 'PORT' as const,
      text: `${y.block_code} last counted`,
      detail: `${y.current_occupancy_teu.toLocaleString()} TEU, ${y.density_percent}% full`,
      to: '/authority/yard',
    })),
    ...(logs.data ?? []).map((l) => ({
      key: `prediction-${l.id}`,
      at: l.created_at,
      kind: 'PREDICTION' as const,
      text: `Wait predicted for ${l.vessel_name}`,
      detail: [`${l.predicted_waiting_time_hours} h`, l.predicted_stay_hours !== null && `${l.predicted_stay_hours} h at the berth`].filter(Boolean).join(', '),
    })),
  ].sort((a, b) => b.at.replace('T', ' ').localeCompare(a.at.replace('T', ' ')));

  const shown = entries.filter((e) => filter === 'ALL' || e.kind === filter);

  return (
    <AppLayout pageTitle="History">
      <PageHeader
        title="History"
        subtitle="Every step of every report, newest first. Berths, cranes and yard blocks show their latest change only."
      />
      {steps.error && (
        <Notice tone="bad" title="Report history could not be loaded" className="mb-6">
          {steps.error}
        </Notice>
      )}
      {logs.error && (
        <Notice tone="bad" title="Predictions could not be loaded" className="mb-6">
          {logs.error}
        </Notice>
      )}
      <div className="mb-4">
        <SegmentedControl
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'REPORT', label: 'Reports' },
            { value: 'PORT', label: 'Berths, cranes, yard' },
            { value: 'PREDICTION', label: 'Predictions' },
          ]}
        />
      </div>
      <Card flush>
        {shown.length === 0 ? (
          <EmptyState title="Nothing recorded yet" description="Activity appears here as soon as it is saved." />
        ) : (
          <ol className="divide-y divide-line">
            {shown.map((e) => (
              <li key={e.key} className="flex flex-col gap-x-8 px-5 py-3 sm:flex-row">
                <time className="num w-44 shrink-0 text-ink-2">{formatDateTime(e.at)}</time>
                <div className="min-w-0">
                  {e.to ? (
                    <Link to={e.to} className="font-semibold underline-offset-4 hover:text-accent hover:underline">
                      {e.text}
                    </Link>
                  ) : (
                    <span className="font-semibold">{e.text}</span>
                  )}
                  <p className="num text-sm text-ink-2">{e.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </AppLayout>
  );
};
