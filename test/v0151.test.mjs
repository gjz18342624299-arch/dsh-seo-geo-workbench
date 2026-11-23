import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {analyse,citationRanking,exampleState} from '../analysis.js';

const rec=(id,overrides={})=>({id,kind:'geo',source:'official_web',eligible:true,platform:'Gemini',question:'品牌是什么？',answer:'DSH Desktop',date:'2026-09-28T10:00:00Z',group:'品牌',mode:'联网搜索',locale:'zh',region:'CN',citations:[],...overrides});
test('citation ranking deduplicates per answer, unwraps redirects and keeps useful query parameters',()=>{
 const rows=[rec('1',{citations:['https://WWW.example.com/a?utm_source=foo#x','https://example.com/a','https://example.com/b','https://link.wtturl.cn/?target=https%3A%2F%2Fexample.com%2Fc']}),rec('2',{platform:'Kimi',question:'另一题',citations:['https://example.com/a','https://blog.example.com/a','https://example.com/a?id=2']}),rec('3')];
 const result=citationRanking(rows,exampleState().brand),d=result.domains[0];
 assert.equal(d.name,'example.com');assert.equal(d.total,2);assert.equal(d.rate,2/3);assert.equal(d.pageCount,4);assert.equal(d.questionCount,2);assert.deepEqual(d.ids,['1','2']);
 assert.equal(result.withCitations,2);assert.equal(result.domains.length,2);
 assert.equal(d.platforms.find(p=>p.name==='Gemini').denominator,2);
 assert.equal(d.platforms.find(p=>p.name==='Gemini').rate,.5);
});
test('invalid URLs, search-only links and known platform UI navigation are excluded without deleting source',()=>{
 const record=rec('1',{citations:['broken','javascript:alert(1)','https://user:pass@example.com','https://accounts.google.com/SignOutOptions','https://gemini.google.com/app','https://gemini.google.com/library','https://gemini.google.com/updates','https://deepseek.com/'],searchedSources:['https://search-only.example/'],answer:'https://body-only.example/'});
 const before=JSON.stringify(record),result=citationRanking([record],exampleState().brand);
 assert.equal(result.ignoredLinks,3);assert.equal(result.navigationLinks,3);assert.equal(result.domains.length,2);assert.equal(result.withCitations,1);assert.equal(JSON.stringify(record),before);
 assert.ok(result.domains.some(d=>d.name==='gemini.google.com'),'content updates must not be removed by a whole-domain blacklist');
});
test('ranking respects platform, question type, date and active import eligibility',()=>{
 const s=exampleState();s.imports=[{id:'on'},{id:'off',revoked:true}];
 s.records=[rec('ok',{citations:['https://example.com/a']}),rec('platform',{platform:'Kimi',citations:['https://example.com/a']}),rec('old',{date:'2026-08-01',citations:['https://example.com/a']}),rec('group',{group:'诊断'}),rec('pending',{eligible:false}),rec('invalid',{invalidatedAt:'now'}),rec('revoked',{source:'imported',batchId:'off'}),rec('import',{source:'imported',batchId:'on',citations:['https://example.com/b']})];
 const a=analyse(s,{platform:'Gemini',group:'品牌',from:'2026-09-01'});
 assert.equal(a.citationRanking.total,2);assert.deepEqual(a.domains[0].ids,['ok','import']);assert.equal(a.domains[0].rate,1);
});
test('ranking uses deterministic ties, handles no data and separates official pages from a shared domain',()=>{
 assert.deepEqual(citationRanking([],{}),{total:0,withCitations:0,ignoredLinks:0,navigationLinks:0,domains:[]});
 const r=citationRanking([rec('1',{citations:['https://z.example/a','https://a.example/b','https://github.com/dataelement/dsh-desktop','https://github.com/other/project']})],exampleState().brand);
 assert.deepEqual(r.domains.map(d=>d.name),['a.example','github.com','z.example']);assert.equal(r.domains[1].officialPages,1);assert.equal(r.domains[1].pageCount,2);
});

