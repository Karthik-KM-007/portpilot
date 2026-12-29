import { usePort } from '../../context/PortContext';
import { useConditions } from '../../lib/harbour';
import { isCraneReady, planAllocations, YARD_LIMIT } from '../../lib/port';

interface Alert {
  text: string;
  to: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What needs someone's attention right now, worked out from the live records. */
export const useAlerts = (authority: boolean): Alert[] => {
  const { reports, berths, cranes, yard } = usePort();
  const { conditions } = useConditions();
  const alerts: Alert[] = [];

  if (!authority) {
    reports
      .filter((r) => r.status === 'CHANGES_REQUESTED')
      .forEach((r) => alerts.push({ text: `Changes requested for ${r.vessel_name}`, to: `/agent/reports/${r.id}` }));
    const drafts = reports.filter((r) => r.status === 'DRAFT').length;
    if (drafts) alerts.push({ text: `${plural(drafts, 'draft')} not sent`, to: '/agent/my-reports' });
    return alerts;
  }

  const waiting = reports.filter((r) => ['SENT', 'UNDER_REVIEW'].includes(r.status)).length;
  if (waiting) alerts.push({ text: `${plural(waiting, 'arrival report')} to review`, to: '/authority/vessels' });
  const unberthed = planAllocations(reports, berths).length;
  if (unberthed) alerts.push({ text: `${plural(unberthed, 'accepted vessel')} without a berth`, to: '/authority/berths' });
  yard
    .filter((b) => b.density_percent >= YARD_LIMIT)
    .forEach((b) => alerts.push({ text: `Yard block ${b.block_code} is ${Math.round(b.density_percent)}% full`, to: '/authority/yard' }));
  cranes
    .filter((c) => !isCraneReady(c))
    .forEach((c) => alerts.push({ text: `Crane ${c.crane_code} is out of service`, to: '/authority/cranes' }));
  if (conditions && conditions.gusts >= 34)
    alerts.push({ text: `Gale-force gusts, ${Math.round(conditions.gusts)} kn at the Maasvlakte`, to: '/authority' });
  return alerts;
};
