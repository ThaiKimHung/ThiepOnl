import { test, expect } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';
test('draft_rebases_disjoint_changes_but_keeps_same_branch_conflicts',async()=>{
 const { WeddingDraftStore }=await import('../../src/lib/revisions');
 let server=demoWedding();server.slug='draft';
 const remote={get:async()=>structuredClone(server),patch:async(_slug:string,request:any)=>{
  if(request.baseRevision!==server.revision)throw Object.assign(new Error('conflict'),{status:409,current:structuredClone(server)});
  server={...server,...request.changes,revision:server.revision+1};return structuredClone(server);
 }};
 const draft=new WeddingDraftStore('draft',remote,100000);await draft.load(); draft.edit({inviteText:'Của tôi'});server={...server,revision:1,led:{title:'Mới'}};await draft.flush();expect(server.inviteText).toBe('Của tôi');expect(server.led).toEqual({title:'Mới'});expect(draft.getSnapshot().status).toBe('saved');
 draft.edit({inviteText:'Bản nháp'});server={...server,revision:3,inviteText:'Của tab khác'};await expect(draft.flush()).rejects.toThrow();expect(draft.getSnapshot().status).toBe('conflict');expect(draft.getSnapshot().data?.inviteText).toBe('Bản nháp');expect(server.inviteText).toBe('Của tab khác');draft.dispose();
});
test('network_errors_keep_draft_and_edits_during_save_are_queued',async()=>{
 const {WeddingDraftStore}=await import('../../src/lib/revisions');let server=demoWedding();let failing=true;
 const draft=new WeddingDraftStore('draft',{get:async()=>server,patch:async(_s:string,r:any)=>{if(failing)throw new Error('Mất mạng');await new Promise(r=>setTimeout(r,20));server={...server,...r.changes,revision:server.revision+1};return server;}},100000);
 await draft.load();draft.edit({inviteText:'Một'});await expect(draft.flush()).rejects.toThrow('Mất mạng');expect(draft.getSnapshot().data?.inviteText).toBe('Một');expect(draft.getSnapshot().status).toBe('error');failing=false;const pending=draft.flush();draft.edit({inviteText:'Hai'});await pending;expect(server.inviteText).toBe('Hai');expect(draft.getSnapshot().status).toBe('saved');draft.dispose();
});
test('network_failure_during_conflict_reload_keeps_recoverable_draft',async()=>{
 const {WeddingDraftStore}=await import('../../src/lib/revisions');let calls=0;
 const d=new WeddingDraftStore('draft',{get:async()=>{if(calls++)throw new Error('Mất mạng khi tải lại');return demoWedding();},patch:async()=>{throw Object.assign(new Error('Xung đột'),{status:409});}},100000);
 await d.load();d.edit({inviteText:'Giữ nguyên bản nháp'});await expect(d.flush()).rejects.toThrow();expect(d.getSnapshot().status).toBe('error');expect(d.getSnapshot().data?.inviteText).toBe('Giữ nguyên bản nháp');d.dispose();
});
