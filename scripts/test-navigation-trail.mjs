import assert from 'node:assert/strict';
import {typescriptLoader} from '../tests/helpers/load-typescript.mjs';
// A small browser stand-in: one tab's session storage, address bar and scroll position.
const store=new Map();let scrollY=0;
globalThis.window=globalThis;const bus=new EventTarget();globalThis.addEventListener=bus.addEventListener.bind(bus);globalThis.dispatchEvent=bus.dispatchEvent.bind(bus);
globalThis.sessionStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))};
globalThis.location={pathname:'/',search:''};
globalThis.document={querySelector:()=>null};
globalThis.scrollTo=(x,y)=>{scrollY=y;};
Object.defineProperty(globalThis,'scrollY',{get:()=>scrollY,configurable:true});
globalThis.CustomEvent=class extends Event{constructor(n,o){super(n);this.detail=o?.detail;}};
const load=typescriptLoader();
const trail=load('lib/navigation-trail.ts'),nav=load('lib/dashboard-navigation.ts');
let checks=0;const eq=(a,b,m)=>{m?assert.deepEqual(a,b,m):assert.deepEqual(a,b);checks++;};
const visit=url=>{const [p,q]=url.split('?');location.pathname=p;location.search=q?'?'+q:'';trail.recordVisit();};
const back=(fallback='/dashboard')=>trail.previousPage(location.pathname,'/dashboard')??fallback;

// Bimbo's report: Farm -> Manage accounts -> Back must return to Farm, not the CEO Dashboard.
visit('/dashboard');visit('/dashboard/farm/control?from=2026-11-01&to=2026-11-30');visit('/dashboard/managers');
eq(back(),'/dashboard/farm/control?from=2026-11-01&to=2026-11-30','Back returns to the page opened from, with its dates');
eq(nav.pageLabel('/dashboard/farm/control'),'Farm');

// Daily Report -> stock movements -> Back returns to the report, not the Farm page.
visit('/dashboard/farm/daily-reports');visit('/dashboard/farm/inventory?tab=transactions');
eq(back(),'/dashboard/farm/daily-reports');
// Pressing Back (arriving at the previous page) shortens the trail instead of looping.
visit('/dashboard/farm/daily-reports');eq(back(),'/dashboard/managers');
visit('/dashboard/managers');eq(back(),'/dashboard/farm/control?from=2026-11-01&to=2026-11-30');

// Filters changed on a page are remembered before leaving it.
location.search='?from=2026-11-24&to=2026-11-30';scrollY=640;trail.rememberCurrent();
visit('/dashboard/managers/abc');eq(back(),'/dashboard/managers?from=2026-11-24&to=2026-11-30');
scrollY=0;visit('/dashboard/managers?from=2026-11-24&to=2026-11-30');
await new Promise(r=>setTimeout(r,1000));eq(scrollY,640,'Scroll position is restored on return');

// Returning to an earlier page by another route cuts the loop.
visit('/dashboard/farm/sales');visit('/dashboard/farm/sales/catfish');visit('/dashboard/farm/control');
eq(back(),'/dashboard','Farm was opened from the CEO Dashboard');

// A page opened directly (new tab / WhatsApp link) has no trail and uses the fixed parent.
store.clear();visit('/dashboard/farm/sales/catfish');eq(trail.previousPage('/dashboard/farm/sales/catfish','/dashboard'),null);
eq(nav.dashboardBackLink('/dashboard/farm/sales/catfish'),{href:'/dashboard/farm/sales',label:'Back to Sales'});
eq(nav.dashboardBackLink('/dashboard/wallet/statement'),{href:'/dashboard/wallet',label:'Back to Wallet'});

// Pages from another app or the sign-in page never become a Back target.
store.clear();visit('/login');visit('/dashboard/farm/control');eq(trail.previousPage('/dashboard/farm/control','/dashboard'),null);
store.clear();location.pathname='/manager';trail.recordVisit();location.pathname='/manager/sales';trail.recordVisit();
eq(trail.previousPage('/manager/sales','/manager'),'/manager');eq(nav.pageLabel('/manager'),'Farm Overview');
eq(nav.pageLabel('/sales'),'Sales','Farm app on its own domain has no /manager prefix');

// An open record is announced so Back closes it first.
let heard=null;addEventListener(trail.DETAIL_EVENT,e=>{heard=e.detail;});
trail.announceDetail('reports');eq(heard,'reports');eq(trail.currentDetail(),'reports');trail.announceDetail(null);eq(heard,null);
console.log(`PASS ${checks} navigation trail checks: return to the opening page with filters and scroll, no loops, direct links use parents, open records close first`);
