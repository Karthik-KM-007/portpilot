import { formatDateTime } from './format';

/** One recorded step of a report. */
export interface HistoryEntry {
  id: number;
  report_id: number;
  report_number: string;
  vessel_name: string;
  previous_status: string | null;
  new_status: string;
  changed_by_name: string | null;
  notes: string | null;
  created_at: string;
}

const STEPS: Record<string, string> = {
  DRAFT: 'Draft saved',
  SENT: 'Sent to the port',
  UNDER_REVIEW: 'Under review',
  ACCEPTED: 'Accepted',
  CHANGES_REQUESTED: 'Changes requested',
  REJECTED: 'Rejected',
  BERTHED: 'Alongside',
  COMPLETED: 'Departed',
  CANCELLED: 'Cancelled',
};

// Notes the server writes by itself, which only repeat the step and the name beside it
const AUTOMATIC = /^(Status updated by|Initial submission|Initial report created|Draft created|Draft sent|Changed |No details changed|Alongside at|Departed )/;

/** What happened, in a few words. */
export const stepTitle = (h: HistoryEntry) => {
  if (h.previous_status === 'DRAFT' && h.new_status === 'DRAFT') return 'Draft changed';
  if (h.new_status === 'SENT' && h.previous_status && h.previous_status !== 'DRAFT')
    return h.previous_status === 'CHANGES_REQUESTED' ? 'Corrected and sent again' : 'Changed by the agent';
  if (h.previous_status === h.new_status && h.notes?.startsWith('Berth ')) return h.notes;
  return STEPS[h.new_status] ?? h.new_status;
};

/** Anything the title does not already say: what was changed, or a note someone wrote. */
export const stepNote = (h: HistoryEntry) => {
  if (!h.notes || h.notes === stepTitle(h)) return null;
  if (h.notes.startsWith('Changed ')) return h.notes;
  return AUTOMATIC.test(h.notes) ? null : h.notes;
};

export const stepWhen = (h: HistoryEntry) =>
  [formatDateTime(h.created_at), h.changed_by_name].filter(Boolean).join(', ');
