import {test,expect} from '@playwright/test';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {execFileSync} from 'node:child_process';
import {buildSouvenir} from '../../server/souvenir.mjs';import {demoWedding} from '../../src/lib/defaults';
test('souvenir_packages_local_music_qr_fonts_and_rewrites_offline_links',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-souvenir-'));try{
 const w=demoWedding();w.music={enabled:true,src:'/music/pachelbel-canon.m4a',title:'Canon'};w.gift.groom={bankCode:'A',accountName:'Ánh',accountNumber:'0012',qrImage:'/uploads/qr.svg'};w.sections.gift=true;fs.writeFileSync(path.join(dir,'qr.svg'),'<svg xmlns="http://www.w3.org/2000/svg"/>');
 const zip=buildSouvenir(w,{rsvps:[],wishes:[],guests:[],photos:[],uploadsDir:dir,publicDir:path.resolve('public'),distDir:path.resolve('dist')});const file=path.join(dir,'souvenir.zip');fs.writeFileSync(file,zip);const entries=execFileSync('unzip',['-Z1',file],{encoding:'utf8'});expect(entries).toContain('nhac/pachelbel-canon.m4a');expect(entries).toContain('qr/qr.svg');
 const html=execFileSync('unzip',['-p',file,'MO-TRANG-KY-NIEM.html'],{encoding:'utf8'});expect(html).toContain('nhac/pachelbel-canon.m4a');expect(html).toContain('qr/qr.svg');expect(html).toContain('0012');expect(html).not.toContain('src="/uploads/');expect(html).not.toContain('src="/music/');expect(entries).not.toContain('job.json');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
