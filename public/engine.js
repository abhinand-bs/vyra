import {T, V, group, make, add, skin, grid, setup} from './airframe.js'

const tau = 2*Math.PI
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
let studio
export function engineView(host, props) {
 const canvas=host.querySelector('canvas')
 studio ||= setup(canvas)
 const {scene,engine,cam}=studio
 if(canvas!==engine.domElement)canvas.replaceWith(engine.domElement)
 const assembly=group(scene),parts=[],rotors=[]
 const nacelle=make(0xbdd5ec,.68,.24),dark=make(0x172438,.6,.29),
 silver=make(0xcdd9e9,.87,.24),burnt=make(0xd18751,.76,.28),gunmetal=make(0x536579,.78,.28),
 core=make(0x24344b,.68,.32),blue=make(0x136fd6,.37,.24)
 function section(x) {
   const g=group(assembly,x)
   parts.push({g,x})
   return g
 }
 function drum(g,x,r,w,mat,r2=r){
   return skin(g,[[x,r*.87],[x,r],[x+w*.07,r*1.013],[x+w*.93,r2*1.013],[x+w,r2],[x+w,.87*r2],[x,r*.87]],mat,72)
 }
 function bolts(g,x,r,n,mat,sz=.025) {
   const geo=new T.CylinderGeometry(sz,sz,.042,6)
   const mesh=new T.InstancedMesh(geo,mat,n)
   for(let j=0;j<n;j++){
     const a=j*tau/n
     mesh.setMatrixAt(j,new T.Matrix4().makeRotationZ(Math.PI/2).setPosition(x,Math.sin(a)*r,Math.cos(a)*r))
   }
   g.add(mesh)
 }
 function blades(g,x,r0,r1,n,chord,sweep,mat,rate) {
   const rotor=group(g,x)
   if(rate)rotors.push({rotor,rate})
   const geo=grid(14,5,(i,j)=>{
     const t=i/14, u=j/5, r=r0+(r1-r0)*t
     const twist=(t*t*sweep+(u-.5)*(1.02-.38*t)+.12*Math.sin(u*Math.PI))*tau/n
     return [chord*((u-.5)*(.54+.46*t)+.53*t*t+.16*Math.sin(u*Math.PI)),r*Math.cos(twist),r*Math.sin(twist)]
   })
   const mesh=new T.InstancedMesh(geo,mat,n)
   for(let j=0;j<n;j++)mesh.setMatrixAt(j,new T.Matrix4().makeRotationX(tau*j/n))
   rotor.add(mesh)
   return rotor
 }
 const intake=section(-2.19)
 skin(intake,[[-.48,1.31],[-.55,1.32],[-.59,1.37],[-.58,1.42],[-.53,1.46],[-.4,1.47],[-.32,1.47]],silver,96)
 drum(intake,-.39,1.47,.36,nacelle,1.455)
 drum(intake,-.126,1.475,.056,blue)
 bolts(intake,-.395,1.448,56,dark,.016)
 const fan=section(-1.88)
 const spinner=blades(fan,0,.23,1.31,24,.48,1.65,gunmetal,1)
 skin(spinner,[[-.66,.003],[-.59,.112],[-.42,.215],[-.21,.282],[.24,.305],[.29,.02]],dark)
 skin(spinner,[[-.393,.231],[-.363,.242]],silver)
 skin(spinner,[[-.64,.05],[-.596,.116]],blue)
 drum(fan,.31,1.364,.14,silver)
 bolts(fan,.30,1.339,48,gunmetal)
 const compressor=section(-1.33)
 blades(compressor,.07,.5,1.27,15,.25,-.52,silver,0)
 drum(compressor,.16,1.31,.14,gunmetal,1.27)
 drum(compressor,.01,.47,1.43,dark,.62)
 for(let i=0;i<7;i++){
   const x=.25+.178*i,r=1.035-i*.049
   blades(compressor,x,.41+i*.023,r, 36+4*i,.118,.55,i%2?gunmetal:silver,i%2?0:1.72)
   drum(compressor,x-.061,.50+i*.022,.072,i===4?blue:silver)
 }

 const burner=section(.24)
 drum(burner,-.08,.782,.13,silver)
 drum(burner,0,.724,.85,gunmetal,.69)
 for(let i=0;i<18;i++){
   const a=tau*i/18,y=.69*Math.sin(a),z=.69*Math.cos(a)
   const tube=group(burner,0,y,z)
   skin(tube,[[.04,.042],[.13,.106],[.66,.088],[.8,.039]],burnt,24)
   for(const x of [.2,.57])drum(tube,x,.103,.036,silver)
   const pipe=new T.CatmullRomCurve3([V(.03,y,z),V(.18,y*1.27,z*1.27),V(.62,y*1.27,z*1.27),V(.82,y,z)])
   add(burner,new T.TubeGeometry(pipe,15,.014,6,false),i%2?burnt:silver)
 }
 drum(burner,.79,.794,.097,silver)
 bolts(burner,-.092,.739,32,gunmetal)
 const turbine=section(1.22)
 drum(turbine,-.12,.48,1.07,gunmetal,.35)
 for(let i=0;i<5;i++){
   const x=.2*i,r=.75+.055*i
   blades(turbine,x,.37,r,50-i*3,.13,-.85,i<2?burnt:silver,i%2?0:1.24)
   drum(turbine,x-.07,r+.02,.068,i%2?burnt:gunmetal)
 }
 const nozzle=section(2.26)
 drum(nozzle,-.09,1.03,.16,gunmetal)
 bolts(nozzle,-.105,.963,44,silver)
 skin(nozzle,[[.02,1.015],[.18,1.02],[.73,.84],[.82,.76],[.82,.73],[.41,.76],[.02,.91]],nacelle)
 skin(nozzle,[[.74,.84],[.82,.77],[.845,.73]],dark)
 skin(nozzle,[[0,.41],[.51,.39],[1.16,.12],[1.29,.012]],gunmetal)
 const shaft=skin(assembly,[[-2,.11],[2.82,.11]],silver)
 const flowPoints=new Float32Array(240*3)
 const flowGeo=new T.BufferGeometry()
 flowGeo.setAttribute('position',new T.BufferAttribute(flowPoints,3))
 const flow=new T.Points(flowGeo,new T.PointsMaterial({size:.064,color:0x7eeeff,transparent:true,opacity:.83}))
 flow.frustumCulled=false;assembly.add(flow)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let yaw=-.55,pitch=.2,zoom=1,drag=null,unpack=reduced?props.split:0,spin=0,prev=0,frame
 const size=()=>{
   const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight)
   const d=Math.min(devicePixelRatio,1.6)
   cam.aspect=w/h;cam.fov=33;cam.updateProjectionMatrix()
   engine.setSize(Math.round(w*d),Math.round(h*d),false)
 }
 const resize=new ResizeObserver(size);resize.observe(host);size()
 host.onpointerdown=e=>{if(e.target!==engine.domElement)return;drag=[e.clientX,e.clientY,yaw,pitch];host.setPointerCapture(e.pointerId)}
 host.onpointermove=e=>{if(drag){yaw=drag[2]-(e.clientX-drag[0])*.008;pitch=clip(drag[3]+(e.clientY-drag[1])*.008,-1.2,1.2)}}
 host.onpointerup=host.onpointercancel=host.onlostpointercapture=()=>drag=null
 host.onwheel=e=>{if(!e.ctrlKey&&e.target===engine.domElement){e.preventDefault();zoom=clip(zoom*Math.exp(-e.deltaY*.001),.68,2.4)}}
 const tick=now=>{
   frame=requestAnimationFrame(tick)
   if(document.hidden||now-prev<31)return
   const dt=Math.min(.08,(now-prev)/1000);prev=now
   unpack+=(props.split-unpack)*(reduced?1:1-Math.exp(-dt*6))
   if(props.run)spin+=dt*props.power*.017
   parts.forEach(({g,x},i)=>{g.position.x=x+(i-2.5)*unpack*.84})
   shaft.scale.x=1+.86*unpack
   rotors.forEach(({rotor,rate})=>rotor.rotation.x=spin*rate)
   flow.visible=props.flow
   if(flow.visible){
     for(let i=0;i<240;i++){
       const progress=(i*.61803399+spin*.25)%1,a=i*71.3+progress*.65
       const r=(i%3?.91:1.36)+.14*Math.sin(i*3.12)-.23*Math.sin(progress*Math.PI)
       flowPoints.set([(progress-.5)*(7+4.2*unpack),Math.cos(a)*r,Math.sin(a)*r],i*3)
     }
     flowGeo.attributes.position.needsUpdate=true
   }
   const d=(9.1+3.35*unpack)*Math.max(1,1.94/cam.aspect)/zoom
   cam.position.set(-.55+Math.sin(yaw)*Math.cos(pitch)*d,Math.sin(pitch)*d,Math.cos(yaw)*Math.cos(pitch)*d)
   cam.lookAt(-.55,-.10,0);cam.updateMatrixWorld()
   engine.render(scene,cam)
   host.querySelectorAll('[data-stage]').forEach((el,i)=>{
      const p=V(parts[i].g.position.x,0,0).project(cam)
      el.style.left=(1+p.x)*50+'%';el.style.top=(1-p.y)*50+'%'
      el.hidden=unpack<.35||Math.abs(p.x)>.96
   })
 }
 frame=requestAnimationFrame(tick)
 return {reset(){yaw=-.55;pitch=.2;zoom=1},destroy(){
    cancelAnimationFrame(frame);resize.disconnect()
    assembly.removeFromParent()
    assembly.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()})
 }}
}
