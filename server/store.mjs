// Writes are synchronous and atomic: a successful API response means the file is durable.
import fs from 'node:fs';
import path from 'node:path';
const EMPTY={weddings:{},guests:{},rsvps:[],wishes:[],photos:[]};
export function createStore(dir) {
 fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,'db.json');let db=structuredClone(EMPTY);
 if(fs.existsSync(file)) {
  try {db={...structuredClone(EMPTY),...JSON.parse(fs.readFileSync(file,'utf8'))};}
  catch(e) {fs.copyFileSync(file,file+'.broken-'+Date.now());throw new Error('Dữ liệu bị hỏng; đã sao lưu. Không khởi tạo đè dữ liệu.',{cause:e});}
 }
 let persisted=structuredClone(db);let legacyBackupCreated=false;
 function commit(next) {
  const tmp=file+'.tmp';let fd;
  try {
   if(!legacyBackupCreated&&fs.existsSync(file)&&Object.entries(persisted.weddings).some(([slug,w])=>w.schemaVersion!==2&&next.weddings[slug]?.schemaVersion===2)){fs.copyFileSync(file,file+'.v1-backup-'+Date.now(),fs.constants.COPYFILE_EXCL);legacyBackupCreated=true;}
   fd=fs.openSync(tmp,'w');fs.writeFileSync(fd,JSON.stringify(next,null,1));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(tmp,file);db=next;persisted=structuredClone(next);}
  catch(e) {if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(tmp)}catch{}db=structuredClone(persisted);throw e;}
 }
 function save(){commit(db);}
 function transaction(fn){const next=structuredClone(db);const result=fn(next);commit(next);return result;}
 return {get db(){return db;},save,transaction};
}
