const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:4173';
let server;
let browser;
const screenshotDir = process.env.TEST_SCREENSHOT_DIR;
async function screenshot(page, filename, fullPage = false) {
 if (!screenshotDir) return;
 fs.mkdirSync(screenshotDir,{recursive:true});
 await page.screenshot({path:path.join(screenshotDir, filename), fullPage, animations:'disabled'});
}
async function start() {
 server=spawn(process.execPath, [path.resolve('node_modules/vite/bin/vite.js'),'preview','--host','127.0.0.1','--port','4173','--strictPort'], {stdio:'inherit'});
 for (let i=0;i<60;i++) {
  try { if ((await fetch(origin)).ok) return; } catch {}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 throw new Error('Preview server did not start on port 4173');
}
(async () => {
 const {describeNova, selectNovaEvent, novaHintKey, NOVA_WAIT_MS}=await import('../src/components/NovaPolicy.js');
 const entry=(event,revision,pathname='/')=>({event,revision,pathname,token:'test',startedAt:0});
 assert.equal(NOVA_WAIT_MS,7000);
 assert.equal(describeNova('research-idle').mode,'quiet');
 assert.equal(describeNova('dictation').mode,'silent');
 assert.equal(selectNovaEvent([entry('research-pending',2),entry('dictation',1)],'/').event,'dictation');
 assert.equal(selectNovaEvent([entry('research-ready',3),entry('research-pending',2),entry('web-error',4,'/search')],'/').event,'research-pending');
 assert.equal(selectNovaEvent([entry('web-error',4,'/search')],'/'),null);
 assert.match(describeNova('citation-verified',{start:25,end:111}).message,/characters 25–111.*not whether the claim is true/);
 assert.equal(describeNova('web-empty',{filtered:true}).action.selector,'#freshness');
 assert.equal(describeNova('research-ai-unavailable',{passages:2,aiStatus:'unavailable'}).mode,'need');
 assert.equal(novaHintKey(entry('citation-verified',2),describeNova('citation-verified')),novaHintKey(entry('citation-verified',3),describeNova('citation-verified')));
 assert.notEqual(novaHintKey(entry('research-error',2),describeNova('research-error')),novaHintKey(entry('research-error',3),describeNova('research-error')));
 console.log('PASS NOVA deterministic policy: quiet, dictation priority, route scope, pending priority, verified offsets, meaningful guidance and deduplication');
 await start();
 browser = await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote','--single-process','--disable-gpu'] } : {})});
 const context = await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'no-preference',permissions:['clipboard-read','clipboard-write']});
 const page = await context.newPage();
 const errors=[], failed=[], requests=[];
 page.on('pageerror', e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400&&!/nova-.*\.mp4/.test(r.url()))failed.push(r.status()+': '+r.url())});
 const quote='A vector database stores and searches vector representations of information.';
 const evidence={citation_id:'proof-001',source_id:'source-001',title:'Vector databases: an overview',url:'https://example.com/vector-databases',published_at:'2026-01-01',freshness:'recent',passage:quote,start_char:0,end_char:quote.length,score:.93,warnings:['Publication date is unknown.','Unmatched terms in the closest passage — work'],match_role:'candidate'};
 const searchResult={title:evidence.title,url:evidence.url,snippet:'# Vector databases: an overview ## How indexing works An introductory explanation of vector storage and similarity search.',date_hint:'2026-01-01',inspect:{url:evidence.url,query:'vector database',limit:5}};
 const allSearchResults = [searchResult, ...[2,3,4,5].map(n=>({...searchResult,title:'Vector search guide '+n,url:'https://example.com/vector-search-'+n,inspect:{...searchResult.inspect,url:'https://example.com/vector-search-'+n}}))];
 let library=[{id:'source-001',title:evidence.title,url:evidence.url,created_at:'2026-01-02',published_at:'2026-01-01',chars:2840}];
 const dateWarnings=['Requested publication window: 2025-12-01 through 2026-01-01 inclusive.','No results had a confirmed publication date in this window. Showing relevant undated results from the provider-filtered search; their publication dates and freshness are unverified.'];
 let online=true, failResearch=false, emptySearch=false, longResearch=false, failSearch=false;
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true','Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'};
 await page.route('http://127.0.0.1:8000/**',async route=>{
  const req=route.request(), path=new URL(req.url()).pathname, method=req.method();
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  if(path==='/v1/session')return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({session_id:'test-session'})});
  requests.push({path,method,body:method==='POST'?req.postDataJSON():null});
  const report={question:(method==='POST'?req.postDataJSON()?.question:null)||'What is a vector database?',summary:'One relevant saved evidence passage.',evidence:[evidence],warnings:[]};
  let data,status=200;
  if(path==='/v1/produck/github/repositories/facebook/react') data={full_name:'facebook/react',html_url:'https://github.com/facebook/react'};
  else if(path==='/v1/produck/coingecko/coins/bitcoin') data={name:'Bitcoin',symbol:'btc',id:'bitcoin',usd_price:100};
  else if(path==='/v1/produck/exa/search') data={results:[{title:'Vector guide',url:'https://example.org/guide'},{title:'Unsafe result',url:'javascript:alert(1)'}]};
  else if(path==='/v1/produck/wikipedia/summary') data={title:'Machine learning',url:'https://en.wikipedia.org/wiki/Machine_learning',summary:'Overview'};
  else if(path==='/v1/produck/crossref/search') data={works:[{title:'Paper title',url:'https://doi.org/10.1000/example'}]};
  else if(path==='/health'){data={status:online?'ok':'error',service:'proofline'};if(!online)status=503;}
  else if(path==='/v1/research'){
    if(failResearch){status=503;data={detail:'Backend is temporarily unavailable.'};}
    else data={question:report.question,local_report:report,web_results:allSearchResults,ai_answer:{status:'ready',model:'qwen2.5:1.5b',citations_checked:1,claims:[{text:'Vector databases store and search vector representations.',quote,citation_id:evidence.citation_id,title:evidence.title,url:evidence.url}],message:'Review the interpretation against the exact source.'},mode:'local',extraction_attempts:1,sources_saved:1,extracted_sources:[{source_id:evidence.source_id,title:evidence.title,extract_chars:2840,passage_count:1}],extraction_errors:[],warnings:[]};
  }
  else if(path==='/v1/find'){
    if(failSearch){status=503;data={detail:'Search is temporarily unavailable.'};}
    else data={results:emptySearch?[]:allSearchResults,warnings:!emptySearch&&req.postDataJSON().freshness!=='any'?dateWarnings:[]};
  }
  else if(path==='/v1/inspect')data={url:evidence.url,evidence:[evidence],summary:'One matching passage was extracted.',warnings:['Publication date unknown for at least one quote.','Positions refer to the saved extract.']};
  else if(path==='/v1/open')data={...evidence,matches_saved_text:true,saved_at:'2026-01-02'};
  else if(path==='/v1/answer')data=report;
  else if(path==='/v1/sources')data=library;
  else if(path.startsWith('/v1/sources/')&&method==='DELETE'){library=library.filter(x=>!path.endsWith(x.id));data={status:'deleted'};}
  else {status=404;data={detail:'Unknown test endpoint'};}
  if (['/v1/research','/v1/find','/v1/inspect','/v1/answer','/v1/open','/v1/sources'].includes(path) && method !== 'DELETE') await new Promise(resolve=>setTimeout(resolve,path==='/v1/research'&&longResearch?8500:1100));
  await route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
 });

 async function goto(path,label){await page.goto(origin+path,{waitUntil:'domcontentloaded',timeout:30000});await page.locator('main').waitFor();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(100);console.log(label, 'icons:',await page.locator('svg.pl-icon').count());await screenshot(page,label+'.png');}
 async function assertSearchContrast(selector, count, theme){
  assert.equal(await page.locator(selector).count(),count);
  for(const note of await page.locator(selector).all()) {
   assert(await note.isVisible(),theme+' notice is visible');
   const {ratio,label}=await note.evaluate(el=>{
    const style=getComputedStyle(el);
    const rgb=value=>value.match(/[\d.]+/g).map(Number);
    const luminance=channels=>channels.slice(0,3).map(c=>c/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[0.2126,0.7152,0.0722][i],0);
    const foreground=rgb(style.color),background=rgb(style.backgroundColor);
    if(foreground.length!==3&&(foreground.length!==4||foreground[3]!==1))throw new Error('Expected opaque foreground: '+style.color);
    if(background.length!==3&&(background.length!==4||background[3]!==1))throw new Error('Expected opaque background: '+style.backgroundColor);
    const a=luminance(foreground),b=luminance(background);
    return {ratio:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05),label:el.textContent.trim()};
   });
   assert(ratio>=4.5,theme+' contrast '+ratio.toFixed(2)+':1 below 4.5:1 for '+label);
  }
 }
 async function switchTheme(theme){
  if(await page.locator('html').getAttribute('data-theme')===theme) return;
  await page.getByRole('button',{name:'Switch to '+theme+' mode'}).click();
  await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
 }
 await goto('/providers','old-link');
 await page.waitForURL('**/search');
 assert.equal(await page.locator('nav a[href="/providers"]').count(),0);
 const tools = page.locator('.pl-sources');
 for (const [mode,service,title] of [['Papers','Crossref','Paper title'],['Background','Wikipedia','Machine learning'],['Similar pages','Exa','Vector guide'],['Code','GitHub','facebook/react'],['Markets','CoinGecko','Bitcoin']]) {
   await tools.getByRole('button',{name:mode,exact:true}).click();
   await tools.locator('.pl-example').click();
   await tools.getByRole('button',{name:'Find with '+service}).click();
   await tools.getByText('Produck / '+service,{exact:true}).waitFor();
   await tools.locator('article a').filter({hasText:title}).first().waitFor();
   assert.equal(await tools.locator('article').count(),1);
 }
 await tools.getByText('Find supporting passages →').click();
 await page.waitForFunction(()=>document.querySelector('.search-form input')?.value==='Bitcoin');
 await goto('/saved-sources','audio');
 await tools.locator('summary').click();
 assert(await tools.getByRole('button',{name:'Submit recording'}).isDisabled());
 console.log('PASS inline sources, safe links, search handoff and audio consent');
 await goto('/research','home');
 assert.equal(await page.locator('.nv-nudge,.nv-media video').count(),0,'NOVA is quiet on initial load');
 assert.equal(await page.locator('.pl-art-image').evaluate(el=>el.complete&&el.naturalWidth>0),true,'hero loaded');
 assert.match(await page.locator('h1').evaluate(el=>getComputedStyle(el).fontFamily),/Space Grotesk/);
 await page.locator('.pl-art').hover({position:{x:75,y:70}});await page.waitForTimeout(280);assert.notEqual(await page.locator('.pl-art-stage').evaluate(el=>getComputedStyle(el).transform),'none');
 await page.getByRole('button',{name:'How do vector databases work?'}).click();assert.equal(await page.locator('#research-question').inputValue(),'How do vector databases work?');
 await page.getByRole('button',{name:'Ask Proofline'}).click();
 await page.locator('.pl-quack-loader').waitFor({timeout:10000}).catch(async error=>{console.log('Research debug',JSON.stringify({errors,failed,requests,body:(await page.locator('body').innerText()).slice(-2500)}));throw error;}); assert.equal(await page.locator('.pl-quack-art').count(),1);
 assert.equal(await page.locator('.nv-nudge,.nv-media video').count(),0,'routine loading remains quiet');
 assert.match(await page.locator('.pl-quack-hop').first().evaluate(el=>getComputedStyle(el).animationName),/duck/);
 await screenshot(page,'quack-loader.png');await page.getByRole('heading' ,{name:'AI answer',exact:true}).waitFor();assert.equal(await page.locator('.pl-quack-loader').count(),0);assert.equal(requests.find(r=>r.path==='/v1/research').body.question,'How do vector databases work?');
 await page.getByRole('heading',{name:'Your evidence is ready',exact:true}).waitFor();
 assert.match(await page.locator('.nv-nudge-text').innerText(),/1 saved passage, 5 web results, and 1 checked citation/);
 assert.equal(await page.locator('.nv-media video').count(),0);
 await page.getByRole('button',{name:'Dismiss NOVA hint'}).click();
 await page.getByRole('button',{name:'Verify Citation'}).first().click();await page.getByText('Matches saved text',{exact:true}).waitFor();
 await page.getByRole('heading',{name:'Exact quotation verified'}).waitFor();
 assert.match(await page.locator('.nv-nudge-text').innerText(),/not whether the claim is true/);
 assert.equal(await page.locator('.nv-media video').count(),0);
 let citationClip=false;
 await page.route('**/nova/nova-citation-7.mp4',route=>{citationClip=true;return route.abort()});
 await page.locator('.nv-nudge').getByRole('button',{name:'Explain',exact:true}).click();
 await page.getByRole('button',{name:'Retry video'}).waitFor();
 assert(citationClip,'matched citation-specific video requested');
 assert.match(await page.locator('.nv-caption').innerText(),/Exact quotation verified/);
 await screenshot(page,'nova-citation.png');
 await page.getByRole('button',{name:'Close Nova'}).click();
 await page.unroute('**/nova/nova-citation-7.mp4');
 console.log('PASS contextual research counts, verified-citation explanation, no automatic audio, matched video fallback');
 await page.getByRole('button',{name:'Copy quote'}).click();await page.getByRole('button',{name:'Copied',exact:true}).waitFor();
 await page.getByRole('button',{name:'Hide Citation'}).first().click();
 await page.getByRole('button',{name:'Verify Citation'}).first().click();
 await page.getByText('Matches saved text',{exact:true}).waitFor();
 assert.equal(await page.locator('.nv-nudge').count(),0,'a repeat verification does not nag');
 await screenshot(page,'report.png',true);console.log('PASS research, auto-extraction display, AI claims, verified citation, copy');
 await page.getByRole('button',{name:'Research history'}).click();await page.getByRole('dialog').waitFor();assert(await page.getByText('How do vector databases work?',{exact:true}).count()>0);await page.getByRole('button',{name:'Close research history'}).click();console.log('PASS history');
 await goto('/search','search');await page.getByLabel('Search query').fill('vector database');await page.getByLabel('Research role').selectOption('engineering');await page.getByLabel('Publication date').selectOption('month');await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.locator('.pl-quack-loader').waitFor();await page.getByRole('button',{name:'Inspect Evidence'}).first().waitFor();
 await page.getByRole('heading',{name:'Web results are ready to inspect'}).waitFor();
 await page.getByRole('button',{name:'Dismiss NOVA hint'}).click();
 assert.equal(await page.locator('.source-card').count(),5);
 assert.equal(await page.locator('.source-card .source-description').first().textContent(),'How indexing works An introductory explanation of vector storage and similarity search.');
 // Regression: filter explanation and both provider date warnings must be readable.
 assert.equal(await page.locator('.filter-panel .filter-note').count(),1);
 for(const warning of dateWarnings)assert(await page.getByText(warning,{exact:true}).isVisible());
 await switchTheme('light');await assertSearchContrast('.search-page .filter-note',3,'light');
 await switchTheme('dark');await assertSearchContrast('.search-page .filter-note',3,'dark');
 await screenshot(page,'search-dark-notices.png',true);
 await switchTheme('light');
 console.log('PASS all three web search date notices meet 4.5:1 contrast in both themes');
 const lastCard=page.locator('.source-card').last();
 await lastCard.scrollIntoViewIfNeeded();await page.waitForFunction(()=>Number(getComputedStyle(document.querySelectorAll('.source-card')[4]).opacity)>.98);
 assert.equal(await page.locator('.pl-art-image').evaluate(el=>el.complete&&el.naturalWidth>0&&el.src.includes('search-3d.webp')),true);
 await screenshot(page,'scroll-results.png');assert.equal(requests.find(r=>r.path==='/v1/find').body.role,'engineering');await lastCard.getByRole('button',{name:'Inspect Evidence'}).click();await page.locator('.pl-quack-loader').waitFor();await page.getByText('Extracted evidence',{exact:true}).waitFor();assert.equal(await page.locator('.pl-evidence-notes').count(),2);
 await page.getByRole('heading',{name:'The source has matching passages'}).waitFor();
 await page.getByRole('button',{name:'Dismiss NOVA hint'}).click();
 const verify=lastCard.getByRole('button',{name:'Verify Citation'});
 await verify.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>{const el=document.querySelector('.passage-card');return el&&Number(getComputedStyle(el).opacity)>.98;});
 await verify.click();
 await page.waitForTimeout(1350);
 console.log('inspection verify', requests.filter(r=>r.path==='/v1/open').length, await lastCard.locator('.citation-viewer').innerText());
 await page.getByText('Matches saved text',{exact:true}).waitFor({timeout:7000});await screenshot(page,'search-results.png',true);await page.getByRole('button',{name:'Dismiss NOVA hint'}).click();await page.getByRole('button',{name:'Reset filters'}).click();assert.equal(await page.getByLabel('Research role').inputValue(),'general');console.log('PASS web search, filters, inspect, verify');
 emptySearch=true;
 await page.getByLabel('Publication date').selectOption('month');
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.getByRole('heading',{name:'No matching web results'}).waitFor();
 await page.getByRole('button',{name:'Change publication date'}).click();
 await page.waitForFunction(()=>document.activeElement?.id==='freshness');
 emptySearch=false;
 console.log('PASS empty search receives an actionable date-filter hint');
 failSearch=true;
 await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.getByText('Search is temporarily unavailable.',{exact:true}).waitFor();
 await assertSearchContrast('.search-page .search-error',1,'light');
 await switchTheme('dark');await assertSearchContrast('.search-page .search-error',1,'dark');
 await switchTheme('light');failSearch=false;
 console.log('PASS web search provider errors meet 4.5:1 contrast in both themes');
 await goto('/evidence','evidence');await page.locator('#question').fill('Vector databases');await page.getByRole('button',{name:'Find evidence'}).click();await page.locator('.pl-quack-loader').waitFor();await page.getByText(quote,{exact:true}).waitFor();console.log('PASS evidence search');
 await goto('/saved-sources','library');await page.getByText(evidence.title,{exact:true}).waitFor();await page.getByLabel('Search saved sources').fill('not-present');await page.getByText('No matching sources',{exact:true}).waitFor();await page.getByLabel('Search saved sources').fill('');await page.getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();assert(await page.getByText(evidence.title,{exact:true}).isVisible());await page.getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();await page.getByText('Source deleted successfully.').waitFor();await page.getByText('No saved sources yet').waitFor();console.log('PASS library filter, cancel delete, confirmed delete');
 await goto('/backend-status','status');await page.getByText('Online',{exact:true}).waitFor();online=false;await page.getByRole('button',{name:'Refresh status'}).click();await page.getByText('Offline',{exact:true}).waitFor();console.log('PASS backend health online/offline');
 await goto('/','team-footer');
 const teamButton=page.getByRole('button',{name:/Made by Team Cupcake/});
 assert.equal(await page.locator('footer a[href*="github.com"],footer a[href*="getillustrations.com"]').count(),0);
 await teamButton.click();
 const teamDialog=page.getByRole('dialog',{name:'Team Cupcake.'});
 await teamDialog.waitFor();
 for (const name of ['Abhiram','Manu','Gowri']) await teamDialog.getByRole('heading',{name,exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.tc-member img').length===3&&[...document.querySelectorAll('.tc-member img')].every(img=>img.complete&&img.naturalWidth>0));
 await screenshot(page,'team-desktop.png');
 await page.keyboard.press('Escape');await teamDialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.activeElement?.classList.contains('tc-team-trigger'));
 await teamButton.click();await teamDialog.getByRole('button',{name:'Close Team Cupcake'}).click();await teamDialog.waitFor({state:'hidden'});
 console.log('PASS team footer, three licensed images, Escape, close and restored focus');
 await goto('/','home-after');
 await page.getByRole('button',{name:'Ask NOVA for context-specific help'}).click();
 await page.getByRole('dialog',{name:'Nova guide'}).waitFor();
 await page.getByRole('heading',{name:'Start with a question',exact:true}).waitFor();
 assert.equal(await page.locator('.nv-media video').count(),0);
 assert.equal(await page.getByRole('button',{name:'Nova topics'}).count(),0);
 await screenshot(page,'nova-idle.png');
 await page.getByRole('button',{name:'Voice input guide'}).click();
 await page.getByRole('heading',{name:'Voice input',exact:true}).waitFor();let video=page.locator('.nv-media video');
 const mediaResponse = await page.request.get(origin + '/nova/nova-listening-13.mp4'); assert.equal(mediaResponse.status(),200); assert.match(mediaResponse.headers()['content-type'],/video/);
 let ready=false;
 try { await video.waitFor({timeout:5000}); await page.waitForFunction(()=>document.querySelector('.nv-media video')?.readyState>=2,null,{timeout:8000}); ready=true; } catch {}
 if (ready) {
   console.log('PASS actual repository NOVA video loaded',await video.evaluate(el=>({duration:el.duration,readyState:el.readyState})));
   await page.getByRole('button',{name:'Replay Nova clip'}).click();
   await page.waitForFunction(()=>document.querySelector('.nv-media video')?.readyState>=2);
   await page.waitForFunction(()=>document.querySelector('.nv-media video') && !document.querySelector('.nv-media video').paused);
   await page.getByRole('button',{name:'Pause Nova'}).click();
   await page.locator('.nv-seek').evaluate(el=>{el.value='1';el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));});
   await page.getByRole('slider',{name:'Nova playback position'}).focus();
   await page.keyboard.press('Home');
   for(let i=0;i<12;i++) await page.keyboard.press('ArrowRight');
   assert(await page.locator('.nv-media video').evaluate(el=>el.currentTime>0 && el.paused));
   await screenshot(page,'nova-video.png');console.log('PASS NOVA replay, pause and seek');
 } else { console.log('NOVA MP4 decoding unavailable in this browser; media response checked and video fallback will be exercised'); }
 await page.getByRole('button',{name:'Mute Nova'}).click();await page.getByRole('button',{name:'Unmute Nova'}).waitFor();
 await page.getByRole('button',{name:'Unmute Nova'}).click();
 await page.getByRole('link',{name:'Web search',exact:true}).first().click();
 await page.getByRole('dialog',{name:'Nova guide'}).waitFor({state:'hidden'});
 assert.equal(await page.locator('.nv-media video').count(),0);
 console.log('PASS NOVA context-only launcher, mute and route cancellation');
 await goto('/research','slow-research');
 longResearch=true;
 await page.locator('#research-question').fill('How do vector databases work?');
 await page.getByRole('button',{name:'Ask Proofline'}).click();
 await page.getByRole('heading',{name:'Research is still in progress'}).waitFor({timeout:9000});
 assert.equal(await page.locator('.nv-media video').count(),0);
 await screenshot(page,'nova-wait.png');
 await page.getByRole('heading',{name:'Your evidence is ready'}).waitFor();
 assert.equal(await page.getByRole('heading',{name:'Research is still in progress'}).count(),0);
 longResearch=false;
 await page.getByRole('button',{name:'Dismiss NOVA hint'}).click();
 await page.getByRole('button',{name:'Ask NOVA for context-specific help'}).click();
 await page.getByRole('checkbox',{name:/Play explanations automatically/}).check();
 await page.getByRole('button',{name:'Close Nova'}).click();
 let errorClip=false;
 await page.route('**/nova/nova-error-12.mp4',route=>{errorClip=true;return route.abort()});
 failResearch=true;
 await page.locator('#research-question').fill('Explain vector indexing');
 await page.getByRole('button',{name:'Ask Proofline'}).click();
 await page.getByRole('dialog',{name:'Nova guide'}).getByRole('heading',{name:'Research could not finish'}).waitFor();
 await page.getByRole('button',{name:'Retry video'}).waitFor();
 assert(errorClip,'opt-in automatic explanation selects the error-specific video');
 await page.getByRole('checkbox',{name:/Play explanations automatically/}).uncheck();
 await screenshot(page,'nova-error.png');
 await page.getByRole('button',{name:'Close Nova'}).click();
 failResearch=false;
 console.log('PASS delay threshold, obsolete hint dismissal and explicit automatic explanation opt-in');
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(origin+'/research',{waitUntil:'domcontentloaded'});await page.evaluate(()=>document.fonts.ready);await screenshot(page,'mobile.png',true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);console.log('PASS mobile layout, reduced motion');
 await page.getByRole('button',{name:'Ask NOVA for context-specific help'}).click();await page.getByRole('dialog',{name:'Nova guide'}).waitFor();await screenshot(page,'mobile-nova.png');await page.getByRole('button',{name:'Close Nova'}).click();
 await page.getByRole('button',{name:/Made by Team Cupcake/}).click();
 await teamDialog.waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.tc-member img').length===3&&[...document.querySelectorAll('.tc-member img')].every(img=>img.complete&&img.naturalWidth>0));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
 assert.equal(await page.locator('.tc-member img').first().evaluate(el=>getComputedStyle(el).animationName),'none');
 await screenshot(page,'team-mobile.png');await teamDialog.getByRole('button',{name:'Close Team Cupcake'}).click();await teamDialog.waitFor({state:'hidden'});
 console.log('PASS mobile team popup, no overflow and reduced motion');
 failResearch=true;await page.locator('#research-question').fill('Can you explain vectors?');await page.getByRole('button',{name:'Ask Proofline'}).click();
 await page.locator('.pl-quack-loader').waitFor();assert.equal(await page.locator('.pl-quack-art .pl-quack-hop').evaluate(el=>getComputedStyle(el).animationName),'none');await page.getByText('Backend is temporarily unavailable.').waitFor();assert.equal(await page.locator('.pl-quack-loader').count(),0);await page.getByRole('heading',{name:'Research could not finish',exact:true}).waitFor();assert.equal(await page.locator('.nv-media video').count(),0);await screenshot(page,'mobile-nova-hint.png');console.log('PASS research error state and contextual mobile hint');
 // A mock deliberately delays camera permission: cancelling before it resolves must release
 // the late stream and must not reactivate the camera or change the ready guest status.
 await page.addInitScript(()=>{
   const state={requested:0,stopped:0,resolve:null,reject:null};
   window.__guestScan=state;
   window.Hands=class {setOptions(){} onResults(){} send(){return Promise.resolve();} close(){}};
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,
     value:()=>new Promise((resolve,reject)=>{state.requested++;state.resolve=resolve;state.reject=reject;})});
 });
 await goto('/research','guest-scan');
 await page.getByText('Guest session ready — scan your palm',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Scan palm to unlock'}).click();
 await page.waitForFunction(()=>window.__guestScan.requested===1);
 await page.getByRole('button',{name:'Cancel scan'}).click();
 await page.evaluate(()=>window.__guestScan.resolve({getTracks:()=>[{stop:()=>window.__guestScan.stopped++}]}));
 await page.waitForFunction(()=>window.__guestScan.stopped===1);
 await page.getByText('Guest session ready — scan your palm',{exact:true}).waitFor({timeout:3000});
 assert.equal(await page.getByRole('dialog',{name:'Palm gesture verification'}).count(),0);
 // A second scan can be attempted, and rejecting permission does not block research.
 await page.getByRole('button',{name:'Scan palm to unlock'}).click();
 await page.waitForFunction(()=>window.__guestScan.requested===2);
 await page.evaluate(()=>window.__guestScan.reject(new DOMException('Camera permission denied','NotAllowedError')));
 await page.getByRole('alert').getByText('Camera permission denied',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Scan palm to unlock'}).waitFor();
 await page.locator('#research-question').fill('Explain vectors');
 assert(await page.getByRole('button',{name:'Ask Proofline'}).isEnabled());
 console.log('PASS cancelled delayed camera stream is stopped, scanner can retry, denied permission leaves research available');
 console.log('JS errors:',errors,'HTTP errors (expected simulated 503s):',failed.filter(x=>!x.startsWith('503:')));
 assert.equal(errors.length,0);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server?.kill();});
