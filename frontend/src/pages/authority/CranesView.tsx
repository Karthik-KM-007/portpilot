import React, { useState } from 'react';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { BarList } from '../../components/charts/BarList';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Select } from '../../components/ui/Select';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { errorText, useApi } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { isCraneReady, type CraneRecord } from '../../lib/port';

export const CranesView: React.FC = () => {
  const { cranes, berths, loading, error, reload } = usePort();
  const send = useApi();
  const [editing, setEditing] = useState<CraneRecord | null>(null);
  const [form, setForm] = useState({ status: '', berth: '', speed: '' });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const edit = (c: CraneRecord) => {
    setForm({ status: c.status, berth: c.assigned_berth_code ?? '', speed: String(c.moves_per_hour) });
    setProblem('');
    setEditing(c);
  };

  const save = async () => {
    const speed = Number(form.speed);
    if (!editing) return;
    if (form.speed === '' || !Number.isInteger(speed) || speed < 0 || speed > 100) {
      setProblem('Enter a whole number of moves an hour, from 0 to 100.');
      return;
    }
    setSaving(true);
    try {
      await send('patch', `/api/resources/cranes/${editing.id}`, {
        status: form.status,
        assigned_berth_code: form.berth,
        moves_per_hour: speed,
      });
      await reload();
      setEditing(null);
    } catch (err) {
      setProblem(errorText(err, 'The change could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <AppLayout pageTitle="Cranes">
        <LoadingState label="Loading cranes…" />
      </AppLayout>
    );

  return (
    <AppLayout pageTitle="Cranes">
      <PageHeader
        title="Quay cranes"
        subtitle="Move a crane to another berth, or take it out of service."
        badge={`${cranes.filter(isCraneReady).length} of ${cranes.length} in service.`}
      />
      {error && (
        <Notice tone="bad" title="Cranes could not be loaded" className="mb-6">
          {error}
        </Notice>
      )}

      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card flush>
          <div className="relative overflow-x-auto pt-2">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Crane</th>
                  <th>Berth</th>
                  <th>Reach</th>
                  <th>Safe load</th>
                  <th>Status</th>
                  <th>Updated (UTC)</th>
                  <th>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cranes.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div className="font-semibold text-ink">{c.crane_code}</div>
                      <div className="text-sm whitespace-nowrap">{c.crane_type}</div>
                    </td>
                    <td className="font-semibold text-ink">{c.assigned_berth_code || 'None'}</td>
                    <td className="num whitespace-nowrap">{c.max_reach_rows}</td>
                    <td className="num whitespace-nowrap">{c.safe_working_load_tons.replace(/ ton$/i, ' t')}</td>
                    <td>
                      <StatusBadge status={c.status} size="sm" />
                    </td>
                    <td className="num whitespace-nowrap">{formatDateTime(c.updated_at, false)}</td>
                    <td className="text-right">
                      <Button variant="secondary" size="sm" aria-label={`Change ${c.crane_code}`} onClick={() => edit(c)}>
                        Change
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <SectionHeader title="Speed" subtitle="Moves an hour, as recorded" />
          <BarList
            ariaLabel="Moves per hour by crane"
            items={cranes.map((c) => ({
              id: c.id,
              label: c.crane_code,
              sublabel: c.assigned_berth_code || 'No berth',
              value: c.moves_per_hour,
              display: String(c.moves_per_hour),
              details: [c.name],
            }))}
          />
        </Card>
      </div>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={`Change ${editing?.crane_code ?? ''}`}
        description={editing?.name}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button loading={saving} onClick={save}>
              Save crane
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Status"
            id="crane-status"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            options={[
              { value: 'AVAILABLE', label: 'Available' },
              { value: 'IN_USE', label: 'In use' },
              { value: 'OPTIMAL', label: 'Optimal' },
              { value: 'MAINTENANCE', label: 'Maintenance' },
            ]}
          />
          <Select
            label="Berth"
            id="crane-berth"
            value={form.berth}
            onChange={(e) => setForm({ ...form, berth: e.target.value })}
            options={[{ value: '', label: 'No berth' }, ...berths.map((b) => ({ value: b.berth_code, label: b.name }))]}
          />
          <Input
            label="Moves an hour"
            id="crane-speed"
            type="number"
            min={0}
            max={100}
            value={form.speed}
            error={problem || undefined}
            onChange={(e) => {
              setForm({ ...form, speed: e.target.value });
              setProblem('');
            }}
          />
        </div>
      </Dialog>
    </AppLayout>
  );
};
