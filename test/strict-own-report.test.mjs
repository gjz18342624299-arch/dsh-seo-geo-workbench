import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse,exampleState,resolvedEntity,isOursSignal} from '../analysis.js';
import {Store} from '../store.js';
const record=(id,extra={})=>({id,kind:'geo',source:'official_web',eligible:true,platform:'Test',date:'2026-10-19',question:'DSH Desktop 是什么？',answer:'DSH Desktop是桌面工具。',citations:[],...extra});
test('our rank excludes mixed signals and invented LLM citation evidence, preserves manual decisions',()=>{
 const s=exampleState();s.records=[record('ours',{citations:['https://dshdesktop.com/']}),record('mixed',{entity:'mixed',entitySource:'auto',citations:['https://dshdesktop.com/','https://github.com/anywhere-labs/dsh-desktop']}),record('llm',{entity:'ours',entitySource:'auto-llm',entitySignals:['引用官网dshdesktop.com']}),record('manual',{entity:'ours',entitySource:'manual',entitySignals:['人工核对']}),record('team',{answer:'DSH Desktop\n全称：DeepSeek Harness Desktop，是 Dataelem 团队开发的客户端。'})];
 assert.equal(isOursSignal(s.records[1],s.brand),false);assert.equal(resolvedEntity(s.records[2],s.brand).entity,'unknown');
 const a=analyse(s);assert.equal(a.entity.ours,3);assert.equal(a.entity.mixed,1);
 s.reports=[{id:'old',kind:'geo',createdAt:'2026-10-19',recordIds:s.records.map(r=>r.id),text:'一句话结论：全都属于我们\n## 1. 主要发现\n归属我方 5 条\n## 6. 行动与复测\n复测。'}];
 const html=new Store('.').htmlReport(s,a,{});assert.match(html,/展开本品归属依据 · 3 条/);assert.match(html,/口径已过期/);assert.match(html,/按当前严格证据口径为 3 条/);
});
