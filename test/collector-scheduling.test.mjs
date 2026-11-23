import test from 'node:test';import assert from 'node:assert/strict';import {Collector} from '../collector.js';
test('free worker starts next platform while slow platform waits; login pauses only its remaining questions',async()=>{
 const s={tasks:['slow','fast','next'].flatMap(p=>[1,2].map(i=>({id:p+i,batchId:'b',platformId:p,status:'queued'})))};const started=[];let release;const gate=new Promise(r=>release=r);
 const subject={store:{read:async()=>s,mutate:async f=>f(s)},collectTask:async t=>{started.push(t.id);if(t.platformId==='slow')await gate;if(t.platformId==='next')release();t.status='needs_login';}};
 await Collector.prototype.runBatch.call(subject,'b',{stopped:false});assert.deepEqual(started,['slow1','fast1','next1']);assert.ok(s.tasks.filter(t=>t.id.endsWith('2')).every(t=>t.status==='paused'));assert.ok(s.tasks.find(t=>t.id==='fast2').error.includes('需要登录'));
});

test('stop during answer polling is paused, not a sampling failure',()=>{
 const verdict=Collector.prototype.classifyError.call({},Error('SAMPLING_STOPPED'));assert.equal(verdict.status,'paused');assert.match(verdict.message,/停止/);
});

test('false submit receipt still saves a verified current-turn answer',async t=>{
 const {mkdtemp,mkdir}=await import('node:fs/promises');const qa=new URL('../../submit-confirmation-20261019/',import.meta.url);await mkdir(qa,{recursive:true});const root=await mkdtemp(new URL('receipt-',qa));
 const task={id:'task',batchId:'b',platformId:'chatgpt',platformName:'ChatGPT',url:'https://chatgpt.com/',question:'官网在哪里？',status:'queued'};const s={tasks:[task],records:[]};const store={root,read:async()=>s,mutate:async f=>f(s)};
 const collector=new Collector(store);const actualTimeout=globalThis.setTimeout;t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>actualTimeout(fn,0,...args));
 collector.bridge.request=async action=>action==='open'?{url:'https://chatgpt.com/c/test'}:action==='submit'?{submitted:false,filled:true,editorValue:task.question}:action==='extract'?{url:'https://chatgpt.com/c/test',questionVisible:true,editorValue:'',answer:'这是对应当前原题的完整回答，长度超过二十个字符，已结束生成。',busy:false,citations:[]}:action==='screenshot'?{image:'data:image/png;base64,iVBORw0KGgo='}:{};
 await collector.collectTask(task);assert.equal(task.status,'needs_review',task.error);assert.equal(s.records.length,1);assert.equal(s.records[0].question,task.question);assert.ok(task.sampleId);
});

test('platform health requires saved screenshot as well as a stable answer',async t=>{
 const {mkdtemp,mkdir}=await import('node:fs/promises');const qa=new URL('../../platform-health-20261019/',import.meta.url);await mkdir(qa,{recursive:true});const root=await mkdtemp(new URL('health-',qa));const platform={id:'chatgpt',url:'https://chatgpt.com/'};const s={platforms:[platform]};const collector=new Collector({root,read:async()=>s,mutate:async f=>f(s)});const original=globalThis.setTimeout;t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>original(fn,0,...args));collector.bridge.connected=()=>true;
 let failScreenshot=true;collector.bridge.request=async action=>action==='open'?{url:'https://chatgpt.com/c/probe'}:action==='submit'?{submitted:false,filled:true}:action==='extract'?{questionVisible:true,answer:'这是原题对应的稳定回答，包含足够长度以验证完整采集链路。',busy:false,citations:[],url:'https://chatgpt.com/c/probe'}:action==='screenshot'?await (async()=>{if(failScreenshot)throw Error('capture failed');return {image:'data:image/png;base64,iVBORw0KGgo='};})():{};
 const failed=await collector.testPlatform(platform);assert.equal(failed.ok,false);assert.equal(failed.step,'screenshot');assert.equal(platform.testOk,false);
 failScreenshot=false;const passed=await collector.testPlatform(platform);assert.equal(passed.ok,true);assert.ok(passed.screenshotPath);assert.ok(passed.answerLength>20);assert.equal(platform.testOk,true);
});
