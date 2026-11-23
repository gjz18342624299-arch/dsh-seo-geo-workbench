import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from '../vendor/node_modules/playwright-core/index.mjs';
const src=await readFile(process.env.GROK_TEST_SOURCE||new URL('../chrome-extension/background.js',import.meta.url),'utf8');
const fn=src.slice(src.indexOf('async function shortPageOperation('),src.indexOf('async function harvestCitationsPage('));
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage(),q='DSH Desktop 是什么？';
 await page.route('https://grok.com/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:`<nav>${q}</nav><main><div class="message-bubble"><p>${q}</p></div><div class="response-content"><div class="markdown"><h2>${q}</h2><p>这是社区开发的桌面客户端。这里是足够长的回答正文，需要完整保存，而不能把标题当作新的用户问题。</p><a href="https://example.com/source">证据链接</a><p>${q}</p></div></div></main><div aria-live="polite">${q}</div><textarea></textarea>`}));
 await page.goto('https://grok.com/c/fixture');await page.evaluate(code=>(0,eval)(code+'\nglobalThis.extractTest=shortPageOperation;'),fn);
 const extract=()=>page.evaluate(q=>globalThis.extractTest('extract',{question:q}),q);
 const got=await extract();assert.ok(got.answer.includes('社区开发'),JSON.stringify(got));assert.ok(got.answer.includes(q));assert.deepEqual(got.citations,['https://example.com/source']);
 // Regression: actual Grok user turns share prose/markdown classes with answers.
 await page.evaluate(()=>{const user=document.querySelector('.message-bubble');user.className='message-bubble relative text-primary prose prose-chat';user.innerHTML='<div class="relative"><div class="relative response-content-markdown markdown chat-md"><p dir="auto" class="break-words" style="white-space:pre-wrap">'+user.textContent+'</p></div></div>';});
 const live=await extract();assert.equal(live.questionVisible,true,JSON.stringify(live));assert.equal(live.answer,got.answer);assert.deepEqual(live.citations,got.citations);
 await page.evaluate(()=>{const layout=document.createElement('div');layout.className='group/sidebar-wrapper flex min-h-screen';const main=document.querySelector('main');main.replaceWith(layout);layout.append(main);});
 const wrapped=await extract();assert.equal(wrapped.questionVisible,true,JSON.stringify(wrapped));assert.equal(wrapped.answer,got.answer);assert.deepEqual(wrapped.citations,got.citations);
 // A stable thinking status must never substitute for the answer.
 await page.evaluate(()=>{const status=document.createElement('div');status.className='thinking-content';status.textContent='执行了 3 次搜索 正在思考 Explaining what DSH Desktop is';document.querySelector('main').insertBefore(status,document.querySelector('main > .response-content'));});
 assert.equal((await extract()).answer,got.answer);
 await page.evaluate(()=>{document.querySelector('main > .response-content').style.display='none';});
 assert.equal((await extract()).answer,'','thinking-only page must wait for the final answer');
 await page.evaluate(()=>{const response=document.querySelector('main > .response-content');response.style.display='';const layout=document.createElement('div');layout.className='sidebar-offset';response.replaceWith(layout);layout.append(response);});
 assert.equal((await extract()).answer,got.answer,'response layout classes must not exclude final prose');
 await page.evaluate(()=>document.querySelector('.message-bubble').remove());assert.equal((await extract()).answer,'','answer or sidebar echo alone must not prove user submission');
 await page.evaluate(q=>{document.querySelector('.response-content').remove();document.querySelector('main').innerHTML='<div class="message-bubble"><p>'+q+'</p></div>';},q);assert.equal((await extract()).answer,'');
 // Current production roles: skip thinking UI and never collect a later turn.
 await page.evaluate(q=>{document.querySelector('main').innerHTML='<div data-testid="user-message" class="message-bubble"><p>'+q+'</p></div><div data-testid="assistant-message"><div class="thinking-container"><div class="not-prose">这里是已稳定但不属于最终回答的搜索和思考状态文字。</div></div><div class="response-content-markdown markdown"><p>这是当前原题对应的最终回答正文，长度足够并应被完整读取。</p></div></div><div data-testid="user-message">另一个问题</div><div data-testid="assistant-message"><div class="markdown">这是后续其他问题的答案，绝对不能串到前一条问题里。</div></div>';},q);
 const bounded=await extract();assert.ok(bounded.answer.includes('当前原题对应'));assert.ok(!bounded.answer.includes('搜索和思考'));assert.ok(!bounded.answer.includes('后续其他'));
 await page.evaluate(()=>document.querySelector('[data-testid="assistant-message"] .markdown').remove());assert.equal((await extract()).answer,'','missing current answer cannot borrow a later turn');
 await page.evaluate(()=>document.querySelector('[data-testid="user-message"]').remove());assert.equal((await extract()).answer,'','missing anchor diagnostics must not throw');
 await page.evaluate(()=>{document.body.innerHTML='<nav><button>登录</button><button>注册</button></nav><main>我们应该探索什么？<textarea></textarea></main>';});
 assert.equal((await extract()).loginRequired,true,'guest editor must not hide a lost login session');
 const guestSubmit=await page.evaluate(q=>globalThis.extractTest('submit',{question:q}),q);assert.equal(guestSubmit.loginRequired,true);assert.equal(guestSubmit.submitted,false);
 await page.evaluate(()=>{document.body.innerHTML='<main><textarea></textarea><button aria-label="发送">发送</button></main><div id="email-onboarding"><h2>接收电子邮件更新</h2><button id="skip-email">跳过</button></div>';document.querySelector('#skip-email').onclick=()=>document.querySelector('#email-onboarding').remove();document.querySelector('button[aria-label="发送"]').onclick=()=>{const textarea=document.querySelector('textarea'),user=document.createElement('div');user.dataset.testid='user-message';user.textContent=textarea.value;document.querySelector('main').prepend(user);textarea.value='';};});
 const onboarded=await page.evaluate(q=>globalThis.extractTest('submit',{question:q}),q);assert.equal(onboarded.submitted,true);assert.equal(await page.locator('#email-onboarding').count(),0,'optional email onboarding is skipped before filling');
 console.log('Grok: live user markdown/prose, repeated question, final echo, citations and no-user/no-answer guards passed');
}finally{await browser.close();}
