import type { FarmInventoryTransaction } from '@/types';
import { activeMortality, inventoryTransactionDay, mortalityByProduct } from './farm-inventory';
import { farmProductLabel } from './farm-products';
import type { PerformanceSource } from './farm-batch-performance';
import type { StoreData } from './farm-stock-counts';
import type { PurchaseData } from './farm-purchases';
import type { ManagerReportData, ReportRow } from './manager-reports';
import { sumMoney } from './money';
import { displayRecordValue } from './record-display';
import { areaTitle, isAreaSections, reportArea } from './farm-report-areas';
import { feedStockLabel, feedStockLabelFromText } from './farm-feed-groups';

type DailyCount = { quantity: number; date: string; parts: { label: string; quantity: number; date: string; reportId: string }[] };
type Quantity = { label: string; amount: number | null; unit: string; stockId?: string; product?: string;
  lastCount?: { quantity: number; date: string; status: string }; dailyCount?: DailyCount };
type OverviewInput = {
  report: ManagerReportData; stores: StoreData; purchases: PurchaseData;
  currentPerformance: PerformanceSource; today: string; owed: string; dailyReports: ReportRow[] | null;
  newerFeed?: ReportRow[]|null;
};

export function farmOverview({ report, stores, purchases, currentPerformance, today, owed, dailyReports, newerFeed=[] }: OverviewInput) {
  if (!report.farm) throw Error('Farm finances unavailable');
  const quantities = new Map<string, number>();
  // A whole-product assignment already includes its named batches.
  const stockIds = new Map<string, string | undefined>();
  for (const row of report.assets.farm_inventory || []) {
    const key = String(row.product);
    quantities.set(key, Number(row.current_stock));
    stockIds.set(key, typeof row.id === 'string' ? row.id : undefined);
  }
  for (const batch of currentPerformance.batches) {
    if (batch.archived_at || stockIds.has(batch.product)) continue;
    quantities.set(batch.product, (quantities.get(batch.product) || 0) + Number(batch.head_count));
  }
  const latestCounts = new Map<string, StoreData['counts'][number]>();
  for (const observation of stores.counts || []) {
    if (observation.resource !== 'animals' || observation.decision?.decision === 'decline') continue;
    const previous = latestCounts.get(observation.asset_id);
    if (!previous || observation.date > previous.date || (observation.date === previous.date && observation.created_at > previous.created_at)) {
      latestCounts.set(observation.asset_id, observation);
    }
  }
  // Latest daily report head count per animal: each pond's latest count added together for catfish;
  // for goats, ram, cattle and pigs, the areas counted on that animal's latest count day.
  const reportCounts = (stores.area_observations || []).flatMap(row => {
    const area = reportArea(row.area), quantity = row.observations.animal_count;
    if (!area || typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0 || row.date > today) return [];
    const product = area.group === 'Catfish' ? 'catfish' : area.group === 'Piggery' ? 'pig' : area.key === 'goats' ? 'goat' : ['ram', 'cattle'].includes(area.key) ? area.key : null;
    return product ? [{product, key: area.key, label: areaTitle(area), quantity, date: row.date, reportId: row.id}] : [];
  });
  const dailyCounts = new Map<string, DailyCount>();
  for (const product of Array.from(new Set(reportCounts.map(r => r.product)))) {
    const rows = reportCounts.filter(r => r.product === product), latest = new Map<string, typeof rows[number]>();
    if (product === 'catfish') for (const r of rows) { const p = latest.get(r.key); if (!p || r.date > p.date) latest.set(r.key, r); }
    else { const day = rows.reduce((d, r) => r.date > d ? r.date : d, ''); for (const r of rows) if (r.date === day && !latest.has(r.key)) latest.set(r.key, r); }
    const parts = Array.from(latest.values()).sort((a, b) => a.label.localeCompare(b.label)).map(({label, quantity, date, reportId}) => ({label, quantity, date, reportId}));
    dailyCounts.set(product, {quantity: parts.reduce((n, r) => n + r.quantity, 0), date: parts.reduce((d, r) => r.date > d ? r.date : d, ''), parts});
  }
  const produce: Quantity[] = Array.from(quantities, ([product, amount]) => {
    const stockId = stockIds.get(product), last = stockId && latestCounts.get(stockId);
    return {
      label: displayRecordValue(farmProductLabel(product)), amount, stockId, product, dailyCount: dailyCounts.get(product),
      unit: product === 'catfish' ? 'fish' : ['chicken', 'turkey'].includes(product) ? 'birds'
        : ['goat', 'ram', 'pig', 'cattle'].includes(product) ? 'animals' : 'units',
      lastCount: last ? { quantity: last.quantity, date: last.date, status: last.decision?.decision === 'approve' ? 'Approved' : 'Awaiting review' } : undefined,
    };
  }).sort((a, b) => a.label.localeCompare(b.label));
  const eggStores = stores.assets.filter(a => a.resource === 'eggs');
  if (eggStores.length) {
    const known = eggStores.every(a => a.opening_verified && a.quantity != null);
    produce.push({label: 'Eggs in store', amount: known ? eggStores.reduce((n, a) => n + Number(a.quantity), 0) : null, unit: 'eggs'});
  }
  const areaCounts = (stores.area_observations || []).flatMap(row => {
    const area = reportArea(row.area), quantity = row.observations.animal_count;
    if (!area || typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0 || row.date > today) return [];
    return [{id: row.id, date: row.date, area, quantity}];
  });
  const landAnimals = areaCounts.filter(({area}) => ['goats', 'ram', 'cattle'].includes(area.key) || area.group === 'Piggery')
    .map(({area, ...reading}) => ({...reading, area: area.key, label: area.key === 'ram' ? 'Rams' : area.name}));
  const latestPondCounts = new Map<string, { id: string; date: string; label: string; quantity: number }>();
  for (const {area, ...reading} of areaCounts) {
    if (area.group !== 'Catfish') continue;
    const previous = latestPondCounts.get(area.key);
    if (!previous || reading.date > previous.date) latestPondCounts.set(area.key, {...reading, label: areaTitle(area)});
  }
  const pondCounts = Array.from(latestPondCounts.values()).sort((a, b) => a.label.localeCompare(b.label));
  const countDate = landAnimals.reduce((latest, row) => row.date > latest ? row.date : latest, '');
  const countedAreas = new Set<string>();
  const readings = landAnimals.filter(row => {
    if (row.date !== countDate || countedAreas.has(row.area)) return false;
    countedAreas.add(row.area);
    return true;
  }).sort((a, b) => a.label.localeCompare(b.label));
  const livestockCount = countDate ? {date:countDate, quantity:readings.reduce((total, row) => total + row.quantity, 0), readings} : null;
  const physicalFeed = stores.assets.filter(a => a.resource === 'feed').map(a => ({
    label: feedStockLabelFromText(displayRecordValue(a.label)), amount: a.quantity, unit: 'bags', usableKg: a.coverage?.usable_kg ?? null,
  }));
  const feedByType=new Map(physicalFeed.map(f=>[f.label.toLowerCase(),f]));
  // A dated purchase or feeding identifies a feed type. Only a physical count establishes its balance.
  const feedRecords=[...(report.records.farm_feed_purchases||[]),...(report.records.farm_daily_feed||[]),...(newerFeed||[])];
  for(const row of feedRecords){
    if(row.voided_at||!row.feed_type||String(row.date)>today)continue;
    const label=feedStockLabel(displayRecordValue(row.feed_type),row.feed_source?displayRecordValue(row.feed_source):null);
    if(!feedByType.has(label.toLowerCase()))feedByType.set(label.toLowerCase(),{label,amount:null,unit:'bags',usableKg:null});
  }
  // Bags opened for feeding in the selected period, by feed type. The bags in store only fall when a bag is recorded as opened.
  const fedByType=new Map<string,number>();
  const stockLabels=new Map((report.records.farm_feed_stock||[]).map(row=>[String(row.id),feedStockLabel(displayRecordValue(row.feed_type),row.feed_source?displayRecordValue(row.feed_source):null)]));
  for(const row of report.records.farm_feed_stock_movements||[]){
    const day=String(row.movement_date||''),bags=-Number(row.bags_delta),label=stockLabels.get(String(row.stock_id));
    if(row.movement_type!=='use'||!label||!day||day<report.from||day>report.to||day>today||!Number.isFinite(bags)||bags<=0)continue;
    const key=label.toLowerCase();
    if(!feedByType.has(key))feedByType.set(key,{label,amount:null,unit:'bags',usableKg:null});
    fedByType.set(key,(fedByType.get(key)??0)+bags);
  }
  const feed=Array.from(feedByType.values()).map(f=>({...f,fedBags:fedByType.get(f.label.toLowerCase())??0})).sort((a,b)=>a.label.localeCompare(b.label));
  const feedUsed=feed.reduce((n,f)=>n+f.fedBags,0);
  const movements = (report.records.farm_inventory_transactions || []) as unknown as FarmInventoryTransaction[];
  const mortality = mortalityByProduct(movements, report);
  // Deaths per day: the larger of the deaths recorded in stock and the deaths written in that day's
  // submitted daily reports, so a death written in a report counts once, whether or not it was added to stock.
  const reportedDeaths = new Map<string, number>();
  for (const r of report.records.farm_daily_reports || []) {
    const day = String(r.report_date || ''), deaths = isAreaSections(r.sections) ? r.sections.observations?.deaths : null;
    if (r.status !== 'submitted' || r.voided_at || !day || day < report.from || day > report.to || typeof deaths !== 'number' || !(deaths > 0)) continue;
    reportedDeaths.set(day, (reportedDeaths.get(day) ?? 0) + deaths);
  }
  const recordedDeaths = (day: string) => mortalityByProduct(movements, {from: day, to: day}).total;
  const deathDays = new Set([...Array.from(reportedDeaths.keys()), ...activeMortality(movements).map(inventoryTransactionDay).filter((d): d is string => !!d && d >= report.from && d <= report.to)]);
  const deathsOn = (day: string) => Math.max(recordedDeaths(day), reportedDeaths.get(day) ?? 0);
  const deathsInPeriod = Array.from(deathDays).reduce((total, day) => total + deathsOn(day), 0);
  const deathsOnEndDate = deathsOn(report.to);
  // Costs the managers recorded that wait for the CEO to confirm funding are not in the posted expenses yet.
  // They stay open until confirmed, so every one dated up to the end of the view is shown, including earlier ones.
  const awaitingFunding = (report.cash?.pending_expenses || []).filter(e => e.status === 'pending' && e.activity_date <= report.to);
  const orders: (PurchaseData['purchases'][number] & { request_id?: string })[] = purchases.purchases;
  const linked = new Set(orders.map(p => p.request_id));
  const requests = (report.decisions.operational_requests || []).filter(r => r.status === 'pending' && !linked.has(String(r.id)));
  const pending = orders.filter(p => p.status === 'pending');
  const observations = currentPerformance.records.filter(r => r.date === today);
  const logs = observations.map(r => {
    const group = currentPerformance.batches.find(b => b.id === r.batch_id);
    const detail=[r.feed_kg!=null?r.feed_kg+' kg of feed':null, r.eggs!=null?r.eggs+' eggs':null].filter(Boolean).join(' · ');
    return {id: r.id, title: group ? [group.site_name, group.name].filter(Boolean).join(' · ') : 'Recorded batch', status: 'Logged', detail,
      path: 'today?date=' + today + '&batch_id=' + r.batch_id + '&record_id=' + r.id};
  });
  for (const b of currentPerformance.batches) {
    if (!b.archived_at && b.expected_dates?.includes(today) && !observations.some(r => r.batch_id === b.id)) {
      logs.push({id: b.id, title: [b.site_name, b.name].filter(Boolean).join(' · '), status: 'Due today', detail:'', path: 'today?date=' + today + '&batch_id=' + b.id});
    }
  }
  // One number for all animals on hand (fish, livestock and birds); eggs are listed separately.
  const animalStock = produce.filter(p => ['fish', 'animals', 'birds'].includes(p.unit));
  const stockTotal = animalStock.some(p => p.amount != null) ? animalStock.reduce((n, p) => n + Number(p.amount ?? 0), 0) : null;
  return {
    from: report.from, to: report.to, today, produce, stockTotal, livestockCount, pondCounts, feed, feedUsed, feedTypesComplete:newerFeed!==null, mortality, deathsOnEndDate, deathsInPeriod, sales: report.farm.revenue, collected: report.farm.collections,
    expenses: report.farm.total_expenses, expensesAwaitingFunding: sumMoney(awaitingFunding.map(e => e.amount)), expensesAwaitingFundingCount: awaitingFunding.length, funds: report.farm.closing_balance, debt: owed,
    requestCount: requests.length, purchaseCount: pending.length, purchaseAmount: sumMoney(pending.map(p => p.total_exact)),
    todayReportsAvailable: dailyReports !== null, dailyReports: (dailyReports || []).filter(r => r.status === 'submitted' && r.report_date === today)
      .map(r => {
        const sections = r.sections as {template_version?: number; area?: string} | null;
        return {id: String(r.id), area: sections?.template_version === 3 ? sections.area : undefined, status: r.reviewed_at ? 'Reviewed' : 'Submitted',
          detail:typeof r.created_by_name==='string'?displayRecordValue(r.created_by_name):''};
      }), logs,
  };
}
export type FarmOverview = ReturnType<typeof farmOverview>;
