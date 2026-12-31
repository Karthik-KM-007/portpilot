import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CloudLightning, Clock3, Wrench } from 'lucide-react';
import { usePort } from '../../context/PortContext';
import { PlanTimeline } from '../../components/ai/PlanTimeline';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Figures } from '../../components/ui/Figures';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Select } from '../../components/ui/Select';
import type { Plan } from '../../lib/ai';
import { errorText, useApi } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { berthOf } from '../../lib/port';

type Event = 'none' | 'storm' | 'crane' | 'late';

const hours = (value: number) => `${Math.round(value).toLocaleString()} h`;

export const PlannerView: React.FC = () => {
  const port = usePort();
  if (port.loading)
    return (
      <AppLayout pageTitle="Planner">
        <LoadingState label="Loading the planner…" />
      </AppLayout>
    );
  // With one or two ships there is nothing to plan, so start on the example
  const waiting = port.reports.filter((r) => r.status === 'ACCEPTED' && !berthOf(r, port.berths)).length;
  return <Planner startWithExample={waiting < 3} />;
};

const Planner: React.FC<{ startWithExample: boolean }> = ({ startWithExample }) => {
  const send = useApi();
  const { cranes } = usePort();
  const [example, setExample] = useState(startWithExample);
  const [event, setEvent] = useState<Event>('none');
  const [storm, setStorm] = useState({ starts_in: 0, hours: 12 });
  const [crane, setCrane] = useState('');
  const [late, setLate] = useState({ ship: '', hours: 12 });
  const [shown, setShown] = useState<'plan' | 'first'>('plan');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [used, setUsed] = useState<number | null>(null);

  const working = cranes.filter((c) => !['MAINTENANCE', 'CRITICAL'].includes(c.status));
  const brokenCrane = crane || working[0]?.crane_code;
  const lateShip = plan?.ships.some((s) => s.id === late.ship) ? late.ship : plan?.ships[0]?.id;
  const request = JSON.stringify({
    example,
    storm: event === 'storm' ? storm : null,
    broken_crane: event === 'crane' ? (brokenCrane ?? null) : null,
    late: event === 'late' && lateShip ? { ship: lateShip, hours: late.hours } : null,
  });

  useEffect(() => {
    let current = true;
    setBusy(true);
    send<Plan>('post', '/api/planner/plan', JSON.parse(request))
      .then((p) => {
        if (!current) return;
        setPlan(p);
        setError(null);
      })
      .catch((err) => current && setError(errorText(err, 'The plan could not be made.')))
      .finally(() => current && setBusy(false));
    return () => {
      current = false;
    };
  }, [request, send]);

  const keepPlan = async () => {
    setBusy(true);
    setError(null);
    try {
      setUsed((await send<{ ships: number }>('post', '/api/planner/use')).ships);
    } catch (err) {
      setError(errorText(err, 'The plan could not be saved.'));
    } finally {
      setBusy(false);
    }
  };

  const switchTo = (toExample: boolean) => {
    setExample(toExample);
    setEvent('none');
    setUsed(null);
  };

  const totals = plan?.totals;
  const saved = totals ? totals.first_come.waiting_hours - totals.plan.waiting_hours : 0;
  const share = totals?.first_come.waiting_hours ? Math.round((saved / totals.first_come.waiting_hours) * 100) : 0;
  const unmoved = JSON.stringify(totals?.kept) === JSON.stringify(totals?.plan);
  const slots = plan ? (shown === 'plan' ? plan.slots : plan.first_come_slots) : [];
  const names = new Map(plan?.ships.map((s) => [s.id, s]));
  const codes = new Map(plan?.berths.map((b) => [b.id, b.code]));

  return (
    <AppLayout pageTitle="Planner">
      <PageHeader
        title="Planner"
        subtitle="The AI gives every ship a berth and a time, in the order that keeps ships waiting least."
        actions={
          !example &&
          event === 'none' && (
            <Button loading={busy} disabled={!plan?.slots.length} onClick={keepPlan}>
              Use this plan
            </Button>
          )
        }
      />
      {error && (
        <Notice tone="bad" title="Something went wrong" className="mb-6">
          {error}
        </Notice>
      )}
      {used !== null && (
        <Notice tone="good" title="Plan saved" className="mb-6">
          {used === 1 ? 'The ship’s agent has' : `The agents of all ${used} ships have`} been told the berth and time. Give each ship its berth on the{' '}
          <Link to="/authority/berths" className="underline underline-offset-2">
            Berths page
          </Link>{' '}
          when it is due.
        </Notice>
      )}
      <div className="mb-6">
        <SegmentedControl
          label="Ships to plan"
          value={example ? 'example' : 'own'}
          onChange={(v) => switchTo(v === 'example')}
          options={[
            { value: 'own', label: 'Your ships' },
            { value: 'example', label: 'Example day' },
          ]}
        />
      </div>

      {!plan ? (
        !error && <LoadingState label="Planning…" />
      ) : plan.ships.length === 0 ? (
        <Card flush>
          <EmptyState
            title="No ships to plan"
            description="Accept an arrival report first, or try the example day."
            action={
              <Button variant="secondary" onClick={() => switchTo(true)}>
                Try the example day
              </Button>
            }
          />
        </Card>
      ) : (
        <div className={busy ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={busy}>
          <Figures
            items={[
              { label: 'Total waiting with the AI plan', value: hours(totals!.plan.waiting_hours), note: `longest wait ${hours(totals!.plan.longest_wait)}` },
              { label: 'First come, first served', value: hours(totals!.first_come.waiting_hours), note: `longest wait ${hours(totals!.first_come.longest_wait)}` },
              { label: 'Waiting saved', value: `${share}%`, note: `${hours(saved)} over ${plan.slots.length} ${plan.slots.length === 1 ? 'ship' : 'ships'}` },
            ]}
          />

          <Card className="mb-6">
            <SectionHeader title="What if" subtitle="Pick a problem and the plan rebuilds itself. Nothing in the port changes." />
            <SegmentedControl
              label="What if"
              value={event}
              onChange={setEvent}
              options={[
                { value: 'none', label: 'Normal day' },
                { value: 'storm', label: 'Storm', icon: <CloudLightning className="h-4 w-4" /> },
                { value: 'crane', label: 'Broken crane', icon: <Wrench className="h-4 w-4" /> },
                { value: 'late', label: 'Late ship', icon: <Clock3 className="h-4 w-4" /> },
              ]}
            />
            {event !== 'none' && (
              <div className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
                {event === 'storm' && (
                  <>
                    <Select
                      label="Starts"
                      id="starts"
                      value={storm.starts_in}
                      onChange={(e) => setStorm({ ...storm, starts_in: Number(e.target.value) })}
                      options={[0, 6, 12, 24].map((h) => ({ value: String(h), label: h ? `In ${h} hours` : 'Now' }))}
                    />
                    <Select
                      label="Lasts"
                      id="lasts"
                      value={storm.hours}
                      onChange={(e) => setStorm({ ...storm, hours: Number(e.target.value) })}
                      options={[6, 12, 24].map((h) => ({ value: String(h), label: `${h} hours` }))}
                    />
                  </>
                )}
                {event === 'crane' && (
                  <Select
                    label="Crane"
                    id="crane"
                    value={brokenCrane}
                    onChange={(e) => setCrane(e.target.value)}
                    options={working.map((c) => ({ value: c.crane_code, label: `${c.crane_code}${c.assigned_berth_code ? `, at ${c.assigned_berth_code}` : ''}` }))}
                  />
                )}
                {event === 'late' && (
                  <>
                    <Select
                      label="Ship"
                      id="ship"
                      value={lateShip}
                      onChange={(e) => setLate({ ...late, ship: e.target.value })}
                      options={plan.ships.map((s) => ({ value: s.id, label: s.name }))}
                    />
                    <Select
                      label="Late by"
                      id="late-by"
                      value={late.hours}
                      onChange={(e) => setLate({ ...late, hours: Number(e.target.value) })}
                      options={[6, 12, 24].map((h) => ({ value: String(h), label: `${h} hours` }))}
                    />
                  </>
                )}
              </div>
            )}
            {plan.changed && totals!.before && totals!.kept && (
              <p className="num mt-4 text-ink-2" aria-live="polite">
                {unmoved
                  ? `Total waiting goes from ${hours(totals!.before.waiting_hours)} to ${hours(totals!.kept.waiting_hours)}. The old plan is still the best one, so no ship is moved.`
                  : `If nothing is moved, ships wait ${hours(totals!.kept.waiting_hours)} in total and the longest wait is ${hours(totals!.kept.longest_wait)}. With the new plan it is ${hours(totals!.plan.waiting_hours)} in total and ${hours(totals!.plan.longest_wait)} at most.`}
              </p>
            )}
          </Card>

          <Card className="mb-6">
            <SectionHeader
              title="Timeline"
              actions={
                <SegmentedControl
                  label="Timeline shows"
                  value={shown}
                  onChange={setShown}
                  options={[
                    { value: 'plan', label: 'AI plan' },
                    { value: 'first', label: 'First come, first served' },
                  ]}
                />
              }
            />
            <PlanTimeline plan={plan} slots={slots} />
          </Card>
          {plan.no_berth.length > 0 && (
            <Notice tone="warn" title="No berth is large enough" className="mb-6">
              {plan.no_berth.join(', ')}
            </Notice>
          )}

          <Card flush>
            <div className="relative overflow-x-auto pt-2">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ship</th>
                    <th>Berth</th>
                    <th>From (UTC)</th>
                    <th>To (UTC)</th>
                    <th>Waits</th>
                    <th>Predicted time at the berth</th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((s) => {
                    const ship = names.get(s.ship);
                    return (
                      <tr key={s.ship}>
                        <td className="font-semibold text-ink">{ship?.name}</td>
                        <td className="num">{codes.get(s.berth)}</td>
                        <td className="num whitespace-nowrap">{formatDateTime(s.start_at, false)}</td>
                        <td className="num whitespace-nowrap">{formatDateTime(s.end_at, false)}</td>
                        <td className="num">{s.wait.toFixed(1)} h</td>
                        <td className="num">
                          {ship?.stay.hours.toFixed(0)} h, likely {ship?.stay.low.toFixed(0)} to {ship?.stay.high.toFixed(0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="mt-4 max-w-[80ch] text-sm text-ink-2">
            {plan.example
              ? 'The example ships are made up. Their time at the berth is predicted by the model trained on real ships.'
              : plan.ships.some((s) => s.overdue)
                ? 'Ships whose arrival time has passed are planned as if they are waiting outside now.'
                : ''}{' '}
            A berth with a broken crane works more slowly. One crowded day can save far more than an average one:{' '}
            <Link to="/authority/results" className="text-accent underline underline-offset-2">
              see what it saves on real ships
            </Link>
            .
          </p>
        </div>
      )}
    </AppLayout>
  );
};
