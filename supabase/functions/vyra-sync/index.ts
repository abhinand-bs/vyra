// Private, single-operator simulation gateway. The deployment sets the verifier,
// never the raw operator token. Refuse access if no verifier is configured.
const verifier = Deno.env.get('VYRA_OPERATOR_SHA256') || 'DEPLOYMENT_DIGEST';
const json = (x:unknown, status=200)=> Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
  const token=req.headers.get('X-Vyra-Token') || '';
  if(!/^[a-f0-9]{64}$/.test(verifier)||token.length<32||token.length>160) return json({error:'Unauthorized'},401);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
  if(!hash.every((b,i)=>b===parseInt(verifier.slice(2*i,2*i+2),16)))return json({error:'Unauthorized'},401);
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!key)return json({error:'Missing configuration'},503);
  const headers={'apikey':key,'Authorization':'Bearer '+key,'Content-Type':'application/json','Prefer':'return=representation'};
  const base=Deno.env.get('SUPABASE_URL')+'/rest/v1/vyra_fleet';
  try {
    if(req.method==='GET'){
      const r=await fetch(base+'?select=tail,rev,payload&limit=120',{headers});
      return r.ok?json(await r.json()):json({error:'Read failed'},502);
    }
    if(req.method!=='POST')return json({error:'Method'},405);
    const text=await req.text();
    if(text.length>180000)return json({error:'Size'},413);
    const {tail,rev,payload}=JSON.parse(text);
    if(!/^PX-[0-9]{3}$/.test(tail)||!Number.isSafeInteger(rev)||rev<1||payload.rev!==rev||
       !Array.isArray(payload.log)||payload.log.length>100||typeof payload.bays!=='object')return json({error:'Document'},400);
    const r=await fetch(base+(rev===1?'':'?tail=eq.'+tail+'&rev=eq.'+(rev-1)),{
      method:rev===1?'POST':'PATCH',headers,body:JSON.stringify({tail,rev,payload})});
    if(!r.ok)return json({error:'Change refused'},r.status===409?409:400);
    const rows=await r.json();
    return rows.length===1?json([{tail,rev}]):json({error:'Revision'},409);
  }catch{return json({error:'Gateway error'},502)}
});
