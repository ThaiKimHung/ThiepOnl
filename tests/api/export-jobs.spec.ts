import {test,expect} from '@playwright/test';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import net from 'node:net';import {spawn} from 'node:child_process';
let child:ReturnType<typeof spawn>,dir:string,base:string;
test.describe.configure({mode:'serial'});
test.beforeAll(async()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-export-'));const s=net.createServer();await new Promise<void>(r=>s.listen(0,'127.0.0.1',r));const port=(s.address() as net.AddressInfo).port;await new Promise<void>(r=>s.close(()=>r()));base=`http://127.0.0.1:${port}`;child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:dir,PORT:String(port),ADMIN_KEY:'test'},stdio:'pipe'});await expect.poll(()=>fetch(base+'/api/auth').then(r=>r.status).catch(()=>0)).toBe(200);await req('/api/weddings',{slug:'exports',template:'thu-tay',slideshow:{scenes:[{id:'s',layout:'text',duration:2,text:{title:'Chúc mừng'},photos:[],transition:'fade',motion:'still'}],aspect:'16:9',music:{src:''}}});});
test.afterAll(async()=>{child?.kill('SIGTERM');await new Promise(r=>child.once('exit',r));fs.rmSync(dir,{recursive:true,force:true});});
const req=(url:string,body?:unknown,method='POST',key='test')=>fetch(base+url,{method,headers:{'content-type':'application/json','x-admin-key':key},body:body===undefined?undefined:JSON.stringify(body)});
const request={kind:'slideshow',baseRevision:0,resolution:'720p',aspect:'16:9'};
test('export_rejects_stale_revision_and_unsafe_inputs',async()=>{
 expect((await req('/api/weddings/exports/exports',{...request,baseRevision:5})).status).toBe(409);
 for(const unsafe of [{resolution:'9999p'},{aspect:'../../etc/passwd'},{kind:'shell'},{audio:'https://evil.invalid/music'},{durationSeconds:-1}])expect((await req('/api/weddings/exports/exports',{...request,...unsafe})).status).toBe(400);
});
test('exports_require_admin_and_private_snapshot_token',async()=>{
 expect((await req('/api/weddings/exports/exports',request,'POST','')).status).toBe(401);
 const res=await req('/api/weddings/exports/exports',request);expect(res.status).toBe(202);const job=await res.json();
 expect((await fetch(base+`/api/exports/${job.id}`)).status).toBe(401);
 expect((await fetch(base+`/api/internal/exports/${job.id}/snapshot`)).status).toBe(401);
 expect((await req(`/api/exports/${job.id}/file`,undefined,'GET')).status).toBe(409);
 expect((await req(`/api/exports/${job.id}/cancel`)).status).toBe(200);
});
test('queued_job_cancellation_is_persisted_and_cannot_download',async()=>{
 const first=await (await req('/api/weddings/exports/exports',{...request,durationSeconds:2})).json();
 const second=await (await req('/api/weddings/exports/exports',{...request,durationSeconds:2})).json();
 expect(second.status).toBe('queued');expect((await req(`/api/exports/${second.id}/cancel`)).status).toBe(200);
 const state=await (await req(`/api/exports/${second.id}`,undefined,'GET')).json();expect(state.status).toBe('cancelled');expect(fs.existsSync(path.join(dir,'exports',second.id,'output.mp4'))).toBeFalsy();
 await req(`/api/exports/${first.id}/cancel`);
});
