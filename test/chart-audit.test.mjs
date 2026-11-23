import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,weeklyAnalyses,weeklyCoverage,importedPageReport} from '../analysis.js';
test('legacy GSC daily totals count alongside Bing while query and portal dimensions are not added twice',()=>{
 const s=initialState();s.imports=[{id:'g',sourceLabel:'GSC'},{id:'b',sourceLabel:'Bing'}];
 const base={kind:'seo',source:'imported',date:'2026-10-06',impressions:100};
 s.records=[{...base,id:'1',batchId:'g',keyword:'',page:'',clicks:10},{...base,id:'2',batchId:'b',keyword:'（整站）',clicks:20},{...base,id:'3',batchId:'g',keyword:'sample',clicks:9},{...base,id:'4',batchId:'b',dimension:'portal-daily',clicks:20}];
 const w=weeklyAnalyses(s,1,{},new Date('2026-10-08'))[0];assert.equal(w.a.seoAgg.totals.clicks,30);assert.equal(w.a.seoAgg.totals.impressions,200);assert.equal(weeklyCoverage(w,s).searchDays,1);
});
test('missing search metrics stay unknown while an explicit zero remains zero',()=>{
 const s=initialState();s.imports=[{id:'g',sourceLabel:'GSC'}];s.records=[{id:'x',batchId:'g',kind:'seo',source:'imported',date:'2026-10-06',keyword:'',clicks:null,impressions:null}];
 assert.equal(weeklyAnalyses(s,1,{},new Date('2026-10-08'))[0].a.seoAgg.totals.clicks,null);
 s.records[0].clicks=0;s.records[0].impressions=5;
 assert.equal(weeklyAnalyses(s,1,{},new Date('2026-10-08'))[0].a.seoAgg.totals.clicks,0);
});
test('page report follows source, selected period, active batch and excludes API snapshots',()=>{
 const s={imports:[{id:'g',sourceLabel:'GSC',createdAt:'2026-10-20'},{id:'api',sourceLabel:'GSC',api:true,createdAt:'2026-10-21'}],records:[{batchId:'g',kind:'seo',page:'https://example.com/',periodFrom:'2026-10-11',periodTo:'2026-10-17'},{batchId:'api',kind:'seo',page:'https://wrong.example/',periodFrom:'2026-10-11',periodTo:'2026-10-17'}]};
 assert.equal(importedPageReport(s,'GSC','2026-10-12','2026-10-18').rows.length,1);assert.equal(importedPageReport(s,'Bing','2026-10-12','2026-10-18').rows.length,0);assert.equal(importedPageReport(s,'GSC','2026-09-01','2026-09-07').rows.length,0);
});
