import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const src=await readFile(new URL('../chrome-extension/background.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function runCommand('),src.indexOf('async function loop('));
test('result delivery retries without executing submit again',async()=>{
 let executions=0,deliveries=0;const bodies=[];
 const ctx=vm.createContext({setTimeout,clearTimeout,Date,execute:async()=>{executions++;return {submitted:true};},post:async(c,path,body)=>{bodies.push(JSON.stringify(body));if(++deliveries===1)throw Error('network failure');},wait:async()=>{}});
 vm.runInContext(fn,ctx);await ctx.runCommand({}, {id:'one',action:'submit',expiresAt:Date.now()+20000});
 assert.equal(executions,1);assert.equal(deliveries,2);assert.equal(bodies[0],bodies[1]);
});
test('stalled page reports explicit error before bridge deadline',async()=>{
 let payload;const ctx=vm.createContext({setTimeout,clearTimeout,Date,execute:()=>new Promise(()=>{}),post:async(c,path,p)=>{payload=p;},wait:async()=>{}});
 vm.runInContext(fn,ctx);await ctx.runCommand({}, {id:'two',action:'extract',expiresAt:Date.now()+5010});assert.match(payload.error,/扩展执行超时（extract）/);
});