const original=await readFile(new URL('../client.js',import.meta.url),'utf8');
function render(view,state,replacements=[]){
 let source=original.replace('return {App,call};','globalThis.testApp=App; return {App,call};')
 .replace('[state,setState]=useState(null)','[state,setState]=useState(globalThis.fixture)')
 .replace("[view,setView]=useState('board')",`[view,setView]=useState('${view}')`)
 .replace('[brand,setBrand]=useState(null)','[brand,setBrand]=useState(globalThis.fixture.brand)')
 .replace("[boardRange,setBoardRange]=useState('30')","[boardRange,setBoardRange]=useState('all')");
 for(const [from,to] of replacements){assert.ok(source.includes(from),from);source=source.replace(from,to);}
 const React={createElement:(type,props,...children)=>({type,props,children}),Fragment:'fragment',useState:x=>[typeof x==='function'?x():x,()=>{}],useEffect:()=>{},useRef:x=>({current:x})};
 const ctx={fixture:state,localStorage:{getItem:()=>null},window:{__ModuleLoader__:{load:m=>{ctx.mod=m;}}},console,URL,Date,setTimeout,clearTimeout,AbortController};
 vm.createContext(ctx);vm.runInContext(source,ctx);ctx.mod.factory(()=>React);return ctx.testApp({runtime:null,onClose:()=>{}});
}
function nodes(tree){if(!tree||typeof tree!=='object')return [];if(Array.isArray(tree))return tree.flatMap(nodes);return [tree,...nodes(tree.children)];}
function textOf(tree){if(tree==null||typeof tree==='boolean')return '';if(typeof tree!=='object')return String(tree);if(Array.isArray(tree))return tree.map(textOf).join(' ');return textOf(tree.children);}
const fixture=()=>{const s=exampleState();s.credStatus={};s.records=[rec('r1',{citations:['https://docs.example.org/page']}),rec('r2',{platform:'Kimi',citations:['https://dshdesktop.com/zh/'],entity:'ours'})];return s;};
test('populated evidence overview and grouped trends show valid counts without render exceptions',()=>{
 const overview=render('evidence',fixture(),[["[analysisTab,setAnalysisTab]=useState('records')","[analysisTab,setAnalysisTab]=useState('overview')"]]);
 assert.match(textOf(overview),/docs.example.org/);assert.match(textOf(overview),/50.0%/);
 const trends=render('evidence',fixture(),[["[analysisTab,setAnalysisTab]=useState('records')","[analysisTab,setAnalysisTab]=useState('trends')"]]);
 assert.match(textOf(trends),/2026-09-28/);assert.match(textOf(trends),/Gemini/);
});
test('evidence overview honors drilldown, and record list is bounded with full count',()=>{
 const s=fixture();s.records=Array.from({length:85},(_,i)=>rec('r'+i,{citations:['https://docs.example.org/'+i]}));
 const tree=render('evidence',s);assert.equal(nodes(tree).filter(n=>typeof n.type==='function'&&n.type.name==='RecCard').length,40);assert.match(textOf(tree),/共 85 条/);
 const scoped=render('evidence',fixture(),[["[analysisTab,setAnalysisTab]=useState('records')","[analysisTab,setAnalysisTab]=useState('overview')"],["[lastEvidence,setLastEvidence]=useState([])","[lastEvidence,setLastEvidence]=useState(['r1'])"]]);
 assert.match(textOf(scoped),/100.0%/);assert.doesNotMatch(textOf(scoped),/dshdesktop.com/);
});
test('collection retains all three steps, import controls and scheduled tasks',()=>{
 const tree=render('collect',fixture());const t=textOf(tree);
 for(const label of ['问题集','平台','运行','开始采集','已导入批次','粘贴文本导入','定时任务'])assert.ok(t.includes(label),label);
 assert.ok(nodes(tree).some(n=>n.type==='button'&&textOf(n)==='开始采集'));
});
test('saved and generated report previews retain content, export and follow-up controls',()=>{
 const s=fixture();s.reports=[{id:'report1',kind:'geo',text:'SAVED_REPORT_BODY',createdAt:'2026-09-28T10:00:00Z',recordIds:['r1']}];
 const tree=render('reports',s,[["[openHist,setOpenHist]=useState(null)","[openHist,setOpenHist]=useState('report1')"],["[reportPreview,setReportPreview]=useState('')","[reportPreview,setReportPreview]=useState('<h1>Report</h1>')"]]);
 assert.match(textOf(tree),/SAVED_REPORT_BODY/);assert.match(textOf(tree),/追问这份分析/);assert.match(textOf(tree),/就这份报告追问/);
 assert.ok(nodes(tree).some(n=>n.type==='iframe'&&n.props.title==='GEO报告预览'));
});
test('board platform filters preserve SEO traffic and rates use the same denominator',()=>{
 const s=fixture();s.records.push({id:'traffic1',kind:'traffic',source:'api',date:'2026-09-28',channel:'Traffic witness',visits:87654,downloads:0});
 const changes=[["[boardPlatform,setBoardPlatform]=useState('')","[boardPlatform,setBoardPlatform]=useState('Gemini')"],["[selectedWeek,setSelectedWeek]=useState('')","[selectedWeek,setSelectedWeek]=useState('2026-09-28')"]];
 const geo=textOf(render('board',s,changes));assert.match(geo,/AI 常引用的网站/);assert.match(geo,/AI 在说谁/);assert.doesNotMatch(geo,/Traffic witness/);assert.doesNotMatch(geo,/164%/);
 const seo=textOf(render('board',s,[...changes,["[boardMode,setBoardMode]=useState('geo')","[boardMode,setBoardMode]=useState('seo')"]]));
 assert.match(seo,/Traffic witness/);assert.match(seo,/87,654 PV/);assert.match(seo,/搜索词表现/);assert.doesNotMatch(seo,/AI 常引用的网站/);
});

