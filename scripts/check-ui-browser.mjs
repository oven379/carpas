import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
// Local-only read-only UI smoke checks. Login uses the in-memory demo API (1111); never submit business forms.
const base=process.env.UI_BASE_URL || 'http://127.0.0.1:5173'
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(base)) throw Error('This smoke check is for local demo only')
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'carpas-ui-'))
// Disable native password-manager prompts: the demo password otherwise steals CDP keyboard events after login.
fs.mkdirSync(path.join(profile,'Default'),{recursive:true})
fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({credentials_enable_service:false,profile:{password_manager_enabled:false,password_manager_leak_detection:false}}))
const chrome=spawn(process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--disable-gpu','--disable-save-password-bubble','--disable-features=PasswordLeakDetection','--password-store=basic','--use-mock-keychain','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let cdp
let onFetch
try {
 for(let i=0;i<80&&!fs.existsSync(path.join(profile,'DevToolsActivePort'));i++) await sleep(100)
 const [port,wsPath]=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').trim().split('\n')
 const ws=new WebSocket(`ws://127.0.0.1:${port}${wsPath}`)
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject})
 let seq=0;const queue=new Map();const exceptions=[]
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=queue.get(m.id);if(p){queue.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}}else if(m.method==='Fetch.requestPaused'&&onFetch) onFetch(m.params).catch(error=>exceptions.push(error.message));else if(m.method==='Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails.text)}
 cdp=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;queue.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))})
 const {targetId}=await cdp('Target.createTarget',{url:'about:blank'});const {sessionId:sid}=await cdp('Target.attachToTarget',{targetId,flatten:true})
 const send=(m,p)=>cdp(m,p,sid)
 await send('Page.enable');await send('Runtime.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.__uiQaKeyCount=0;document.addEventListener('keydown',()=>window.__uiQaKeyCount++,true)`});await send('Page.bringToFront');await cdp('Target.activateTarget',{targetId})
 const js=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value}
 const nav=async route=>{await send('Page.navigate',{url:base+route});await sleep(1300)}
 const width=async w=>{await send('Emulation.setDeviceMetricsOverride',{width:w,height:1000,deviceScaleFactor:1,mobile:false});await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})}
 const inspect=()=>js(`(()=>{const shown=e=>e.checkVisibility()&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';const name=e=>e.getAttribute('aria-label')||e.innerText||e.getAttribute('title')||e.querySelector('img')?.alt||'';return {url:location.pathname,title:document.title,heading:document.querySelector('h1')?.innerText,text:document.body.innerText.slice(0,180),overflow:document.documentElement.scrollWidth>innerWidth,overflowPx:document.documentElement.scrollWidth-innerWidth,unnamedButtons:[...document.querySelectorAll('button')].filter(shown).filter(e=>!name(e).trim()).map(e=>e.className),smallInputs:[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter(shown).filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).map(e=>({class:e.className,font:getComputedStyle(e).fontSize})),badFields:[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(shown).filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>({class:e.className,type:e.type,placeholder:e.placeholder})),error:document.body.innerText.includes('Что-то пошло не так')}})()`)
 const focused=process.env.UI_QA_FOCUSED==='1'
 const out={routes:[],states:[],exceptions,mode:focused?'focused':'full'}
 const outputDir=process.env.UI_QA_OUTPUT || '/tmp/carpas-ui-qa'
 fs.mkdirSync(outputDir,{recursive:true})
 const check=(name,passed,details)=>out.states.push({name,passed,details})
 const shot=async name=>{await js(`document.querySelector('.cookieBanner__btn')?.click();window.scrollTo(0,0)`);await sleep(100);const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(outputDir,`${name}.png`),Buffer.from(data,'base64'))}
 const keyboard=async(key,code=key,modifiers=0)=>{const before=await js('window.__uiQaKeyCount');const windowsVirtualKeyCode=({Tab:9,Escape:27,Enter:13,ArrowDown:40,ArrowUp:38})[key];await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,modifiers,windowsVirtualKeyCode});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,modifiers,windowsVirtualKeyCode});await sleep(100);const after=await js('window.__uiQaKeyCount');if(!(after>before))throw Error(`CDP key ${key} was not delivered to the DOM`)}
 const fill=async(selector,text)=>{await js(`document.querySelector(${JSON.stringify(selector)}).focus()`);await send('Input.insertText',{text})}
 const clickText=async text=>js(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)});if(!b)throw Error('Missing button '+${JSON.stringify(text)});b.focus();b.click()})()`)
 for(const w of (focused?[]:[1440,375,592])){
  await width(w)
  for(const route of ['/ui-kit','/','/business','/partner/consultation','/auth/partner','/auth/owner','/admin/379team']){await nav(route);out.routes.push({width:w,route,...await inspect()})}
 }
 for(const w of (focused?[]:[1440,375])){
  await width(w);await nav('/ui-kit');await shot(`ui-kit-${w}`)
  check(`ui-kit noindex ${w}`,await js(`document.querySelector('meta[name=robots]')?.content.includes('noindex')`))
  await clickText('Открыть диалог');await sleep(100)
  const dialogOpen=await js(`!!document.querySelector('dialog[open]')`)
  check(`native dialog open ${w}`,dialogOpen)
  for(let i=0;i<5;i++)await keyboard('Tab')
  check(`native dialog traps Tab ${w}`,await js(`document.querySelector('dialog[open]')?.contains(document.activeElement)`))
  await keyboard('Escape');await sleep(100)
  check(`native dialog Escape/restore ${w}`,await js(`!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Открыть диалог'`))
  await clickText('Проверить загрузку')
  const pending=await js(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Проверить загрузку');return {disabled:b.disabled,busy:b.getAttribute('aria-busy'),width:b.getBoundingClientRect().width}})()`)
  check(`async lock busy ${w}`,pending.disabled&&pending.busy==='true',pending)
  await sleep(1100)
  const done=await js(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Проверить загрузку');return {disabled:b.disabled,busy:b.getAttribute('aria-busy'),width:b.getBoundingClientRect().width}})()`)
  check(`async stable width ${w}`,!done.disabled&&Math.abs(done.width-pending.width)<1,done)
  await js(`document.querySelector('[role=combobox]').focus()`);await keyboard('ArrowDown');await keyboard('Enter')
  check(`combobox keyboard ${w}`,await js(`(()=>{const e=document.querySelector('[role=combobox]');return e.value==='Москва'&&e.getAttribute('aria-expanded')==='false'})()`))
  check(`invalid field described ${w}`,await js(`(()=>{const e=document.querySelector('input[type=email]');return e.getAttribute('aria-invalid')==='true'&&!!document.getElementById(e.getAttribute('aria-describedby'))})()`))
  await nav('/partner/consultation');await clickText('Получить консультацию');await sleep(100)
  out.routes.push({width:w,route:'consultation-dialog',...await inspect()})
  for(let i=0;i<12;i++)await keyboard('Tab')
  check(`consultation keyboard containment ${w}`,await js(`document.querySelector('dialog[open]')?.contains(document.activeElement)`))
  await keyboard('Escape')
 }
 const login=async(role)=>{
  await js(`localStorage.clear();sessionStorage.clear()`)
  await send('Network.clearBrowserCookies')
  await nav(`/auth/${role}`)
  for(let i=0;i<12;i++)await keyboard('Tab')
  check(`${role} auth modal Tab`,await js(`document.querySelector('dialog[open]')?.contains(document.activeElement)`))
  await fill('input[type=email]',`${role==='partner'?'partner':'owner'}@demo.car`)
  await fill('input[type=password]','1111')
  await js(`document.querySelector('button[type=submit]').click()`)
  await sleep(1800)
  const route=await js('location.pathname')
  check(`${role} demo login`,role==='partner'?route.startsWith('/detailing'):route==='/garage',route)
 }
 await width(1440);if(focused)await nav('/');await login('partner')
 for(const w of [1440,375,592]){
  await width(w)
  for(const route of (focused?[]:['/detailing/clients','/detailing/landing','/detailing','/detailing/tech-cards','/notifications','/requests','/d/demo-partner'])){await nav(route);out.routes.push({width:w,route,...await inspect()})}
  await nav('/detailing/tech-cards')
  const techCard=await js(`document.querySelector('a[href^="/detailing/tech-cards/"]')?.getAttribute('href')`)
  if(techCard){await nav(techCard);out.routes.push({width:w,route:techCard,...await inspect()})}
  await nav('/detailing/clients')
  const matching=await js(`(()=>{const a=document.querySelector('.nav__clientsLink'),b=document.querySelector('.footerHelpDd__link');const pick=e=>{if(!e)return null;const c=getComputedStyle(e);return Object.fromEntries(['fontSize','fontWeight','fontFamily','backgroundColor','borderColor','borderRadius','minHeight','color'].map(k=>[k,c[k]]))};return {clients:pick(a),support:pick(b)}})()`)
  check(`Clients=Support ${w}`,!!matching.clients&&JSON.stringify(matching.clients)===JSON.stringify(matching.support),matching)
  if(w!==592){
   await shot(`clients-${w}`)
   await js(`(()=>{const b=document.querySelector('.footerHelpDd__link');b.focus();b.click()})()`);await sleep(100)
   for(let i=0;i<12;i++)await keyboard('Tab')
   for(let i=0;i<4;i++)await keyboard('Tab','Tab',8)
   check(`support dialog Tab/ShiftTab ${w}`,await js(`document.querySelector('.supportModal[role=dialog]')?.contains(document.activeElement)`))
   await keyboard('Escape')
   check(`support Escape/restore ${w}`,await js(`!document.querySelector('.supportModal[role=dialog]')&&document.activeElement?.classList.contains('footerHelpDd__link')`))
  }
 }
 await width(1440);await login('owner')
 for(const w of [1440,375,592]){
  await width(w)
  for(const route of (focused?[]:['/garage','/garage/settings','/car/demo','/car/demo/history','/car/demo/docs','/car/demo/edit','/create'])){await nav(route);out.routes.push({width:w,route,...await inspect()})}
  await nav('/garage');if(w!==592){
   await shot(`garage-${w}`)
   await js(`(()=>{const b=document.querySelector('.nav__ownerGarageLink');b.focus();b.click()})()`);await sleep(100)
   for(let i=0;i<5;i++)await keyboard('Tab')
   for(let i=0;i<3;i++)await keyboard('Tab','Tab',8)
   check(`profile dialog Tab/ShiftTab ${w}`,await js(`document.querySelector('.navProfileDialog[open]')?.contains(document.activeElement)`))
   await keyboard('Escape')
   check(`profile Escape/restore ${w}`,await js(`!document.querySelector('.navProfileDialog[open]')&&document.activeElement?.classList.contains('nav__ownerGarageLink')`))
  }
 }
 await width(375)
 for(const route of (focused?[]:['/policy','/terms','/owners','/blog'])){await nav(route);out.routes.push({width:375,route,...await inspect()})}
 // Only this GET response is fulfilled in Chrome; demo API and persisted data stay unchanged.
 const publicFixture={detailing:{id:'ui-qa-fixture',publicSlug:'ui-qa-fixture',name:'QA Автосервис',city:'Москва',address:'Тестовая улица, 1',businessType:'detailing',phone:'+79999990000',description:'Синтетический пример для проверки компонентов публичной страницы.',workingHours:'Ежедневно 09:00–21:00',servicesOffered:['Мойка','Полировка','Защита кузова'],customServiceCategories:[{title:'Обслуживание',services:['Замена масла','Диагностика']}],cover:'/storage/carpas-demo-vehicle.webp'},carsCount:12,lastWorkPhotos:['/storage/carpas-demo-vehicle.webp']}
 onFetch=async request=>{
  if(request.request.method!=='GET')return send('Fetch.continueRequest',{requestId:request.requestId})
  await send('Fetch.fulfillRequest',{requestId:request.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(publicFixture)).toString('base64')})
 }
 await send('Fetch.enable',{patterns:[{urlPattern:'*/api/public/detailings/ui-qa-fixture*',requestStage:'Request'}]})
 for(const w of [1440,375]){
  await width(w);await nav('/d/ui-qa-fixture');out.routes.push({width:w,route:'/d/ui-qa-fixture',synthetic:true,...await inspect()})
  check(`synthetic public showcase loaded ${w}`,await js(`document.querySelector('h1')?.textContent==='QA Автосервис'`))
  await shot(`public-showcase-synthetic-${w}`)
  await js(`(()=>{const b=document.querySelector('.thumb--lb');b.focus();b.click()})()`);await sleep(100)
  for(let i=0;i<7;i++)await keyboard('Tab')
  check(`lightbox keyboard containment ${w}`,await js(`document.querySelector('.photoLightbox')?.contains(document.activeElement)`))
  await keyboard('Escape')
  check(`lightbox Escape/restore ${w}`,await js(`!document.querySelector('.photoLightbox')&&document.activeElement?.classList.contains('thumb--lb')`))
 }
 await send('Fetch.disable')
 if(!focused)check('owner car fixture loaded',out.routes.filter(r=>r.route==='/car/demo').every(r=>r.heading?.includes('Honda')),out.routes.filter(r=>r.route==='/car/demo').map(r=>r.heading))
 out.failures=[...out.routes.filter(r=>r.overflow||r.unnamedButtons.length||r.smallInputs.length||r.badFields.length||r.error).map(r=>({route:r.route,width:r.width,overflow:r.overflow,unnamedButtons:r.unnamedButtons,smallInputs:r.smallInputs,badFields:r.badFields})),...out.states.filter(s=>!s.passed)]
 fs.writeFileSync(path.join(outputDir,focused?'focused-results.json':'results.json'),JSON.stringify(out,null,2))
 console.log(JSON.stringify({routes:out.routes.length,states:out.states,exceptions:out.exceptions,failures:out.failures,outputDir},null,2))
 if(out.failures.length||out.exceptions.length)process.exitCode=1
 ws.close()
}finally{chrome.kill('SIGTERM');await sleep(200);fs.rmSync(profile,{recursive:true,force:true})}
