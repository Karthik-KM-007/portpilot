import React from 'react';
import { Link } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { useLive } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { KEEL_CLEARANCE, planAllocations, type Allocation, type PlannedBerth } from '../../lib/port';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import { SectionHeader } from '../ui/SectionHeader';
import { useBerthActions } from './useBerthActions';

/** Matches accepted vessels to free berths: by the plan in use, then by length, depth and arrival time. */
export const AllocationPlan: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { reports, berths } = usePort();
  const { busy, error, allocate } = useBerthActions();
  const planned = useLive<PlannedBerth[]>('/api/planner/current').data;
  const plan = planAllocations(reports, berths, planned ?? []);
  const ready = plan.filter((p): p is Allocation & { berth: NonNullable<Allocation['berth']> } => p.berth !== null);

  return (
    <Card className={className}>
      <SectionHeader
        title="Waiting for a berth"
        subtitle={`Matched by quay length, and by depth with ${KEEL_CLEARANCE} m under the keel. Ships in the plan you used keep to it.`}
        actions={
          ready.length > 1 && (
            <Button size="sm" loading={busy} onClick={() => allocate(ready)}>
              Allocate all {ready.length}
            </Button>
          )
        }
      />
      {error && (
        <Notice tone="bad" title="Not saved" className="mb-4">
          {error}
        </Notice>
      )}
      {plan.length === 0 ? (
        <p className="text-ink-2">Every accepted vessel has a berth.</p>
      ) : (
        <ul className="divide-y divide-line">
          {plan.map(({ report, berth, reason }) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 basis-60">
                <Link to={`/authority/vessels/${report.id}`} className="font-semibold underline-offset-4 hover:text-accent hover:underline">
                  {report.vessel_name}
                </Link>
                <span className="num text-sm text-ink-2">, ETA {formatDateTime(report.eta, false)}</span>
                <p className="num text-sm text-ink-2">{reason}.</p>
              </div>
              {berth && (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => allocate([{ report, berth }])}>
                  Allocate {berth.berth_code}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
