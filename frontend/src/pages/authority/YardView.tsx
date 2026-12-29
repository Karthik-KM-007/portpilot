import React, { useState } from 'react';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { OccupancyChart } from '../../components/charts/OccupancyChart';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { Meter } from '../../components/ui/Meter';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { errorText, useApi } from '../../lib/api';
import { YARD_LIMIT, yardStatus, yardTotals, type YardBlock } from '../../lib/port';

/** Dry boxes can go in any dry or buffer block. Reefers, dangerous cargo and empties must stay put. */
const isInterchangeable = (b: YardBlock) => /dry|transshipment/i.test(b.cargo_type);

/** Brings the interchangeable blocks to the same share of capacity, without losing a box to rounding. */
const planLevelling = (blocks: YardBlock[]) => {
  const pool = blocks.filter(isInterchangeable);
  const { used, percent } = yardTotals(pool);
  let left = used;
  return pool.map((block, i) => {
    const target = i === pool.length - 1 ? left : Math.round((block.capacity_teu * percent) / 100);
    left -= target;
    return { block, target };
  });
};

export const YardView: React.FC = () => {
  const { yard, loading, error, reload } = usePort();
  const send = useApi();
  const [editing, setEditing] = useState<YardBlock | null>(null);
  const [amount, setAmount] = useState('');
  const [levelling, setLevelling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const plan = planLevelling(yard);
  const uneven = plan.some(({ block, target }) => Math.abs(block.current_occupancy_teu - target) > 1);
  const totals = yardTotals(yard);

  const store = async (changes: { block: YardBlock; target: number }[]) => {
    setSaving(true);
    setProblem('');
    try {
      for (const { block, target } of changes) {
        await send('patch', `/api/resources/yard/${block.id}`, {
          current_occupancy_teu: target,
          status: yardStatus((target / block.capacity_teu) * 100),
        });
      }
      setEditing(null);
      setLevelling(false);
    } catch (err) {
      setProblem(errorText(err, 'The change could not be saved.'));
    } finally {
      await reload();
      setSaving(false);
    }
  };

  const saveCount = () => {
    const target = Number(amount);
    if (!editing) return;
    if (amount === '' || !Number.isInteger(target) || target < 0 || target > editing.capacity_teu) {
      setProblem(`Enter a whole number from 0 to ${editing.capacity_teu.toLocaleString()}.`);
      return;
    }
    store([{ block: editing, target }]);
  };

  if (loading)
    return (
      <AppLayout pageTitle="Yard">
        <LoadingState label="Loading the yard…" />
      </AppLayout>
    );

  return (
    <AppLayout pageTitle="Yard">
      <PageHeader
        title="Container yard"
        subtitle={`${totals.used.toLocaleString()} of ${totals.capacity.toLocaleString()} TEU stacked.`}
        badge={`${Math.round(totals.percent)}% in use.`}
        actions={
          <Button
            variant={uneven ? 'primary' : 'secondary'}
            disabled={!uneven}
            onClick={() => {
              setProblem('');
              setLevelling(true);
            }}
          >
            {uneven ? 'Level dry blocks' : 'Dry blocks are level'}
          </Button>
        }
      />
      {error && (
        <Notice tone="bad" title="The yard could not be loaded" className="mb-6">
          {error}
        </Notice>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <Card>
          <SectionHeader title="How full each block is" />
          <OccupancyChart
            blocks={yard.map((b) => ({
              code: b.block_code,
              type: b.cargo_type,
              density: b.density_percent,
              current: b.current_occupancy_teu,
              capacity: b.capacity_teu,
            }))}
            threshold={YARD_LIMIT}
            ariaLabel="Yard occupancy by block"
          />
        </Card>

        <Card>
          <SectionHeader title="Blocks" />
          <ul className="divide-y divide-line">
            {yard.map((b) => (
              <li key={b.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div>
                    <p className="font-semibold">
                      {b.block_code} <span className="font-normal text-ink-2">{b.cargo_type}</span>
                    </p>
                    <p className="num text-sm text-ink-2">
                      {b.current_occupancy_teu.toLocaleString()} of {b.capacity_teu.toLocaleString()} TEU, {b.density_percent}%
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <StatusBadge status={b.status} size="sm" />
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Update count for ${b.block_code}`}
                      onClick={() => {
                        setAmount(String(b.current_occupancy_teu));
                        setProblem('');
                        setEditing(b);
                      }}
                    >
                      Update count
                    </Button>
                  </div>
                </div>
                <div className="mt-2">
                  <Meter value={b.density_percent} label={`${b.block_code} occupancy`} tone={b.density_percent >= YARD_LIMIT ? 'warn' : 'accent'} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Update ${editing?.block_code ?? ''}`}
        description={`${editing?.cargo_type ?? ''}, room for ${editing?.capacity_teu.toLocaleString() ?? ''} TEU.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={saveCount}>
              Save count
            </Button>
          </>
        }
      >
        <Input
          label="TEU in the block now"
          id="yard-count"
          type="number"
          min={0}
          max={editing?.capacity_teu}
          value={amount}
          error={problem || undefined}
          onChange={(e) => {
            setAmount(e.target.value);
            setProblem('');
          }}
        />
      </Dialog>

      <Dialog
        open={levelling}
        onClose={() => setLevelling(false)}
        title="Level the dry blocks"
        description="Dry and buffer blocks end up equally full. Reefer, dangerous and empty blocks stay as they are. Save this once the boxes have been moved."
        actions={
          <>
            <Button variant="secondary" onClick={() => setLevelling(false)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={() => store(plan)}>
              Record moves
            </Button>
          </>
        }
      >
        <table className="data-table">
          <thead>
            <tr>
              <th className="!pl-0">Block</th>
              <th>Now</th>
              <th>After</th>
              <th className="!pr-0">Move</th>
            </tr>
          </thead>
          <tbody>
            {plan.map(({ block, target }) => {
              const change = target - block.current_occupancy_teu;
              return (
                <tr key={block.id} className="num">
                  <td className="!pl-0 font-semibold text-ink">{block.block_code}</td>
                  <td>{block.current_occupancy_teu.toLocaleString()}</td>
                  <td>{target.toLocaleString()}</td>
                  <td className="!pr-0">{change === 0 ? 'None' : `${Math.abs(change).toLocaleString()} ${change > 0 ? 'in' : 'out'}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {problem && (
          <Notice tone="bad" className="mt-4">
            {problem}
          </Notice>
        )}
      </Dialog>
    </AppLayout>
  );
};
