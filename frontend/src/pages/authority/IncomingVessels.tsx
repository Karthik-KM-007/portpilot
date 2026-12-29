import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchField } from '../../components/ui/SearchField';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime, parseTime } from '../../lib/format';
import { ArrowDown, ArrowUp, ArrowUpDown, Printer } from 'lucide-react';

export const IncomingVessels: React.FC = () => {
  const { reports, loading, error } = usePort();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortField, setSortField] = useState<'eta' | 'vessel_name' | 'container_count'>('eta');
  const [sortAsc, setSortAsc] = useState(true);
  const navigate = useNavigate();

  const handleSort = (field: 'eta' | 'vessel_name' | 'container_count') => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const filteredReports = reports
    .filter((r) => {
      const matchesSearch =
        r.report_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.vessel_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.imo_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.origin_port.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.sender?.name || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;

      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      let comparison = 0;
      if (sortField === 'eta') {
        comparison = parseTime(a.eta).getTime() - parseTime(b.eta).getTime();
      } else if (sortField === 'vessel_name') {
        comparison = a.vessel_name.localeCompare(b.vessel_name);
      } else if (sortField === 'container_count') {
        comparison = (a.total_containers || 0) - (b.total_containers || 0);
      }
      return sortAsc ? comparison : -comparison;
    });

  const totalFilteredContainers = filteredReports.reduce((acc, r) => acc + (r.total_containers || 0), 0);

  if (loading) {
    return (
      <AppLayout pageTitle="Arrivals">
        <LoadingState label="Loading incoming vessel reports…" />
      </AppLayout>
    );
  }

  const sortHeader = (field: 'eta' | 'vessel_name' | 'container_count', label: string) => {
    const active = sortField === field;
    const Icon = !active ? ArrowUpDown : sortAsc ? ArrowUp : ArrowDown;
    return (
      <th aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() => handleSort(field)}
          className={`inline-flex items-center gap-1 transition-colors hover:text-ink ${active ? 'text-ink' : ''}`}
        >
          {label}
          <Icon className="h-3.5 w-3.5" />
        </button>
      </th>
    );
  };

  return (
    <AppLayout pageTitle="Arrivals">
      <PageHeader
        title="Arrivals"
        subtitle="Reports sent by shipping agents."
        badge={`${filteredReports.length} ${filteredReports.length === 1 ? 'report' : 'reports'}.`}
        actions={
          <Button variant="secondary" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
            Print list
          </Button>
        }
      />

      {error && (
        <Notice tone="bad" title="Reports could not be loaded" className="mb-6">
          {error}
        </Notice>
      )}

      <Card flush>
        <div className="no-print flex flex-col justify-between gap-3 p-5 lg:flex-row lg:items-center">
          <SearchField
            className="w-full lg:max-w-xs"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search report, vessel, IMO or agent"
          />
          <SegmentedControl
            label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'SENT', label: 'New' },
              { value: 'ACCEPTED', label: 'Accepted' },
              { value: 'BERTHED', label: 'Alongside' },
              { value: 'CHANGES_REQUESTED', label: 'Changes requested' },
              { value: 'REJECTED', label: 'Rejected' },
              { value: 'COMPLETED', label: 'Departed' },
            ]}
          />
        </div>

        <div className="relative overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Report</th>
                {sortHeader('vessel_name', 'Vessel')}
                {sortHeader('eta', 'ETA (UTC)')}
                {sortHeader('container_count', 'Containers')}
                <th>Origin</th>
                <th>Agent</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredReports.map((r) => (
                <tr key={r.id}>
                  <td className="num font-semibold whitespace-nowrap text-accent">{r.report_number}</td>
                  <td>
                    <div className="font-semibold text-ink">{r.vessel_name}</div>
                    <div className="num text-sm text-ink-2">{r.imo_number}</div>
                  </td>
                  <td className="num whitespace-nowrap">{formatDateTime(r.eta, false)}</td>
                  <td className="num whitespace-nowrap">{(r.total_containers || 0).toLocaleString()} TEU</td>
                  <td>{r.origin_port}</td>
                  <td>
                    <div className="text-ink">{r.sender?.name}</div>
                    <div className="text-sm text-ink-2">{r.sender?.email}</div>
                  </td>
                  <td>
                    <StatusBadge status={r.status === 'SENT' ? 'NEW' : r.status} size="sm" />
                  </td>
                  <td className="text-right">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="no-print"
                      aria-label={`View ${r.report_number}`}
                      onClick={() => navigate(`/authority/vessels/${r.id}`)}
                    >
                      View
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredReports.length === 0 ? (
          <EmptyState
            title="No reports found"
            description="No incoming vessel reports match your search or filter."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="num border-t border-line px-5 py-3 text-sm text-ink-3">
            {totalFilteredContainers.toLocaleString()} TEU across {filteredReports.length}{' '}
            {filteredReports.length === 1 ? 'report' : 'reports'}
          </div>
        )}
      </Card>
    </AppLayout>
  );
};

export default IncomingVessels;
