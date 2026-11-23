import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../client.js',import.meta.url),'utf8');
const h=(tag,props,...children)=>({tag,props:props||{},children:children.flat(Infinity).filter(x=>x!==null&&x!==undefined&&x!==false)});
export function charts(){const start=src.indexOf(' const volumeTrend='),end=src.indexOf(' const highlightText=',start),g=src.indexOf(' const trendChart='),ge=src.indexOf(' // 证据页',g);return vm.runInNewContext('(()=>{'+src.slice(start,end)+src.slice(g,ge)+'return {volumeTrend,trendChart};})()',{h,empty:msg=>h('p',null,msg),weeklyCoverage:w=>w.coverage});}
export const nodes=n=>!n||typeof n!=='object'?[]:[n,...n.children.flatMap(nodes)];
export const text=n=>typeof n==='string'||typeof n==='number'?String(n):n?.children?.map(text).join('')||'';
const week=(date,current,total,ours=1,cited=1)=>({id:date,date,from:date,to:date==='2026-10-19'?'2026-10-25':'2026-11-01',name:date,total,ours,cited,current,a:{seo:[],traffic:[{}],seoBoard:{site:{visits:total}},seoAgg:{totals:{clicks:null}}},coverage:{trafficDays:current?1:7,searchDays:0,trafficLabel:current?'Cloudflare 1/7天':'Cloudflare 7/7天',searchLabel:'暂无搜索数据'}});
test('GEO connects previous week to current week with two dashed series',()=>{const n=charts().trendChart([week('2026-10-19',false,10),week('2026-10-26',true,10,2,4)],[],false);const lines=nodes(n).filter(n=>n.tag==='line'&&n.props.strokeDasharray==='5 4');assert.equal(lines.length,2);assert.match(text(n),/本周截至目前/);assert.match(text(n),/至 10-25/);assert.match(text(n),/10 条有效样本/);});
test('GEO missing weeks stay disconnected while measured zero is a valid point',()=>{const c=charts();const gap=c.trendChart([week('2026-10-12',false,10),week('2026-10-19',false,0),week('2026-10-26',true,10)],[],false);assert.equal(nodes(gap).filter(n=>n.tag==='line'&&n.props.strokeWidth===2).length,0);const zero=c.trendChart([week('2026-10-19',false,10,0,0),week('2026-10-26',true,10)],[],false);assert.equal(nodes(zero).filter(n=>n.tag==='line'&&n.props.strokeWidth===2).length,2);});
test('PV shows full week range, actual amount and current coverage with dashed connection',()=>{const n=charts().volumeTrend([week('2026-10-19',false,82970),week('2026-10-26',true,6422)],'visits',{});assert.equal(nodes(n).filter(n=>n.tag==='line'&&n.props.strokeDasharray==='5 4').length,1);for(const term of ['82,970','6,422','10-19—10-25','Cloudflare 1/7天'])assert.ok(text(n).includes(term),term);});
