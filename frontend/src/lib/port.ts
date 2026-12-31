import { formatDateTime } from './format';
import type { Report } from '../components/report/ReportSections';

export interface Berth {
  id: number;
  berth_code: string;
  name: string;
  status: string;
  depth_meters: number;
  length_meters: number;
  bollards: number;
  cranes_allocated: number;
  current_vessel_name: string | null;
  updated_at: string;
}

export interface CraneRecord {
  id: number;
  crane_code: string;
  name: string;
  crane_type: string;
  status: string;
  moves_per_hour: number;
  max_reach_rows: string;
  safe_working_load_tons: string;
  assigned_berth_code: string | null;
  updated_at: string;
}

export interface YardBlock {
  id: number;
  block_code: string;
  cargo_type: string;
  capacity_teu: number;
  current_occupancy_teu: number;
  density_percent: number;
  status: string;
  updated_at: string;
}

/** Yard blocks at or above this share of capacity are flagged. */
export const YARD_LIMIT = 85;

/** Water kept under the keel when matching a vessel to a berth, in metres. */
export const KEEL_CLEARANCE = 1;

/** Reports that still need a berth or are using one. */
export const isOpen = (r: Report) => !['REJECTED', 'COMPLETED', 'CANCELLED', 'DRAFT'].includes(r.status);

/** Reports the agent can still change, because the port has not decided on them. */
export const canEdit = (r: Report) => ['DRAFT', 'SENT', 'UNDER_REVIEW', 'CHANGES_REQUESTED'].includes(r.status);

export const isFree = (b: Berth) => !b.current_vessel_name && !['MAINTENANCE', 'CRITICAL'].includes(b.status);

export const isCraneReady = (c: CraneRecord) => !['MAINTENANCE', 'CRITICAL'].includes(c.status);

/** Berth records name their vessel, sometimes followed by a note such as "(ETA 14:00 UTC)". */
export const vesselAt = (b: Berth) => b.current_vessel_name?.replace(/\s*\(.*\)\s*$/, '') || null;

export const berthOf = (r: Report, berths: Berth[]) => berths.find((b) => vesselAt(b) === r.vessel_name) ?? null;

export const fits = (r: Report, b: Berth) =>
  b.length_meters >= (r.vessel_length ?? 0) && b.depth_meters >= (r.vessel_draft ?? 0) + KEEL_CLEARANCE;

/** Free berths the vessel fits, snuggest first, so that deep berths stay open for deep ships. */
export const fittingBerths = (r: Report, berths: Berth[]) =>
  berths
    .filter((b) => isFree(b) && fits(r, b))
    .sort((a, b) => a.length_meters - b.length_meters || a.depth_meters - b.depth_meters);

export interface Allocation {
  report: Report;
  berth: Berth | null;
  reason: string;
}

export interface PlannedBerth {
  report_id: number;
  berth_id: number;
  start_at: string;
}

/**
 * Which accepted vessel should get which free berth. Vessels in the plan the port chose keep to it.
 * Any other gets the snuggest berth left, in order of arrival.
 */
export const planAllocations = (reports: Report[], berths: Berth[], planned: PlannedBerth[] = []): Allocation[] => {
  const waiting = reports.filter((r) => r.status === 'ACCEPTED' && !berthOf(r, berths));
  const slots = planned.filter((s) => waiting.some((r) => r.id === s.report_id));
  const taken = new Set(slots.map((s) => s.berth_id));
  return waiting
    .sort((a, b) => a.eta.localeCompare(b.eta))
    .map((report) => {
      const slot = slots.find((s) => s.report_id === report.id);
      const planBerth = berths.find((b) => b.id === slot?.berth_id);
      if (slot && planBerth) {
        const next = slots.find((s) => s.berth_id === slot.berth_id) === slot;
        const now = next && fittingBerths(report, berths).some((b) => b.id === planBerth.id);
        return {
          report,
          berth: now ? planBerth : null,
          reason: `Planned for ${planBerth.berth_code} from ${formatDateTime(slot.start_at, false)} UTC${now ? '' : next ? '. Waiting for that berth to clear' : ', after another ship'}`,
        };
      }
      const berth = fittingBerths(report, berths).find((b) => !taken.has(b.id)) ?? null;
      if (berth) {
        taken.add(berth.id);
        return {
          report,
          berth,
          reason: `${berth.length_meters} m of quay and ${berth.depth_meters} m of water for a ${report.vessel_length ?? '?'} m ship drawing ${report.vessel_draft ?? '?'} m`,
        };
      }
      const able = berths.filter((b) => fits(report, b)).map((b) => b.berth_code);
      return {
        report,
        berth: null,
        reason: able.length ? `Only ${able.join(' and ')} can take it. Waiting for that berth to clear` : 'No berth is long and deep enough',
      };
    });
};

export const yardTotals = (blocks: YardBlock[]) => {
  const capacity = blocks.reduce((sum, b) => sum + b.capacity_teu, 0);
  const used = blocks.reduce((sum, b) => sum + b.current_occupancy_teu, 0);
  return { capacity, used, percent: capacity ? (used / capacity) * 100 : 0 };
};

export const yardStatus = (percent: number) => (percent >= YARD_LIMIT ? 'WARNING' : percent < 70 ? 'OPTIMAL' : 'NORMAL');

