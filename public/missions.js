const prompts=[
 ['One aircraft','Find a missing tool on this aircraft'],
 ['Same model','Compare other aircraft of the same model'],
 ['Station','Survey every plane at this station'],
 ['Blind spots','Reduce blind spots and weak sites']
]
const label={focus:'Target search',peers:'Same-model survey',station:'Station survey',blind:'Blind spot recovery'}
const description={
 focus:'Maximise the chance of a return over this view and the best fallback after a miss.',
 peers:'Survey this type across all six bases. Give each eligible aircraft a turn before repeating.',
 station:'Compare different airframes at this base. Give each eligible aircraft a turn before repeating.',
 blind:'Prioritise views that improve sensitivity at locations below 80%.'
}
const pad=n=>('0'+(n+1)).slice(-2)
const pct=x=>(100*x).toFixed(1)+'%'
const roles=[['Orbit','Information gain'],['Spectre','Blind spots'],['Echo','Signal probability'],['Atlas','Candidate visibility']]
const delay=t=>new Promise(r=>setTimeout(r,t))
export async function missions({root,a,selector,zone,api,download,toast,active,refresh}){
 const $=s=>root.querySelector(s)
 let session=await api('mission',{op:'latest'}),running=false,waiting=false,focus=-1,dirty=false
 if(!active())return
 if(session?.plan.tail!==a.id)session=null
 root.innerHTML=`<section class="page enter missions">
 <div class="spread wrap"><div><span class="eyebrow">Autonomous search · Simulation</span><h1>Agent control</h1></div>
 <div class="actions"><button class="border" id="method">How it works</button><button id="exportPlan" class="border">Export mission</button></div></div>
 <div id="advice" hidden>Four agents propose angles. Dispatch allocates the budget. A referee scores the proposals and tests the best fallback after a miss for single-aircraft goals. Only the sensor sees the hidden site. Every capture updates the next decision. The goal router is a small naïve Bayes model trained on the four search intents below. Leaving this screen pauses the loop after the current request.</div>
 <div class="workspace"><aside class="brief">
 <label for="intent">Mission goal</label>
 <textarea id="intent" maxlength="180" rows="3">${prompts[1][1]}</textarea>
 <div class="examples">${prompts.map(([title],i)=>'<button data-example="'+i+'">'+title+'</button>').join('')}</div>
 <label for="planeChooser">Starting aircraft</label>${selector}
 <label for="siteBay">Inspection zone</label><select id="siteBay">${['Engine bay','Wing root','Tail section'].map((s,i)=>'<option value="'+i+'" '+(i===zone?'selected':'')+'>'+s+'</option>').join('')}</select>
 <label for="budget">Capture budget <output id="allowance">8</output></label>
 <input id="budget" min="1" max="30" type="range" value="8">
 <button class="primary" id="plan">Build plan</button>
 <p>Planning previews the scope. Running a plan adds simulated captures to this session. Existing findings stay intact.</p>
 </aside>
 <section class="control"><div id="missionHead"></div><div class="council"></div><div id="order"></div></section></div>
 <div id="records"></div></section>`
 function invalidate(){
   dirty=true
   for(const btn of root.querySelectorAll('#execute,#single'))btn.disabled=true
   $('#plan').textContent=session?'Update plan':'Build plan'
 }
 for(const el of root.querySelectorAll('#intent,#siteBay,#budget'))el.addEventListener('input',invalidate)
 root.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{$('#intent').value=prompts[+b.dataset.example][1];invalidate()})
 $('#budget').oninput=e=>$('#allowance').value=e.target.value
 $('#method').onclick=()=>$('#advice').hidden=!$('#advice').hidden
 $('#exportPlan').onclick=()=>session&&download('mission-'+session.id,session)
 function render(){
   if(!active())return
   $('#exportPlan').disabled=!session
   $('#plan').disabled=running||waiting
   for(let el of root.querySelectorAll('.brief select,.brief textarea,.brief input,.examples button'))el.disabled=running||waiting
   const p=session?.plan,steps=session?.steps||[],step=steps.at(focus),ac=p?.aircraft
   const status=session?.end?'Finished':running?'Running':steps.length?'Paused':p?'Ready':'Standby'
   const visited=new Set(steps.map(s=>s.tail)).size,signals=steps.filter(s=>s.signal).length
   $('#missionHead').innerHTML=`<div class="spread wrap"><span class="eyebrow">${status}</span><span class="mono">${p?p.tail+' · '+p.zone:'NO ACTIVE PLAN'}</span></div>
   <h2>${p?label[p.goal]:'Give the agents a goal'}</h2>
   <p>${p?description[p.goal]:'Choose a starting aircraft and a goal, then build a plan to see which aircraft will be included.'}</p>
   ${p?`<div class="domain">${p.goal==='station'?p.station:ac.model} · ${p.tails.length} in scope · ${visited} visited · ${signals} signal${signals===1?'':'s'}</div>
   <div class="fleetDots">${p.tails.map(t=>'<span title="'+t+'" class="'+(steps.some(s=>s.tail===t&&s.signal)?'hit':steps.some(s=>s.tail===t)?'done':'')+'">'+t.slice(3)+'</span>').join('')}</div>`:''}`
   $('.council').innerHTML=`<div class="councilCore ${running?'working':''}">
    <div class="scopeRadar"><img src="thumb${step?(+step.tail.slice(3)-101)%4:a.kind}.png" alt=""></div>
    <b>${step?step.tail+' · View '+pad(step.view):p?'Awaiting capture':'Decision team'}</b>
    <small>${step?step.signal?'Signal at '+step.signal:'No return':p?p.zone:'4 proposing agents'}</small></div>
    ${roles.map(([name,what],i)=>{
       const option=step?.options.find(o=>o.agents.includes(name))
       return '<div class="proposal prop'+i+(option&&option.view===step.view?' chose':'')+'"><span>'+name+'</span><small>'+what+'</small><strong>'+(option?'View '+pad(option.view):step?'Abstained':'Waiting')+'</strong></div>'
    }).join('')}`
   $('#order').innerHTML=p?`<div class="spread wrap"><span class="mono">${steps.length} / ${p.budget} captures</span><div class="actions">
      ${session.end?'':running?'<button class="primary" id="pause">Pause</button>':'<button class="border" id="single">Step once</button><button class="primary" id="execute">'+(steps.length?'Resume':'Run mission')+'</button>'}
   </div></div><div class="track"><i style="width:${steps.length/p.budget*100}%"></i></div>
   <p role="status">${session.end||'Veritas keeps every positive return open for human review.'}</p>`:'<p>Each proposal is scored against simulated optics. No live operations are affected.</p>'
   if(dirty)invalidate()
   if($('#execute'))$('#execute').onclick=()=>run(false)
   if($('#single'))$('#single').onclick=()=>run(true)
   if($('#pause'))$('#pause').onclick=()=>{running=false;$('#pause').disabled=true;$('#pause').textContent='Pausing…'}
   $('#records').innerHTML=!step?'':`<section class="decision">
   <div class="spread wrap"><div><div class="eyebrow">Decision record · ${step.tail}</div><h2>${step.signal?'Signal at '+step.signal:'No return in view '+pad(step.view)}</h2></div>
   <button class="border" data-act="openJob:${step.tail}/${p.bay}">Inspect evidence</button></div>
   <p>Dispatch selected ${step.tail} from ${step.eligible} eligible aircraft. The referee chose view ${pad(step.view)} from ${step.options.length} distinct proposal${step.options.length===1?'':'s'}. ${step.options[0].fallback!==null?'The best fallback after a miss was view '+pad(step.options[0].fallback)+'.':''}</p>
   <div class="witness">${step.options.map(o=>'<article><div class="spread"><strong>View '+pad(o.view)+'</strong><span>'+o.agents.join(' · ')+'</span></div><p>'+o.gain.toFixed(2)+' bits of expected gain · '+pct(o.hit)+' predicted return · '+pct(o.repair)+' mean sensitivity gain at weak sites</p><div class="track"><i style="width:'+Math.min(100,o.score*100)+'%"></i></div><small>Utility '+o.score.toFixed(3)+(o.fallback===null?'':' · Two-view return '+pct(o.horizon))+'</small></article>').join('')}</div>
   <p>Uncertainty changed from ${step.before.toFixed(2)} to ${step.after.toFixed(2)} bits. Weak sites changed from ${step.weakBefore} to ${step.weak}.</p>
   <h3>Capture history</h3><div class="captures">${steps.map((s,i)=>'<button class="'+(step===s?'now':'')+'" data-past="'+i+'"><b>'+s.tail+'</b><span>View '+pad(s.view)+'</span><small>'+(s.signal?'Signal '+s.signal:'No return')+'</small></button>').join('')}</div></section>`
   root.querySelectorAll('[data-past]').forEach(btn=>btn.onclick=()=>{if(!running){focus=+btn.dataset.past;render()}})
 }
 $('#plan').onclick=async()=>{
    if(running||waiting)return
    waiting=true;render()
    try{
      session=await api('mission',{op:'plan',text:$('#intent').value,tail:a.id,bay:+$('#siteBay').value,budget:+$('#budget').value})
      if(!active())return
      dirty=false;$('#plan').textContent='Build plan';focus=-1
    }catch(e){toast(e.message)}
    finally{waiting=false;render()}
 }
 async function run(once){
   if(running||waiting||dirty)return
   running=true;focus=-1
   try{
     do{
       waiting=true;render()
       session=await api('mission',{op:'step',id:session.id,cursor:session.steps.length})
       if(!active()||!running)break
       render()
       if(once||session.end)break
       await delay(550)
     }while(running&&active())
   }catch(e){toast(e.message)}
   finally{
     running=false;waiting=false;render()
     try{await refresh()}catch(e){toast(e.message)}
   }
 }
 if(session){
   $('#intent').value=prompts[['focus','peers','station','blind'].indexOf(session.plan.goal)][1]
   $('#siteBay').value=session.plan.bay
   $('#budget').value=$('#allowance').value=session.plan.budget
 }
 render()
}

