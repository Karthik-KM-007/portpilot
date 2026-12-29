import React from 'react';
import { stepNote, stepTitle, stepWhen, type HistoryEntry } from '../../lib/history';
import type { Live } from '../../lib/api';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import { SectionHeader } from '../ui/SectionHeader';

/** Every recorded step of one report, oldest first. */
export const ReportHistory: React.FC<{ history: Live<HistoryEntry[]> }> = ({ history }) => (
  <Card>
    <SectionHeader title="History" subtitle="Every recorded step, times in UTC" />
    {history.error ? (
      <Notice tone="bad" title="History could not be loaded">
        {history.error}
      </Notice>
    ) : (
      <ol className="divide-y divide-line">
        {(history.data ?? []).map((h) => (
          <li key={h.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6">
              <span className="font-semibold">{stepTitle(h)}</span>
              <span className="num text-sm text-ink-2">{stepWhen(h)}</span>
            </div>
            {stepNote(h) && <p className="mt-0.5 break-words text-ink-2">{stepNote(h)}</p>}
          </li>
        ))}
      </ol>
    )}
  </Card>
);
