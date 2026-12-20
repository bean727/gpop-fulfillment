import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.57.4';
const origins=(Deno.env.get('APP_ORIGINS')||'https://gpop-fulfillment.fakeacount77787.workers.dev,http://localhost:5173,http://127.0.0.1:5173').split(',').map(s=>s.trim());
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':origins.includes(origin)?origin:origins[0],'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS',Vary:'Origin'};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(origin&&!origins.includes(origin))return reply({error:'Origin not allowed'},403);
 try{
  const auth=req.headers.get('authorization');if(!auth?.startsWith('Bearer '))return reply({error:'Sign in first'},401);
  const url=Deno.env.get('SUPABASE_URL')!,client=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
  const {data:{user},error:authError}=await client.auth.getUser();if(authError||!user)return reply({error:'Invalid session'},401);
  const {data:admin,error:roleError}=await client.rpc('is_admin');if(roleError||!admin)return reply({error:'Administrator access required'},403);
  const payload=await req.json();
  if(payload.action!=='set_password'||typeof payload.user_id!=='string'||!/^[a-f0-9-]{36}$/i.test(payload.user_id))return reply({error:'Choose an account'},400);
  if(typeof payload.password!=='string'||payload.password.length<8||payload.password.length>128)return reply({error:'Use a password with 8 to 128 characters'},400);
  const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
  const event={actor:user.id,target_id:payload.user_id};
  const {error:blocked}=await service.rpc('account_password_event',{...event,event:'password_change_attempt'});if(blocked)return reply({error:blocked.message},403);
  const {error:changeError}=await service.auth.admin.updateUserById(payload.user_id,{password:payload.password});
  if(changeError)return reply({error:'Password could not be changed. Check the password requirements and try again.'},400);
  const {error:auditError}=await service.rpc('account_password_event',{...event,event:'password_changed'});
  return reply({ok:true,...(auditError?{notice:'Password changed. The completion log could not be saved; the attempt is recorded.'}:{})});
 }catch{return reply({error:'Account update failed. Try again.'},500);}
});
