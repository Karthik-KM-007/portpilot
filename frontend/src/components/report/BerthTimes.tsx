import React from 'react';
import { useLive } from '../../lib/api';
import { formatDateTime, parseTime } from '../../lib/format';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';
import { Stat } from '../ui/Stat';
import { DetailGrid, type Report } from './ReportSections';

interface Visit {
  id: number;
  berth_code: string;
  allocated_at: string;
  alongside_at: string | null;
  departed_at: string | null;
  withdrawn_at: string | null;
}

const span = (from: string, to: string) => {
  const hours = (parseTime(to).getTime() - parseTime(from).getTime()) / 3_600_000;
  return hours < 1 ? `${Math.max(0, Math.round(hours * 60))} min` : `${hours.toFixed(1)} h`;
};

/** What really happened at the quay, beside what was predicted. Nothing is shown before a berth is given. */
export const BerthTimes: React.FC<{ report: Report }> = ({ report }) => {
  const { data } = useLive<Visit[]>(`/api/reports/${report.id}/visits`);
  const visit = data?.filter((v) => !v.withdrawn_at).at(-1);
  if (!visit) return null;
  const waited =
    visit.alongside_at &&
    (parseTime(visit.alongside_at) > parseTime(report.eta) ? span(report.eta, visit.alongside_at) : 'None, came alongside before the ETA');
  return (
    <Card>
      <SectionHeader title="At the berth" subtitle="Recorded by the port, times in UTC" />
      <DetailGrid>
        <Stat label="Berth" value={visit.berth_code} />
        <Stat label="Berth given" value={formatDateTime(visit.allocated_at)} />
        <Stat label="Came alongside" value={formatDateTime(visit.alongside_at)} />
        <Stat label="Departed" value={formatDateTime(visit.departed_at)} />
        <Stat label="Waited after the ETA" value={waited || undefined} />
        <Stat label="Predicted wait" value={report.predicted_wait_hours === null ? undefined : `${report.predicted_wait_hours.toFixed(1)} h`} />
        <Stat label="Time alongside" value={visit.alongside_at && visit.departed_at ? span(visit.alongside_at, visit.departed_at) : undefined} />
      </DetailGrid>
    </Card>
  );
};
