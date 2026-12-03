import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
let child: ReturnType<typeof spawn>, dir: string, base: string;
test.describe.configure({mode:'serial'});
test.beforeAll(async () => {
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-revisions-'));
  const s=net.createServer(); await new Promise<void>(r=>s.listen(0,'127.0.0.1',r));
  const port=(s.address() as net.AddressInfo).port; await new Promise<void>(r=>s.close(()=>r()));
  base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:dir,PORT:String(port),ADMIN_KEY:'test-key'},stdio:'pipe'});
  await expect.poll(async()=>fetch(base+'/api/auth').then(r=>r.status).catch(()=>0)).toBe(200);
});
test.afterAll(async()=>{ child?.kill('SIGTERM'); await new Promise(r=>child?.once('exit',r)); fs.rmSync(dir,{recursive:true,force:true}); });
const call=(url:string,body?:unknown,method='POST',key='test-key')=>fetch(base+url,{method,headers:{'Content-Type':'application/json','x-admin-key':key},body:body===undefined?undefined:JSON.stringify(body)});
test('stale_patch_returns_409_without_overwrite',async()=>{
 const c=await call('/api/weddings',{slug:'revision-test',template:'thu-tay',inviteText:'Gốc',slideshow:{keep:true}}); expect(c.ok).toBeTruthy();
 const w=await c.json(); expect(w.schemaVersion).toBe(2); expect(w.revision).toBe(0);
 const a=await call('/api/weddings/revision-test',{baseRevision:0,changes:{inviteText:'Mời bạn tới dự'}},'PATCH'); expect(a.status).toBe(200);
 const b=await call('/api/weddings/revision-test',{baseRevision:0,changes:{slideshow:{other:true}}},'PATCH'); expect(b.status).toBe(409); expect((await b.json()).revision).toBe(1);
 const disk=JSON.parse(fs.readFileSync(path.join(dir,'db.json'),'utf8')); expect(disk.weddings['revision-test'].inviteText).toBe('Mời bạn tới dự'); expect(disk.weddings['revision-test'].slideshow).toEqual({keep:true});
});
test('public_client_cannot_mutate_admin_data',async()=>{
 const r=await call('/api/weddings/revision-test',{baseRevision:1,changes:{inviteText:'Hỏng'}},'PATCH',''); expect(r.status).toBe(401);
 expect((await fetch(base+'/api/weddings/revision-test')).status).toBe(200);
 expect((await call('/api/public/revision-test/wishes',{name:'Khách',message:'Chúc mừng'},'POST','')).status).not.toBe(401);
});
test('patch_rejects_immutable_fields_and_unsafe_put',async()=>{
 for(const changes of [{views:999},{slug:'evil'},{revision:88},{__proto__:{polluted:true}},{unknown:'x'}]) {
   if(!Object.keys(changes).length) continue;
   expect((await call('/api/weddings/revision-test',{baseRevision:1,changes},'PATCH')).status).toBe(400);
 }
 expect((await call('/api/weddings/revision-test',{inviteText:'stale'},'PUT')).status).toBe(428);
});
test('guest_updates_keep_latest_open_counters',async()=>{
 const first=await call('/api/weddings/revision-test/guests',[{name:'Nguyễn Ánh',side:'bride',code:'anh'}],'PUT'); const guests=await first.json();
 await call('/api/public/revision-test/open',{g:'anh'},'POST','');
 const res=await call('/api/weddings/revision-test/guests',guests,'PUT'); const saved=await res.json(); expect(saved[0].openCount).toBe(1); expect(saved[0].lastOpenedAt).toBeTruthy();
});
test('saved_means_persisted_and_write_errors_do_not_change_revision',async()=>{
 const file=path.join(dir,'db.json'); const original=fs.readFileSync(file,'utf8'); fs.renameSync(file,file+'.saved'); fs.mkdirSync(file);
 try { expect((await call('/api/weddings/revision-test',{baseRevision:1,changes:{inviteText:'Không lưu'}},'PATCH')).status).toBe(500); const w=await (await fetch(base+'/api/weddings/revision-test')).json(); expect(w.revision).toBe(1); expect(w.inviteText).toBe('Mời bạn tới dự'); }
 finally {fs.rmdirSync(file);fs.renameSync(file+'.saved',file);}
 expect(JSON.parse(fs.readFileSync(file,'utf8'))).toEqual(JSON.parse(original));
});

test('personal_media_library_is_admin_only_and_contains_uploaded_files',async()=>{
 expect((await fetch(base+'/api/media')).status).toBe(401);
 const res=await fetch(base+'/api/upload?ext=png',{method:'POST',headers:{'content-type':'image/png','x-admin-key':'test-key'},body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGYoAAAAASUVORK5CYII=','base64')});expect(res.ok).toBeTruthy();const upload=await res.json();
 const library=await (await call('/api/media',undefined,'GET')).json();expect(library.find((item:any)=>item.url===upload.url)).toMatchObject({type:'image',bytes:68});expect(library.every((item:any)=>item.url.startsWith('/uploads/')&&!item.name.includes('/'))).toBeTruthy();
});
