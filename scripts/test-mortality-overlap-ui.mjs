import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';

// No live app, credentials or network. Render the actual two mortality screens against synthetic responses.
const {build}=await import(pathToFileURL(path.join(tmpdir(),'primefield-v2-test-runtime/node_modules/esbuild/lib/main.js')));
const app=`import {createRoot} from 'react-dom/client';
import {ReportDeaths} from './components/farm/ReportDeaths';
import Manager from './app/(manager)/manager/mortality/page';
createRoot(document.getElementById('root')).render(location.pathname==='/manager'?<Manager/>:<ReportDeaths/>);`;
const mock=(filter,contents)=>({name:'mock'+filter,setup(b){
  b.onResolve({filter},a=>({path:a.path,namespace:'mock'+filter}));
  b.onLoad({filter:/.*/,namespace:'mock'+filter},()=>({contents,loader:'jsx',resolveDir:process.cwd()}));
}});
const bundle=await build({stdin:{contents:app,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,
  platform:'browser',format:'iife',jsx:'automatic',alias:{'@':process.cwd()},define:{'process.env.NODE_ENV':'"development"'},
  plugins:[
    mock(/contexts\/ManagerPeriodContext$/,'const get=window.fetch.bind(window);export const useManagerFetch=()=>get,useQueueIdentity=()=>null;'),
    mock(/hooks\/useOfflineSync$/,'export const useOfflineSync=()=>({submitOrQueue:async(url,payload)=>{window.sent=payload;return {success:true}}});'),
    mock(/lib\/offline-storage$/,'export const getPendingItems=()=>[],queueIdentityKey=()=>"";'),
    mock(/InventoryActivity|FarmBatchPicker|LivestockGroupPicker/,'export const InventoryActivity=()=>null,FarmBatchPicker=()=>null,LivestockGroupPicker=()=>null;'),
    mock(/FarmPhotoPicker$/,'export function FarmPhotoPicker({onChange}){return <button onClick={()=>onChange(["photo"])}>Attach proof</button>}'),
  ]});
const browser=await chromium.launch();
try {
  for (const width of [375,1440]) {
    const page=await browser.newPage({viewport:{width,height:900}});
    const errors=[],writes=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(30000);
    const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos'}).format(new Date());
    const tx=randomUUID();
    const pending={report_id:randomUUID(),date,area:'farm1_pond1',deaths:3,product:'catfish',
      can_add:true,can_review:true,added:false,overlap:true,matches:[{id:tx,product:'catfish',quantity:3,reason:'Test',entered:new Date().toISOString()}]};
    let rows=[pending];
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.pathname==='/bundle.js') return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
      if(url.pathname==='/api/farm/report-deaths'){
        if(req.method()==='GET') return route.fulfill({json:{reports:rows}});
        const body=req.postDataJSON();writes.push(body);
        rows=[{...pending,added:true,added_quantity:3,transaction_id:tx,overlap:false,matches:[]}];
        return route.fulfill({json:{data:{status:body.review.link?'linked':'added'}}});
      }
      return route.fulfill({contentType:'text/html',body:'<main id="root"></main><script src="/bundle.js"></script>'});
    });
    const open=view=>page.goto('https://test.invalid/'+view);
    await open('admin');
    const link=page.getByRole('button',{name:/Same deaths/});
    await expect(link).toBeVisible();
    await expect(page.getByRole('button',{name:'Add to mortality'})).toHaveCount(0);
    page.once('dialog',d=>d.dismiss()); await link.click();
    assert.equal(writes.length,0);
    page.once('dialog',d=>d.accept()); await link.click();
    await expect(page.getByText(/Stock is unchanged/)).toBeVisible();
    assert.deepEqual(writes[0].review,{product:'catfish',expected:3,reviewed:[tx],link:tx});
    await open('manager');
    await page.getByLabel(/Number of Deaths/).fill('2');
    await page.getByRole('button',{name:'Attach proof'}).click();
    const save=page.getByRole('button',{name:'Record Mortality'});
    await expect(save).toBeDisabled();
    await page.getByRole('checkbox').check();
    await expect(save).toBeEnabled();
    await page.getByLabel(/Number of Deaths/).fill('4');
    await expect(save).toBeDisabled();
    await page.getByRole('checkbox').check();
    await save.click();
    assert.deepEqual(await page.evaluate(()=>window.sent.reviewed_deaths),[tx]);
    rows=[{...pending,can_review:false,matches:[]}];
    await open('manager');
    await expect(page.getByText(/needs to check for a double count/)).toBeVisible();
    await expect(link).toHaveCount(0);
    rows=[{...pending,deaths:5}];
    await open('admin');
    const separate=page.getByRole('button',{name:/Separate deaths/});
    await expect(separate).toBeVisible();
    await expect(link).toHaveCount(0);
    page.once('dialog',d=>d.accept());await separate.click();
    await expect(page.getByText('5 added to mortality.')).toBeVisible();
    assert.deepEqual(writes[1].review,{product:'catfish',expected:5,reviewed:[tx],link:null});
    rows=[{...pending,prior_count:true}];
    await open('admin');
    await expect(link).toBeVisible();
    await expect(separate).toHaveCount(0);
    rows=[{...pending,added:true,added_quantity:3,overlap:false,matches:[],late_posting:true}];
    await open("admin");
    await expect(page.getByText("1 report to check")).toBeVisible();
    await expect(page.getByText(/entered after a newer count/)).toBeVisible();
    await expect(separate).toHaveCount(0);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('PASS 375px/1440px: pending and linked reports, cancel, separate deaths, quantity changes, manager confirmation, older count hold');
} finally { await browser.close(); }
