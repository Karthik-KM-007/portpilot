import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppLayout } from '../../components/layout/AppLayout';
import type { Report } from '../../components/report/ReportSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { useLive } from '../../lib/api';
import { canEdit } from '../../lib/port';
import CreateReport from './CreateReport';

const EditReport: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, loading } = useLive<Report>(`/api/reports/${id}`);
  const navigate = useNavigate();
  // Keep the version the form opened with. Later refreshes must not close a half-finished edit.
  const [opened, setOpened] = useState<Report | null>(null);
  if (data && !opened && canEdit(data)) setOpened(data);

  if (opened) return <CreateReport editing={opened} />;
  return (
    <AppLayout pageTitle="Edit report">
      {loading ? (
        <LoadingState label="Loading report…" />
      ) : (
        <Card flush>
          <EmptyState
            title={data ? 'This report can no longer be edited' : 'Report not found'}
            description={data ? 'The port authority has already decided on it.' : 'This report could not be loaded.'}
            action={
              <Button variant="secondary" size="sm" onClick={() => navigate(data ? `/agent/reports/${data.id}` : '/agent/my-reports')}>
                {data ? 'View report' : 'Back to my reports'}
              </Button>
            }
          />
        </Card>
      )}
    </AppLayout>
  );
};

export default EditReport;
