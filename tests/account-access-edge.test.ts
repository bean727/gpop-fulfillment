import {readFileSync} from 'node:fs';import {runInNewContext} from 'node:vm';import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';import {expect,it} from 'vitest';
const code=transpileModule(readFileSync(new URL('../supabase/functions/manage-account/index.ts',import.meta.url),'utf8').replace(/^import .*?;\s*/,''),{compilerOptions:{module:ModuleKind.None,target:ScriptTarget.ES2022}}).outputText;
const target='10000000-0000-0000-0000-000000000002';
function server(admin=true,blocked=false){let handler:any;const changes:any[]=[],events:any[]=[];
 const service={rpc:async(name:string,args:any)=>{events.push({name,args});return {error:blocked?Error('Blocked'):null};},auth:{admin:{updateUserById:async(id:string,value:any)=>{changes.push({id,value});return {error:null};}}}};
 const user={auth:{getUser:async()=>({data:{user:{id:'actual-actor'}},error:null})},rpc:async()=>({data:admin,error:null})};
 runInNewContext(code,{Deno:{env:{get:(key:string)=>({SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service'}[key])},serve:(h:any)=>handler=h},createClient:(_url:string,key:string)=>key==='service'?service:user,Response,Request});
 return {changes,events,request:(body:any,auth=true)=>handler(new Request('https://test.supabase.co/functions/v1/manage-account',{method:'POST',headers:auth?{Authorization:'Bearer session','Content-Type':'application/json'}:{},body:JSON.stringify(body)}))};
}
it('requires a verified administrator before any password update',async()=>{
 const denied=server(false);expect((await denied.request({action:'set_password',user_id:target,password:'NewPassword123'})).status).toBe(403);expect(denied.changes).toHaveLength(0);
 expect((await server().request({},false)).status).toBe(401);
});
it('changes only the requested password through the server and never includes it in responses or audit details',async()=>{
 const s=server(),response=await s.request({action:'set_password',user_id:target,password:'NewPassword123',actor:'forged'});
 expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true});
 expect(s.changes).toEqual([{id:target,value:{password:'NewPassword123'}}]);expect(JSON.stringify(s.events)).not.toContain('NewPassword123');expect(s.events[0].args.actor).toBe('actual-actor');expect(s.events.map(e=>e.args.event)).toEqual(['password_change_attempt','password_changed']);
});
it('rejects weak inputs and stops blocked account changes before reaching the auth service',async()=>{
 const s=server();expect((await s.request({action:'set_password',user_id:target,password:'short'})).status).toBe(400);expect(s.changes).toHaveLength(0);
 const blocked=server(true,true);expect((await blocked.request({action:'set_password',user_id:target,password:'NewPassword123'})).status).toBe(403);expect(blocked.changes).toHaveLength(0);
});
