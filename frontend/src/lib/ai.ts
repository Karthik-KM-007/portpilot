/** What the server's models and planner answer. */
export interface Reason {
  feature: string;
  label: string;
  /** Empty when a ship has not been here before */
  value: number | null;
  hours: number;
}

export interface HoursAnswer {
  low: number;
  hours: number;
  high: number;
  average_ship: number;
  reasons: Reason[];
}

export interface Prediction {
  id: number;
  report_id: number | null;
  vessel_name: string;
  predicted_waiting_time_hours: number;
  predicted_stay_hours: number | null;
  long_wait_percent: number | null;
  congestion_level: string;
  created_at: string;
  details: { wait: HoursAnswer; stay: HoursAnswer; long_wait_percent: number; assumed: string[]; beyond_training: boolean } | null;
}

/** A fact the model used, in words. */
export const reasonValue = ({ feature, value }: Reason) => {
  if (value === null) return 'not been here before';
  switch (feature) {
    case 'teu':
      return `${Math.round(value).toLocaleString()} TEU`;
    case 'international':
      return value ? 'yes' : 'no';
    case 'busy':
      return `${Math.round(value * 100)}%`;
    case 'queue':
    case 'calls7':
    case 'next24':
      return `${value.toFixed(1)} for each berth`;
    case 'berths':
      return String(value);
    case 'next_teu':
      return `${Math.round(value).toLocaleString()} TEU for each berth`;
    case 'backlog':
    case 'queue_age':
      return `${value.toFixed(0)} h for each berth`;
    case 'queue_oldest':
      return `${value.toFixed(0)} h`;
    case 'pace30':
      return `${Math.round(value)} TEU`;
    default:
      return `${value.toFixed(0)} h on average`;
  }
};

interface Score {
  name: string;
  mae: number;
  median_error: number;
  r2: number;
  used?: boolean;
}

interface Waits {
  mean: number;
  p90: number;
  max: number;
  over_day_percent: number;
}

export interface Saving {
  first: Waits;
  plan: Waits;
  perfect: Waits;
  saved_percent: number;
}

interface TestedModel {
  compared: Score[];
  in_range_percent: number;
  within_6h_percent: number;
  /** Average hours each fact moved the answers for the test ships */
  importance: { feature: string; label: string; hours: number }[];
}

export interface Results {
  source: string;
  train: number;
  test: number;
  ports: number;
  learned_from: string;
  tested_on: string;
  wait: TestedModel;
  stay: TestedModel;
  long_wait: { hours: number; auc: number; checked: { said: string; ships: number; happened_percent: number }[] };
  planning: {
    ships: number;
    runs: number;
    known_ahead_hours: number;
    total: Saving;
    ports: (Saving & { port_code: string; name: string; ships: number; berths: number })[];
    busier: (Saving & { traffic_percent: number })[];
  };
}

export interface PlanShip {
  id: string;
  report_id: number | null;
  name: string;
  arrives_in: number;
  overdue: boolean;
  containers: number;
  length: number;
  draft: number;
  stay: { low: number; hours: number; high: number };
  beyond_training: boolean;
}

export interface PlanBerth {
  id: number;
  code: string;
  name: string;
  length: number;
  depth: number;
  cranes: number;
  cranes_total: number;
  closed: boolean;
  taken_by: string | null;
  free_in: number;
  pace: number;
}

export interface PlanSlot {
  ship: string;
  berth: number;
  start_in: number;
  end_in: number;
  start_at: string;
  end_at: string;
  wait: number;
  moved: boolean;
}

export interface Tally {
  waiting_hours: number;
  average_wait: number;
  longest_wait: number;
  over_day: number;
}

export interface Plan {
  now: string;
  example: boolean;
  changed: boolean;
  ships: PlanShip[];
  berths: PlanBerth[];
  slots: PlanSlot[];
  first_come_slots: PlanSlot[];
  no_berth: string[];
  totals: { plan: Tally; first_come: Tally; before: Tally | null; kept: Tally | null };
  storm: { start_in: number; end_in: number } | null;
}
