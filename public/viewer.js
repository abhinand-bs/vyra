import {T,plane,setup,V,add,make,metal,group} from './airframe.js'
let rig=null
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
function cleanup(root){
 const mats=new Set()
 root.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material)})
 mats.forEach(m=>{m.map?.dispose();m.dispose()});root.removeFromParent()
}
function bench(d){
 let root=new T.Group(),base=make(0x263343),silver=metal(),black=make(0x0c101a),titanium=make(0x536277,.64),brass=make(0xc08442,.73)
 function box(o,m,x,y,z,a,b,c){return add(o,new T.BoxGeometry(a,b,c),m,x,y,z)}
 box(root,black,0,0,-.048,.995,.78,.075)
 box(root,base,0,0,-.021,.94,.694,.032)
 for(let s of [-1,1]){
 box(root,titanium,s*.472,0,-.012,.037,.77,.065)
 box(root,silver,0,s*.355,-.016,.97,.02,.049)
 for(let j=0;j<18;j++)add(root,new T.CylinderGeometry(.006,.006,.006,6),silver,s*.47,-.34+j*.04,.023).rotation.x=Math.PI/2
 for(let j=0;j<3;j++){
 let path=new T.CatmullRomCurve3([V(s*.50,-.356,-.003),V(s*(.56+j*.024),-.235,.12),V(s*(.53+j*.023),.13,.10),V(s*.51,.34,.05)])
 add(root,new T.TubeGeometry(path,32,.008,10,false),j===0?brass:silver)
 }
 }
 // Decorative conduit and fasteners sit around the abstract optical domain.
 for(let s of [-1,1]){
 for(let j=0;j<4;j++){
 let y=s*(.388+j*.014),x=.4-j*.05
 let path=new T.CatmullRomCurve3([V(-.54,s*.3,.02),V(-.46,y,.065),V(-x,y,.076),V(.18,y,.09),V(.44,y,.057),V(.56,s*.30,.02)])
 add(root,new T.TubeGeometry(path,36,.006,8,false),j===1?brass:j===2?silver:titanium)
 }
 for(let i=0;i<5;i++){
 let bolt=group(root,-.4+i*.2,s*.408,.084)
 box(bolt,base,0,0,0,.025,.071,.022)
 add(bolt,new T.CylinderGeometry(.006,.006,.008,6),silver,0,.018,.015).rotation.x=Math.PI/2
 }
 }
 const blocks=group(root)
 for(const [x,y,z,w,h,f] of d.boxes){
 let o=group(blocks,x,y,z)
 box(o,titanium,0,0,0,w,h,f)
 if(w<h)o.rotation.z=Math.PI/2
 const a=Math.max(w,h),b=Math.min(w,h)
 box(o,base,0,0,f/2,.84*a,.8*b,.002)
 for(let j=-1;j<=1;j+=2){
 box(o,silver,0,j*b*.43,f*.49,a,.005,.004)
 box(o,brass,a*j*.34,0,f*.5,.009,b,.003)
 add(o,new T.CylinderGeometry(.008,.008,.005,6),silver,a*j*.44,0,f*.51).rotation.x=Math.PI/2
 }
 for(let j=-5;j<=5;j++)box(o,silver,j*a*.054,0,f*.5,.005,b*.68,.002)
 }
 const markers=d.sites.map(([x,y,z],i)=>{
 let m=group(root,x,y,z)
 box(m,black,0,0,-.003,.102,.097,.005)
 const panel=new T.MeshBasicMaterial()
 box(m,panel,0,0,0,.095,.089,.002)
 let ring=add(m,new T.RingGeometry(.013,.016,28),new T.MeshBasicMaterial({color:0x99bbcf,side:T.DoubleSide}),0,0,.003)
 return {panel,ring,m}
 })
 let ghost=group(root)
 let tint=new T.MeshBasicMaterial({color:0xff742e,transparent:true,opacity:.91,depthTest:false})
 box(ghost,tint,0,0,0,.041,.007,.005)
 for(let s of [-1,1])add(ghost,new T.TorusGeometry(.009,.003,8,18),tint,.022*s)
 ghost.traverse(o=>o.renderOrder=8)
 let rays=group(root),begin=performance.now(),glow=null
 function update(caseData,v,mode){
 const xray=mode==='xray',beam=mode==='beam'
 blocks.traverse(o=>{if(o.material){o.material.transparent=xray;o.material.opacity=xray?.115:1;o.material.depthWrite=!xray}})
 let mark=caseData.found??caseData.suspect
 ghost.visible=mark!=null&&(caseData.found!=null||xray)
 if(mark!=null){ghost.position.set(...caseData.sites[mark]);ghost.position.z=.012;ghost.rotation.z=.74}
 cleanup(rays);rays=group(root);begin=performance.now();glow=null
 const eye=V(...caseData.cameras[v])
 if(beam){
 add(rays,new T.SphereGeometry(.017,12,8),new T.MeshBasicMaterial({color:0xff8140}),...eye.toArray())
 const pos=[]
 caseData.sites.forEach((pt,i)=>{if(caseData.optics[v][i][1]===5)pos.push(...eye.toArray(),...pt)})
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));glow=new T.LineBasicMaterial({color:0x78e7ff,transparent:true,opacity:.55});rays.add(new T.LineSegments(g,glow))
 }
 markers.forEach(({panel,ring},i)=>{
 const c=beam?caseData.optics[v][i][0]:caseData.cover[i]
 panel.color.set(0x27344a).lerp(new T.Color(0x158788),c)
 ring.material.color.set(c>.8?0x7fffdc:0x91a4c4)
 if(i===mark&&(xray||caseData.found!=null))panel.color.set(0xa9481d)
 })
 }
 function animate(now,t){
 const elapsed=Math.max(0,(now-begin)/670)
 for(let j=0;j<blocks.children.length;j++){
 const part=blocks.children[j],target=d.boxes[j]
 part.position.z=target[2]+(1-t)*(.24+j*.032)
 }
 if(glow)glow.opacity=.43+.40*(1-clamp(elapsed,0,1))
 return !!glow&&elapsed<1
 }
 return {root,update,animate}
}
export function mount(mode,a,d,v,display){
 let lab=mode==='lab',host=document.querySelector(lab?'.labStage':'.scene'),el=host.querySelector('canvas')
 if(!rig)rig=setup(el)
 const {engine,scene,cam}=rig,canvas=engine.domElement
 if(el!==canvas)el.replaceWith(canvas)
 let model=lab?bench(d):{root:plane(a.kind,a.id)}
 const body=model.root;scene.add(body)
 const fans=[],lights=[]
 if(!lab) body.traverse(n=>{if(n.name==='rotor')fans.push(n);if(n.name==='beacon')lights.push(n)})
 const pin=[...host.querySelectorAll('.pin')]
 const pts=[[[ -1.65,-.45,2.29],[-1.47,-.42,2.27],[2.94,.2,1.12],[-1.76,.05,1.97]][a.kind],[.51,.02,1.54],[4.28,.99,.02]].map(x=>V(...x))
 let start=lab?[.38,.19,1.97]:[-10.5,3.15,8.9]
 const centre=lab?V(0,0,.085):V(.52,0,.5),dir=V(...start).sub(centre)
 const yaw0=Math.atan2(dir.x,dir.z),angle0=Math.asin(dir.y/dir.length())
 let zoom=1,yaw=yaw0,angle=angle0,drag=null,spin=false,last=performance.now(),frame=0,ar=1,dirty=true,enter=performance.now(),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
 function size(){
 const w=host.clientWidth,h=host.clientHeight
 if(!h||!w)return
 ar=w/h;cam.aspect=ar;cam.fov=lab?33:29;cam.updateProjectionMatrix()
 const scale=Math.min(1.55,devicePixelRatio,Math.sqrt(1520000/(w*h)))
 engine.setSize(Math.round(w*scale),Math.round(h*scale),false);dirty=true
 }
 const ro=new ResizeObserver(size);ro.observe(host);size()
 model.update?.(d,v,display)
 const render=now=>{
 frame=requestAnimationFrame(render)
 let dt=Math.min((now-last)/1000,.1);last=now
 if(spin&&!drag){yaw+=.23*dt;dirty=true}
 if(!lab&&!reduced&&!drag&&now-(model.prev??0)>=42){
 model.prev=now;dirty=true
 fans.forEach(f=>f.rotation.x=now*(a.kind===3?.0013:.00024))
 lights.forEach(light=>light.scale.setScalar(1+.6*Math.pow(Math.max(0,Math.cos(now*.004)),26)))
 body.position.y=.031*Math.sin(now*.001);body.rotation.x=.011*Math.sin(now*.00083)
 }
 if(!dirty||document.hidden)return
 let progress=reduced?1:clamp((now-enter)/900,0,1),s=(1-progress)**3
 dirty=(lab&&model.animate(reduced?now+800:now,1-s))||s>0
 let radius=dir.length()*Math.max(1,(lab?1.35:1.57)/ar)/zoom
 let az=yaw+s*.14
 cam.position.copy(centre).add(V(Math.sin(az)*Math.cos(angle),Math.sin(angle),Math.cos(az)*Math.cos(angle)).multiplyScalar(radius*(1+.068*s)))
 cam.lookAt(centre);cam.updateMatrixWorld()
 engine.render(scene,cam)
 if(!lab){
 host.querySelector('img').style.display='none'
 pin.forEach((el,i)=>{let pt=pts[i].clone().applyMatrix4(body.matrixWorld).project(cam);el.style.left=(pt.x+1)*50+'%';el.style.top=(1-pt.y)*50+'%';el.style.visibility=Math.abs(pt.x)>.98||Math.abs(pt.y)>.94?'hidden':'visible'})
 }
 }
 frame=requestAnimationFrame(render)
 host.onpointerdown=e=>{if(e.target.closest('button'))return;drag=[e.clientX,e.clientY,yaw,angle];host.setPointerCapture(e.pointerId)}
 host.onpointermove=e=>{if(!drag)return;yaw=drag[2]-(e.clientX-drag[0])*.007;angle=clamp(drag[3]+(e.clientY-drag[1])*.006,-1.25,1.35);dirty=true}
 host.onlostpointercapture=host.onpointerup=host.onpointercancel=()=>drag=null
 const scale=f=>{zoom=clamp(f*zoom,.66,lab?2.1:1.95);dirty=true}
 host.onwheel=e=>{if(e.ctrlKey||matchMedia('(max-width:720px)').matches)return;e.preventDefault();scale(Math.exp(-e.deltaY*.001))}
 function command(k){
 if(k==='spin')spin=!spin
 if(k==='more'||k==='less')scale(k==='more'?1.18:1/1.18)
 if(k==='reset'){zoom=1;yaw=yaw0;angle=angle0;spin=false}
 document.querySelector('[data-act=spin]')?.classList.toggle('on',spin);dirty=true
 }
 return {command,update:(c,n,m)=>{model.update(c,n,m);dirty=true},destroy:()=>{ro.disconnect();cancelAnimationFrame(frame);cleanup(body)}}
}