let topViews
async function overhead(){
 if(topViews)return topViews
 try{
   const {plane,setup,T}=await import('./airframe.js')
   const canvas=document.createElement('canvas')
   const {engine,scene}=setup(canvas)
   const cam=new T.OrthographicCamera(-5.27,5.27,5.27,-5.27,.01,60)
   cam.position.set(0,15,0);cam.up.set(-1,0,0);cam.lookAt(0,0,0)
   engine.setSize(512,512)
   const images=[]
   for(let i=0;i<4;i++){
     const model=plane(i,'TRAINING');scene.add(model)
     engine.render(scene,cam)
     images.push(canvas.toDataURL())
     model.removeFromParent()
     model.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
   }
   engine.dispose();engine.forceContextLoss()
   topViews=images
   return images
 }catch{return []}
}
export async function hangar({root,data,api,download,active,toast,station}){
 const $=s=>root.querySelector(s)
 const defaults=[[71,74,21],[41,43,15],[36,36,11]]
 const letters='ABC'
 let plan,seq=0
 root.innerHTML=`<section class="page enter hangars"><div class="spread wrap"><div><span class="eyebrow">Operations · Constraint solver</span><h1>Hangar planner</h1></div>
 <div class="actions"><select aria-label="Station" id="baseSelect">${data.ops.stations.map(s=>'<option '+(station===s.name?'selected':'')+'>'+s.name+'</option>').join('')}</select>
 <button class="border" id="exportHangar" disabled>Export plan</button><button data-tab="ops" class="border">Operations</button></div></div>
 <p>Assign the next group of aircraft to three simulated bays. The solver maximises occupancy first, queue priority second, then minimises unused floor space.</p>
 <div class="spread wrap workControls"><div class="line"><label for="margin">Exercise margin</label><input type="range" min="0" max="6" step="0.5" value="2" id="margin"><output id="metres">2 m</output></div>
 <button class="link" id="defaults">Restore dimensions</button></div>
 <section class="bays3">${defaults.map((dims,i)=>`<article><div class="spread"><h2>Bay ${letters[i]}</h2><span class="caps">Metres</span></div>
 <div class="dims">${dims.map((n,j)=>'<label>'+['Width','Depth','Height'][j]+'<input min="0" max="100" step="0.1" type="number" value="'+n+'" id="dim'+i+j+'"></label>').join('')}</div>
 <div id="layout${i}"></div></article>`).join('')}</section>
 <div id="overflow" aria-live="polite"></div>
 <p>Training only. Each drawing fits the bay to its own scale. The test uses a straight rectangular envelope with the selected margin on both sides, ahead, behind and above. It excludes entry paths, tow geometry, obstacles and operational clearance rules. These example dimensions do not describe actual facilities.</p></section>`
 const renders=overhead()
 function diagram(slot,c,i,images){
   const [w,d,h]=slot,k=255/Math.max(w,d,1),bounds=(a,b)=>'x="'+(165-a*k/2)+'" y="'+(137-b*k/2)+'" width="'+a*k+'" height="'+b*k+'"'
   const t=c&&data.types[c.kind]
   return `<svg class="overhead" viewBox="0 0 330 274" role="img" aria-label="Bay ${letters[i]} ${c?c.model:'unassigned'}">
   <rect ${bounds(w,d)} fill="#182e44" stroke="#527da6" stroke-width="1.5"/>
   <path stroke="#84abcf" stroke-dasharray="6 4" d="M165 0 V274"/>
   ${c?`<rect ${bounds(...c.need)} fill="#0e668744" stroke="#84e9ef" stroke-dasharray="4 4"/>
   <image href="${images[c.kind]||'thumb'+c.kind+'.png'}" ${bounds(t.length*1.054,t.length*1.054)}/>`:''}</svg>
   ${c?`<div class="spread"><strong>${c.model}</strong><span class="mono">${c.tail}</span></div>
   <p>Surplus after margin<br>W ${c.spare[i][0]} · D ${c.spare[i][1]} · H ${c.spare[i][2]} m</p>
   <button class="border" data-act="openJob:${c.tail}/${c.bay}">${c.task} · ${data.zones[c.bay]}</button>`:'<strong>Unassigned</strong><p>No additional eligible aircraft fit this bay in the selected plan.</p>'}`
 }
 async function run(){
   const ticket=++seq,slots=defaults.map((s,i)=>s.map((_,j)=>$('#dim'+i+j).valueAsNumber))
   $('#exportHangar').disabled=true
   if(slots.flat().some(x=>!Number.isFinite(x)||x<0||x>100)){
     for(let i=0;i<3;i++)$('#layout'+i).textContent=''
     $('#overflow').textContent='Enter all dimensions from 0 to 100 metres.'
     return
   }
   try{
    const [r,images]=await Promise.all([api('hangar',{station:$('#baseSelect').value,slots,margin:+$('#margin').value}),renders])
    if(!active()||seq!==ticket)return
    plan=r;$('#exportHangar').disabled=false
    r.assigned.forEach((c,i)=>$('#layout'+i).innerHTML=diagram(slots[i],c,i,images))
    $('#overflow').innerHTML=`<h2>${r.assigned.filter(Boolean).length} assigned · ${r.noFit} with no fit</h2><p>${r.deferred.length} deferred in this wave. Each row shows the required width, depth and height including the exercise margin.</p>`+
    r.deferred.sort((a,b)=>a.fits.length-b.fits.length).map(c=>`<div class="held"><b>${c.tail} · ${c.model}</b><span>${c.need.join(' × ')} m</span><span class="${c.fits.length?'muted':'amber'}">${c.fits.length?'Waiting for '+c.fits.map(s=>letters[s]).join(' or '):'No fit · '+c.spare.map((s,i)=>letters[i]+' needs '+s.map((v,j)=>v<0?'+'+(-v)+' m '+['width','depth','height'][j]:'').filter(Boolean).join(', ')).join(' / ')}</span></div>`).join('')
   }catch(e){toast(e.message)}
 }
 $('#exportHangar').onclick=()=>plan&&download('hangar',plan)
 $('#margin').oninput=e=>$('#metres').value=e.target.value+' m'
 root.querySelectorAll('.dims input,#baseSelect,#margin').forEach(e=>e.onchange=run)
 $('#defaults').onclick=()=>{defaults.forEach((s,i)=>s.forEach((x,j)=>$('#dim'+i+j).value=x));$('#margin').value=2;$('#metres').value='2 m';run()}
 await run()
}
