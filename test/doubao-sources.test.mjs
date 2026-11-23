import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';import {chromium} from '../vendor/node_modules/playwright-core/index.mjs';
const source=await readFile(new URL('../chrome-extension/background.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('async function harvestDoubaoSourcesPage('),source.indexOf('async function harvestCitationsPage('));
assert.ok(fn.length>200,'background.js 里缺少 harvestDoubaoSourcesPage');
const browser=await chromium.launch({channel:'msedge',headless:true});
const A='https://link.wtturl.cn/?target=https%3A%2F%2Fdshdesktop.cn&scene=im';
const B='https://link.wtturl.cn/?target=https%3A%2F%2Fgithub.com%2Fdataelement%2Fdsh&scene=im';
const HINT='https://www.doubao.com/chat/history-1';
const page=await browser.newPage();
try{
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
 await page.goto('https://www.doubao.com/chat/fixture');
 await page.evaluate(code=>(0,eval)(code+'\nglobalThis.harvestTest=harvestDoubaoSourcesPage;'),fn);
 const mount=async body=>{
  await page.setContent(`<aside><a href="${HINT}">历史会话</a></aside>`+body);
  await page.evaluate(()=>{const t=document.getElementById('trig');if(t)t.addEventListener('click',()=>{const d=document.getElementById('drawer');if(d)d.style.display='block';});});
 };
 // 1) 抽屉用可识别类名（reference-panel），侧栏历史不得计入
 await mount(`<main><button id="trig">搜索 4 个关键词，参考 21 篇资料 ›</button>
  <div data-testid="message_text_content">回答正文，没有任何链接</div>
  <div id="drawer" class="reference-panel" style="display:none"><a href="${A}">1</a><a href="${B}">2</a></div></main>`);
 const r1=await page.evaluate(()=>globalThis.harvestTest({}));
 assert.deepEqual(r1.citations.sort(),[A,B].sort(),'已知类名：应only收抽屉链接');
 assert.equal(r1.trigger,true);assert.equal(r1.opened,true);
 // 2) 抽屉类名完全未知时也必须能收到（靠“点开后新出现的可见链接”）
 await mount(`<main><button id="trig">搜索 4 个关键词，参考 21 篇资料 ›</button>
  <div id="drawer" class="q7f3-zz" style="display:none"><a href="${A}">1</a><a href="${B}">2</a></div></main>`);
 const r2=await page.evaluate(()=>globalThis.harvestTest({}));
 assert.deepEqual(r2.citations.sort(),[A,B].sort(),'未知类名：仍应收全链接');
 assert.ok(!r2.citations.includes(HINT),'侧栏历史链接不得计入引用');
 // 3) 没有来源抽屉的普通回答：不误点、不返回链接
 await mount('<main><div data-testid="message_text_content">纯回答，没有检索</div></main>');
 const r3=await page.evaluate(()=>globalThis.harvestTest({}));
 assert.equal(r3.trigger,false);assert.deepEqual(r3.citations,[]);
 console.log('doubao drawer harvest: 已知类名 / 未知类名 / 无抽屉 三种情况均通过');
}finally{await browser.close();}