test('action page follows latest report, renumbers open work and retains completed work',()=>{
 const s=fixture();
 s.reports=[{id:'geo-latest',kind:'geo',createdAt:'2026-09-29T10:00:00Z',recordIds:['r1','r2'],text:'## 1. 主要发现\n事实\n## 6. 行动与复测\nP0｜统一实体归属：修改首页；复测：官网引用达到 10 条。\nP1｜发布场景教程：补齐案例；复测：场景提及达到 3 条。\n复测总表：'}];
 let tree=render('action',s),t=textOf(tree);
 assert.match(t,/依据最新已完成 GEO \/ SEO 报告/);assert.match(t,/统一实体归属/);assert.match(t,/场景提及达到 3 条/);assert.match(t,/数据范围： 2 条记录/);
 const rows=nodes(tree).filter(n=>n.props?.className==='sg-act');
 assert.equal(rows.length,2);
 const firstKey=rows[0].props.key;s.actionStates[firstKey]={status:'done',doneAt:'2026-09-29T12:00:00Z'};
 tree=render('action',s);t=textOf(tree);
 assert.match(t,/已完成 1/);
 const active=nodes(tree).find(n=>n.props?.className==='sg-act');
 assert.equal(textOf(active.children[0]),'1');
 assert.ok(nodes(tree).some(n=>n.props?.role==='tab'&&textOf(n)==='已完成 1'));
});

test('retests with failed, paused or unreviewed work remain actionable, only completed work is finished',()=>{
 const s=fixture();s.reports=[{id:'g',kind:'geo',createdAt:'2026-09-30T10:00:00Z',recordIds:['r1'],text:'## 6. 行动与复测\nP0｜完善介绍：补齐案例；复测：正确识别。\n复测总表：'}];
 const row=nodes(render('action',s)).find(n=>n.props?.className==='sg-act');
 s.actionStates[row.props.key]={status:'retest',retestBatchId:'rt'};
 for(const status of ['failed','paused','needs_review']){
  s.tasks=[{id:'t',batchId:'rt',status}];const t=textOf(render('action',s));
  assert.match(t,/复测待处理/);assert.match(t,/查看复测任务/);assert.doesNotMatch(t,/已完成 1/);
 }
 s.tasks=[{id:'t',batchId:'rt',status:'completed'}];const t=textOf(render('action',s));assert.match(t,/已完成 1/);
});

test('action has no dashboard metrics or initial setup tasks when there are no records',()=>{
 const s=fixture();s.records=[];s.tasks=[];const tree=render('action',s),t=textOf(tree);
 assert.match(t,/暂无报告行动/);assert.doesNotMatch(t,/三步开始|接入搜索词数据|最近批次观察/);
 assert.equal(nodes(tree).filter(n=>n.props?.className==='sg-kpis').length,0);
 const setup=render('settings',s);assert.match(textOf(setup),/初始化引导/);assert.match(textOf(setup),/Command \+ Shift \+ G/);
 s.tasks=[{id:'paused',batchId:'cancelled',status:'paused'},{id:'cancelled',batchId:'cancelled',status:'queued'},{id:'running',batchId:'active',status:'running'},{id:'waiting',batchId:'active',status:'queued'}];
 s.actionStates.old={status:'todo',cancelledRetestBatchId:'cancelled'};
 assert.doesNotMatch(textOf(render('action',s)),/采集等待启动/,'cancelled work and a running queue must not become user tasks');
 s.tasks.push({id:'new',batchId:'new',status:'queued'});assert.match(textOf(render('action',s)),/采集等待启动 1 条/);
});

