import test from 'node:test';
import assert from 'node:assert/strict';
import {syncBingKeywordDetails} from '../syncers.js';

test('page positions use exposure weights, report incomplete query coverage, and cache without altering records',async()=>{
 const old=globalThis.fetch;let calls=0;
 const state={activeBrandId:'b',credentials:{bingApiKey:'fixture'},brand:{domain:'example.com'},imports:[{id:'b',api:true,provider:'bing'}],records:[{kind:'seo',dimension:'snapshot-query',keyword:'desktop',date:'2026-10-09',impressions:20,batchId:'b'}]};
 const store={read:async()=>state,mutate:async fn=>fn(state)};
 try{
 globalThis.fetch=async value=>{calls++;const u=new URL(value);const d=u.pathname.endsWith('GetQueryPageStats')?[{Query:'https://example.com/',Date:'2026-10-09',Impressions:10,Clicks:4,AvgImpressionPosition:1}]:[{Date:'2026-10-09',Position:1,Impressions:8,Clicks:4},{Date:'2026-10-09',Position:2,Impressions:2,Clicks:0}];return {ok:true,status:200,text:async()=>JSON.stringify({d})};};
 const r=await syncBingKeywordDetails(store,{keyword:'desktop'});
 assert.equal(r.pages[0].snapshots[0].detailPosition,1.2);assert.equal(r.pages[0].snapshots[0].complete,true);assert.equal(r.coverage[0].complete,false);assert.equal(r.coverage[0].totalImpressions,20);assert.equal(state.records.length,1);
 await syncBingKeywordDetails(store,{keyword:'desktop'});assert.equal(calls,2);
 await assert.rejects(()=>syncBingKeywordDetails(store,{keyword:''}),/关键词/);
 }finally{globalThis.fetch=old;}
});

test('throttling preserves partial page evidence and stops further requests',async()=>{
 const old=globalThis.fetch;let calls=0;const state={brand:{domain:'example.com'},credentials:{bingApiKey:'fixture'},records:[],imports:[]};
 try{
 globalThis.fetch=async value=>{calls++;return new URL(value).pathname.endsWith('GetQueryPageStats')?{ok:true,status:200,text:async()=>JSON.stringify({d:['a','b'].map(p=>({Query:'https://example.com/'+p,Date:'2026-10-09',Impressions:10}))})}:{ok:false,status:400,text:async()=>JSON.stringify({Message:'ThrottleHost'})};};
 const r=await syncBingKeywordDetails({read:async()=>state,mutate:async fn=>fn(state)},{keyword:'desktop'});assert.equal(calls,2);assert.equal(r.errors.length,1);assert.equal(r.coverage[0].complete,false);assert.equal(r.pages[0].snapshots[0].detailPosition,null);
 }finally{globalThis.fetch=old;}
});
