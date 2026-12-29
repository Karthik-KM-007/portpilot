import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePort } from '../../context/PortContext';
import { errorText, useApi, useLive } from '../../lib/api';
import { modelReady } from '../../lib/model';
import type { Report } from '../../components/report/ReportSections';
import { AppLayout } from '../../components/layout/AppLayout';
import { Card } from '../../components/ui/Card';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ArrowLeft, Save, Send } from 'lucide-react';

interface FormState {
  // Vessel
  vessel_name: string;
  imo_number: string;
  vessel_type: string;
  vessel_length: string;
  vessel_draft: string;
  flag: string;
  // Voyage
  origin_port: string;
  destination_port: string;
  eta: string;
  etd: string;
  // Cargo
  total_containers: string;
  import_containers: string;
  export_containers: string;
  reefer_containers: string;
  hazardous_containers: string;
  cargo_description: string;
}

const EMPTY: FormState = {
  vessel_name: '', imo_number: '', vessel_type: 'Container Ship',
  vessel_length: '', vessel_draft: '', flag: '',
  origin_port: '', destination_port: 'Rotterdam', eta: '', etd: '',
  total_containers: '', import_containers: '', export_containers: '',
  reefer_containers: '0', hazardous_containers: '0', cargo_description: '',
};

const text = (value: string | number | null | undefined) => (value == null ? '' : String(value));

/** Fills the form from a saved report: the one being edited, or a rejected one being sent as new. */
const fromReport = (r: Report): FormState => ({
  vessel_name: r.vessel_name,
  imo_number: r.imo_number,
  vessel_type: r.vessel_type,
  vessel_length: text(r.vessel_length),
  vessel_draft: text(r.vessel_draft),
  flag: text(r.flag),
  origin_port: r.origin_port,
  destination_port: r.destination_port,
  eta: text(r.eta).substring(0, 16),
  etd: text(r.etd).substring(0, 16),
  total_containers: text(r.total_containers),
  import_containers: text(r.import_containers),
  export_containers: text(r.export_containers),
  reefer_containers: text(r.reefer_containers),
  hazardous_containers: text(r.hazardous_containers),
  cargo_description: text(r.cargo_description),
});

