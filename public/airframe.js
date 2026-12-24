import * as T from './vendor/three.module.js'
import {RoomEnvironment} from './vendor/room.js'
const profiles=await (await fetch(new URL('aircraft.json',import.meta.url))).json()
const pi=Math.PI,tau=2*pi,{sin,cos,sqrt}=Math
export const V=(...v)=>new T.Vector3(...v)
const make=(color,m=.35,r=.34)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r,side:T.DoubleSide})
const metal=()=>make(0x9ca9b7,.8,.26)
const geo=(p,i,uv=[])=>{let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(i);g.computeVertexNormals();return g}
function grid(m,n,fn){let p=[],i=[],uv=[];for(let x=0;x<=m;x++)for(let j=0;j<=n;j++){let [a,b,c,u,v]=fn(x,j);p.push(a,b,c);uv.push(u??x/m,v??j/n);let k=x*(n+1)+j;if(x*j)i.push(k-n-2,k-1,k,k-n-2,k,k-n-1)}return geo(p,i,uv)}
function add(o,g,mat,x=0,y=0,z=0){let a=new T.Mesh(g,mat);a.position.set(x,y,z);o.add(a);return a}
function group(o,x=0,y=0,z=0){let a=new T.Group();a.position.set(x,y,z);o.add(a);return a}
function skin(o,points,mat,n=48){return add(o,grid(points.length-1,n,(x,j)=>{let [l,r,y=0]=points[x],a=tau*j/n;return [l,y+r*cos(a),r*sin(a),(l+5)/10,1-j/n]}),mat)}
function spar(o,sections,mat){
 let g=grid(sections.length-1,32,(x,j)=>{let [z,l,h,y,t]=sections[x],a=tau*j/32,d=(1-cos(a))/2;return [l+(h-l)*d,y+t*sin(a)*(1-.63*d),z,d,x/(sections.length-1)]})
 add(o,g,mat)
}
function tex(w,h,fn){let e=document.createElement('canvas');e.width=w;e.height=h;fn(e.getContext('2d'),w,h);let t=new T.CanvasTexture(e);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
function paint(k,accent,registration){
 let m=make(0xffffff,.42,.33)
 m.map=tex(4096,1024,(c,w,h)=>{
 c.fillStyle='#e5edf6';c.fillRect(0,0,w,h)
 for(let sign of [1,-1]){
 c.save();c.translate(0,sign===1?256:768);c.scale(1,sign)
 let gr=c.createLinearGradient(0,-210,0,230)
 ;['#9faec6','#f9fafc','#e7ebf0','#c9d1db','#afbaca','#364153','#182234'].forEach((v,i)=>gr.addColorStop([0,.26,.51,.61,.69,.70,1][i],v))
 c.fillStyle=gr;c.fillRect(0,-256,w,512)
 for(let i=0;i<2;i++){
 c.fillStyle=i===0?accent:'#1b273b'
 c.beginPath();c.moveTo(0,120+i*10);c.bezierCurveTo(2500,85+i*16,3000,215+i*15,4010,-240+i*120);c.lineTo(4096,256);c.lineTo(0,256);c.fill()
 }
 c.strokeStyle='#15203827';c.lineWidth=1.6
 for(let x=310;x<3930;x+=148){c.strokeRect(x,-250,147,460);for(let y=-225;y<214;y+=18){c.fillStyle='#00000044';c.fillRect(x+5,y,2,2)}}
 let doors=k===2?[849,3040]:k===3?[786,3220]:k===1?[655,1800,1890,3290]:[579,1639,2560,3380]
 for(let x of doors){c.beginPath();c.roundRect(x,-55,62,145,14);c.strokeStyle='#39435299';c.lineWidth=2;c.stroke();c.fillStyle='#465063';c.fillRect(x+16,29,15,5);c.fillStyle='#ff5f25';c.fillRect(x+16,-68,30,6)}
 for(let x=doors[0]+105;x<doors.at(-1)-20;x+=k===2?255:k===3?116:k===1?72:44){
 if(doors.some(d=>x>d-27&&x<d+76))continue
 c.fillStyle='#263348';c.beginPath();c.roundRect(x,-22,k===2?84:k===0?20:32,k===2?74:k===0?42:51,15);c.fill();c.strokeStyle='#97acc4';c.lineWidth=2;c.stroke()
 }
 c.fillStyle='#172131';c.font='bold 68px Arial';c.letterSpacing='10px';c.fillText('VYRA',k===2?970:794,-64)
 c.font='bold 32px Arial';c.letterSpacing='3px';c.fillText(registration,2940,73)
 c.letterSpacing='1px';c.fillStyle='#152942';c.font='bold 27px Arial'
 c.fillText(profiles[k].model.toUpperCase(),507,67)
 for(const [x,y] of [[1150,103],[2550,105]]){c.strokeStyle='#253d5677';c.lineWidth=2;c.beginPath();c.roundRect(x,y,226,74,12);c.stroke()}
 c.fillStyle='#4b6278';for(let i=0;i<21;i++)c.fillRect(3520+i*4,23,2,18)
 c.beginPath();c.strokeStyle='#44506455';c.lineWidth=3;c.moveTo(224,-201);c.quadraticCurveTo(370,-79,204,122);c.stroke()
 c.restore()
 }
 })
 return m
}
function turbine(root,scale,shell,dark,alloy,accent,prop){
 let t=group(root);t.scale.setScalar(scale)
 skin(t,[[-.96,.456],[-.95,.487],[-.89,.50],[-.49,.528],[.10,.5],[.62,.41],[.7,.37],[.7,.32]],shell)
 skin(t,[[-.83,.503],[-.93,.493],[-.973,.461],[-.94,.427],[-.85,.425]],alloy)
 skin(t,[[-.85,.426],[-.54,.418],[-.53,.01],[.69,.325],[.93,.26],[.98,.02]],dark)
 skin(t,[[.63,.34],[.84,.282],[.9,.265]],alloy)
 for(let x of [-.61,.33]){let r=x<0?.523:.469;skin(t,[[x,r],[x+.015,r]],dark)}
 skin(t,[[-.75,.005],[-.72,.062],[-.61,.106],[-.55,.111]],dark,32)
 const fan=group(t);fan.name="rotor"
 for(let j=0;j<32;j++){
 let a=tau*j/32
 add(fan,grid(4,2,(i,q)=>{let f=i/4,r=.09+.33*f,b=a+.41*f*f+.085*q;return[-.625-.067*f+.048*q,r*sin(b),r*cos(b)]}),dark)
 }
 if(prop){
 skin(t,[[-1.55,.002],[-1.43,.12],[-1.26,.169],[-.84,.17]],dark)
 for(let j=0;j<6;j++){let p=group(fan,-1.14);p.rotation.x=j*pi/3;spar(p,[[.09,-.06,.06,0,.04],[.75,-.048,.048,.046,.131],[1.29,-.027,.027,-.041,.098],[1.36,-.01,.01,-.08,.065]],dark);spar(p,[[1.3,-.025,.025,-.05,.097],[1.35,-.012,.012,-.08,.07]],accent)}
 }
}
export function plane(k=0,registration='PX-041'){
 const o=new T.Group(),color=['#ff722d','#3389ef','#dc444e','#00bfae'][k],accent=make(color,.2),ink=make(0x16213a,.38),shell=make(0xe7ecf5,.45,.26),alloy=metal(),dark=make(0x152034,.47,.32),glass=make(0x09254e,.55,.13)
 const r=[.446,.525,.428,.527][k],path=[[-5,.001,-.12],[-4.985,.14,-.12],[-4.94,.28,-.119],[-4.81,.49,-.108],[-4.63,.655,-.079],[-4.41,.75,-.044],[-4.05,.937,-.008],[-3.73,.995,0],[-3.28,1,0],[2.4,1,0],[2.95,.98,.012],[3.4,.88,.055],[4,.63,.163],[4.5,.355,.269],[4.93,.128,.298],[5,.035,.295]]
 skin(o,path.map(([x,d,y])=>[x,d*r,y]),paint(k,color,registration),80)
 function surface(x,a){let i=path.findIndex(v=>v[0]>=x),[l,u,b]=path[i-1],[h,v,c]=path[i],f=(x-l)/(h-l),z=(u+(v-u)*f)*r+.009;return [x,b+f*(c-b)+z*cos(a),z*sin(a)]}
 for(let sign of [1,-1]){
 let g=group(o);g.scale.z=sign
 if(k===0){
   const rim=grid(28,9,(i,j)=>{
     const u=i/28,v=j/9,a=1.39*u*(1-.23*v)
     const x=-4.60+.565*u*u+.18*v
     const pt=surface(x,a)
     return [x,pt[1]-.002*Math.cos(a),pt[2]-.002*Math.sin(a)]
   })
   add(g,rim,make(0x111926,.24,.32))
 }
 for(let [x1,x2,a,b] of [[-4.55,-4.465,.026,.71],[-4.465,-4.25,.76,1.10],[-4.25,-4.025,1.142,1.31]]){
 add(g,grid(8,4,(i,j)=>surface(x1+(x2-x1)*i/8+.154*j/4,(a+(b-a)*i/8)*(1-.23*j/4))),glass)
 }
 const h=k===3?.32:-.19,b=5*profiles[k].span/profiles[k].length-(k===3?0:.17),sw=[2.32,1.98,2.85,.55][k]
 let wing=group(g,0,h)
 const wingSec=[[.18,-1.03,1.85,0,.188],[1.55,-.3*sw,1.72,.047,.128],[b-.58,sw-.68,sw+.13,.314,.063],[b,sw,sw+.41,.43,.03]]
 if(k===2){wingSec[0]=[.15,-1.34,1.33,0,.16];wingSec[1]=[1.52,-.24,1.77,.06,.107]}
 if(k===3){wingSec[0]=[.18,-1.43,.34,0,.17];wingSec[1]=[2,-1.24,.26,.115,.128];wingSec[2]=[4,-.62,.22,.3,.067];wingSec[3]=[b,-.35,.17,.37,.03]}
 let wmat=make(0xffffff,.43,.37)
 wmat.map=tex(768,1024,(c,w,h)=>{c.fillStyle='#cdd5df';c.fillRect(0,0,w,h);c.fillStyle='#eef2f7';c.fillRect(10,0,98,h);c.fillStyle='#78859b';c.fillRect(0,0,24,h);c.fillStyle='#adb9c7';c.fillRect(139,0,380,h);c.strokeStyle='#38445999';c.lineWidth=2;for(let i of [25,112,128,527,566,690])c.strokeRect(i,0,1,h);for(let j=0;j<h;j+=88)c.strokeRect(564,j,206,2);for(let j=0;j<h;j+=157)c.strokeRect(0,j,w,1)})
 spar(wing,wingSec,wmat)
 let [z,x,y,j]=wingSec.at(-1)
 if(k===0){
 spar(wing,[wingSec.at(-1),[z+.07,x+.066,y+.024,j+.046,.028],[z+.122,x+.178,y+.089,j+.149,.020],[z+.16,x+.345,y+.162,j+.36,.012],[z+.17,x+.469,y+.184,j+.534,.005]],ink)
 spar(wing,[[z+.157,x+.333,y+.16,j+.35,.013],[z+.17,x+.468,y+.187,j+.535,.007]],accent)
 }else if(k!==3){spar(wing,[wingSec.at(-1),[z+.08,x+.06,y+.023,j+.065,.032],[z+.16,x+.37,y+.194,j+.53,.019]],ink);spar(wing,[[z+.16,x+.37,y+.194,j+.53,.019],[z+.17,x+.405,y+.21,j+.6,.009]],accent)}
 let tail=group(g,0,k===3||k===2?1.83:.27)
 spar(tail,[[.04,3.49,4.76,0,.11],[1.96,4.65,5.03,.20,.026]],shell)
 for(let z of [1.33,2.25,3.15]){
 let p=group(wing,k===3?.15:1.66+(z-1.33)*.23,-.1+.11*(z-1.33),z)
 skin(p,[[-.31,.012],[0,.069],[.44,.051],[.57,.009]],alloy,12)
 }
 let local=k===2?[[2.99,.162,.779,.58]]:k===3?[[-1.25,.059,1.65,.69]]:k===1?[[-1.18,-.58,1.54,.724]]:[[-1.11,-.525,1.42,.575]]
 for(let [x,y,z,s] of local){
 let p=group(g,x,y,z)
 if(k===2){spar(g,[[.3,2.49,3.44,.11,.081],[.75,2.83,3.54,.16,.067]],alloy)}
 else {let mount=group(p,0,.15);mount.rotation.x=-pi/2;spar(mount,[[0,-.55,1.32,0,.078],[.19,-.43,1.39,0,.076],[.36,.51,1.51,0,.06]],alloy)}
 turbine(p,s,k===1?ink:shell,dark,alloy,accent,k===3)
 if(k===3)skin(p,[[.3,.31],[.84,.266],[1.56,.182],[1.92,.03]],shell)
 else {
  let bezel=group(p);bezel.scale.setScalar(s)
  skin(bezel,[[-.825,.507],[-.78,.511]],accent,64)
  for(let m=0;m<36;m++){
   const a=tau*m/36
   add(bezel,new T.SphereGeometry(.007,5,4),dark,-.755,.51*cos(a),.51*sin(a))
  }
 }
 }
 let lamp=add(g,new T.SphereGeometry(.039,12,8),new T.MeshBasicMaterial({color:sign===1?0xff351d:0x39ffbc}),sw+.09,h+.46,b);lamp.name="beacon"
 }
 let fin=group(o,0,.27);fin.rotation.x=-pi/2
 const peak=k===2||k===3?1.59:k===1?1.78:1.52
 let fm=make(0xffffff,.36)
 fm.map=tex(512,512,(c,w,h)=>{c.fillStyle='#182135';c.fillRect(0,0,w,h);c.fillStyle=color;c.beginPath();c.moveTo(0,512);c.lineTo(510,160);c.lineTo(512,512);c.fill();for(let i=0;i<3;i++){c.fillStyle='#fff';c.beginPath();c.moveTo(30+i*88,320);c.lineTo(192+i*88,133);c.lineTo(255+i*88,133);c.lineTo(93+i*88,320);c.fill()}})
 spar(fin,[[.01,2.74,4.8,0,.124],[.39,3.51,4.89,0,.089],[peak,4.39,5.017,0,.049],[peak+.039,4.47,5,0,.021]],fm)
 for(let x of [-2.32,.79,1.46]){
   const antenna=group(o,x,r-.01,0);antenna.rotation.x=-pi/2
   spar(antenna,[[.0,-.082,.077,0,.018],[.127,.03,.069,0,.007]],shell)
 }
 return o
}
export function setup(canvas){
 const engine=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})
 engine.toneMapping=T.ACESFilmicToneMapping;engine.toneMappingExposure=1.08;engine.setClearColor(0,0)
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(29,1,.05,140)
 let pm=new T.PMREMGenerator(engine),room=new RoomEnvironment()
 scene.environment=pm.fromScene(room,.04).texture;room.dispose();pm.dispose();scene.environmentIntensity=.44
 const light=(v,c,i)=>{let a=new T.DirectionalLight(c,i);a.position.set(...v);scene.add(a);return a}
 light([-3,6,4],0xfff4df,1.62); light([2,1,-5],0xd5ebff,3.46);light([-2,-1,1],0xa0bffa,.32)
 return {engine,scene,cam}
}
export {make,add,group,skin,metal,grid,T}



