import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDate, formatDateTime } from '../../lib/format';
import { FilePlus2 } from 'lucide-react';

const MyReports: React.FC = () => {
  const { reports, loading, error } = usePort();
  const navigate = useNavigate();

  if (loading)
    return (
      <AppLayout pageTitle="My reports">
        <LoadingState label="Loading your reports…" />
      </AppLayout>
    );

  const createButton = (
    <Button icon={<FilePlus2 className="h-4 w-4" />} onClick={() => navigate('/agent/create-report')}>
      Create report
    </Button>
  );

  return (
    <AppLayout pageTitle="My reports">
      <PageHeader
        title="My reports"
        subtitle="Vessel arrival reports submitted by your agency."
        badge={`${reports.length} in all.`}
        actions={createButton}
      />

      {error && (
        <Notice tone="bad" title="Reports could not be loaded" className="mb-6">
          {error}
        </Notice>
      )}

      <Card flush>
        {reports.length === 0 ? (
          <EmptyState
            title="No reports yet"
            description="Submit a vessel arrival report to notify the port authority of an incoming vessel."
            action={createButton}
          />
        ) : (
          <div className="relative overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Vessel</th>
                  <th>Route</th>
                  <th>ETA (UTC)</th>
                  <th>Containers</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td className="num font-semibold whitespace-nowrap text-accent">{r.report_number}</td>
                    <td>
                      <div className="font-semibold text-ink">{r.vessel_name}</div>
                      <div className="num text-sm text-ink-2">{r.imo_number}</div>
                    </td>
                    <td>
                      {r.origin_port} to <span className="font-semibold text-ink">{r.destination_port}</span>
                    </td>
                    <td className="num whitespace-nowrap">{formatDateTime(r.eta)}</td>
                    <td className="num whitespace-nowrap">{(r.total_containers || 0).toLocaleString()} TEU</td>
                    <td className="num whitespace-nowrap">{r.sent_at ? formatDate(r.sent_at) : 'Draft'}</td>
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
    </AppLayout>
  );
};

export { MyReports };
export default MyReports;
