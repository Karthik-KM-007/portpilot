import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { berthOf, fits, isFree, vesselAt, type Berth } from '../../lib/port';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Notice } from '../ui/Notice';
import { Select } from '../ui/Select';
import { Stat } from '../ui/Stat';
import { StatusBadge } from '../ui/StatusBadge';
import { useBerthActions } from './useBerthActions';

/** One berth: its particulars, who is there, and what can be done with it. */
export const BerthPanel: React.FC<{ berth: Berth }> = ({ berth }) => {
  const { reports, berths, cranes } = usePort();
  const { busy, error, allocate, markAlongside, release, setClosed } = useBerthActions();
  const [dialog, setDialog] = useState<'allocate' | 'release' | null>(null);
  const [choice, setChoice] = useState('');

  const vessel = vesselAt(berth);
  const report = reports.find((r) => berthOf(r, [berth]));
  const alongside = berth.status === 'IN_USE';
  const candidates = reports.filter((r) => r.status === 'ACCEPTED' && !berthOf(r, berths) && fits(r, berth));
  const chosen = candidates.find((r) => String(r.id) === choice) ?? candidates[0];
  const here = cranes.filter((c) => c.assigned_berth_code === berth.berth_code).map((c) => c.crane_code);
  const status = vessel ? (alongside ? 'In use' : 'Incoming') : isFree(berth) ? 'Available' : berth.status;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <h2 className="hull text-2xl leading-8">{berth.name}</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <StatusBadge status={status} />
            {report ? (
              <Link to={`/authority/vessels/${report.id}`} className="font-semibold text-accent underline-offset-4 hover:underline">
                {vessel}
              </Link>
            ) : (
              vessel && <span className="font-semibold">{vessel}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {vessel && !alongside && (
            <Button loading={busy} onClick={() => markAlongside(berth)}>
              Mark alongside
            </Button>
          )}
          {vessel && (
            <Button variant="secondary" disabled={busy} onClick={() => setDialog('release')}>
              {alongside ? 'Mark departed' : 'Withdraw berth'}
            </Button>
          )}
          {!vessel && isFree(berth) && (
            <>
              <Button disabled={busy} onClick={() => setDialog('allocate')}>
                Allocate a vessel
              </Button>
              <Button variant="secondary" loading={busy} onClick={() => setClosed(berth, true)}>
                Close for maintenance
              </Button>
            </>
          )}
          {!vessel && !isFree(berth) && (
            <Button loading={busy} onClick={() => setClosed(berth, false)}>
              Reopen berth
            </Button>
          )}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        <Stat label="Quay length" value={`${berth.length_meters} m`} />
        <Stat label="Water depth" value={`${berth.depth_meters} m`} />
        <Stat label="Bollards" value={berth.bollards} />
        <Stat label="Cranes" value={here.length ? here.join(', ') : 'None assigned'} />
      </dl>
      {error && (
        <Notice tone="bad" title="Not saved" className="mt-4">
          {error}
        </Notice>
      )}

      <Dialog
        open={dialog === 'allocate'}
        onClose={() => setDialog(null)}
        title={`Allocate ${berth.berth_code}`}
        description={
          candidates.length
            ? 'Accepted vessels without a berth that fit this one.'
            : 'No accepted vessel without a berth fits here. Accept an arrival report first, or free a larger berth.'
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            {chosen && (
              <Button
                loading={busy}
                onClick={async () => {
                  await allocate([{ report: chosen, berth }]);
                  setDialog(null);
                }}
              >
                Allocate berth
              </Button>
            )}
          </>
        }
      >
        {chosen && (
          <Select
            label="Vessel"
            id={`vessel-${berth.id}`}
            value={String(chosen.id)}
            onChange={(e) => setChoice(e.target.value)}
            options={candidates.map((r) => ({
              value: String(r.id),
              label: `${r.vessel_name}, ${r.vessel_length ?? '?'} m, draws ${r.vessel_draft ?? '?'} m`,
            }))}
          />
        )}
      </Dialog>

      <Dialog
        open={dialog === 'release'}
        onClose={() => setDialog(null)}
        title={alongside ? `${vessel} has departed?` : `Withdraw ${berth.berth_code}?`}
        description={
          alongside
            ? `The arrival is recorded as completed and ${berth.berth_code} becomes free.`
            : `${vessel} loses this berth and goes back to the list of vessels waiting for one.`
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                await release(berth);
                setDialog(null);
              }}
            >
              {alongside ? 'Mark departed' : 'Withdraw berth'}
            </Button>
          </>
        }
      />
    </div>
  );
};
