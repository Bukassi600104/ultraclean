import Link from 'next/link';
import { reportAreas } from '@/lib/farm-report-areas';
import type { FishCycle, FishCycleData } from '@/lib/farm-stock-counts';

const fishAreas = reportAreas.filter(area => area.group === 'Catfish');
const count = (n: number) => n.toLocaleString('en-NG');
const day = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function MovementSummary({cycle}: {cycle: FishCycle}) {
  if (cycle.check) return <p className="text-amber-900">Check the movement dates and balances before using this total.</p>;
  if (!cycle.start) return <p className="text-slate-600">This cycle began before your reporting period.</p>;
  const values = [
    ['Start', cycle.opening], ['Deaths', cycle.deaths], ['Sold', cycle.sold],
    ['Added or moved in', cycle.added], ['Other removals', cycle.removed],
  ] as const;
  return <>
    <p className="text-xs text-slate-600">{cycle.end ? day(cycle.start) + ' to ' + day(cycle.end) : 'Since ' + day(cycle.start)}</p>
    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
      {values.map(([label, n], i) => (i < 3 || n) && n !== null ?
        <div key={label} className="flex gap-1">
          <dt className="text-slate-600">{label}</dt><dd className="font-medium tabular-nums">{count(n)}</dd>
        </div> : null)}
    </dl>
  </>;
}

export function FishCycles({data, supervisor}: {data?: FishCycleData; supervisor: boolean}) {
  if (!data) return null;
  const units = data.units.map(unit => {
    const area = fishAreas.find(a => a.key === unit.area);
    return {...unit, site: area?.site ?? unit.site, name: area?.name ?? unit.name};
  });
  const sites = Array.from(new Set([...fishAreas.map(a => a.site), ...units.map(u => u.site)]));
  const history = units.flatMap(u => u.cycles.filter(c => c.end).map(c => ({unit: u, cycle: c})));
  return <section aria-label="Catfish by farm" className="mt-4 border-t border-[#d5ded3] pt-4 text-sm">
    <h4 className="font-bold text-[#192d22]">Catfish by farm</h4>
    <p className="mt-1 text-slate-600">Each pond or vat starts a new cycle when fish go in after it empties. Only stock movements count here.</p>
    {data.unallocated !== null && data.unallocated !== 0 && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-amber-900">
      {data.unallocated > 0 ? count(data.unallocated) + ' fish have no pond or vat assigned. They are already in farm stock.' : 'Assigned fish exceed farm stock. Check the movement history.'}
    </p>}
    {sites.map(site => {
      const groups = units.filter(u => u.site === site);
      const current = groups.flatMap(u => u.cycles.filter(c => !c.end));
      const missing = fishAreas.filter(a => a.site === site && !groups.some(u => u.area === a.key));
      return <div key={site} className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-1 rounded-md bg-[#edf4eb] px-2 py-2 font-semibold text-[#24583f]">
          <h5>{site}</h5>
          {current.length > 0 && <span>{current.some(c => c.check) ? 'Check balances' :
            count(current.reduce((total, c) => total + c.remaining, 0)) + ' in listed groups'}</span>}
        </div>
        {groups.map(unit => {
          const cycle = unit.cycles.find(c => !c.end);
          const ambiguous = unit.area && groups.some(other => other.id !== unit.id && other.area === unit.area);
          return <div key={unit.id} className="border-b border-slate-100 px-2 py-2">
            <div className="flex flex-wrap justify-between gap-1 font-semibold">
              <span>{unit.name}</span>
              {cycle && !cycle.check && <span>{count(cycle.remaining)} left</span>}
            </div>
            {ambiguous && <p className="text-amber-900">Two groups match this location. Check the batch names before posting deaths.</p>}
            {cycle ? <MovementSummary cycle={cycle}/> : <p className="text-slate-600">{unit.cycles.length ? 'Empty · last cycle closed' : 'No stock assigned'}</p>}
          </div>;
        })}
        {missing.length > 0 && <p className="px-2 pt-2 text-slate-600">
          {missing.map(a => a.name).join(', ')} · {supervisor ? 'No assigned group in this view' : 'No linked fish group in this view'}
        </p>}
      </div>;
    })}
    {history.length > 0 && <details className="mt-2">
      <summary className="cursor-pointer py-3 font-semibold text-[#24583f]">Previous cycles ({history.length})</summary>
      {history.map(({unit, cycle}, index) => <div key={unit.id + ':' + index} className="border-t py-2">
        <p className="font-medium">{unit.site} · {unit.name} · 0 left</p>
        <MovementSummary cycle={cycle}/>
      </div>)}
    </details>}
    <details className="mt-2">
      <summary className="cursor-pointer py-3 font-semibold text-[#24583f]">{supervisor ? 'How to keep balances up to date' : 'Set up ponds and vats'}</summary>
      {supervisor ? <p>Choose the correct pond or vat for each sale or death. If it is missing, ask the MD/Owner to assign it. Record each death only once.</p> :
        <ol className="list-decimal space-y-2 pl-5">
          <li>In <Link className="font-semibold text-[#24583f] underline" href="/dashboard/farm/batches">Sites and batches</Link>, use the exact site and batch names so daily reports match. Choose <strong>catfish</strong> and <strong>pond</strong> for both ponds and vats.
            <ul className="mt-1 space-y-1">{Array.from(new Set(fishAreas.map(a => a.site))).map(site => <li key={site}><strong>{site}</strong> · {fishAreas.filter(a => a.site === site).map(a => a.name).join(', ')}</li>)}</ul>
          </li>
          <li>Use each location once. Check the date and number of fish, then choose <strong>Allocate existing stock</strong>. Never add these fish again as new stock.</li>
          <li><Link className="font-semibold text-[#24583f] underline" href="/dashboard/managers">Assign the groups</Link> to the supervisor. Select the right group when recording sales or deaths.</li>
        </ol>}
      <p className="mt-2 text-slate-600">Start is the first recorded amount. If tracking began late, earlier sales and deaths stay in the farm history.</p>
    </details>
  </section>;
}
