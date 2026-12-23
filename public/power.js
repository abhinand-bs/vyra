const stages=[
 ['Inlet','The intake directs incoming air toward the fan. Rotate the assembly to see the lip and inner wall.'],
 ['Fan','The front rotor moves air into the core and around it through the bypass path.'],
 ['Compressor','Alternating rows of spinning and stationary blades progressively compress the core airflow.'],
 ['Combustor','The copper-coloured chamber represents the stage where heat enters the core stream.'],
 ['Turbine','Expanding gas drives these blade rows. The shafts transfer power to the fan and compressor.'],
 ['Nozzle','The final section accelerates the exhaust. Rotate the view to inspect the central cone.']
]
export async function power({root,a,selector,api,download,toast,active}){
 const $=s=>root.querySelector(s)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let props={power:45,run:!reduced,split:.85,flow:true},model,seq=0,series=null,latest
 root.innerHTML=`<section class="power page enter">
 <div class="spread wrap"><div><div class="eyebrow">Propulsion simulator</div><h1>Engine lab</h1></div><div class="actions">${selector}<button class="primary" data-act="zone:0">Inspect engine bay</button></div></div>
 <div class="mechanism">
 <div class="engineStage">
 <canvas aria-label="Rotatable six-stage training turbofan"></canvas>
 <div class="drawingTitle"><span class="mono">TF–06 &nbsp; / &nbsp; TRAINING MODEL</span><span>Drag to orbit · Scroll to zoom</span></div>
 <div class="engineTools"><button id="rotate">${props.run?'Pause':'Play'}</button><button class="selected" id="flow">Airflow</button><button id="return">Reset view</button></div>
 ${stages.map(([s],i)=>'<button hidden class="point" data-stage="'+i+'" title="'+s+'">'+(i+1)+'</button>').join('')}
 <div class="knobs">
 <label>Assembly separation <output id="dist">85%</output><input id="split" type="range" value="85"></label>
 <label>Rotor animation <output id="speed">45%</output><input id="speedSet" type="range" value="45"></label>
 </div></div>
 <aside class="stageNotes"><div class="caps">Explore the assembly</div>
 <div class="stageList">${stages.map(([s],i)=>'<button data-piece="'+i+'"><span>0'+(i+1)+'</span>'+s+'</button>').join('')}</div>
 <div id="explain" aria-live="polite"></div></aside></div>
 <div class="powerFoot">Generic turbofan illustration shared across aircraft. Motion and airflow are schematic. The history below runs independently.</div>
 <section class="forecast">
 <div class="spread wrap"><div><div class="eyebrow">Predictive exercise · ${a.id}</div><h2>Vibration trend</h2></div>
 <div class="actions"><select aria-label="Scenario" id="scenario"><option value="baseline">Steady operation</option><option selected value="wear">Progressive wear</option><option value="drift">Sensor offset</option></select>
 <button id="load" class="border">Load CSV</button><input id="csv" type="file" accept=".csv,.txt" hidden><button id="save" class="border">Export</button></div></div>
 <div class="forecastGrid"><div><div class="key"><b>History</b><b>Linear projection</b><b>Test threshold</b></div><div id="plot"></div></div>
 <div class="prediction"><div class="caps">Estimated threshold crossing</div><h2 id="cross" aria-live="polite">Calculating…</h2>
 <label>Test threshold <output id="target">4.0 mm/s</output><input id="limit" type="range" min="1" max="10" step=".1" value="4"></label>
 <p id="fit"></p></div></div>
 <p id="diagnosis"></p><p>Import 12–100 consecutive fictional readings in mm/s, one number per row, without a header. The server processes the numbers for this chart only. This exercise cannot diagnose a fault or predict actual service life.</p>
 </section></section>`
 function select(i){
   root.querySelectorAll('[data-stage],[data-piece]').forEach(el=>el.classList.toggle('selected',+(el.dataset.stage??el.dataset.piece)===i))
   $('#explain').innerHTML='<h3>'+stages[i][0]+'</h3><p>'+stages[i][1]+'</p>'
 }
 root.querySelectorAll('[data-stage],[data-piece]').forEach(el=>el.onclick=()=>select(+(el.dataset.stage??el.dataset.piece)))
 select(1)
 $('#split').oninput=e=>{$('#dist').value=e.target.value+'%';props.split=+e.target.value/100}
 $('#speedSet').oninput=e=>{$('#speed').value=e.target.value+'%';props.power=+e.target.value}
 $('#rotate').onclick=e=>{props.run=!props.run;e.target.textContent=props.run?'Pause':'Play'}
 $('#flow').onclick=e=>{props.flow=!props.flow;e.target.classList.toggle('selected',props.flow)}
 $('#return').onclick=()=>model?.reset()
 function plot(d){
   const h=d.samples,n=h.length,values=h.concat(d.predicted,[d.limit])
   const high=Math.max(...values)*1.14,low=Math.min(0,...values)
   const x=i=>26+700*i/(n+19),y=v=>190-(v-low)/(high-low)*166
   const poly=(list,offset)=>list.map((v,i)=>x(i+offset)+','+y(v)).join(' ')
   $('#plot').innerHTML=`<svg viewBox="0 0 750 226" role="img" aria-label="Vibration in millimetres per second over ${n} cycles followed by 20 projected cycles">
    ${[0,.25,.5,.75,1].map(p=>'<path stroke="#263955" d="M26 '+(24+p*166)+'H726"/>').join('')}
    <rect x="${x(n-1)}" y="24" width="${726-x(n-1)}" height="166" fill="#669bff0e"/>
    <path stroke="#fc9564" stroke-dasharray="5 6" d="M26 ${y(d.limit)}H726"/>
    <polyline class="draw" fill="none" stroke="#64d9df" stroke-width="3" points="${poly(h,0)}"/>
    <polyline stroke-dasharray="6 5" fill="none" stroke="#9eaeff" stroke-width="3" points="${poly(d.predicted,n-1)}"/>
    <circle cx="${x(n-1)}" cy="${y(h.at(-1))}" r="5" fill="#b8ffff"/>
    <g fill="#adbed8" font-size="14"><text x="23" y="216">Cycle 1</text><text x="${x(n-1)}" y="216" text-anchor="middle">Now · ${n}</text><text x="726" y="216" text-anchor="end">+20 cycles</text><text x="26" y="16">${high.toFixed(1)} mm/s</text></g></svg>`
   $('#cross').textContent=d.crossing===null?'None in 20 cycles':d.crossing===0?'At threshold':d.crossing+' cycle'+(d.crossing===1?'':'s')
   $('#fit').textContent=d.source+' · '+h.at(-1).toFixed(2)+' mm/s now. Fitted change of '+(d.slope>=0?'+':'')+d.slope+' mm/s per cycle over the last '+d.window+' readings.'
   $('#diagnosis').textContent=d.scenario==='drift'?'The step is a simulated sensor offset. A linear model can mistake it for wear. Compare the shape of the history before trusting a projection.':'The dashed line extrapolates the last readings at a constant rate. The chosen threshold is for this exercise only.'
 }
 async function update(){
   const id=++seq
   const limit=+$('#limit').value
   $('#target').value=limit.toFixed(1)+' mm/s'
   try{
     const d=await api('trend',{tail:a.id,scenario:$('#scenario').value,limit,samples:series})
     if(active()&&id===seq){latest=d;plot(d)}
   }catch(e){if(active()&&id===seq)toast(e.message)}
 }
 $('#scenario').onchange=update
 $('#limit').oninput=()=>$('#target').value=(+$('#limit').value).toFixed(1)+' mm/s'
 $('#limit').onchange=update
 $('#save').onclick=()=>latest&&download('projection-'+a.id,latest)
 $('#load').onclick=()=>$('#csv').click()
 $('#csv').onchange=async e=>{
    const f=e.target.files[0];if(!f)return
    e.target.value=''
    if(f.size>5000)return toast('Use a CSV smaller than 5 KB.')
    const lines=(await f.text()).trim().split(/\r?\n/)
    if(!active())return
    if(lines.length<12||lines.length>100||lines.some(x=>!/^\s*\d+(\.\d+)?\s*$/.test(x)||+x>50))return toast('Use 12–100 readings from 0 to 50, one per row.')
    series=lines.map(Number)
    if(!$('#scenario option[value=import]'))$('#scenario').add(new Option('Imported readings','import'))
    $('#scenario').value='import';update()
 }
 update()
 try{
   const mod=await import('./engine.js')
   if(!active())return
   model=mod.engineView($('.engineStage'),props)
 }catch(e){
   if(active())$('.engineStage').innerHTML='<p class="blank">Enable WebGL 2 for the engine animation. Explore the six stages and the vibration chart below.</p>'
 }
 return model
}
