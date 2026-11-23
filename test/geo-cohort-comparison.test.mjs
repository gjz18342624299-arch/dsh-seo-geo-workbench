import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compareGeoCohort,exampleState,boardGeoTests,boardSourceTotals,boardMetricComparison} from '../analysis.js';

const brand=exampleState().brand;
const answer=(platform,question,official=false,extra={})=>({platform,question,answer:official?'DSH Desktop by Dataelem':'没有产品线索',citations:official?['https://dshdesktop.com/']:[],...extra});

test('new platforms stay outside a matched platform/question comparison',()=>{
  const previous=[answer('chatgpt','题一',true),answer('DeepSeek','题一')];
  const current=[answer('ChatGPT','题一',true),answer('deepseek','题一',true),...Array.from({length:40},(_,i)=>answer('Kimi','新增题'+i))];
  const result=compareGeoCohort(previous,current,brand);
  assert.deepEqual(result.platforms,['ChatGPT','DeepSeek']);
  assert.equal(result.previous.total,2);assert.equal(result.current.total,2);
  assert.equal(result.previous.ours,1);assert.equal(result.current.ours,2);
  assert.deepEqual(result.addedPlatforms,[{name:'Kimi',total:40,ours:0,mixed:0,rival:0,unknown:40,cited:0,website:0}]);
  assert.equal(result.excluded.previous,0);assert.equal(result.excluded.current,40);
  assert.deepEqual(result.removedPlatforms,[]);
});

test('only identical questions pair, and duplicate answers are excluded on both sides',()=>{
  const previous=[answer('ChatGPT','题一',true),answer('ChatGPT','题二',true),answer('ChatGPT','重复题',true)];
  const current=[answer('ChatGPT','题二',true),answer('ChatGPT','另一个题'),answer('ChatGPT','重复题'),answer('ChatGPT','重复题',true),answer('ChatGPT','  ')];
  const result=compareGeoCohort(previous,current,brand);
  assert.equal(result.previous.total,1);assert.equal(result.current.total,1);
  assert.equal(result.previous.ours,1);assert.equal(result.current.ours,1);
  assert.equal(result.excluded.previous,2);assert.equal(result.excluded.current,4);
  assert.deepEqual(result.excluded.duplicateKeys,{previous:0,current:1,either:1});
  assert.deepEqual(result.excluded.missingIdentity,{previous:0,current:1});
});

test('uniform rules do not reuse or overwrite stored manual judgements',()=>{
  const previous=[answer('ChatGPT','  同一\n题 ',false,{entity:'ours',entitySource:'manual',entitySignals:['人工证据'],entityEffective:'ours'})];
  const current=[answer('chatgpt','同一 题',true,{entity:'rival',entitySource:'manual',entitySignals:['另一份人工证据'],entityEffective:'rival'})];
  const before=JSON.stringify({previous,current});
  Object.freeze(previous[0].citations);Object.freeze(previous[0].entitySignals);Object.freeze(previous[0]);Object.freeze(previous);
  Object.freeze(current[0].citations);Object.freeze(current[0].entitySignals);Object.freeze(current[0]);Object.freeze(current);
  const result=compareGeoCohort(previous,current,brand);
  assert.equal(result.previous.total,1);assert.equal(result.current.total,1);
  assert.equal(result.previous.ours,0);assert.equal(result.previous.unknown,1);assert.equal(result.current.ours,1);
  assert.equal(JSON.stringify({previous,current}),before);
});

test('mixed answers stay separate from pure ours while source use is counted independently',()=>{
  const previous=[answer('ChatGPT','题',true,{citations:['https://dshdesktop.com/','https://github.com/anywhere-labs/dsh-desktop']})];
  const current=[answer('ChatGPT','题',true)];
  const result=compareGeoCohort(previous,current,brand);
  assert.equal(result.previous.ours,0);assert.equal(result.previous.mixed,1);
  assert.equal(result.current.ours,1);assert.equal(result.current.mixed,0);
  assert.equal(result.previous.cited,1);assert.equal(result.current.cited,1);
  assert.equal(result.previous.website,1);assert.equal(result.current.website,1);
});

test('source metrics unwrap supported redirects and match actual hosts, not URL substrings',()=>{
  const previous=[
    answer('DeepSeek','网站',false,{citations:['https://dshdesktop.com.evil.example/','https://evil.example/?site=dshdesktop.com']}),
    answer('DeepSeek','仓库',false,{citations:['https://github.com/dataelement.evil/dsh-desktop']}),
  ];
  const current=[
    answer('DeepSeek','网站',false,{citations:['https://link.wtturl.cn/?target=https%3A%2F%2Fwww.dshdesktop.com%2Ffaq%2F']}),
    answer('DeepSeek','仓库',false,{citations:['https://github.com/dataelement/dsh-desktop']}),
  ];
  const result=compareGeoCohort(previous,current,brand);
  assert.equal(result.previous.cited,0);assert.equal(result.previous.website,0);
  assert.equal(result.current.cited,2);assert.equal(result.current.website,1);
});

test('removed platforms and empty periods produce separate observed totals, not paired zeroes',()=>{
  const previous=[answer('Gemini','题',true)];
  const result=compareGeoCohort(previous,[],brand);
  assert.equal(result.previous.total,0);assert.equal(result.current.total,0);assert.deepEqual(result.platforms,[]);
  assert.deepEqual(result.removedPlatforms,[{name:'Gemini',total:1,ours:1,mixed:0,rival:0,unknown:0,cited:1,website:1}]);
  assert.equal(result.excluded.previous,1);assert.equal(result.excluded.current,0);
  assert.deepEqual(compareGeoCohort().previous,{total:0,ours:0,mixed:0,rival:0,unknown:0,cited:0,website:0});
});

test('board helpers move unchanged into shared analysis for future client synchronization',async()=>{
  const client=await readFile(new URL('../client.js',import.meta.url),'utf8');
  const names=['boardGeoTests','boardSourceTotals','boardMetricComparison'];
  const functions=[boardGeoTests,boardSourceTotals,boardMetricComparison];
  for(const [i,name] of names.entries()){
    const start=client.indexOf('function '+name+'('),end=client.indexOf('\nfunction ',start+1);
    assert.ok(start>=0&&end>start,name+' exists in current client');
    assert.equal(client.slice(start,end).trim(),functions[i].toString().trim());
  }
});
