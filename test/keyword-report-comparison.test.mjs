import test from 'node:test';
import assert from 'node:assert/strict';
import {keywordReportComparison} from '../analysis.js';
test('report comparison preserves unknown ranks, direction, source and interval boundaries',()=>{
 const s={imports:[{id:'a',sourceLabel:'GSC',createdAt:'2026-10-14'},{id:'b',sourceLabel:'GSC',createdAt:'2026-10-20'},{id:'api',sourceLabel:'GSC',api:true}],records:[
 {batchId:'a',kind:'seo',keyword:'shared',position:3,periodFrom:'2026-10-04',periodTo:'2026-10-10'},
 {batchId:'b',kind:'seo',keyword:'shared',position:2,periodFrom:'2026-10-11',periodTo:'2026-10-17'},
 {batchId:'b',kind:'seo',keyword:'new',position:1,periodFrom:'2026-10-11',periodTo:'2026-10-17'},
 {batchId:'api',kind:'seo',keyword:'shared',position:50}]};
 const c=keywordReportComparison(s,'GSC','2026-10-12','2026-10-18');assert.equal(c.rows.length,2);assert.equal(c.rows[0].positionChange,1);assert.equal(c.rows[1].positionChange,null);assert.equal(c.comparable,true);
 s.records[0].periodTo='2026-10-11';assert.equal(keywordReportComparison(s,'GSC','2026-10-12','2026-10-18').comparable,false);
 assert.equal(keywordReportComparison(s,'Bing','2026-10-12','2026-10-18').rows.length,0);
});
