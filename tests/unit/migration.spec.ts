import { test, expect } from '@playwright/test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
test('old_wedding_migrates_without_loss',async()=>{
 const { migrateDatabase }=await import('../../server/migrate.mjs');
 const input={weddings:{test:{slug:'test',template:'sen-hong',groom:{name:'Nguyễn Ánh'},slideshow:{a:1},led:{scene:'lake'},extension:{private:true}}},guests:{test:[{id:'g',openCount:8,lastOpenedAt:'2026-12-01'}]},wishes:[],rsvps:[]};
 const copy=structuredClone(input); const once=migrateDatabase(input); expect(input).toEqual(copy); expect(once.weddings.test).toMatchObject({...input.weddings.test,schemaVersion:2,revision:0,gift:{groom:{qrImage:''},bride:{qrImage:''}}}); expect(migrateDatabase(once)).toEqual(once); expect(once.guests).toEqual(copy.guests);
});
test('explicit_migration_keeps_exact_backup',async()=>{
 const { migrateFile }=await import('../../server/migrate.mjs'); const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-migrate-'));const file=path.join(dir,'db.json');const input='{"weddings":{"a":{"slug":"a","template":"sen-hong"}}}';fs.writeFileSync(file,input);
 try {const result=migrateFile(file);expect(fs.readFileSync(result.backup,'utf8')).toBe(input);expect(JSON.parse(fs.readFileSync(file,'utf8')).weddings.a.schemaVersion).toBe(2); expect(migrateFile(file).changed).toBe(false);} finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('first_edit_of_legacy_database_keeps_exact_input_backup',async()=>{
 const {createStore}=await import('../../server/store.mjs');const {applyPatch}=await import('../../server/revisions.mjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-first-edit-'));const raw='{"weddings":{"old":{"slug":"old","template":"sen-hong","inviteText":"Ban đầu"}},"guests":{"old":[]}}';fs.writeFileSync(path.join(dir,'db.json'),raw);
 try{const store=createStore(dir);store.transaction(db=>{db.weddings.old=applyPatch(db.weddings.old,{baseRevision:0,changes:{inviteText:'Đã sửa'}})});const backups=fs.readdirSync(dir).filter(n=>n.includes('v1-backup'));expect(backups).toHaveLength(1);expect(fs.readFileSync(path.join(dir,backups[0]),'utf8')).toBe(raw);expect(store.db.weddings.old.revision).toBe(1);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
