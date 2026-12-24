const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s))
const paths={
 plane:'M21 16v-2L14 9V4a2 2 0 0 0-4 0v5l-7 5v2l7-2v5l-2 2v1l4-1 4 1v-1l-2-2v-5z',
 scan:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M3 12h18',
 research:'M9 3h6m-5 0v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3M8 15h8',
 log:'M4 5v5h5M4 10a8.5 8.5 0 1 1 0 5M12 7v6l3 2',
 arrow:'M4 12h16m-7-7 7 7-7 7',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
 layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
 gear:'M9 3l-.6 2.2-2 .9-2-.5-2 3.6L4 11v2l-1.6 1.8 2 3.6 2-.5 2 .9.6 2.2h6l.6-2.2 2-.9 2 .5 2-3.6L20 13v-2l1.6-1.8-2-3.6-2 .5-2-.9L15 3zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0',
 grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 rotate:'M20 9C15 4 3 7 3 12s13 7 17 2m0-9v5h-5',
 reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',x:'M5 5l14 14M5 19 19 5',
 cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 download:'M12 3v12m-6-6 6 6 6-6M4 16v5h16v-5',
 play:'M7 4v16l13-8z',pause:'M8 5v14m8-14v14',
 expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',check:'M4 12l5 5L20 6',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 nodes:'M7 6h10M5 8v8M19 8v8M7 18h10M3 4h4v4H3zM17 4h4v4h-4zM3 16h4v4H3zM17 16h4v4h-4z'}
const I=k=>'<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pad=n=>String(n).padStart(2,'0')
const B=(cmd,icon,label,cls='square')=>'<button data-act="'+cmd+'" title="'+label+'" aria-label="'+label+'" class="'+cls+'">'+I(icon)+'</button>'
const txt=(cmd,t,cls='border')=>'<button data-act="'+cmd+'" class="'+cls+'">'+t+'</button>'
const tag=s=>'<span class="tag '+({Scanning:'blue','Signal found':'amber',Unresolved:'amber',Reviewed:'teal',Ready:'teal'}[s]||'')+'">'+s+'</span>'
const root=$('#root'),sheet=$('#sheet')
let data,tab='fleet',idx=0,page=0,bay=0,info=null,currentView=null,vis=null,token=0,busy=false,timer,inspectMode='coverage',filter='',base='',sel=new Set(),endAnim
const ac=()=>data.fleet[idx]
const stationName=()=>ac().station+' · '+ac().hangar
function toast(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').className='show';timer=setTimeout(()=>$('#toast').className='',3900)}
async function api(path,d){
 const resp=await fetch('/api/'+path,{cache:'no-store',signal:AbortSignal.timeout(115000),...(d?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}:{})})
 const v=await resp.json();if(!resp.ok)throw Error(v.error);return v
}
async function refresh(){
 data=await api('fleet')
 $('#system').innerHTML='<button class="status" data-act="settings"><span><i class="led"></i>'+(data.hosted?'Demo session':'Local server')+'</span></button>'+B('settings','gear','System details','round')
}
function nav(){
 $('#nav').innerHTML=[['fleet','plane','Fleet'],['agents','nodes','Agents'],['engine','cube','Engine lab'],['ops','grid','Operations'],['lab','scan','Inspection lab'],['signals','layers','Findings'],['research','research','Research'],['history','log','Activity']].map(([k,i,t])=>'<button class="'+(k===(tab==='study'?'research':(tab==='schedule'||tab==='hangar')?'ops':tab)?'on':'')+'" data-tab="'+k+'">'+I(i)+t+'</button>').join('')
}
const cards=()=>data.fleet.slice(page,page+4).map((a,j)=>'<button class="card '+(idx===page+j?'on':'')+'" data-act="pick:'+ (page+j)+'"><div class="spread"><span class="mono">'+a.id+'</span>'+tag(a.status)+'</div><img src="thumb'+a.kind+'.png" alt=""><div class="spread"><strong>'+a.model+'</strong><span class="muted">'+a.station+'</span></div></button>').join('')
function home(t){
 const a=ac(),type=data.types[a.kind]
 root.innerHTML='<div class="home"><section class="hero"><div class="hero-copy enter '+(a.kind===3?'long':'')+'"><span class="eyebrow">'+type.brand+' · Fleet overview</span><h1>'+a.model+'</h1><div class="meta"><span class="mono">'+a.id+'</span><i class="divider"></i>'+a.category+'<i class="divider"></i>'+a.station+'</div><div class="stats"><div><span class="caps">Wingspan</span><strong>'+type.span.toFixed(2)+' m</strong></div><div><span class="caps">Length</span><strong>'+type.length.toFixed(2)+' m</strong></div></div><div class="actions">'+txt('inspect',(a.rev?'Resume':'Start')+' inspection '+I('arrow'),'primary')+B('details','layers','Airframe details')+'</div><button class="missionLink" aria-label="Launch agent mission" data-tab="agents">'+I('nodes')+'Launch agent mission</button></div><div class="scene" role="region" aria-label="Interactive aircraft"><div class="orbit"></div><div class="shadow"></div><img class="enter" alt="'+a.model+'" src="hero'+a.kind+'.png"><canvas></canvas>'+data.zones.map((z,i)=>'<button class="pin '+(i===0?'focus':'')+'" aria-label="Inspect '+z+'" data-act="zone:'+i+'" style="left:'+ [41,61,79][i]+'%;top:'+[68,52,26][i]+'%"><span>'+z+I('right')+'</span></button>').join('')+'</div><div class="viewtag mono">'+I('cube')+' 3D SIMULATION</div><div class="stageBar"><div class="line">'+I('rotate')+'Drag to orbit <i class="divider"></i> Scroll to zoom</div><div class="toolset">'+B('spin','rotate','Auto orbit','')+B('less','minus','Zoom out','')+B('more','plus','Zoom in','')+'<i class="divider"></i>'+B('reset','reset','Reset camera','')+B('full','expand','Expand 3D view','')+'</div></div></section><section class="rail"><div class="spread"><div class="line"><h2>Aircraft fleet</h2><span class="chip mono">'+data.fleet.length+'</span></div><div class="line">'+txt('compare','Compare types','link compareLink')+'<i class="divider compareLink"></i>'+txt('registry',I('grid')+'View all','link')+'<i class="divider"></i>'+B('prev','left','Previous group','round')+B('next','right','Next group','round')+'</div></div><div class="cards">'+cards()+'</div></section></div>'
 show3d(t,'plane')
}
async function show3d(t,mode){
 try{
 const m=await import('./viewer.js')
 if(t!==token)return
 vis=m.mount(mode,ac(),info,currentView,inspectMode)
 }catch(e){console.warn(e);if(t!==token)return
 if(mode==='plane'){$('.viewtag').textContent='STILL VIEW';$('.stageBar').hidden=true;all('.pin').forEach(b=>b.style.display='none')}
 else flatBay()
 }
}
function openSheet(title,html,wide=false){
 sheet.className=wide?'wide':''
 sheet.innerHTML='<div class="spread modalTop"><h2>'+title+'</h2>'+B('close','x','Close')+'</div><div class="modalBody">'+html+'</div>'
 if(!sheet.open)sheet.showModal()
}
const typeLink=t=>'<a href="'+t.url+'" target="_blank" rel="noopener noreferrer">'+t.source+'</a>'+(t.dimensions?' · <a href="'+t.dimensions+'" target="_blank" rel="noopener noreferrer">Dimensions</a>':'')
function details(){
 const a=ac(),t=data.types[a.kind]
 openSheet((a.kind===3?'':t.brand+' ')+t.model,'<div class="spread"><span class="mono">'+a.id+' · '+stationName()+'</span>'+tag(a.status)+'</div><img class="side" alt="" src="hero'+a.kind+'.png">'+
 [['Length',t.length+' m'],['Wingspan',t.span.toFixed(2)+' m'],['Height',t.height.toFixed(2)+' m'],['Maximum takeoff mass',t.mtow.toLocaleString('en-IN')+' kg'],['Published range',t.range.toLocaleString('en-IN')+' NM'],['Seating',t.seats],['Engine options',t.engines]].map(([k,v])=>'<div class="spread row typeRow"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+
 '<p>'+t.basis+' · '+typeLink(t)+'</p><p>Manufacturer specifications apply to the aircraft type. The tail ID, livery, 3D reconstruction, bays and inspection records are illustrative.</p>'+txt('compare','Compare all four types','border')+a.bays.map((b,i)=>txt('zone:'+i,'<strong>'+data.zones[i]+'</strong>'+tag(b.status)+'<span>'+b.shots+' views</span>'+I('right'),'listRow')).join(''))
}
function compareTypes(){
 openSheet('Aircraft reference','<p>Compare the published dimensions and weights. The span bars share a common scale. Range varies with payload, reserves and aircraft configuration.</p><div class="typeCompare">'+data.types.map((t,i)=>'<article><span class="caps">'+t.brand+'</span><h2>'+t.model+'</h2><img src="thumb'+i+'.png" alt=""><strong>'+t.span.toFixed(2)+' m span</strong><div class="track"><i style="width:'+t.span/64.75*100+'%"></i></div><p>'+t.length+' m long · '+t.height+' m high<br>'+t.mtow.toLocaleString('en-IN')+' kg MTOW<br>'+t.range.toLocaleString('en-IN')+' NM · '+t.basis+'<br>'+t.engines+'</p>'+typeLink(t)+txt('pick:'+i,'Open '+t.model,'border')+'</article>').join('')+'</div>',true)
}
function settings(){
 openSheet('System details','<p>VYRA / Fleet inspection simulator</p>'+[['Backend',data.hosted?'Render · Python':'Local Python'],['Storage',data.storage],['Agent team','6 inspection + 3 fleet roles'],['Local model',data.model?'Configured':'Planner only'],['n8n webhook',data.automation?'Configured':'Off'],['Aircraft',data.fleet.length+' synthetic twins']].map(([k,v])=>'<div class="spread row"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'<p>'+(data.storage!=='Supabase'?data.hosted?'Your demo is isolated. It resets after an hour of inactivity, server restart or capacity eviction. Export your activity to keep a copy.':'Cases stay in memory until server shutdown. Export a record from Activity to keep a copy.':'Changes persist to the configured Supabase project.')+'</p><p>Training only. The simulated camera, models and results cannot establish airworthiness or replace maintenance procedures.</p>'+txt('export',I('download')+'Export activity'))
}
async function pageTo(k){
 if(busy)return
 sheet.close();vis?.destroy();vis=null
 tab=k;const t=++token;nav();$('#nav .on')?.scrollIntoView({block:'nearest',inline:'nearest'});window.scrollTo(0,0)
 if(k==='fleet')return home(t)
 if(k==='agents'||k==='hangar'){
   root.innerHTML='<div class="loading">Opening workspace…</div>'
   const {missions,hangar}=await import('./missions.js')
   if(t!==token)return
   const open=k==='agents'?missions:hangar
   await open({root,data,a:ac(),selector:chooser(),zone:bay,api,download,toast,active:()=>token===t,refresh,station:locationFilter||ac().station})
   return
 }
 if(k==='engine'){
   const {power}=await import('./power.js')
   if(t!==token)return
   const engine=await power({root,a:ac(),selector:chooser(),api,download,toast,active:()=>token===t})
   if(token===t)vis=engine
   else engine?.destroy()
   return
 }
 if(k==='lab')return lab(t)
 if(k==='history')return historyPage()
 if(k==='ops')return operations()
 if(k==='signals')return findings()
 if(k==='schedule')return timetable()
 if(k==='research')return research(t)
 if(k==='study')return study(t)
}
function move(i){idx=i;page=4*Math.floor(i/4);bay=0;info=null;return pageTo('fleet')}
async function act(cmd,v,e){
 if(busy)return
 if(cmd==='close')return sheet.close()
 if(cmd==='pick')return move(+v)
 if(cmd==='settings')return settings()
 if(cmd==='details')return details()
 if(cmd==='compare')return compareTypes()
 if(cmd==='hangar')return pageTo('hangar')
 if(cmd==='prev'||cmd==='next'){page=(page+(cmd==='next'?4:-4)+data.fleet.length)%data.fleet.length;$('.cards').innerHTML=cards();return}
 if(cmd==='inspect'||cmd==='zone'){if(cmd==='zone')bay=+v;return pageTo(cmd==='zone'&&tab==='research'?'research':'lab')}
 if(cmd==='full'){$('.home').classList.toggle('expanded');return}
 if(['spin','less','more','reset'].includes(cmd)){vis?.command(cmd);return}
 return command(cmd,v,e)
}
function fail(e){console.error(e);toast(e.message);if(!data||root.querySelector('.loading'))root.innerHTML='<div class="blank">Unable to reach the backend.'+txt('retry','Retry')+'</div>'}
async function init(){await refresh();await pageTo('fleet')}
setInterval(async()=>{
 if(document.hidden||busy||!data||sheet.open)return
 try{
 const next=await api('fleet')
 if(busy||sheet.open)return
 const changed=next.fleet.some((a,i)=>a.rev!==data.fleet[i].rev)
 if(changed){
 data=next
 if(tab==='fleet')$('.cards').innerHTML=cards()
 if(tab==='history')historyPage()
 if(tab==='ops'||tab==='schedule')updateQueue()
 if(tab==='signals')findings()
 if(tab==='lab'&&info&&ac().rev!==info.rev){toast('Aircraft updated. Reloading its evidence.');await pageTo('lab')}
 }
 if(!$('.led'))await refresh()
 }catch{$('#system').innerHTML=txt('retry','Reconnect','border')}
},15000)
document.addEventListener('click',e=>{
 let a=e.target.closest('[data-tab],[data-act]');if(!a||busy)return
 const [cmd,v]=(a.dataset.act||'').split(':')
 const r=a.dataset.tab?pageTo(a.dataset.tab):cmd==='retry'?init():act(cmd,v,a)
 Promise.resolve(r).catch(fail)
})
sheet.addEventListener('click',e=>{if(!busy&&e.target===sheet)sheet.close()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.open)$('.home')?.classList.remove('expanded')})
init().catch(fail)

const opts=(arr,val)=>arr.map((s,i)=>'<option value="'+i+'" '+(+val===i?'selected':'')+'>'+esc(s)+'</option>').join('')
const chooser=()=>'<select id="planeChooser" aria-label="Select aircraft">'+opts(data.fleet.map(a=>a.id+' / '+a.model+' · '+a.station),idx)+'</select>'
const bays=()=>'<div class="baynav">'+data.zones.map((s,i)=>txt('zone:'+i,s,i===bay?'on':'')).join('')+'</div>'
const loc=n=>n===null?'—':String.fromCharCode(65+Math.floor(n/8))+(n%8+1)
const metric=(v,t)=>'<div><b>'+v+'</b><span class="caps">'+t+'</span></div>'
const textIntro=(k,h,p)=>'<div class="eyebrow">'+k+'</div><h1>'+h+'</h1><p>'+p+'</p>'
function labTools(){
 return '<div class="toolset modes">'+['coverage','beam','xray'].map((v,i)=>txt('mode:'+v,['Coverage','Light rays','X-ray'][i],inspectMode===v?'on':'')).join('')+'</div>'
}
function flatBay(){
 const d=info
 $('.labStage').innerHTML='<div class="flat">'+d.cover.map((c,i)=>'<span style="background:rgba(45,199,180,'+(.1+.75*(inspectMode==='beam'?d.optics[currentView][i][0]:c))+')">'+(d.found===i||inspectMode==='xray'&&d.suspect===i?'◆':loc(i))+'</span>').join('')+'</div><small>2D fallback · WebGL unavailable</small>'
}
async function lab(t){
 root.innerHTML='<div class="loading">Mapping the assembly…</div>'
 let d=await api('case?tail='+ac().id+'&bay='+bay);if(t!==token)return
 info=d;currentView=d.preview;inspectMode=d.found!==null?'xray':'coverage'
 root.innerHTML='<section class="page lab enter"><div class="spread wrap"><div><span class="eyebrow">Inspection lab / Simulation</span><h1>'+data.zones[bay]+'</h1></div><div class="actions">'+chooser()+txt('new',I('plus')+'New challenge')+'</div></div>'+bays()+'<div class="labgrid"><div class="instrument"><div id="modeButtons">'+labTools()+'</div><div class="labStage"><canvas></canvas></div><div class="hud"><span id="hudText" class="mono"></span><div class="toolset">'+B('less','minus','Zoom out','')+B('more','plus','Zoom in','')+B('reset','reset','Reset camera','')+'</div></div><div class="angles" id="angles"></div></div><aside id="results"></aside></div><div id="trace"></div></section>'
 showResult();show3d(t,'lab')
}
function refreshMode(){
 $('#modeButtons').innerHTML=labTools()
 const d=info,marker=d.found??d.suspect,v=currentView
 const message=d.found!==null?'Signal · '+loc(d.found):inspectMode==='xray'&&marker!=null?'Hypothesis · '+loc(marker):inspectMode==='beam'?'View '+pad(v+1)+' · centre rays':'Teal · higher sensitivity'
 $('#hudText').textContent=message
 let old=d.history.map(s=>s.view)
 $('#angles').innerHTML='<div class="spread"><span class="caps">Camera positions</span><span class="small">'+old.length+' / 20 used</span></div><div class="angleList">'+d.optics.map((o,i)=>'<button data-act="view:'+i+'" class="'+(v===i?'chosen ':'')+(old.includes(i)?'used ':'')+(i===d.ranked[0]?.view?'best':'')+'" title="View '+(i+1)+' · '+o.filter(x=>x[0]>0).length+' visible sites">'+pad(i+1)+'</button>').join('')+'</div>'
 vis?.update(d,v,inspectMode);if($('.flat'))flatBay()
}
function showResult(){
 refreshMode()
 const d=info,top=d.ranked[0],v=currentView,option=d.ranked.find(o=>o.view===v),found=d.found!==null
 let title=found?'Signal at '+loc(d.found):!top?'No signal found':top.view===v?'Suggested view '+pad(v+1):'Camera '+pad(v+1)
 let desc=d.review?'This simulated return was reviewed. Replay the captured views or open a new challenge.':found?'A synthetic target returned a signal. Inspect the highlighted site before recording a review.':!top?'The 20 simulated angles are exhausted. Absence of a signal does not establish an empty bay.':!option?'This view has already been captured. Select an unused camera to continue.':'Expected gain of '+option.gain.toFixed(2)+' bits. '+d.optics[v].filter(s=>s[0]>0).length+' sites have at least partial visibility from this position.'
 $('#results').innerHTML='<div class="spread">'+tag(d.status)+'<span class="small">'+d.power+'% lamp power</span></div><div class="metric">'+metric(d.coverage+'%','Sensitivity')+metric(d.weak,'Weak sites')+metric(d.entropy.toFixed(2),'Bits left')+'</div><div class="call"><span class="caps">'+(found?'Vision / localisation':'Orbit / search planner')+'</span><h2>'+title+'</h2><p>'+desc+'</p></div><div class="vertical">'+(top?txt('scan',I('scan')+'Capture view '+pad(v+1),'primary')+txt('run',I('play')+'Run agents · up to 6 views'):found&&!d.review?txt('review',I('check')+'Record training review','primary'):txt('new','New challenge','primary'))+txt('evidence',I('layers')+'Evidence & optics '+I('arrow'),'link')+(d.history.length?txt('replay',I('log')+'Replay captures','link'):'')+'</div>'
 if(top)$('[data-act=scan]').disabled=!option
 $('#trace').innerHTML='<div class="spread wrap"><h2>Agent trace</h2><span class="small">6 roles / '+(data.model?'Model assisted':'Local planning')+'</span></div><div class="agents">'+d.trace.map((s,i)=>'<article style="animation-delay:'+i*.055+'s"><div class="line"><span class="node">'+I(['cube','scan','log','layers','rotate','check'][i])+'</span><div><strong>'+s.name+'</strong><small>'+s.role+'</small></div></div><p>'+s.text+'</p></article>').join('')+'</div><p class="foot">Abstract training geometry. Sensitivity describes modelled detection under the sampled views. No airworthiness decisions.</p>'
}
function challenge(){
 openSheet('Set a challenge','<p>Place one simulated tool on the backplate. Only the sensor simulator receives its position. The six agents get observations and geometry.</p><div class="spread row"><span>Light output</span><select id="power" aria-label="Light power">'+[40,65,85,100].map(n=>'<option '+(n===85?'selected':'')+' value="'+n+'">'+n+'%</option>').join('')+'</select></div><div class="sitegrid">'+info.sites.map((_,i)=>txt('site:'+i,loc(i),'')).join('')+'</div><div class="actions">'+txt('site:-2','Random site','on')+txt('site:-1','Empty bay','')+'</div><p>'+(info.started?'This replaces the current search in this bay. Activity stays in the log.':'Select a site above or let the simulator choose.')+'</p>'+txt('start','Hide selection & start '+I('arrow'),'primary'))
}
function evidence(){
 const d=info,v=currentView,i=d.found??d.suspect??0,o=d.optics[v][i]
 openSheet('Evidence & optics','<div class="spread"><span class="mono">'+d.tail+' / '+data.zones[bay]+'</span>'+tag(d.status)+'</div><p>Selected view '+pad(v+1)+' → '+loc(i)+' · '+(d.found!==null?'detected site':d.suspect!=null?'candidate only':'reference site')+'</p>'+[['Unblocked sample rays',o[1]+' of 5'],['Relative irradiance',o[2]],['Projected width',o[3]+' px'],['Single-view sensitivity',(100*o[0]).toFixed(1)+'%'],['Posterior at '+loc(i),(100*d.p[i]).toFixed(2)+'%'],['Empty-bay posterior',(100*d.p[48]).toFixed(2)+'%']].map(([k,v])=>'<div class="spread row"><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'<h3>Captures</h3>'+(d.history.map(s=>'<div class="spread row"><span>View '+pad(s.view+1)+'</span><span>'+(s.hit===null?'No return':'Signal · '+loc(s.hit))+'</span><span>'+s.bits+' bits left</span></div>').join('')||'<p>No photographs simulated yet.</p>')+txt('caseExport',I('download')+'Export case JSON'))
}
function download(name,obj){
 const el=document.createElement('a');el.download='VYRA-'+name+'.json'
 el.href=URL.createObjectURL(new Blob([JSON.stringify({simulation:true,created:new Date().toISOString(),...obj},null,2)],{type:'application/json'}))
 el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1500)
}
const delay=t=>new Promise(r=>setTimeout(r,t))
async function mutate(op,attrs){
 const previous=info
 busy=true;root.classList.add('pending');sheet.close()
 try{
 const next=await api('change',{op,tail:ac().id,bay,rev:previous.rev,...attrs})
 if(op==='run'||op==='scan'){
   for(let s of next.history.slice(previous.history.length)){
    currentView=s.view;inspectMode='beam';refreshMode()
    $('#hudText').textContent='Sampling view '+pad(s.view+1)+' …'
    await delay(matchMedia('(prefers-reduced-motion:reduce)').matches?15:740)
   }
 }
 info=next;currentView=info.preview;inspectMode=info.found!==null?'xray':'coverage'
 showResult();await refresh()
 toast(info.webhook||({review:'Training review recorded',start:'Challenge ready · placement hidden',run:'Agent search complete',scan:'View captured'}[op]))
 }catch(err){
 busy=false;await refresh();await pageTo('lab');throw err
 }finally{busy=false;root.classList.remove('pending')}
}
function visibleFleet(){return data.fleet.filter(a=>(!base||a.station===base)&&[a.id,a.model,a.station,a.category,a.status].join(' ').toLowerCase().includes(filter.toLowerCase()))}
function fleetRows(){
 $('#registryRows').innerHTML=visibleFleet().map(a=>'<div class="regRow"><input type="checkbox" aria-label="Select '+a.id+'" value="'+a.id+'" '+(sel.has(a.id)?'checked':'')+'><button class="listRow" data-act="pick:'+data.fleet.indexOf(a)+'"><img alt="" src="thumb'+a.kind+'.png"><b>'+a.model+'</b><span class="mono">'+a.id+'</span><span class="muted">'+a.station+'</span>'+tag(a.status)+I('right')+'</button></div>').join('')||'<p>No aircraft match.</p>'
 $('#bulk').textContent='Scan selected ('+sel.size+')';$('#bulk').disabled=!sel.size
}
function registry(){
 sel.clear();base='';filter=''
 openSheet('Fleet registry','<div class="actions filter"><input id="filter" placeholder="Search ID, model or status" aria-label="Search aircraft"><select id="station" aria-label="Station"><option value="">All stations</option>'+[...new Set(data.fleet.map(a=>a.station))].map(a=>'<option>'+a+'</option>').join('')+'</select>'+txt('all','Select visible','link')+'</div><div id="registryRows"></div><div class="spread batch"><select id="bulkBay" aria-label="Bay for fleet scan">'+opts(data.zones,bay)+'</select><button id="bulk" class="primary" data-act="batch"></button></div><small>One adaptive capture per selected aircraft. Finished searches are skipped. New cases use a random site.</small>',true)
 fleetRows()
}
function historyPage(){
 root.innerHTML='<section class="page enter"><div class="spread wrap"><div>'+textIntro('Inspection history','Activity','Latest 300 events across the fleet · '+data.storage)+'</div><div class="actions">'+B('reload','reset','Refresh')+txt('export',I('download')+'Export JSON')+'</div></div><div class="timeline">'+(data.log.map(e=>'<button data-act="revisit:'+e.id+'" class="listRow"><span class="small">'+e.stamp.replace('T',' ').replace('Z',' UTC')+'</span><span class="mono">'+e.tail+'</span><b>'+data.zones[e.bay]+'</b><span>'+esc(e.label)+'</span>'+tag(e.status)+I('right')+'</button>').join('')||'<div class="blank">'+I('log')+'No inspections recorded yet.'+txt('inspect','Start inspection','primary')+'</div>')+'</div></section>'
}
async function research(t){
 root.innerHTML='<section class="page research enter"><div class="spread wrap"><div>'+textIntro('Research / Simulation','View planning','Compare an adaptive search with a fixed camera sweep.')+'</div>'+chooser()+'</div>'+bays()+'<div class="bench"><div id="bars">Computing trials…</div><div class="controls"><span class="caps">Matched experiment</span><h2>384 placements</h2><p>48 occupied sites × 8 random draws. Six captures maximum. Both policies get identical sensor noise for each site and angle. Empty bays are excluded.</p><div class="actions"><select id="testPower" aria-label="Lamp power">'+[40,65,85,100].map(n=>'<option '+(n===85?'selected':'')+' value="'+n+'">'+n+'% lamp</option>').join('')+'</select>'+txt('benchmark',I('play')+'Run again','primary')+'</div></div></div><div class="spread wrap"><h2>Inside the simulator</h2>'+txt('study','All 48 experiments '+I('arrow'))+'</div><div class="papers"><article><span class="caps">01 / Visibility</span><h3>Segment–box intersection</h3><p>Five rays per site test the viewing cone and modelled box occluders. Mesh decorations are excluded from the solver.</p><a target="_blank" rel="noopener" href="https://perso.univ-lyon1.fr/jean-claude.iehl/Public/educ/M1IMAGE/williams_box.pdf">Williams et al. ↗</a></article><article><span class="caps">02 / Optics</span><h3>Light & resolution</h3><p>Relative irradiance scales with lamp power × cos θ / r². A 42 mm target proxy and an assumed focal length of 690 pixels set the resolution factor.</p><a href="https://cvg.vision.in.tum.de/_media/spezial/bib/ssvm_ps.pdf" target="_blank" rel="noopener">Near-light photometry ↗</a></article><article><span class="caps">03 / Inference</span><h3>Information gain</h3><p>Negative returns reweight a 49-state posterior. The planner maximises expected entropy reduction plus a bonus for testing a weak site.</p><a target="_blank" rel="noopener" href="https://doi.org/10.1109/ICRA.2016.7487527">View selection research ↗</a></article></div><p class="foot">Synthetic measurements only. Constants are illustrative and uncalibrated. Independent noise, no false positives, no multiple targets and no real aircraft validation.</p></section>'
 await benchRun(t)
}
async function benchRun(t){
 const power=$('#testPower').value
 $('#bars').textContent='Computing trials…'
 const d=await api('benchmark?kind='+ac().kind+'&bay='+bay+'&power='+power)
 if(t!==token||$('#testPower').value!==power)return
 $('#bars').innerHTML='<span class="eyebrow">Detection within 6 views · '+power+'% power</span>'+['active','sweep'].map(k=>{
 let r=d[k],pct=(100*r.hits/r.runs).toFixed(1)
 return '<div class="barRow"><div class="spread"><strong>'+(k==='active'?'Adaptive agents':'Fixed sweep')+'</strong><b>'+pct+'%</b></div><div class="track"><i style="width:'+pct+'%"></i></div><span class="small">'+r.hits+' / '+r.runs+' found · '+r.mean+' mean views used</span><small>Order if no return · '+r.plan.map(v=>pad(v+1)).join(' → ')+'</small></div>'}).join('')
}
async function command(cmd,v,e){
 if(cmd==='openJob'){
 let [tail,z]=v.split('/');idx=data.fleet.findIndex(a=>a.id===tail)
 page=idx-idx%4;bay=+z;return pageTo('lab')
 }
 if(cmd==='scheduleExport')return download('schedule',data.ops)
 if(cmd==='schedule')return pageTo('schedule')
 if(cmd==='station'){
 locationFilter=data.ops.stations[+v].name;$('#place').value=locationFilter;updateQueue();return
 }
 if(cmd==='peer'){
 let f=data.ops.findings[+v];registry()
 sel=new Set(f.candidates);filter=f.model;$('#filter').value=filter;$('#bulkBay').value=f.bay;fleetRows();return
 }
 if(cmd==='registry')return registry()
 if(cmd==='reload'){await refresh();return pageTo(tab)}
 if(cmd==='all'){
 let list=visibleFleet(),remove=list.every(a=>sel.has(a.id))
 list.forEach(a=>remove?sel.delete(a.id):sel.add(a.id));return fleetRows()
 }
 if(cmd==='batch'){
 const items=data.fleet.filter(a=>sel.has(a.id)).map(({id,rev})=>({tail:id,rev}))
 busy=true;e.disabled=true;e.textContent='Scanning…'
 try{
 let res=[],zone=+$('#bulkBay').value
 for(let j=0;j<items.length;j+=12){
 e.textContent=(j+1)+' – '+Math.min(j+12,items.length)+' / '+items.length
 res.push(...await api('batch',{items:items.slice(j,j+12),bay:zone}))
 }
 await refresh();busy=false;await pageTo('history')
 let done=res.filter(r=>['Scanning','Unresolved','Signal found'].includes(r.status)).length
 toast(done+' captured · '+(res.length-done)+' skipped or unavailable'+(res.some(r=>r.webhook?.includes('failed'))?' · Webhook failed':''))
 }catch(error){sheet.close();await refresh().catch(()=>{});throw error}finally{busy=false;e.disabled=false;e.textContent='Scan selected'}
 return
 }
 if(cmd==='replay'){
 const saved=currentView,oldMode=inspectMode
 busy=true;root.classList.add('pending')
 try{
 for(let j=0;j<info.history.length;j++){
 const s=info.history[j]
 currentView=s.view;inspectMode='beam';refreshMode()
 $('#hudText').textContent='Replay '+(j+1)+' / '+info.history.length+' · view '+pad(s.view+1)+' · '+(s.hit===null?'no return':'signal')
 vis?.update({...info,suspect:null,found:s.hit},s.view,'beam')
 await delay(860)
 }
 }finally{currentView=saved;inspectMode=oldMode;refreshMode();busy=false;root.classList.remove('pending')}
 return
 }
 if(cmd==='mode'){inspectMode=v;return refreshMode()}
 if(cmd==='view'){currentView=+v;inspectMode='beam';return showResult()}
 if(cmd==='new')return challenge()
 if(cmd==='site'){all('[data-act^="site:"]').forEach(a=>a.classList.remove('on'));e.classList.add('on');return}
 if(cmd==='start'){
 let n=+sheet.querySelector('.on').dataset.act.split(':')[1]
 return mutate('start',{site:n===-2?null:n,power:+$('#power').value})
 }
 if(cmd==='scan'||cmd==='run'||cmd==='review')return mutate(cmd,cmd==='scan'?{view:currentView}:{})
 if(cmd==='evidence')return evidence()
 if(cmd==='export')return download('fleet',data)
 if(cmd==='caseExport')return download(ac().id,info)
 if(cmd==='study')return pageTo('study')
 if(cmd==='reference')return download('reference',{trials:reference})
 if(cmd==='benchmark')return benchRun(token)
 if(cmd==='revisit'){
 let item=data.log.find(x=>x.id===v);idx=data.fleet.findIndex(a=>a.id===item.tail);page=idx-idx%4;bay=item.bay;return pageTo('lab')
 }
}
document.addEventListener('change',e=>{
 const a=e.target
 if(a.id==='planeChooser'&&busy){a.value=idx;return}
 if(a.id==='planeChooser'&&!busy){idx=+a.value;page=idx-idx%4;pageTo(tab).catch(fail)}
 if(a.id==='place'){locationFilter=a.value;updateQueue()}
 if(a.id==='jobType'){jobFilter=a.value;updateQueue()}
 if(a.id==='station'){base=a.value;fleetRows()}
 if(a.id==='testPower')benchRun(token).catch(fail)
 if(a.closest('#registryRows')&&a.type==='checkbox'){a.checked?sel.add(a.value):sel.delete(a.value);fleetRows()}
})
sheet.addEventListener('input',e=>{if(e.target.id==='filter'){filter=e.target.value;fleetRows()}})

let locationFilter='',jobFilter=''
const groupNames=['Initial survey','Compare peer','Continue search','Investigate','Review signal']
const optionList=(list,def)=>list.map(s=>'<option '+(def===s?'selected':'')+'>'+s+'</option>').join('')
function queueControls(){
 return '<div class="actions"><select id="place" aria-label="Filter station"><option value="">All stations</option>'+optionList(data.ops.stations.map(s=>s.name),locationFilter)+'</select><select id="jobType" aria-label="Filter job"><option value="">All tasks</option>'+optionList(groupNames,jobFilter)+'</select></div>'
}
function operations(){
 root.innerHTML='<section class="page enter ops"><div class="spread wrap"><div>'+textIntro('Fleet operations / Simulation','Station network','Select a station to filter its inspection queue.')+'</div><div class="actions">'+txt('hangar',I('cube')+'Hangar planner')+txt('schedule',I('log')+'Shift planner')+txt('registry',I('scan')+'Batch inspection','primary')+'</div></div><div class="stations"></div><div class="spread wrap"><h2 id="queueTitle">Next inspections</h2>'+queueControls()+'</div><div id="queue"></div><p class="foot">Triage ranks training tasks. Its priority scores represent the simulation’s review order, never aircraft risk. Selecting a row opens the corresponding bay.</p></section>'
 updateQueue()
}
function updateQueue(){
 let jobs=data.ops.queue.filter(j=>(!locationFilter||locationFilter===j.station)&&(!jobFilter||j.task===jobFilter))
 if(tab==='schedule')return scheduleRows(jobs)
 $('.stations').innerHTML=data.ops.stations.map((s,i)=>txt('station:'+i,
 '<div class="spread">'+I('pin')+'<span class="mono">'+s.total+' tails</span></div><b>'+s.name+'</b><div class="mini">'+Array.from({length:s.total*3},(_,n)=>'<i class="'+(n<s.covered?'filled':'')+'"></i>').join('')+'</div><small>'+s.covered+' / '+s.total*3+' bays sampled</small>','station '+(locationFilter===s.name?'selected':''))).join('')
 $('#queueTitle').textContent='Next inspections · '+jobs.length
 $('#queue').innerHTML=jobs.map(j=>txt('openJob:'+j.tail+'/'+j.bay,'<span class="number">'+pad(j.score)+'</span><img alt="" loading="lazy" src="thumb'+j.kind+'.png"><b>'+j.tail+'</b><span class="muted">'+j.station+'</span><span>'+data.zones[j.bay]+'</span><span class="'+(j.score>80?'amber':'')+'">'+j.task+'</span><span class="small">'+j.shots+' views</span>'+I('right'),'job')).join('')||'<div class="blank">No matching inspections.</div>'
}
function timetable(){
 root.innerHTML='<section class="page enter"><div class="spread wrap"><div>'+textIntro('Dispatch / Shift simulation','Shift planner','Two simulated teams per station. One team works on an aircraft at a time.')+'</div><div class="actions"><button data-tab="ops" class="border">Back to operations</button>'+txt('scheduleExport',I('download')+'Export schedule')+'</div></div><div class="spread wrap toolbar"><h2>First 30 minutes</h2>'+queueControls()+'</div><div id="queue"></div><p class="foot">Times are hypothetical training costs. Bars are clipped at 30 minutes. Filtered tasks retain their original times. Select a bar to open the training bay.</p></section>'
 updateQueue()
}
function scheduleRows(jobs){
 $('#queue').innerHTML=data.ops.stations.filter(s=>!locationFilter||locationFilter===s.name).map(s=>{
 let blocks=jobs.filter(j=>j.station===s.name)
 return '<section class="lane"><div class="spread"><b>'+s.name+'</b><span class="small">'+s.duration+' min total · '+blocks.length+' matching jobs</span></div>'+[1,2].map(team=>'<div class="line"><span class="caps">Crew '+team+'</span><div class="runway">'+blocks.filter(j=>j.team===team&&j.start<30).map(j=>'<button title="'+j.tail+' · '+j.task+' · '+data.zones[j.bay]+' · '+j.start+'–'+j.finish+' min" data-act="openJob:'+j.tail+'/'+j.bay+'" style="left:'+j.start/30*100+'%;width:'+Math.min(30-j.start,j.minutes)/30*100+'%" class="'+(j.score>=80?'urgent':j.score>=30?'middle':'')+'">'+j.tail.slice(-3)+'</button>').join('')+'</div></div>').join('')+'</section>'
 }).join('')
}
function findings(){
 const list=data.ops.findings,signals=list.reduce((n,s)=>n+s.sources.length,0)
 root.innerHTML='<section class="page enter"><div class="spread wrap"><div>'+textIntro('Correlation / Fleet evidence','Related findings',signals+' simulated signals grouped by model, bay and site. A match is a reason to compare evidence, not proof of a shared fault.')+'</div>'+txt('registry',I('scan')+'Batch inspection','primary')+'</div><div class="groups">'+list.map((f,i)=>'<article><div class="spread"><span class="eyebrow">'+data.zones[f.bay]+' / '+loc(f.site)+'</span><span class="chip">'+f.sources.length+' signals</span></div><h2>'+f.model+'</h2><img alt="" src="thumb'+data.fleet.find(a=>a.model===f.model).kind+'.png"><div class="actions">'+f.sources.map(t=>txt('openJob:'+t+'/'+f.bay,t+' ↗','link')).join('')+'</div><p>'+f.candidates.length+' matching aircraft have unchecked or incomplete searches in this bay.</p>'+(f.candidates.length?txt('peer:'+i,'Select for comparison '+I('arrow')):'<small>All matching searches ended.</small>')+'</article>').join('')+'</div>'+(!list.length?'<div class="blank">No signals yet. Scan several aircraft to reveal comparable cases.'+txt('inspect','Open the lab','primary')+'</div>':'')+'</section>'
}


let reference=null
async function study(t){
 root.innerHTML='<div class="loading">Opening reference trials…</div>'
 reference=reference||await (await fetch('reference.json')).json()
 if(token!==t)return
 const percent=(v,n)=>(100*v/n).toFixed(1)+'%'
 const sum=k=>reference.reduce((a,x)=>a+x[k],0)
 const list=reference.filter(r=>r.power===40)
 root.innerHTML='<section class="page enter study"><div class="spread wrap"><div>'+textIntro('Reference study / Synthetic','Fleet benchmark','Six captures per trial. All policies use the same random draws for a given site and view.')+'</div><div class="actions"><button class="border" data-tab="research">Back to research</button>'+txt('reference',I('download')+'Export data','primary')+'</div></div><div class="metric">'+metric(sum('runs').toLocaleString('en-IN'),'Trials per policy')+metric(percent(sum('active'),sum('runs')),'Adaptive')+metric(percent(sum('fixed'),sum('runs')),'Fixed order')+'</div><h2>Detection by lamp output</h2><p>Each cell compares adaptive planning with a simple fixed sweep in views 1 to 6. Select any result to rerun the experiment.</p><div class="studyTable"><div class="studyRow caps"><span>Aircraft / Zone</span><span>40%</span><span>65%</span><span>85%</span><span>100%</span></div>'+list.map(a=>'<div class="studyRow"><div><strong>'+a.model+'</strong><small>'+a.bay+'</small></div>'+reference.filter(x=>x.model===a.model&&x.bay===a.bay).map(r=>'<button data-trial="'+reference.indexOf(r)+'"><b>'+percent(r.active,r.runs)+'</b><span>'+percent(r.fixed,r.runs)+'</span></button>').join('')+'</div>').join('')+'</div><p class="foot">These are repeated simulated sensor draws over the same layouts. The comparator is a simple raster sweep, not a skilled inspector. The results give no real-world accuracy estimate.</p></section>'
 all('[data-trial]').forEach(el=>el.onclick=async()=>{
 const r=reference[+el.dataset.trial];idx=data.fleet.findIndex(a=>a.model===r.model);page=idx-idx%4;bay=data.zones.indexOf(r.bay)
 try{await pageTo('research');if(tab!=='research')return;$('#testPower').value=r.power;await benchRun(token)}catch(e){fail(e)}
 })
}

