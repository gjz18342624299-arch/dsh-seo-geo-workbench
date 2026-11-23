import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {isSearchDaily,searchProvider,shanghaiDay} from '../analysis.js';
const src=await readFile(new URL('../client.js',import.meta.url),'utf8');
const compare=vm.runInNewContext('('+src.slice(src.indexOf('function boardMetricComparison('),src.indexOf('function bingCoverageMessage')).trim()+')',{isSearchDaily,searchProvider,shanghaiDay});
const week=(from,rows=[],traffic=[])=>({from,a:{seo:rows,traffic}});
const daily=(date,provider,clicks,impressions=100)=>({date,provider,kind:'seo',keyword:'（整站）',clicks,impressions});
test('search compares common weekdays across every source and excludes extra prior days',()=>{
 const prior=week('2026-10-12',[daily('2026-10-12','Bing',20),daily('2026-10-12','GSC',10),daily('2026-10-13','Bing',900),daily('2026-10-13','GSC',900)]);
 const now=week('2026-10-19',[daily('2026-10-19','Bing',40),daily('2026-10-19','GSC',20),daily('2026-10-20','Bing',800)]);
 const r=compare([prior,now],now,{},'clicks');assert.equal(r.days,1);assert.equal(r.current,60);assert.equal(r.prior,30);assert.equal(r.actual,860);assert.equal(r.change,1);assert.equal(r.period,'10-19');
});
test('a missing source blocks aggregate comparison; missing is not zero',()=>{
 const prior=week('2026-10-12',[daily('2026-10-12','Bing',20)]),now=week('2026-10-19',[daily('2026-10-19','Bing',40),daily('2026-10-19','GSC',20)]);
 const r=compare([prior,now],now,{},'clicks');assert.equal(r.current,null);assert.equal(r.change,null);assert.equal(r.actual,60);
});
test('measured zero remains zero and zero baseline does not produce infinity',()=>{
 const prior=week('2026-10-12',[daily('2026-10-12','Bing',0)]),now=week('2026-10-19',[daily('2026-10-19','Bing',0)]);
 const r=compare([prior,now],now,{},'clicks');assert.equal(r.current,0);assert.equal(r.prior,0);assert.equal(r.days,1);assert.equal(r.change,null);
});
test('PV uses site totals once, compares dates across month boundary and keeps current partial coverage',()=>{
 const prior=week('2026-09-28',[],[{date:'2026-10-01',channel:'Cloudflare 全站',visits:100},{date:'2026-10-01',channel:'Bing 搜索',visits:70}]);
 const now=week('2026-10-05',[],[{date:'2026-10-08',channel:'Cloudflare 全站',visits:150},{date:'2026-10-08',channel:'Bing 搜索',visits:100}]);
 const r=compare([prior,now],now,{},'visits');assert.equal(r.actual,150);assert.equal(r.prior,100);assert.equal(r.period,'10-08');assert.equal(r.priorPeriod,'10-01');assert.equal(r.change,.5);
 assert.equal(r.utcFrom,'2026-10-08');assert.equal(r.utcEnd,'2026-10-09');
});
test('source-specific cards do not combine Google and Bing or inherit another source coverage gap',()=>{
 const prior=week('2026-10-11',[daily('2026-10-11','GSC',10),daily('2026-10-12','GSC',10),daily('2026-10-11','Bing',100)]),now=week('2026-10-18',[daily('2026-10-18','GSC',15),daily('2026-10-19','GSC',15),daily('2026-10-18','Bing',200)]);
 const google=compare([prior,now],now,{},'clicks','GSC'),bing=compare([prior,now],now,{},'clicks','Bing');assert.equal(google.current,30);assert.equal(google.prior,20);assert.equal(google.days,2);assert.equal(google.change,.5);assert.equal(bing.current,200);assert.equal(bing.prior,100);assert.equal(bing.days,1);assert.equal(bing.change,1);
});