test('loading a saved SEO report preview shows the narrative document for its base row',()=>{
 const s=fixture();
 const base={id:'seo-base',kind:'seo-snapshot',createdAt:'2026-09-29T09:00:00Z',recordIds:[],options:{site:'example.com',from:'2026-09-01',to:'2026-09-02'},html:'<h1>BASE</h1>'};
 const narrative={...structuredClone(base),id:'seo-narr',parentId:'seo-base',createdAt:'2026-09-29T09:05:00Z',narrative:'## done'};
 s.reports=[base,narrative];s._seoDoc=narrative;
 const stale=render('reports',s,[["[openHist,setOpenHist]=useState(null)","[openHist,setOpenHist]=useState('seo-base')"],["[seoDocument,setSeoDocument]=useState(null)","[seoDocument,setSeoDocument]=useState(globalThis.fixture._seoDoc)"]]);
 assert.ok(nodes(stale).some(n=>n.type==='iframe'&&n.props.title==='SEO报告预览'),'narrative loaded for base row must render the preview iframe');
 assert.match(textOf(stale),/深入分析已完成/);
 s._seoDoc=base;
 const fresh=render('reports',s,[["[openHist,setOpenHist]=useState(null)","[openHist,setOpenHist]=useState('seo-base')"],["[seoDocument,setSeoDocument]=useState(null)","[seoDocument,setSeoDocument]=useState(globalThis.fixture._seoDoc)"]]);
 assert.ok(nodes(fresh).some(n=>n.type==='iframe'&&n.props.title==='SEO报告预览'),'base document itself must also render');
 s._seoDoc={...structuredClone(narrative),id:'other-narr',parentId:'other-base'};
 const closed=render('reports',s,[["[openHist,setOpenHist]=useState(null)","[openHist,setOpenHist]=useState('seo-base')"],["[seoDocument,setSeoDocument]=useState(null)","[seoDocument,setSeoDocument]=useState(globalThis.fixture._seoDoc)"]]);
 assert.ok(!nodes(closed).some(n=>n.type==='iframe'&&n.props.title==='SEO报告预览'),'a narrative of another report must not leak into this row');
});

test('action navigation badge equals pending tab groups, not failed sample count',()=>{
 const s=fixture();s.records=[];s.tasks=[...Array.from({length:11},(_,i)=>({id:'f'+i,batchId:'old',status:'failed',platformName:'Kimi'})),...Array.from({length:15},(_,i)=>({id:'q'+i,batchId:'new',status:'queued'}))];
 const badge=tree=>nodes(tree).find(n=>n.props?.className==='sg-badge');
 const tree=render('action',s);assert.equal(textOf(badge(tree)),'2');assert.ok(nodes(tree).some(n=>n.props?.role==='tab'&&textOf(n)==='待办 2'));
 assert.equal(textOf(badge(render('board',s))),'2');
 s.tasks.forEach(t=>t.status='paused');const cleared=render('action',s);assert.equal(badge(cleared),undefined);assert.ok(nodes(cleared).some(n=>n.props?.role==='tab'&&textOf(n)==='待办 0'));
});

test('collection failure details show platform, question, error and steps with deletion controls',()=>{
 const s=fixture();s.batches=[{id:'probe',name:'试采',createdAt:Date.now(),questions:['官网在哪？'],platformIds:['deepseek'],repeat:1}];
 s.tasks=[{id:'failure',batchId:'probe',status:'needs_login',platformName:'DeepSeek',question:'官网在哪？',error:'平台未登录或会话已过期',steps:[{at:'2026-10-19T02:27:40Z',action:'open'}]}];
 const t=textOf(render('collect',s));assert.match(t,/展开失败明细（1）/);assert.match(t,/DeepSeek/);assert.match(t,/官网在哪/);assert.match(t,/平台未登录或会话已过期/);assert.match(t,/执行步骤/);assert.match(t,/删除任务/);
 s.batches[0].deletedAt='now';s.tasks[0].status='paused';const archived=textOf(render('collect',s));assert.doesNotMatch(archived,/展开失败明细/);assert.match(archived,/已删除任务（1）/);assert.match(archived,/恢复任务/);
});

test('collection start errors appear beside controls with a connection settings action',()=>{
 const tree=render('collect',fixture(),[["[collectionFeedback,setCollectionFeedback]=useState('')","[collectionFeedback,setCollectionFeedback]=useState('采集未启动：浏览器扩展未连接。')"]]);
 const alerts=nodes(tree).filter(n=>n.props?.role==='alert');assert.ok(alerts.some(n=>textOf(n).includes('浏览器扩展未连接')));assert.ok(nodes(tree).some(n=>n.type==='button'&&textOf(n)==='前往连接设置'));
});

