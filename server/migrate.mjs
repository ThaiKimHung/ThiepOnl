import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const account = () => ({bankCode:'',accountNumber:'',accountName:'',qrImage:''});
export function migrateWedding(w) {
 return {...w,schemaVersion:2,revision:Number.isSafeInteger(w.revision)&&w.revision>=0?w.revision:0,
 gift:{...w.gift,groom:{...account(),...w.gift?.groom},bride:{...account(),...w.gift?.bride}},
 sections:{...w.sections,gift:w.sections?.gift??false}};
}
export function migrateDatabase(input) {
 const db=structuredClone(input);db.weddings=Object.fromEntries(Object.entries(db.weddings||{}).map(([k,w])=>[k,migrateWedding(w)]));return db;
}
export function migrateFile(file) {
 const raw=fs.readFileSync(file,'utf8');const before=JSON.parse(raw);const after=migrateDatabase(before);
 if(JSON.stringify(before)===JSON.stringify(after))return {changed:false,backup:null};
 const backup=file+'.v1-backup-'+Date.now();fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);
 const tmp=file+'.migrate.tmp';fs.writeFileSync(tmp,JSON.stringify(after,null,1));fs.renameSync(tmp,file);return {changed:true,backup};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 const file=path.join(process.env.DATA_DIR||path.resolve('data'),'db.json');console.log(migrateFile(file));
}
