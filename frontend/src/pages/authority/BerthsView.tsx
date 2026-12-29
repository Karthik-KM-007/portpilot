import React from 'react';
import { usePort } from '../../context/PortContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { AllocationPlan } from '../../components/port/AllocationPlan';
import { BerthPanel } from '../../components/port/BerthPanel';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { isFree } from '../../lib/port';

export const BerthsView: React.FC = () => {
  const { berths, loading, error } = usePort();

  return (
    <AppLayout pageTitle="Berths">
      {loading ? (
        <LoadingState label="Loading berths…" />
      ) : (
        <>
          <PageHeader
            title="Berths"
            subtitle="Allocate vessels, record arrivals and departures, or close a berth."
            badge={`${berths.filter(isFree).length} of ${berths.length} free.`}
          />
          {error && (
            <Notice tone="bad" title="Berths could not be loaded" className="mb-6">
              {error}
            </Notice>
          )}
          <AllocationPlan className="mb-6" />
          <div className="space-y-4">
            {berths.map((b) => (
              <Card key={b.id}>
                <BerthPanel berth={b} />
              </Card>
            ))}
          </div>
        </>
      )}
    </AppLayout>
  );
};
