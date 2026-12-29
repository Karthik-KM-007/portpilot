import React, { useState } from 'react';
import axios from 'axios';
import { AppLayout } from '../../components/layout/AppLayout';
import { BarList } from '../../components/charts/BarList';
import { MonthChart } from '../../components/charts/MonthChart';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Figures } from '../../components/ui/Figures';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { Select } from '../../components/ui/Select';
import { useAuth } from '../../context/AuthContext';
import { API, errorText, useLive } from '../../lib/api';
import { formatDate } from '../../lib/format';

interface Totals {
  calls: number;
  median_wait_hours: number | null;
  long_wait_percent: number | null;
  median_stay_hours: number | null;
  teu: number;
}

interface Summary {
  source: string;
  long_wait_hours: number;
  total: Totals;
  ports: (Totals & { code: string; name: string; state: string })[];
  months: (Totals & { month: number })[];
}

interface Calls {
  total: number;
  calls: {
    id: number;
    port: string;
    berth: string;
    imo_number: string | null;
    trade: string;
    departed_on: string;
    wait_hours: number;
    stay_hours: number;
    teu: number;
  }[];
}

type Trade = 'ALL' | 'INTERNATIONAL' | 'COASTAL';
type Sort = 'latest' | 'wait' | 'stay' | 'teu';
type Measure = 'median_wait_hours' | 'median_stay_hours';