const CreateReport: React.FC<{ editing?: Report }> = ({ editing }) => {
  const from = (useLocation().state as { from?: Report } | null)?.from;
  const source = editing ?? from;
  const isDraft = !editing || editing.status === 'DRAFT';
  const [form, setForm] = useState<FormState>(() => (source ? fromReport(source) : EMPTY));
  const [loading, setLoading] = useState(false);
  const [draftLoading, setDraftLoading] = useState(false);
  const [success, setSuccess] = useState<{ reportNumber: string } | null>(null);
  const [error, setError] = useState('');
  const send = useApi();
  const { reload } = usePort();
  // Only ports with an authority on PortPilot, so a report always has somebody to receive it
  const ports = useLive<string[]>('/api/ports').data ?? ['Rotterdam'];
  const destinations = ports.includes(form.destination_port) ? ports : [form.destination_port, ...ports];
  const navigate = useNavigate();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const buildPayload = (action: 'send' | 'draft') => ({
    vessel_name: form.vessel_name,
    imo_number: form.imo_number,
    vessel_type: form.vessel_type,
    vessel_length: form.vessel_length ? parseFloat(form.vessel_length) : null,
    vessel_draft: form.vessel_draft ? parseFloat(form.vessel_draft) : null,
    flag: form.flag || null,
    origin_port: form.origin_port,
    destination_port: form.destination_port,
    eta: new Date(`${form.eta}Z`).toISOString(),
    etd: form.etd ? new Date(`${form.etd}Z`).toISOString() : null,
    total_containers: parseInt(form.total_containers) || 0,
    import_containers: parseInt(form.import_containers) || 0,
    export_containers: parseInt(form.export_containers) || 0,
    reefer_containers: parseInt(form.reefer_containers) || 0,
    hazardous_containers: parseInt(form.hazardous_containers) || 0,
    cargo_description: form.cargo_description.trim() || null,
    action,
  });

  const submit = async (action: 'send' | 'draft') => {
    setError('');
    if (!form.eta) {
      setError('Enter the ETA first. A draft needs one too.');
      return;
    }
    if (form.etd && form.etd < form.eta) {
      setError('The ETD is before the ETA.');
      return;
    }
    if (action === 'send') setLoading(true); else setDraftLoading(true);
    try {
      // The server scores the wait as it saves. A report still goes through if the model is down.
      await modelReady().catch(() => undefined);
      const res = editing
        ? await send<Report>('put', `/api/reports/${editing.id}`, buildPayload(action))
        : await send<Report>('post', '/api/reports', buildPayload(action));
      await reload();
      if (action === 'send') {
        setSuccess({ reportNumber: res.report_number });
      } else {
        navigate('/agent/my-reports');
      }
    } catch (err) {
      setError(errorText(err, 'The report was not accepted. Check each field and try again.'));
    } finally {
      setLoading(false);
      setDraftLoading(false);
    }
  };

  if (success) {
    return (
      <AppLayout pageTitle={isDraft ? 'Report sent' : 'Changes sent'}>
        <Card className="max-w-xl !p-8">
          <h1 className="hull text-[28px] leading-tight">{isDraft ? 'Report sent' : 'Changes sent'}</h1>
          <p className="mt-1.5 text-ink-2">{isDraft
              ? 'Your vessel arrival report has been sent to the port authority.'
              : 'The port authority now has the new version of your report.'}</p>
          <p className="num mt-4 text-lg font-semibold">{success.reportNumber}</p>
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => navigate('/agent/my-reports')}>
              View my reports
            </Button>
            <Button
              onClick={() => {
                if (editing) navigate('/agent/create-report');
                setSuccess(null);
                setForm(EMPTY);
              }}
            >
              Submit another report
            </Button>
          </div>
        </Card>
      </AppLayout>
    );
  }

  return (
    <AppLayout pageTitle={editing ? 'Edit report' : 'New arrival report'}>
      <PageHeader
        title={editing ? (isDraft ? 'Finish your draft' : 'Edit report') : source ? 'Revise and resend' : 'New arrival report'}
        subtitle={
          editing
            ? isDraft
              ? `${editing.report_number} has not been sent yet.`
              : `${editing.report_number} keeps its number. The port authority sees the new version and what changed.`
            : source
            ? `Filled in from ${source.report_number}. Sending creates a new report, and the earlier one stays on file.`
            : "Declare a vessel's arrival to the port authority."
        }
        actions={
          <Button
            variant="secondary"
            icon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => navigate(editing ? `/agent/reports/${editing.id}` : '/agent')}
          >
            Back
          </Button>
        }
      />

      {error && (
        <Notice tone="bad" title="Not saved" className="mb-6">
          {error}
        </Notice>
      )}

      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); submit('send'); }}>

        <Card>
          <SectionHeader title="Vessel" subtitle="Name, identifier and dimensions" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-5">
            <Input label="Vessel name" name="vessel_name" placeholder="e.g. MSC Aurora" value={form.vessel_name} onChange={handleChange} required />
            <Input label="IMO number" name="imo_number" placeholder="e.g. IMO9836074" value={form.imo_number} onChange={handleChange} required mono />
            <Select
              label="Vessel type"
              name="vessel_type"
              value={form.vessel_type}
              onChange={handleChange}
              options={[
                { value: 'Container Ship', label: 'Container ship' },
                { value: 'Ultra Large Container Vessel (ULCV)', label: 'Ultra large container vessel' },
                { value: 'Feeder Container', label: 'Feeder container ship' },
                { value: 'Chemical Tanker', label: 'Chemical tanker' },
                { value: 'Bulk Carrier', label: 'Bulk carrier' },
                { value: 'Oil Tanker', label: 'Oil tanker' },
                { value: 'Ro-Ro', label: 'Ro-Ro' },
                { value: 'General Cargo', label: 'General cargo' },
                { value: 'LNG Tanker', label: 'LNG tanker' },
              ]}
            />
            <Input label="Length (m)" name="vessel_length" type="number" min={0} step="any" placeholder="e.g. 300" value={form.vessel_length} onChange={handleChange} mono />
            <Input label="Draft (m)" name="vessel_draft" type="number" min={0} step="any" placeholder="e.g. 14" value={form.vessel_draft} onChange={handleChange} mono />
            <Input label="Flag state" name="flag" placeholder="e.g. Panama" value={form.flag} onChange={handleChange} />
          </div>
        </Card>

        <Card>
          <SectionHeader title="Voyage" subtitle="Route and timetable" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-4 gap-y-5">
            <Input label="Origin port" name="origin_port" placeholder="e.g. Singapore" value={form.origin_port} onChange={handleChange} required />
            <Select
              label="Destination port"
              name="destination_port"
              value={form.destination_port}
              onChange={handleChange}
              required
              options={destinations.map((port) => ({ value: port, label: port }))}
            />
            <Input label="ETA (UTC)" id="eta" name="eta" type="datetime-local" value={form.eta} onChange={handleChange} required />
            <Input label="ETD (UTC, optional)" id="etd" name="etd" type="datetime-local" value={form.etd} onChange={handleChange} />
          </div>
        </Card>

        <Card>
          <SectionHeader title="Cargo" subtitle="Containers on board" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-x-4 gap-y-5">
            <Input label="Total containers" name="total_containers" type="number" min={0} placeholder="0" value={form.total_containers} onChange={handleChange} mono suffixElement="TEU" />
            <Input label="Import" name="import_containers" type="number" min={0} placeholder="0" value={form.import_containers} onChange={handleChange} mono />
            <Input label="Export" name="export_containers" type="number" min={0} placeholder="0" value={form.export_containers} onChange={handleChange} mono />
            <Input label="Reefer" name="reefer_containers" type="number" min={0} placeholder="0" value={form.reefer_containers} onChange={handleChange} mono />
            <Input label="Hazardous" name="hazardous_containers" type="number" min={0} placeholder="0" value={form.hazardous_containers} onChange={handleChange} mono />
          </div>
          <div className="mt-5">
            <Input label="Description (optional)" id="cargo_description" name="cargo_description" placeholder="e.g. Textiles and machinery" value={form.cargo_description} onChange={handleChange} />
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line-strong pt-5">
          <p className="text-ink-2">
            Submitting to <span className="font-semibold text-ink">{form.destination_port || '—'}</span> port authority
          </p>
          <div className="flex items-center gap-2">
            {isDraft && <Button
              type="button"
              variant="secondary"
              loading={draftLoading}
              icon={<Save className="h-4 w-4" />}
              onClick={() => submit('draft')}
            >
              Save draft
            </Button>}
            <Button
              type="submit"
              variant="operational"
              loading={loading}
              icon={<Send className="h-4 w-4" />}
            >
              {isDraft ? 'Send report' : 'Send changes'}
            </Button>
          </div>
        </div>
      </form>
    </AppLayout>
  );
};

export default CreateReport;
