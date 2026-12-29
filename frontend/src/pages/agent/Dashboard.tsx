import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { HarbourConditions } from '../../components/port/HarbourConditions';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Figures } from '../../components/ui/Figures';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime, relativeTime } from '../../lib/format';

const AgentDashboard: React.FC = () => {
  const { reports, loading, error } = usePort();
  const navigate = useNavigate();

  if (loading)
    return (
      <AppLayout pageTitle="Overview">
        <LoadingState label="Loading your reports…" />
      </AppLayout>
    );

  const count = (...statuses: string[]) => reports.filter((r) => statuses.includes(r.status)).length;
  const recent = reports.slice(0, 6);
  const create = <Button onClick={() => navigate('/agent/create-report')}>New arrival report</Button>;

  return (
    <AppLayout pageTitle="Overview">
      <PageHeader title="Your vessels" subtitle="Arrival reports you have sent, and where each one stands." actions={create} />
      {error && (
        <Notice tone="bad" title="Reports could not be loaded" className="mb-6">
          {error}
        </Notice>
      )}

      <Figures
        items={[
          { label: 'Awaiting review', value: count('SENT', 'UNDER_REVIEW') },
          { label: 'Changes requested', value: count('CHANGES_REQUESTED') },
          { label: 'Accepted', value: count('ACCEPTED') },
          { label: 'Alongside or departed', value: count('BERTHED', 'COMPLETED') },
          { label: 'Drafts', value: count('DRAFT') },
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card flush>
          <div className="flex items-center justify-between px-5 pt-5 pb-1">
            <h2 className="text-lg font-bold">Latest reports</h2>
            <Button variant="ghost" size="sm" className="-mr-3" onClick={() => navigate('/agent/my-reports')}>
              See all {reports.length}
            </Button>
          </div>
          {reports.length === 0 ? (
            <EmptyState title="No reports yet" description="Send an arrival report to tell the port a vessel is coming." action={create} />
          ) : (
            <div className="relative overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Vessel</th>
                    <th>To</th>
                    <th>ETA (UTC)</th>
                    <th>Predicted wait</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="font-semibold text-ink">{r.vessel_name}</div>
                        <div className="num text-sm">{r.report_number}</div>
                      </td>
                      <td>{r.destination_port}</td>
                      <td className="num whitespace-nowrap">
                        <div className="text-ink">{formatDateTime(r.eta, false)}</div>
                        <div className="text-sm">{relativeTime(r.eta)}</div>
                      </td>
                      <td className="num">{r.predicted_wait_hours === null ? 'None' : `${r.predicted_wait_hours.toFixed(1)} h`}</td>
                      <td>
                        <StatusBadge status={r.status} size="sm" />
                      </td>
                      <td className="text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`View ${r.report_number}`}
                          onClick={() => navigate(`/agent/reports/${r.id}`)}
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <SectionHeader title="Rotterdam now" />
          <HarbourConditions />
        </Card>
      </div>
    </AppLayout>
  );
};

export default AgentDashboard;
