import test from 'node:test';
import assert from 'node:assert/strict';
import {bingCoverageMessage,weeklyAnalyses,initialState} from '../analysis.js';
import {syncBing} from '../syncers.js';

test('current-week feedback exposes actual latest dates and partial sync without relabelling old data',()=>{
 const s={...initialState(),imports:[{id:'b',provider:'bing',api:true}],syncs:[{source:'Bing API',note:'ThrottleHost'}],records:[{kind:'seo',batchId:'b',keyword:'test',dimension:'query-daily',date:'2026-10-11',clicks:1,impressions:5},{kind:'seo',batchId:'b',keyword:'test',dimension:'snapshot-query',date:'2026-10-09',position:3}]};
 const text=bingCoverageMessage(s,'2026-10-12','2026-10-18');
 assert.match(text,/日数据最新至 2026-10-11/);assert.match(text,/排名参考最新至 2026-10-09/);assert.match(text,/旧数据不会移入本周/);assert.match(text,/限流/);
 assert.equal(weeklyAnalyses(s,1,{},new Date('2026-10-15'))[0].a.seo.length,0);
 s.imports[0].revoked=true;assert.doesNotMatch(bingCoverageMessage(s),/最新至/);
});

test('host throttling stops further network calls, preserves partial success and fractional positions',async()=>{
 const old=globalThis.fetch,calls=[];let batch;
 try{
 globalThis.fetch=async value=>{const endpoint=new URL(value).pathname.split('/').at(-1);calls.push(endpoint);
 if(endpoint==='GetQueryTrafficStats')return {ok:false,status:400,text:async()=>JSON.stringify({Message:'ERROR!!! ThrottleHost'})};
 const d=endpoint==='GetQueryStats'?[{Query:'first',Date:'2026-10-09',AvgImpressionPosition:2.37},{Query:'second',Date:'2026-10-09',AvgImpressionPosition:3}]:endpoint==='GetPageStats'?[{Query:'https://example.com/',Date:'2026-10-09'}]:[];
 return {ok:true,status:200,text:async()=>JSON.stringify({d})};};
 await syncBing({read:async()=>({credentials:{bingApiKey:'fixture'},brand:{domain:'example.com'}}),addSyncBatch:async b=>(batch=b)});
 assert.equal(calls.filter(e=>e==='GetQueryTrafficStats').length,1);assert.equal(calls.includes('GetPageQueryStats'),false);
 assert.equal(batch.records.find(r=>r.keyword==='first').position,2.37);assert.match(batch.note,/ThrottleHost/);
 }finally{globalThis.fetch=old;}
});
