import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { BarList } from '../../components/charts/BarList';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Stat } from '../../components/ui/Stat';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useLive } from '../../lib/api';
import { modelReady, type ModelMetrics } from '../../lib/model';
import { formatDateTime } from '../../lib/format';
import { berthCode, berthOf, isFree, isOpen, type PredictionLog } from '../../lib/port';
import { usePredict } from '../../lib/usePredict';

export const PredictionsView: React.FC = () => {
  const { reports, berths, loading } = usePort();
  const logs = useLive<PredictionLog[]>('/api/ml/predictions?limit=100');
  const [model, setModel] = useState<ModelMetrics | null>(null);
  const { predict, busy, error, inputs } = usePredict();

  useEffect(() => {
    modelReady().then(setModel, () => undefined);
  }, []);

  if (loading || logs.loading)
    return (
      <AppLayout pageTitle="Predictions">
        <LoadingState label="Loading predictions…" />
      </AppLayout>
    );

  // A vessel that is already alongside is no longer waiting
  const open = reports.filter((r) => isOpen(r) && r.status !== 'BERTHED').sort((a, b) => a.eta.localeCompare(b.eta));
  const latest = open.flatMap((report) => {
    const log = logs.data
      ?.filter((l) => l.report_id === report.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)[0];
    return log ? [{ report, log }] : [];
  });
  const synthetic = model?.dataset_info.provenance.includes('SYNTHETIC');

  return (
    <AppLayout pageTitle="Predictions">
      <PageHeader
        title="Predictions"
        subtitle="How long each vessel is likely to wait for a berth, from the port's records as they stand."
        actions={
          <Button
            loading={busy}
            disabled={open.length === 0}
            onClick={async () => {
              await predict(open);
              await logs.reload();
            }}
          >
            Run for {open.length} {open.length === 1 ? 'vessel' : 'vessels'}
          </Button>
        }
      />
      {(error || logs.error) && (
        <Notice tone="bad" title="Prediction problem" className="mb-6">
          {error ?? logs.error}
        </Notice>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {latest.length === 0 ? (
            <Card flush>
              <EmptyState title="No predictions yet" description="Run the model once there are vessels waiting to come in." />
            </Card>
          ) : (
            <>
              <Card>
                <SectionHeader title="Predicted wait" subtitle="Hours, from the latest run for each vessel" />
                <BarList
                  ariaLabel="Predicted waiting hours by vessel"
                  items={latest.map(({ report, log }) => ({
                    id: report.id,
                    label: report.vessel_name,
                    sublabel: `ETA ${formatDateTime(report.eta, false)}`,
                    value: log.predicted_waiting_time_hours,
                    display: `${log.predicted_waiting_time_hours.toFixed(1)} h`,
                  }))}
                />
              </Card>
              <Card flush>
                <div className="relative overflow-x-auto pt-2">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Vessel</th>
                        <th>Congestion</th>
                        <th>Model score</th>
                        <th>Berth the model suggests</th>
                        <th>Run at (UTC)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {latest.map(({ report, log }) => {
                        const code = berthCode(log.recommended_berth);
                        const berth = berths.find((b) => b.berth_code === code);
                        const own = berthOf(report, berths);
                        const note = !berth
                          ? ''
                          : own?.id === berth.id
                            ? 'already allocated'
                            : isFree(berth)
                              ? 'free now'
                              : 'taken';
                        return (
                          <tr key={report.id}>
                            <td>
                              <Link
                                to={`/authority/vessels/${report.id}`}
                                className="font-semibold text-ink underline-offset-4 hover:text-accent hover:underline"
                              >
                                {report.vessel_name}
                              </Link>
                            </td>
                            <td>
                              <StatusBadge status={log.congestion_level} size="sm" />
                            </td>
                            <td className="num">{log.confidence_score_percent}%</td>
                            <td>
                              <span className="font-semibold text-ink">{code ?? 'None'}</span>
                              {note && `, ${note}`}
                            </td>
                            <td className="num whitespace-nowrap">{formatDateTime(log.created_at, false)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-line px-5 py-3 text-sm text-ink-2">
                  The model picks a berth from ship size alone, so two ships can get the same one.{' '}
                  <Link to="/authority/berths" className="text-accent underline underline-offset-2">
                    Berths
                  </Link>{' '}
                  only offers what is free.
                </p>
              </Card>
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <SectionHeader title="What the next run will use" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Stat label="Berths taken" value={`${Math.round(inputs.occupancy * 100)}%`} />
              <Stat label="Cranes in service" value={inputs.cranes} />
              <Stat label="Yard in use" value={`${Math.round(inputs.yard)}%`} />
              <Stat label="Wind, live" value={inputs.wind === null ? 'Unavailable, 12 kn assumed' : `${inputs.wind} kn`} />
            </dl>
          </Card>
          {model && (
            <Card>
              <SectionHeader title="The model" subtitle={model.selected_model.name} />
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                <Stat label="Average error" value={`${Math.round(model.selected_model.metrics.mae_hours * 60)} min`} />
                <Stat label="R² on test data" value={model.selected_model.metrics.r2_score.toFixed(3)} />
                <Stat label="Training records" value={model.dataset_info.total_records.toLocaleString()} />
                <Stat label="Held back to test" value={model.dataset_info.test_samples.toLocaleString()} />
              </dl>
              {synthetic && (
                <Notice tone="warn" title="Trained on generated data" className="mt-5">
                  These scores come from a simulated queue, not from real port calls. Treat the hours as a guide.
                </Notice>
              )}
            </Card>
          )}
        </div>
      </div>
    </AppLayout>
  );
};
