import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { BerthPanel } from '../../components/port/BerthPanel';
import { HarbourConditions } from '../../components/port/HarbourConditions';
import { Ring, ShipProfile, WindDial, YardStacks } from '../../components/port/HarbourGraphics';
import { QuayPlan } from '../../components/port/QuayPlan';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { Notice } from '../../components/ui/Notice';
import { SearchField } from '../../components/ui/SearchField';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime, relativeTime } from '../../lib/format';
import { berthOf, isCraneReady } from '../../lib/port';
import { useHarbourPage } from '../../lib/useHarbourPage';
import { HarbourScene } from '../../scene/HarbourScene';
import { AFTER_DARK } from '../../scene/themes';

const VIEW = { x: -72, y: 22, z: 20, distance: 900, turn: 24, rise: 9.5 };
const SHIP = { '--p1': '#1f7a70', '--p2': '#b04d2c', '--p3': '#d3c6a6', '--p4': '#c98f3a', '--house': '#efece0', '--hull': '#43534c' } as React.CSSProperties;

export const AuthorityOverview: React.FC = () => {
  const p = useHarbourPage();
  const navigate = useNavigate();
  if (p.loading) return (
      <AppLayout pageTitle="Harbour">
        <LoadingState label="Loading the harbour…" />
      </AppLayout>
    );
  const { berth, conditions } = p;
  const longest = Math.max(400, ...p.open.map((r) => r.vessel_length ?? 0));

  return (
    <AppLayout pageTitle="Harbour">
      <h1 className="sr-only">Harbour</h1>
      {p.error && (
        <Notice tone="bad" title="Some records could not be loaded" className="mb-5">
          {p.error}
        </Notice>
      )}

      <section className="card overflow-hidden">
        <div className="relative h-[400px] sm:h-[440px]">
          <HarbourScene
            className="absolute inset-0"
            theme={AFTER_DARK}
            accent="#43cfa0"
            view={VIEW}
            selected={berth?.berth_code ?? null}
            onSelect={p.setPicked}
            onShip={(id) => navigate(`/authority/vessels/${id}`)}
            labelClass="glass absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold transition-colors aria-pressed:!bg-accent aria-pressed:text-on-accent"
            shipClass="glass absolute bottom-3 -translate-x-1/2 whitespace-nowrap rounded-[12px] px-3 py-1.5 text-left text-[13px] leading-snug after:absolute after:top-full after:left-1/2 after:h-3 after:w-px after:bg-white/50"
            fallback={<QuayPlan selected={berth?.berth_code ?? null} onSelect={(b) => p.setPicked(b.berth_code)} />}
          />
        </div>
        {berth && (
          <div className="p-6 sm:px-7">
            <BerthPanel key={berth.id} berth={berth} />
          </div>
        )}
      </section>

      <Card className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="hull text-2xl leading-8">Let the AI plan the day</h2>
          <p className="mt-1 text-ink-2">It predicts how long each ship needs, then gives every ship a berth and a time.</p>
        </div>
        <Button size="lg" onClick={() => navigate('/authority/planner')}>
          Open the planner
        </Button>
      </Card>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 xl:grid-cols-4">
        <Card className="flex flex-col justify-between [background:linear-gradient(160deg,#17473b,#0f2b25)]">
          <p className="text-sm text-ink-2">Vessels in hand</p>
          <p className="hull num mt-3 text-[56px] leading-none">{p.open.length}</p>
          <p className="num mt-3 text-sm text-ink-2">{p.teu.toLocaleString()} TEU declared</p>
        </Card>
        <Card className="flex flex-col justify-between">
          <p className="text-sm text-ink-2">Free berths</p>
          <p className="hull num mt-3 text-[56px] leading-none">{p.free.length}</p>
          <div className="mt-4 flex gap-1.5">
            {p.berths.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => p.setPicked(b.berth_code)}
                className={`num h-8 rounded-[8px] text-[12px] font-semibold ${p.free.includes(b) ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn'}`}
                style={{ flex: `${b.length_meters} 0 0` }}
              >
                {b.berth_code}
              </button>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col justify-between">
          <p className="text-sm text-ink-2">Cranes in service</p>
          <p className="hull num mt-3 text-[56px] leading-none">{p.ready.length}</p>
          <div>
            <div className="mt-4 flex gap-1.5" aria-hidden="true">
              {p.cranes.map((c) => (
                <span key={c.id} className={`h-2.5 flex-1 rounded-full ${isCraneReady(c) ? 'bg-accent' : 'bg-chart-track'}`} />
              ))}
            </div>
            <p className="num mt-2 text-sm text-ink-2">{p.moves} moves an hour together</p>
          </div>
        </Card>
        <Card className="flex items-center justify-between gap-3">
          <div className="flex h-full flex-col justify-between">
            <p className="text-sm text-ink-2">Yard in use</p>
            <p className="num text-sm text-ink-2">
              <span className="block text-xl text-ink">{(p.totals.capacity - p.totals.used).toLocaleString()}</span>TEU of room
            </p>
          </div>
          <Ring percent={p.totals.percent} size={132}>
            <span className="hull num text-[28px]">{Math.round(p.totals.percent)}%</span>
          </Ring>
        </Card>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-5">
          <Card>
            <SectionHeader
              title="Arrivals"
              actions={<SearchField className="w-64 sm:w-72" value={p.search} onChange={p.setSearch} placeholder="Search vessel, IMO or origin" />}
            />
            <ul className="-mx-3 space-y-1">
              {p.shown.map((r) => (
                <li key={r.id}>
                  <Link to={`/authority/vessels/${r.id}`} className="group grid grid-cols-2 items-center gap-x-6 gap-y-3 rounded-[16px] px-3 py-4 transition-colors hover:bg-sunken md:grid-cols-[180px_minmax(0,1fr)_120px_120px]">
                    <span>
                      <span className="block font-semibold">{r.vessel_name}</span>
                      <span className="text-sm text-ink-2">From {r.origin_port}</span>
                    </span>
                    <span className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto" style={SHIP}>
                      <ShipProfile length={r.vessel_length ?? 250} teu={r.total_containers ?? 0} longest={longest} className="block w-full" />
                      <span className="num mt-1 block text-[13px] text-ink-3">{r.vessel_length ?? '?'} m, {(r.total_containers ?? 0).toLocaleString()} TEU</span>
                    </span>
                    <span className="num text-sm">
                      <span className="block">{formatDateTime(r.eta, false)}</span>
                      <span className="text-ink-3">{relativeTime(r.eta)}</span>
                    </span>
                    <span className="flex items-center justify-between">
                      <span>
                        <StatusBadge status={r.status === 'SENT' ? 'NEW' : r.status} size="sm" />
                        <span className="block text-sm text-ink-3">{berthOf(r, p.berths)?.berth_code ?? 'No berth yet'}</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-ink-3 group-hover:text-accent" />
                    </span>
                  </Link>
                </li>
              ))}
              {p.shown.length === 0 && <li className="px-3 py-8 text-ink-2">{p.open.length ? 'No vessel matches.' : 'No vessels in hand.'}</li>}
            </ul>
          </Card>
        </div>
        <div className="space-y-5">
          <Card>
            <SectionHeader title="Conditions at the harbour mouth" />
            {conditions && (
              <div className="mb-5 grid place-items-center rounded-[16px] bg-sunken py-4">
                <WindDial from={conditions.windDegrees} name={conditions.windFrom} knots={conditions.wind} size={150} />
              </div>
            )}
            <HarbourConditions />
          </Card>
          <Card>
            <SectionHeader title="Yard" actions={<Link to="/authority/yard" className="text-sm font-semibold text-accent hover:underline">Manage yard</Link>} />
            <YardStacks blocks={p.yard} />
          </Card>
        </div>
      </div>
    </AppLayout>
  );
};

export default AuthorityOverview;
