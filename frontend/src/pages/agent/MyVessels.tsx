import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchField } from '../../components/ui/SearchField';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import { FilePlus2, Ship } from 'lucide-react';

interface Vessel {
  id: number;
  vessel_name: string;
  imo_number: string;
  vessel_type: string;
  eta: string;
  origin: string;
  destination: string;
  container_count: number;
  vessel_length: number;
  vessel_draft: number;
  status: string;
  created_at: string;
}

export const MyVessels: React.FC = () => {
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const { token } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchVessels = async () => {
      try {
        const response = await axios.get('http://localhost:8000/api/vessels', {
          headers: { Authorization: `Bearer ${token}` }
        });
        setVessels(response.data);
      } catch (err) {
        console.error('Error fetching vessels:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchVessels();
  }, [token]);

  const filtered = vessels.filter(v =>
    v.vessel_name.toLowerCase().includes(search.toLowerCase()) ||
    v.imo_number.toLowerCase().includes(search.toLowerCase()) ||
    v.origin.toLowerCase().includes(search.toLowerCase()) ||
    v.destination.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <AppLayout pageTitle="My vessels">
        <LoadingState label="Loading declared vessels…" />
      </AppLayout>
    );
  }

  const submitButton = (
    <Button icon={<FilePlus2 className="h-4 w-4" />} onClick={() => navigate('/agent/submit')}>
      Submit vessel
    </Button>
  );

  return (
    <AppLayout pageTitle="My vessels">
      <PageHeader
        title="My vessels"
        subtitle="Voyage manifests submitted to the Rotterdam Port Authority."
        badge={`${vessels.length} declared`}
        actions={submitButton}
      />

      <Card flush>
        <div className="p-4">
          <SearchField
            className="w-full max-w-sm"
            value={search}
            onChange={setSearch}
            placeholder="Search by name, IMO or port"
          />
        </div>
        {filtered.length > 0 ? (
          <div className="relative overflow-x-auto border-t border-line">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vessel</th>
                  <th>Type</th>
                  <th>ETA (UTC)</th>
                  <th>Containers</th>
                  <th>Route</th>
                  <th>Length / draft</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="font-semibold text-ink">{v.vessel_name}</div>
                      <div className="num text-sm text-ink-2">{v.imo_number}</div>
                    </td>
                    <td>{v.vessel_type}</td>
                    <td className="num whitespace-nowrap">{formatDateTime(v.eta, false)}</td>
                    <td className="num whitespace-nowrap">{v.container_count.toLocaleString()} TEU</td>
                    <td>
                      {v.origin} to <span className="font-semibold text-ink">{v.destination}</span>
                    </td>
                    <td className="num whitespace-nowrap">
                      {v.vessel_length}m / {v.vessel_draft}m
                    </td>
                    <td>
                      <StatusBadge status={v.status} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No vessels found"
            description="You have not submitted any vessels matching this search."
            icon={<Ship className="h-5 w-5" />}
            action={submitButton}
          />
        )}
      </Card>
    </AppLayout>
  );
};
