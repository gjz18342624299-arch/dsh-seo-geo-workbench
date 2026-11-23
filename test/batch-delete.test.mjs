import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,mkdir} from 'node:fs/promises';import {Store} from '../store.js';
const qa=new URL('../../collection-details-20261019/',import.meta.url);await mkdir(qa,{recursive:true});
test('delete and restore preserve evidence/reports and original statuses; active work rejected',async()=>{
 const store=new Store(await mkdtemp(new URL('store-',qa)));
 await store.mutate(s=>{s.batches.push({id:'old',name:'old'});s.tasks.push({id:'t',batchId:'old',status:'failed',error:'needs login'});s.records.push({id:'evidence',taskId:'t',answer:'original'});s.reports.push({id:'report',recordIds:['evidence']});});
 const before=await store.read();await store.action({type:'batch.delete',id:'old'});let s=await store.read();assert.ok(s.batches[0].deletedAt);assert.equal(s.tasks[0].status,'paused');assert.deepEqual(s.records,before.records);assert.deepEqual(s.reports,before.reports);
 await store.action({type:'batch.delete',id:'old'});await store.action({type:'batch.restore',id:'old'});s=await store.read();assert.deepEqual(s.tasks,before.tasks);assert.deepEqual(s.batches,before.batches);
 await store.mutate(s=>s.tasks[0].status='running');await assert.rejects(()=>store.action({type:'batch.delete',id:'old'}),/停止采集/);
});

test('single-run adjustment keeps one successful sample per question/platform and preserves evidence',async()=>{
 const store=new Store(await mkdtemp(new URL('single-',qa)));
 await store.mutate(s=>{s.batches.push({id:'b',repeat:2});s.tasks.push({id:'first',batchId:'b',platformId:'p',question:'q',repeatIndex:1,status:'failed'},{id:'success',batchId:'b',platformId:'p',question:'q',repeatIndex:2,status:'needs_review',sampleId:'r'},{id:'q1',batchId:'b',platformId:'p',question:'other',repeatIndex:1,status:'queued'},{id:'q2',batchId:'b',platformId:'p',question:'other',repeatIndex:2,status:'queued'});s.records.push({id:'r',taskId:'success'});});
 const result=await store.action({type:'batch.singleRun',id:'b'}),s=await store.read();assert.equal(result.total,2);assert.equal(s.tasks.length,2);assert.ok(s.tasks.some(t=>t.id==='success'));assert.equal(s.batches[0].repeat,1);assert.equal(s.excludedSamplingTasks.length,2);assert.equal(s.records.length,1);
 const again=await store.action({type:'batch.singleRun',id:'b'});assert.equal(again.excluded,0);
});

test('remove one platform from a batch keeps all records, reports and unrelated tasks',async()=>{
 const store=new Store(await mkdtemp(new URL('remove-platform-',qa)));
 await store.mutate(s=>{s.batches.push({id:'b',platformIds:['kimi','chatgpt'],repeat:1});s.tasks.push({id:'k',batchId:'b',platformId:'kimi',status:'queued'},{id:'c',batchId:'b',platformId:'chatgpt',status:'queued'});s.records.push({id:'r',taskId:'k'});});
 const before=await store.read();const result=await store.action({type:'batch.platform.remove',id:'b',platformIds:['kimi']});const after=await store.read();assert.equal(result.removed,1);assert.deepEqual(after.batches[0].platformIds,['chatgpt']);assert.equal(after.tasks.length,1);assert.equal(after.tasks[0].id,'c');assert.deepEqual(after.records,before.records);assert.equal(after.excludedSamplingTasks[0].id,'k');
});