const SIZE = 15;
/** Fewer calls than this are too few to call anything typical */
const ENOUGH = 20;
const hours = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)} h`);

export const RecordsView: React.FC = () => {
  const { token } = useAuth();
  const [port, setPort] = useState('');
  const [trade, setTrade] = useState<Trade>('ALL');
  const [measure, setMeasure] = useState<Measure>('median_wait_hours');
  const [sort, setSort] = useState<Sort>('latest');
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const filters = new URLSearchParams();
  if (port) filters.set('port', port);
  if (trade !== 'ALL') filters.set('trade', trade);
  // These records are from 2025 and never change, so they are not refreshed
  const summary = useLive<Summary>(`/api/records/summary?${filters}`, false);
  const calls = useLive<Calls>(`/api/records/calls?${filters}&sort=${sort}&page=${page}&size=${SIZE}`, false);

  const download = async () => {
    setSaving(true);
    setProblem(null);
    try {
      const { data } = await axios.get<Blob>(`${API}/api/records/calls.csv?${filters}`, {
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token}` },
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(data);
      link.download = 'port-calls-2025.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch (err) {
      setProblem(errorText(err, 'The file could not be made.'));
    } finally {
      setSaving(false);
    }
  };

  if (!summary.data)
    return (
      <AppLayout pageTitle="Port records">
        {summary.loading ? (
          <LoadingState label="Loading port records…" />
        ) : (
          <Notice tone="bad" title="Port records could not be loaded">
            {summary.error}
          </Notice>
        )}
      </AppLayout>
    );

  const { total, ports, months, long_wait_hours } = summary.data;
  const chosen = ports.find((p) => p.code === port);
  const pages = Math.max(1, Math.ceil((calls.data?.total ?? 0) / SIZE));
  const what = measure === 'median_wait_hours' ? 'wait for a berth' : 'time alongside';

  return (
    <AppLayout pageTitle="Port records">
      <PageHeader
        title="Port records"
        subtitle="Real container ship calls at 20 terminals in Brazil during 2025, as published by the country's waterways agency."
        actions={
          <Button variant="secondary" loading={saving} onClick={download}>
            Download as CSV
          </Button>
        }
      />
      {(problem || summary.error || calls.error) && (
        <Notice tone="bad" title="Something went wrong" className="mb-6">
          {problem ?? summary.error ?? calls.error}
        </Notice>
      )}

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-80">
          <Select
            aria-label="Terminal"
            id="terminal"
            value={port}
            onChange={(e) => {
              setPort(e.target.value);
              setPage(1);
            }}
            options={[{ value: '', label: 'All terminals' }, ...ports.map((p) => ({ value: p.code, label: `${p.name}, ${p.state}` }))]}
          />
        </div>
        <SegmentedControl
          label="Trade"
          value={trade}
          onChange={(t) => {
            setTrade(t);
            setPort('');
            setPage(1);
          }}
          options={[
            { value: 'ALL', label: 'All trade' },
            { value: 'INTERNATIONAL', label: 'International' },
            { value: 'COASTAL', label: 'Coastal' },
          ]}
        />
      </div>

      <Figures
        items={[
          { label: 'Ship calls', value: total.calls.toLocaleString(), note: chosen?.name ?? `${ports.length} terminals` },
          { label: 'Typical wait', value: hours(total.median_wait_hours), note: 'half waited less' },
          { label: `Waited over ${long_wait_hours} h`, value: total.long_wait_percent === null ? '—' : `${total.long_wait_percent}%`, note: 'of all calls' },
          { label: 'Typical time alongside', value: hours(total.median_stay_hours), note: 'half stayed less' },
        ]}
      />

      <div className="mb-4">
        <SegmentedControl
          label="Charts show"
          value={measure}
          onChange={setMeasure}
          options={[
            { value: 'median_wait_hours', label: 'Wait for a berth' },
            { value: 'median_stay_hours', label: 'Time alongside' },
          ]}
        />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <SectionHeader title={`Typical ${what} by month`} subtitle={`Median hours in 2025, ${chosen?.name ?? 'all terminals'}`} />
          <MonthChart
            ariaLabel={`Median ${what} by month`}
            unit="h"
            months={months.map((m) => ({
              month: m.month,
              value: m[measure],
              details: [`${m.calls.toLocaleString()} calls`, `${m.teu.toLocaleString()} TEU`],
            }))}
          />
        </Card>
        <Card>
          <SectionHeader title={`Typical ${what} by terminal`} subtitle={`Median hours in 2025, longest first. Terminals with at least ${ENOUGH} calls`} />
          <div className="max-h-[330px] overflow-y-auto pr-2" tabIndex={0} role="region" aria-label="Terminals, scrollable">
            <BarList
              ariaLabel={`Median ${what} by terminal`}
              items={ports
                .filter((p) => p.calls >= ENOUGH)
                .sort((a, b) => (b[measure] ?? 0) - (a[measure] ?? 0))
                .map((p) => ({
                  id: p.code,
                  label: p.name,
                  sublabel: `${p.calls.toLocaleString()} calls`,
                  value: p[measure] ?? 0,
                  display: hours(p[measure]),
                }))}
            />
          </div>
        </Card>
      </div>

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-2">
          <h2 className="text-lg font-bold">
            Every call <span className="num font-normal text-ink-3">{calls.data?.total.toLocaleString()}</span>
          </h2>
          <SegmentedControl
            label="Order"
            value={sort}
            onChange={(s) => {
              setSort(s);
              setPage(1);
            }}
            options={[
              { value: 'latest', label: 'Latest' },
              { value: 'wait', label: 'Longest wait' },
              { value: 'stay', label: 'Longest stay' },
              { value: 'teu', label: 'Most cargo' },
            ]}
          />
        </div>
        <div className="relative overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Terminal</th>
                <th>Ship (IMO)</th>
                <th>Trade</th>
                <th>Departed</th>
                <th>Waited</th>
                <th>Alongside</th>
                <th>Containers</th>
              </tr>
            </thead>
            <tbody>
              {(calls.data?.calls ?? []).map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="font-semibold text-ink">{c.port}</span>, {c.berth}
                  </td>
                  <td className="num">{c.imo_number ?? 'Not given'}</td>
                  <td>{c.trade === 'COASTAL' ? 'Coastal' : 'International'}</td>
                  <td className="num whitespace-nowrap">{formatDate(c.departed_on)}</td>
                  <td className="num whitespace-nowrap">{hours(c.wait_hours)}</td>
                  <td className="num whitespace-nowrap">{hours(c.stay_hours)}</td>
                  <td className="num whitespace-nowrap">{Math.round(c.teu).toLocaleString()} TEU</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
          <span className="num text-sm text-ink-2">
            Page {page.toLocaleString()} of {pages.toLocaleString()}
          </span>
          <span className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </span>
        </div>
      </Card>
      <p className="mt-4 text-sm text-ink-2">
        Source:{' '}
        <a
          href="https://www.gov.br/antaq/pt-br/assuntos/estatistica"
          target="_blank"
          rel="noreferrer"
          className="text-accent underline underline-offset-2"
        >
          {summary.data.source}
        </a>
        . Waiting is the time from arrival to coming alongside.
      </p>
    </AppLayout>
  );
};
