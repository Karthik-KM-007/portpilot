import React from 'react';
import { useLive } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';
import { Stat } from '../ui/Stat';
import { DetailGrid, type Report } from './ReportSections';

/** The berth and time the port last planned for an accepted ship. Gone once the ship is alongside. */
export const PlannedSlot: React.FC<{ report: Report }> = ({ report }) => {
  const { data } = useLive<{ berth_code: string; start_at: string; end_at: string } | null>(
    report.status === 'ACCEPTED' ? `/api/planner/slot/${report.id}` : null,
  );
  if (!data || report.status !== 'ACCEPTED') return null;
  return (
    <Card>
      <SectionHeader title="Planned berth" subtitle="From the port's latest plan, times in UTC" />
      <DetailGrid>
        <Stat label="Berth" value={data.berth_code} />
        <Stat label="From" value={formatDateTime(data.start_at)} />
        <Stat label="Until about" value={formatDateTime(data.end_at)} />
      </DetailGrid>
    </Card>
  );
};
