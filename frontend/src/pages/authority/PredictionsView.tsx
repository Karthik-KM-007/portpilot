import React from 'react';
import { Link } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { HoursAnswerView } from '../../components/ai/HoursCard';
import { TryShip } from '../../components/ai/TryShip';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { useLive } from '../../lib/api';
import type { Prediction } from '../../lib/ai';
import { formatDateTime } from '../../lib/format';
import { isOpen } from '../../lib/port';
import { usePredict } from '../../lib/usePredict';

export const PredictionsView: React.FC = () => {
  const { reports, loading } = usePort();
  const logs = useLive<Prediction[]>('/api/ml/predictions?limit=100');
  const { predict, busy, error } = usePredict();

  if (loading || logs.loading)
    return (
      <AppLayout pageTitle="Predictions">
        <LoadingState label="Loading predictions…" />
      </AppLayout>
    );

  // A ship that is already alongside is no longer waiting
  const open = reports.filter((r) => isOpen(r) && r.status !== 'BERTHED').sort((a, b) => a.eta.localeCompare(b.eta));
  const shown = open.map((report) => ({ report, answer: logs.data?.find((l) => l.report_id === report.id && l.details) }));
  const answers = shown.flatMap(({ answer }) => (answer?.details ? [answer.details] : []));
  // One scale for every bar, so ships can be compared by eye
  const scale = Math.max(24, ...answers.flatMap((a) => [a.wait.high, a.stay.high]));

  return (
    <AppLayout pageTitle="Predictions">
      <PageHeader
        title="Predictions"
        subtitle="How long each ship will wait, and how long it will need at the berth. Learned from real ships."
        actions={
          <Button
            loading={busy}
            disabled={open.length === 0}
            onClick={async () => {
              await predict(open);
              await logs.reload();
            }}
          >
            {answers.length ? 'Predict again' : 'Predict'}
          </Button>
        }
      />
      {(error || logs.error) && (
        <Notice tone="bad" title="Prediction problem" className="mb-6">
          {error ?? logs.error}
        </Notice>
      )}

      {open.length === 0 ? (
        <Card flush>
          <EmptyState title="No ships on their way" description="Ships appear here once an agent reports them." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
          {shown.map(({ report, answer }) => (
            <Card key={report.id}>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="hull text-2xl leading-8">
                    <Link to={`/authority/vessels/${report.id}`} className="underline-offset-4 hover:text-accent hover:underline">
                      {report.vessel_name}
                    </Link>
                  </h2>
                  <p className="num text-sm text-ink-2">
                    ETA {formatDateTime(report.eta, false)} UTC, {(report.total_containers ?? 0).toLocaleString()} TEU
                  </p>
                </div>
                {answer?.details && (
                  <p className="text-right text-sm text-ink-2">
                    Chance of waiting over a day
                    <span className="hull num block text-2xl leading-8 text-ink">{answer.details.long_wait_percent}%</span>
                  </p>
                )}
              </div>
              {answer?.details ? (
                <>
                  <div className="grid gap-x-10 gap-y-7 border-t border-line pt-5 sm:grid-cols-2">
                    <HoursAnswerView title="Wait for a berth" answer={answer.details.wait} scale={scale} />
                    <HoursAnswerView title="Time at the berth" answer={answer.details.stay} scale={scale} />
                  </div>
                  {answer.details.beyond_training && (
                    <Notice tone="warn" className="mt-5">
                      This ship handles more containers than almost any the model learned from, so treat it as a rough guess.
                    </Notice>
                  )}
                </>
              ) : (
                <p className="border-t border-line pt-5 text-ink-2">Not predicted yet. Press Predict.</p>
              )}
            </Card>
          ))}
        </div>
      )}
      <div className="mt-6">
        <TryShip />
      </div>
      <p className="mt-5 max-w-[80ch] text-sm text-ink-2">
        The real ships called at ports in Brazil in 2025. This port has little history of its own yet, so typical values stand in for some facts.{' '}
        <Link to="/authority/results" className="text-accent underline underline-offset-2">
          See how accurate it is
        </Link>
      </p>
    </AppLayout>
  );
};
