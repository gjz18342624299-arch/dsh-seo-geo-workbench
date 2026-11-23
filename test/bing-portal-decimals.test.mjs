import test from 'node:test';
import assert from 'node:assert/strict';
import {mappingFor,normalizeRows,parseCSV,parseBingPortalCSV,bingPortalSnapshots,latestKeywordSnapshots,initialState,weeklyAnalyses} from '../analysis.js';
test('Bing portal keyword and average-position headers preserve real decimal values',()=>{
 for(const title of ['Avg. Position','Avg Position','Average Position','平均位置']){
 const rows=parseCSV('Keyword,Impressions,Clicks,'+title+'\ndsh desktop,52800,11500,2.81\ndsh,51800,6300,3.89');
 const m=mappingFor(Object.keys(rows[0]));assert.equal(m.keyword,'Keyword');assert.equal(m.position,title);
 const records=normalizeRows(rows,m,'seo','fixture');assert.equal(records[0].position,2.81);assert.equal(records[1].position,3.89);assert.equal(records[0].date,'');
 }
});
test('recover unescaped quote only from the exact Bing export numeric suffix',()=>{
 const rows=parseBingPortalCSV('"Keyword","Impressions","Clicks","CTR","Avg. Position"\n"desktop"","1","1","100%","2.81"');
 assert.equal(rows[0].Keyword,'desktop"');assert.equal(rows[0]['Avg. Position'],'2.81');
 assert.throws(()=>parseBingPortalCSV('a,b\n1,2,3'));
});
test('portal data stays in its own latest report and never replaces API or weekly data',()=>{
 const s=initialState();s.imports=[{id:'p',sourceLabel:'Bing 后台报表：近3个月',createdAt:'2026-10-15'},{id:'a',sourceLabel:'Bing API',api:true}];
 s.records=[{kind:'seo',batchId:'p',keyword:'desktop',date:'',position:2.81,clicks:10,impressions:100},{kind:'seo',batchId:'a',keyword:'desktop',dimension:'snapshot-query',date:'2026-10-09',position:3}];
 assert.equal(bingPortalSnapshots(s)[0].position,2.81);assert.equal(latestKeywordSnapshots(s).length,1);assert.equal(latestKeywordSnapshots(s)[0].position,3);assert.equal(weeklyAnalyses(s,1,{},new Date('2026-10-15'))[0].a.seo.length,0);
 s.imports[0].revoked=true;assert.equal(bingPortalSnapshots(s).length,0);
});
