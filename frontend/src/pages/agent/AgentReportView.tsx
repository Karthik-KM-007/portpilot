import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../../components/layout/AppLayout';
import { BerthTimes } from '../../components/report/BerthTimes';
import { PlannedSlot } from '../../components/report/PlannedSlot';
import { ReportHistory } from '../../components/report/ReportHistory';
import { DetailGrid, ReportSections, type Report } from '../../components/report/ReportSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Stat } from '../../components/ui/Stat';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { usePort } from '../../context/PortContext';
import { errorText, useApi, useLive } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { stepNote, type HistoryEntry } from '../../lib/history';
import { canEdit } from '../../lib/port';

/** What the status means for the agent, and what happens next. */
const NEXT: Record<string, string> = {
  DRAFT: 'This draft has not been sent. Finish it and send it when you are ready.',
  SENT: 'The port authority has this report and has not decided yet. You can still change it.',
  UNDER_REVIEW: 'The port authority is looking at this report.',
  ACCEPTED: 'The port authority has accepted this arrival.',
  CHANGES_REQUESTED: 'The port authority wants changes. Correct the details and send the report again.',
  REJECTED: 'The port authority turned this arrival down.',
  BERTHED: 'The vessel is alongside.',
  COMPLETED: 'The vessel has departed and this port call is complete.',
  CANCELLED: 'This report was cancelled.',
};

const STAGES = ['Sent', 'Accepted', 'Alongside', 'Departed'];
const REACHED: Record<string, number> = { SENT: 1, UNDER_REVIEW: 1, CHANGES_REQUESTED: 1, REJECTED: 1, ACCEPTED: 2, BERTHED: 3, COMPLETED: 4 };

const AgentReportView: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: report, loading, reload } = useLive<Report>(`/api/reports/${id}`);
  const history = useLive<HistoryEntry[]>(`/api/reports/${id}/history`);
  const navigate = useNavigate();
  const send = useApi();
  const port = usePort();
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [problem, setProblem] = useState('');

  const cancel = async () => {
    setCancelling(true);
    setProblem('');
    try {
      await send('post', `/api/reports/${id}/cancel`);
      setAsking(false);
    } catch (err) {
      setProblem(errorText(err, 'The report could not be cancelled.'));
    } finally {
      await Promise.all([reload(), history.reload(), port.reload()]);
      setCancelling(false);
    }
  };

  if (loading)
    return (
      <AppLayout pageTitle="Report">
        <LoadingState label="Loading report…" />
      </AppLayout>
    );
  if (!report)
    return (
      <AppLayout pageTitle="Report">
        <Card flush>
          <EmptyState
            title="Report not found"
            description="This report could not be loaded."
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate('/agent/my-reports')}>
                Back to my reports
              </Button>
            }
          />
        </Card>
      </AppLayout>
    );

  const reached = REACHED[report.status] ?? 0;
  // The port's latest reason, when its last word was a request or a refusal
  const last = ['CHANGES_REQUESTED', 'REJECTED'].includes(report.status) ? history.data?.at(-1) : undefined;
  const reason = last && stepNote(last);

  return (
    <AppLayout pageTitle={report.vessel_name}>
      <PageHeader
        title={report.vessel_name}
        breadcrumbs={[{ label: 'My reports', href: '/agent/my-reports' }, { label: report.report_number }]}
        actions={<StatusBadge status={report.status} />}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6 max-lg:order-2">
          <Card>
            <SectionHeader title="Report" />
            <DetailGrid>
              <Stat label="Report ID" value={report.report_number} />
              <Stat label="Submitted to" value={report.receiver_port} />
              <Stat label="Submitted (UTC)" value={formatDateTime(report.sent_at)} />
              <Stat label="Last updated (UTC)" value={formatDateTime(report.updated_at)} />
              <Stat
                label="Predicted wait"
                value={report.predicted_wait_hours === null ? undefined : `${report.predicted_wait_hours.toFixed(1)} h`}
              />
              <Stat label="Predicted time at the berth" value={report.predicted_stay_hours === null ? undefined : `${report.predicted_stay_hours.toFixed(1)} h`} />
            </DetailGrid>
          </Card>
          <PlannedSlot report={report} />
          <BerthTimes report={report} />
          <ReportSections report={report} />
          <ReportHistory history={history} />
        </div>

        <Card className="lg:sticky lg:top-6">
          <SectionHeader title="Progress" />
          <ol className="mb-5">
            {STAGES.map((label, i) => {
              const done = i < reached;
              return (
                <li key={label} className="relative flex items-center gap-3 pb-5 last:pb-0">
                  {i < STAGES.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-3 left-[7px] h-full w-0.5 ${i + 1 < reached ? 'bg-ink' : 'bg-line'}`}
                    />
                  )}
                  <span className={`relative h-4 w-4 shrink-0 rounded-full border-2 ${done ? 'border-ink bg-ink' : 'border-line-strong bg-surface'}`} />
                  <span className={done ? 'font-semibold' : 'text-ink-3'}>
                    {label}
                    <span className="sr-only">{done ? ', done' : ', not yet'}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-ink-2">{NEXT[report.status]}</p>
          {reason && (
            <Notice tone="warn" title="Note from the port" className="mt-4">
              {reason}
            </Notice>
          )}
          {canEdit(report) && (
            <Button
              variant={report.status === 'DRAFT' || report.status === 'CHANGES_REQUESTED' ? 'primary' : 'secondary'}
              className="mt-4 w-full"
              onClick={() => navigate(`/agent/reports/${report.id}/edit`)}
            >
              {report.status === 'DRAFT' ? 'Finish and send' : 'Edit report'}
            </Button>
          )}
          {canEdit(report) && (
            <Button variant="danger" className="mt-2.5 w-full" onClick={() => setAsking(true)}>
              Cancel report
            </Button>
          )}
          {report.status === 'REJECTED' && (
            <Button className="mt-4 w-full" onClick={() => navigate('/agent/create-report', { state: { from: report } })}>
              Send as a new report
            </Button>
          )}
        </Card>
      </div>

      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Cancel this report?"
        description={`${report.vessel_name}, ${report.report_number}. ${report.sent_at ? 'The port is told straight away. ' : ''}A cancelled report cannot be opened again.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" loading={cancelling} onClick={cancel}>
              Cancel report
            </Button>
          </>
        }
      >
        {problem && (
          <Notice tone="bad" title="Not cancelled">
            {problem}
          </Notice>
        )}
      </Dialog>
    </AppLayout>
  );
};

export default AgentReportView;
