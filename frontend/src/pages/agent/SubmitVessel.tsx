import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { AppLayout } from '../../components/layout/AppLayout';
import { Card } from '../../components/ui/Card';
import { Notice } from '../../components/ui/Notice';
import { PageHeader } from '../../components/ui/PageHeader';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ArrowLeft, ClipboardList, Ship } from 'lucide-react';

export const SubmitVessel: React.FC = () => {
  const [formData, setFormData] = useState({
    vessel_name: '',
    imo_number: '',
    vessel_type: 'Container Ship',
    eta: '',
    origin: '',
    destination: 'Rotterdam',
    container_count: '',
    vessel_length: '',
    vessel_draft: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const { token } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleAutofill = () => {
    const randomImo = 'IMO99' + Math.floor(10000 + Math.random() * 90000);
    const in36h = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 16);

    setFormData({
      vessel_name: 'CMA CGM Palais',
      imo_number: randomImo,
      vessel_type: 'Container Ship',
      eta: in36h,
      origin: 'Singapore',
      destination: 'Rotterdam',
      container_count: '14500',
      vessel_length: '399',
      vessel_draft: '16'
    });
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await axios.post(
        'http://localhost:8000/api/vessels',
        {
          ...formData,
          container_count: parseInt(formData.container_count, 10),
          vessel_length: parseInt(formData.vessel_length, 10),
          vessel_draft: parseInt(formData.vessel_draft, 10),
          eta: new Date(formData.eta).toISOString()
        },
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      setSuccess(true);
      setTimeout(() => {
        navigate('/agent/my-vessels');
      }, 1000);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to submit vessel declaration. Verify IMO uniqueness.');
      setLoading(false);
    }
  };

  return (
    <AppLayout pageTitle="Submit vessel">
      <PageHeader
        title="Submit vessel"
        subtitle="Arrival notification and cargo manifest under the ISPS code."
        badge="Port notice form"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              icon={<ClipboardList className="h-4 w-4" />}
              onClick={handleAutofill}
            >
              Fill sample data
            </Button>
            <Button
              variant="secondary"
              icon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => navigate('/agent')}
            >
              Cancel
            </Button>
          </div>
        }
      />

      <div>
        {error && (
          <Notice tone="bad" title="Vessel not submitted" className="mb-6">
            {error}
          </Notice>
        )}

        {success && (
          <Notice tone="good" title="Vessel submitted" className="mb-6">
            Forwarding to the Rotterdam Port Authority incoming queue…
          </Notice>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <SectionHeader
              title="Vessel"
              subtitle="Registered vessel name, IMO identifier, and class"
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-5">
              <Input
                label="Vessel name"
                name="vessel_name"
                placeholder="e.g. CMA CGM Palais"
                value={formData.vessel_name}
                onChange={handleChange}
                required
              />

              <Input
                label="IMO number"
                name="imo_number"
                placeholder="e.g. IMO9836074"
                value={formData.imo_number}
                onChange={handleChange}
                required
                mono
                helperText="7-digit unique identifier"
              />

              <Select
                label="Vessel type"
                name="vessel_type"
                value={formData.vessel_type}
                onChange={handleChange}
                required
                options={[
                  { value: 'Container Ship', label: 'Container Ship (Fully Cellular)' },
                  { value: 'Bulk Carrier', label: 'Bulk Carrier (Gearless/Geared)' },
                  { value: 'Oil Tanker', label: 'Crude / Product Tanker' },
                  { value: 'Ro-Ro', label: 'Roll-on/Roll-off (Vehicle Carrier)' },
                  { value: 'General Cargo', label: 'Multi-Purpose General Cargo' },
                ]}
              />
            </div>
          </Card>

          <Card>
            <SectionHeader
              title="Voyage"
              subtitle="Estimated time of arrival and pilot boarding waypoint"
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-5">
              <Input
                label="Estimated time of arrival"
                type="datetime-local"
                name="eta"
                value={formData.eta}
                onChange={handleChange}
                required
                helperText="Local port entry timetable"
              />

              <Input
                label="Port of origin"
                name="origin"
                placeholder="e.g. Shanghai / Singapore"
                value={formData.origin}
                onChange={handleChange}
                required
              />

              <Input
                label="Destination port"
                name="destination"
                placeholder="Rotterdam"
                value={formData.destination}
                onChange={handleChange}
                required
              />
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <SectionHeader
                title="Cargo"
                subtitle="Inbound container load"
              />
              <div>
                <Input
                  label="Container count"
                  type="number"
                  name="container_count"
                  placeholder="e.g. 12500"
                  value={formData.container_count}
                  onChange={handleChange}
                  required
                  min="1"
                  mono
                  suffixElement="TEU"
                  helperText="Twenty-foot equivalent unit volume"
                />
              </div>
            </Card>

            <Card>
              <SectionHeader
                title="Dimensions"
                subtitle="Hull specifications for berth safety"
              />
              <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                <Input
                  label="Length (LOA)"
                  type="number"
                  name="vessel_length"
                  placeholder="e.g. 399"
                  value={formData.vessel_length}
                  onChange={handleChange}
                  required
                  min="10"
                  mono
                  suffixElement="m"
                />

                <Input
                  label="Maximum draft"
                  type="number"
                  name="vessel_draft"
                  placeholder="e.g. 16"
                  value={formData.vessel_draft}
                  onChange={handleChange}
                  required
                  min="1"
                  step="0.1"
                  mono
                  suffixElement="m"
                />
              </div>
            </Card>
          </div>

          <div className="flex justify-end border-t border-line pt-5">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => navigate('/agent')}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="operational"
                size="md"
                loading={loading}
                icon={<Ship className="h-4 w-4" />}
              >
                Submit vessel
              </Button>
            </div>
          </div>
        </form>
      </div>
    </AppLayout>
  );
};

export default SubmitVessel;
