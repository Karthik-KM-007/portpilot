import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { useBerthActions } from '../../components/port/useBerthActions';
import { BerthTimes } from '../../components/report/BerthTimes';
import { PlannedSlot } from '../../components/report/PlannedSlot';
import { ReportHistory } from '../../components/report/ReportHistory';
import { DetailGrid, ReportSections, type Report } from '../../components/report/ReportSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Select } from '../../components/ui/Select';
import { Stat } from '../../components/ui/Stat';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { errorText, useApi, useLive } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { HistoryEntry } from '../../lib/history';
import { berthOf, fits, fittingBerths, isOpen } from '../../lib/port';
import { usePredict } from '../../lib/usePredict';

const DECISIONS = {
  ACCEPTED: { label: 'Accept report', variant: 'primary', title: 'Accept this report?' },
  CHANGES_REQUESTED: { label: 'Request changes', variant: 'caution', title: 'Request changes?' },
  REJECTED: { label: 'Reject report', variant: 'danger', title: 'Reject this report?' },
} as const;

type Decision = keyof typeof DECISIONS;

export const VesselDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data: report, loading, reload } = useLive<Report>(`/api/reports/${id}`);
  const history = useLive<HistoryEntry[]>(`/api/reports/${id}/history`);
  const port = usePort();
  const send = useApi();
  const berthing = useBerthActions();
  const prediction = usePredict();
  const navigate = useNavigate();
  const [decision, setDecision] = useState<Decision | null>(null);
  // The version on screen when the decision was opened, in case the agent changes it meanwhile
  const [seen, setSeen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [berthChoice, setBerthChoice] = useState('');

  if (loading || port.loading) {
    return (
      <AppLayout pageTitle="Report">
        <LoadingState label="Loading the arrival report…" />
      </AppLayout>
    );
  }

  if (!report) {
    return (
      <AppLayout pageTitle="Report">
        <Card flush>
          <EmptyState
            title="Report not available"
            description="It may not exist, or it may be addressed to another port."
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate('/authority/vessels')}>
                Back to arrivals
              </Button>
            }
          />
        </Card>
      </AppLayout>
    );
  }

  const decide = async (status: Decision) => {
    setSaving(true);
    setProblem('');
    try {
      await send('patch', `/api/reports/${report.id}/status`, { status, notes: note.trim() || null, seen_updated_at: seen });
      await Promise.all([reload(), history.reload(), port.reload()]);
      setDecision(null);
      setNote('');
    } catch (err) {
      setProblem(errorText(err, 'The decision could not be saved. Try again.'));
      await Promise.all([reload(), history.reload()]);
    } finally {
      setSaving(false);
    }
  };

  const undecided = ['SENT', 'UNDER_REVIEW', 'CHANGES_REQUESTED'].includes(report.status);
  const berth = berthOf(report, port.berths);
  const options = fittingBerths(report, port.berths);
  const chosen = options.find((b) => b.berth_code === berthChoice) ?? options[0];
  const able = port.berths.filter((b) => fits(report, b)).map((b) => b.berth_code);

  return (
    <AppLayout pageTitle={report.vessel_name}>
      <PageHeader
        title={report.vessel_name}
        breadcrumbs={[{ label: 'Arrivals', href: '/authority/vessels' }, { label: report.report_number }]}
        actions={<StatusBadge status={report.status === 'SENT' ? 'NEW' : report.status} />}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6 max-lg:order-2">
          <Card>
            <SectionHeader title="Report" />
            <DetailGrid>
              <Stat label="Report ID" value={report.report_number} />
              <Stat label="Submitted by" value={report.sender?.name} />
              <Stat label="Agent email" value={report.sender?.email} />
              <Stat label="Submitted (UTC)" value={formatDateTime(report.sent_at)} />
              <Stat label="Last updated (UTC)" value={formatDateTime(report.updated_at)} />
              <Stat label="Port" value={report.receiver_port} />
            </DetailGrid>
          </Card>
          <PlannedSlot report={report} />
          <BerthTimes report={report} />
          <ReportSections report={report} />
          <ReportHistory history={history} />
        </div>

        <div className="no-print space-y-6 lg:sticky lg:top-6">
          {undecided && (
            <Card>
              <SectionHeader title="Decision" />
              {report.status === 'CHANGES_REQUESTED' && (
                <p className="mb-4 text-ink-2">Changes were requested. You can still accept or reject this version.</p>
              )}
              <div className="space-y-2.5">
                {(Object.keys(DECISIONS) as Decision[])
                  .filter((d) => d !== report.status)
                  .map((d) => (
                    <Button key={d} variant={DECISIONS[d].variant} className="w-full" onClick={() => {
                        setSeen(report.updated_at);
                        setDecision(d);
                      }}>
                      {DECISIONS[d].label}
                    </Button>
                  ))}
              </div>
            </Card>
          )}

          {(report.status === 'ACCEPTED' || berth) && (
            <Card>
              <SectionHeader title="Berth" />
              {berth ? (
                <>
                  <p className="hull text-[28px] leading-8">{berth.berth_code}</p>
                  <p className="mt-1 mb-4 text-ink-2">
                    {berth.name}, {berth.status === 'IN_USE' ? 'alongside' : 'vessel expected'}
                  </p>
                  <Button variant="secondary" className="w-full" onClick={() => navigate('/authority/berths')}>
                    Manage berths
                  </Button>
                </>
              ) : chosen ? (
                <div className="space-y-4">
                  <Select
                    label="Free berths it fits"
                    id="berth"
                    value={chosen.berth_code}
                    onChange={(e) => setBerthChoice(e.target.value)}
                    options={options.map((b) => ({
                      value: b.berth_code,
                      label: `${b.berth_code}, ${b.length_meters} m long, ${b.depth_meters} m deep`,
                    }))}
                  />
                  <Button
                    className="w-full"
                    loading={berthing.busy}
                    onClick={async () => {
                      await berthing.allocate([{ report, berth: chosen }]);
                      await Promise.all([reload(), history.reload()]);
                    }}
                  >
                    Allocate {chosen.berth_code}
                  </Button>
                </div>
              ) : (
                <p className="text-ink-2">
                  {able.length ? `Only ${able.join(' and ')} can take this ship, and it is not free.` : 'No berth is long and deep enough for this ship.'}
                </p>
              )}
              {berthing.error && (
                <Notice tone="bad" title="Not saved" className="mt-4">
                  {berthing.error}
                </Notice>
              )}
            </Card>
          )}

          {report.status === 'REJECTED' && (
            <Notice tone="bad" title="Report rejected">
              This arrival was turned down.
            </Notice>
          )}
          {report.status === 'COMPLETED' && (
            <Notice tone="good" title="Departed">
              This port call is complete.
            </Notice>
          )}

          <Card>
            <SectionHeader title="Prediction" />
            {report.predicted_wait_hours !== null ? (
              <>
                <dl className="grid grid-cols-2 gap-4">
                  <Stat label="Wait for a berth" value={`${report.predicted_wait_hours.toFixed(1)} h`} />
                  <Stat label="Time at the berth" value={report.predicted_stay_hours === null ? undefined : `${report.predicted_stay_hours.toFixed(1)} h`} />
                </dl>
                <Link to="/authority/predictions" className="mt-3 inline-block text-sm text-accent underline underline-offset-2">
                  See the reasons
                </Link>
              </>
            ) : (
              <p className="text-ink-2">Not predicted yet.</p>
            )}
            {isOpen(report) && report.status !== 'BERTHED' && (
              <Button
                variant="secondary"
                className="mt-4 w-full"
                loading={prediction.busy}
                onClick={async () => {
                  await prediction.predict([report]);
                  await reload();
                }}
              >
                Predict again
              </Button>
            )}
            {prediction.error && (
              <Notice tone="bad" className="mt-4">
                {prediction.error}
              </Notice>
            )}
          </Card>
        </div>
      </div>

      <Dialog
        open={decision !== null}
        onClose={() => {
          setDecision(null);
          setProblem('');
        }}
        title={decision ? DECISIONS[decision].title : ''}
        description={`${report.vessel_name}, ${report.report_number}. ${report.sender?.name ?? 'The agent'} sees the new status straight away.`}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDecision(null);
                setProblem('');
              }}
            >
              Cancel
            </Button>
            {decision && (
              <Button variant={DECISIONS[decision].variant} loading={saving} onClick={() => decide(decision)}>
                {DECISIONS[decision].label}
              </Button>
            )}
          </>
        }
      >
        <Input
          label="Note to the agent (optional)"
          id="decision-note"
          value={note}
          error={problem || undefined}
          helperText="The agent sees this, and it stays in the report's history."
          onChange={(e) => setNote(e.target.value)}
        />
      </Dialog>
    </AppLayout>
  );
};

export default VesselDetails;
