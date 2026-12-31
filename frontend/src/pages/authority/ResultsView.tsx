import React from 'react';
import { AppLayout } from '../../components/layout/AppLayout';
import { BarList } from '../../components/charts/BarList';
import { Card } from '../../components/ui/Card';
import { Figures } from '../../components/ui/Figures';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import type { Results, Saving } from '../../lib/ai';
import { useLive } from '../../lib/api';

const h = (value: number) => `${value.toFixed(1)} h`;
const change = (percent: number) =>
  Math.abs(percent) < 0.05 ? 'no change' : percent > 0 ? `${percent.toFixed(1)}% less` : `${Math.abs(percent).toFixed(1)}% more`;

/** Average wait under both ways of working, side by side for each level of traffic. */
const TrafficChart: React.FC<{ rows: (Saving & { traffic_percent: number })[] }> = ({ rows }) => {
  const max = Math.max(...rows.map((r) => Math.max(r.first.mean, r.plan.mean)));
  const bar = (value: number, colour: string, name: string) => (
    <div className="flex items-center gap-2.5">
      <span className="sr-only">{name}</span>
      <span className={`reveal-x h-4 rounded-r-[4px] ${colour}`} style={{ width: `calc((100% - 72px) * ${value / max})` }} />
      <span className="num text-sm">{h(value)}</span>
    </div>
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-chart-rest" /> First come, first served
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-chart-1" /> AI plan
        </span>
      </div>
      <ul className="space-y-5">
        {rows.map((r) => (
          <li key={r.traffic_percent} className="grid grid-cols-[112px_1fr] items-center gap-4">
            <div>
              <p className="num text-sm font-semibold">{r.traffic_percent === 100 ? 'As it was' : `${r.traffic_percent - 100}% busier`}</p>
              <p className="num text-sm text-ink-2">{change(r.saved_percent)}</p>
            </div>
            <div className="space-y-0.5">
              {bar(r.first.mean, 'bg-chart-rest', 'First come, first served')}
              {bar(r.plan.mean, 'bg-chart-1', 'AI plan')}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};

export const ResultsView: React.FC = () => {
  const { data, loading, error } = useLive<Results>('/api/ml/results', false);
  if (!data)
    return (
      <AppLayout pageTitle="Results">
        {loading ? (
          <LoadingState label="Loading results…" />
        ) : (
          <Notice tone="bad" title="Results could not be loaded">
            {error}
          </Notice>
        )}
      </AppLayout>
    );

  const { planning, stay, wait, long_wait } = data;
  const { total } = planning;
  const model = (tested: Results['wait']) => tested.compared.find((c) => c.used)!;
  const usual = (tested: Results['wait']) => tested.compared.find((c) => c.name.startsWith('The port'))!;

  return (
    <AppLayout pageTitle="Results">
      <PageHeader
        title="Results"
        subtitle={`Does the AI help? Tested on real ships from ${data.tested_on}, which it had never seen.`}
      />
      <Figures
        items={[
          { label: 'Waiting with the AI plan', value: change(total.saved_percent), note: 'than first come, first served' },
          { label: 'Average wait', value: h(total.plan.mean), note: `was ${h(total.first.mean)}` },
          { label: 'Ships replayed', value: planning.ships.toLocaleString(), note: `at ${planning.ports.length} real terminals` },
        ]}
      />

      <div className="mb-6 grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card>
          <SectionHeader title="Average wait for a berth" subtitle="The same real ships, also arriving faster to see what happens as the ports fill up" />
          <TrafficChart rows={planning.busier} />
          <p className="mt-5 border-t border-line pt-4 text-sm text-ink-2">
            If the AI knew each ship’s time at the berth exactly, it would save {(100 * (1 - total.perfect.mean / total.first.mean)).toFixed(1)}%. The gap is
            what better predictions could still win.
          </p>
        </Card>
        <Card flush>
          <h2 className="px-5 pt-5 text-lg font-bold">Terminal by terminal</h2>
          <div className="relative overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Terminal</th>
                  <th>Ships</th>
                  <th>First come</th>
                  <th>AI plan</th>
                  <th>Waiting</th>
                </tr>
              </thead>
              <tbody>
                {planning.ports.map((p) => (
                  <tr key={p.port_code}>
                    <td className="font-semibold text-ink">{p.name}</td>
                    <td className="num">{p.ships}</td>
                    <td className="num whitespace-nowrap">{h(p.first.mean)}</td>
                    <td className="num whitespace-nowrap">{h(p.plan.mean)}</td>
                    <td className="num whitespace-nowrap">{change(p.saved_percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <h2 className="hull mb-4 text-2xl">How good are the predictions?</h2>
      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        {(
          [
            ['Time at the berth', stay],
            ['Wait for a berth', wait],
          ] as const
        ).map(([title, tested]) => (
          <Card key={title}>
            <SectionHeader
              title={title}
              subtitle={`XGBoost misses by ${h(model(tested).mae)} on average. The port's usual value misses by ${h(usual(tested).mae)}.`}
            />
            <BarList
              ariaLabel={`Average miss in hours, ${title.toLowerCase()}`}
              items={tested.compared.map((c) => ({ id: c.name, label: c.name, sublabel: c.used ? 'used in the app' : undefined, value: c.mae, display: h(c.mae), details: [`Half the misses are under ${h(c.median_error)}`, `R² ${c.r2}`] }))}
            />
            <p className="mt-5 border-t border-line pt-4 text-sm text-ink-2">
              Bars show the average miss, so shorter is better. The likely range held for {Math.round(tested.in_range_percent)}% of ships.
            </p>
          </Card>
        ))}
      </div>

      <h2 className="hull mb-4 text-2xl">What matters most to the AI?</h2>
      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        {(
          [
            ['Time at the berth', stay],
            ['Wait for a berth', wait],
          ] as const
        ).map(([title, tested]) => (
          <Card key={title}>
            <SectionHeader title={title} subtitle="How many hours each fact moves the answer, on average" />
            <BarList
              ariaLabel={`What matters most, ${title.toLowerCase()}`}
              items={tested.importance.slice(0, 6).map((f) => ({ id: f.feature, label: f.label, value: f.hours, display: h(f.hours) }))}
            />
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <SectionHeader title="Will a ship wait over a day?" subtitle="What the AI said, and how often it really happened" />
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Chance given</th>
                <th>Ships</th>
                <th>Really waited over a day</th>
              </tr>
            </thead>
            <tbody>
              {long_wait.checked.map((c) => (
                <tr key={c.said}>
                  <td className="num">{c.said}</td>
                  <td className="num">{c.ships.toLocaleString()}</td>
                  <td className="num font-semibold text-ink">{Math.round(c.happened_percent)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <SectionHeader title="How this was tested" />
        <ul className="max-w-[80ch] list-disc space-y-2 pl-5 text-ink-2">
          <li>
            The models learned from {data.train.toLocaleString()} ships that arrived from {data.learned_from}, and were tested on the {data.test.toLocaleString()} that
            came after.
          </li>
          <li>Each ship arrives and stays as long as it really did. Only the order at the berths is decided again, once by arrival and once by the AI.</li>
          <li>
            The records give the day a ship left but not the hour, so the hour is drawn at random and the test is run {planning.runs} times.
          </li>
          <li>Tides and booked time slots are not in the records. They make real waits longer than the ones here, and hard to predict. Wind, waves and rain were tried and did not help.</li>
          <li>Source: {data.source}.</li>
        </ul>
      </Card>
    </AppLayout>
  );
};
