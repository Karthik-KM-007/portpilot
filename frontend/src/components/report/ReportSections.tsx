import React from 'react';
import { ArrowRight } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import { SegmentBar } from '../charts/SegmentBar';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';
import { Stat } from '../ui/Stat';

export interface Report {
  id: number;
  report_number: string;
  status: string;
  receiver_port: string;
  sender: { name: string; email: string } | null;
  vessel_name: string;
  imo_number: string;
  vessel_type: string;
  vessel_length: number | null;
  vessel_draft: number | null;
  flag: string | null;
  origin_port: string;
  destination_port: string;
  eta: string;
  etd: string | null;
  total_containers: number;
  import_containers: number;
  export_containers: number;
  reefer_containers: number;
  hazardous_containers: number;
  created_at: string;
  sent_at: string | null;
  updated_at: string | null;
  cargo_description?: string | null;
  assigned_berth_code: string | null;
  predicted_wait_hours: number | null;
  congestion_level: string | null;
  predicted_stay_hours: number | null;
}

export const DetailGrid: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">{children}</dl>
);

const teu = (value: number | null) => `${(value ?? 0).toLocaleString()} TEU`;

/** Vessel, voyage and cargo cards, shared by the agent and port authority report pages. */
export const ReportSections: React.FC<{ report: Report }> = ({ report }) => {
  const imports = report.import_containers ?? 0;
  const exports = report.export_containers ?? 0;
  const unspecified = (report.total_containers ?? 0) - imports - exports;

  return (
    <>
      <Card>
        <SectionHeader title="Vessel" />
        <DetailGrid>
          <Stat label="Vessel name" value={report.vessel_name} />
          <Stat label="IMO number" value={report.imo_number} />
          <Stat label="Vessel type" value={report.vessel_type} />
          <Stat label="Length (m)" value={report.vessel_length} />
          <Stat label="Draft (m)" value={report.vessel_draft} />
          <Stat label="Flag state" value={report.flag} />
        </DetailGrid>
      </Card>

      <Card>
        <SectionHeader title="Voyage" />
        <div className="mb-5 flex items-center gap-4 border-y border-line py-3">
          <Stat label="Origin port" value={report.origin_port} />
          <span className="flex flex-1 items-center text-ink-3" aria-hidden="true">
            <span className="h-px flex-1 bg-line-strong" />
            <ArrowRight className="-ml-1 h-4 w-4" />
          </span>
          <Stat label="Destination port" value={report.destination_port} />
        </div>
        <DetailGrid>
          <Stat label="ETA (UTC)" value={formatDateTime(report.eta)} />
          <Stat label="ETD (UTC)" value={formatDateTime(report.etd)} />
        </DetailGrid>
      </Card>

      <Card>
        <SectionHeader title="Cargo" subtitle={`${teu(report.total_containers)} in total`} />
        <SegmentBar
          ariaLabel="Containers by direction"
          unit="TEU"
          segments={[
            { label: 'Import', value: imports, color: 'var(--color-chart-1)' },
            { label: 'Export', value: exports, color: 'var(--color-chart-2)' },
            ...(unspecified > 0
              ? [{ label: 'Not broken down', value: unspecified, color: 'var(--color-chart-rest)' }]
              : []),
          ]}
        />
        <div className="mt-5 border-t border-line pt-5">
          <DetailGrid>
            <Stat label="Reefer" value={teu(report.reefer_containers)} />
            <Stat label="Hazardous" value={teu(report.hazardous_containers)} />
          </DetailGrid>
          {report.cargo_description && <p className="mt-4 text-ink-2">{report.cargo_description}</p>}
        </div>
      </Card>
    </>
  );
};
