import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {renderJob} from './worker.mjs';import {outputSize} from './ffmpeg.mjs';
const terminal=new Set(['done','cancelled','error']);
export function createExportManager({dataDir,root,uploads,origin}){
 const base=path.join(dataDir,'exports');fs.mkdirSync(base,{recursive:true});const jobs=new Map();let active=null,closing=false;
 const persist=j=>{const tmp=path.join(j.dir,'job.json.tmp');fs.writeFileSync(tmp,JSON.stringify({id:j.id,kind:j.kind,status:j.status,progress:j.progress,error:j.error,fileName:j.fileName,createdAt:j.createdAt,completedAt:j.completedAt},null,2));fs.renameSync(tmp,path.join(j.dir,'job.json'));};
 // Keep completed artifacts seven days, clear abandoned intermediate files at startup.
 for(const name of fs.readdirSync(base)){if(!/^[a-f0-9]{32}$/.test(name))continue;const dir=path.join(base,name);try{const saved=JSON.parse(fs.readFileSync(path.join(dir,'job.json'),'utf8'));if(terminal.has(saved.status)&&Date.now()-Date.parse(saved.completedAt||saved.createdAt)>7*86400000){fs.rmSync(dir,{recursive:true,force:true});continue;}const j={...saved,dir};if(!terminal.has(j.status)){j.status='error';j.error='Xuất bị gián đoạn khi máy chủ khởi động lại. Hãy xuất lại.';j.completedAt=new Date().toISOString();persist(j);}
  // Lần chạy trước có thể chết trước khi dọn: xoá snapshot (bản sao dữ liệu thiệp), nhạc tạm, MP4 dở; job chưa done thì không giữ output.mp4.
  for(const f of ['output.part.mp4','snapshot.json','audio.wav',...(j.status==='done'?[]:['output.mp4'])]){try{fs.unlinkSync(path.join(dir,f));}catch{}}jobs.set(j.id,j);}catch{}}
 function publicJob(j){return {id:j.id,kind:j.kind,status:j.status,progress:j.progress,...(j.fileName?{fileName:j.fileName,fileUrl:`/api/exports/${j.id}/file`}:{}),...(j.error?{error:j.error}:{})};}
 async function pump(){
  if(active||closing)return;const j=[...jobs.values()].find(j=>j.status==='queued');if(!j)return;
  active=j;j.status='running';j.controller=new AbortController();persist(j);
  try{await renderJob(j,{origin,token:j.token,dir:j.dir,root,uploads,signal:j.controller.signal,onProgress:p=>{j.progress=p;if(j.status==='running')persist(j);}});if(j.status==='running'){j.status='done';j.progress=1;j.fileName=`${j.kind}-${j.wedding.slug}.mp4`;}}
  // Chỉ ghi lỗi khi job còn running: không đè trạng thái huỷ hoặc lỗi "gián đoạn" do shutdown() đặt.
  catch(e){if(j.status==='running'){j.status='error';j.error=String(e.message||e);}}
  finally{j.completedAt=new Date().toISOString();j.token=null;persist(j);delete j.wedding;try{fs.unlinkSync(path.join(j.dir,'snapshot.json'));}catch{}if(j.status!=='done'){try{fs.unlinkSync(path.join(j.dir,'output.mp4'));}catch{}}active=null;if(!closing)setImmediate(pump);}
 }
 function create(wedding,input){
  const allowed=new Set(['kind','baseRevision','resolution','aspect','durationSeconds']);
  if(!input||typeof input!=='object'||Object.keys(input).some(k=>!allowed.has(k)))throw Object.assign(new Error('Thông số xuất không hợp lệ'),{status:400});
  const kind=input.kind,resolution=input.resolution,aspect=input.aspect;
  if(!['slideshow','led'].includes(kind)||!['720p','1080p','2k','4k'].includes(resolution)||!(kind==='slideshow'?['16:9','9:16','1:1']:['16:9','9:16','4:3','21:9','stage3']).includes(aspect))throw Object.assign(new Error('Loại hoặc kích thước video không hợp lệ'),{status:400});
  if(input.baseRevision!==(wedding.revision||0))throw Object.assign(new Error('Thiệp đã thay đổi. Hãy lưu và thử lại.'),{status:409});
  let duration=kind==='led'?20:(wedding.slideshow?.scenes||[]).filter(s=>!s.hidden).reduce((n,s)=>n+Math.max(0,Number(s.duration)||0),0);
  if(input.durationSeconds!==undefined){if(!Number.isFinite(input.durationSeconds)||input.durationSeconds<=0||input.durationSeconds>120)throw Object.assign(new Error('Thời lượng mỗi lần xuất phải lớn hơn 0 và không quá 120 giây'),{status:400});duration=input.durationSeconds;}
  if(!Number.isFinite(duration)||duration<=0||duration>1800)throw Object.assign(new Error('Trình chiếu phải có cảnh, tối đa 30 phút mỗi lần xuất'),{status:400});
  if([...jobs.values()].filter(j=>!terminal.has(j.status)).length>=10)throw Object.assign(new Error('Hàng đợi đang đầy; chờ hoặc hủy lần xuất trước'),{status:429});
  const id=crypto.randomBytes(16).toString('hex'),dir=path.join(base,id);fs.mkdirSync(dir);
  const j={id,dir,kind,status:'queued',progress:0,token:crypto.randomBytes(32).toString('hex'),wedding:structuredClone(wedding),request:structuredClone(input),size:outputSize(resolution,aspect),durationSeconds:Math.ceil(duration*30)/30,createdAt:new Date().toISOString()};
  jobs.set(id,j);fs.writeFileSync(path.join(dir,'snapshot.json'),JSON.stringify(j.wedding));persist(j);setImmediate(pump);return publicJob(j);
 }
 function cancel(id){const j=jobs.get(id);if(!j)return null;if(!terminal.has(j.status)){j.status='cancelled';j.controller?.abort();j.token=null;j.completedAt=new Date().toISOString();persist(j);if(j!==active){delete j.wedding;try{fs.unlinkSync(path.join(j.dir,'snapshot.json'));}catch{}}}return publicJob(j);}
 return {create,get:id=>{const j=jobs.get(id);return j?publicJob(j):null;},cancel,
  snapshot(id,token){const j=jobs.get(id);return j?.status==='running'&&j.token&&token===j.token?{wedding:j.wedding,request:j.request,size:j.size}:null;},
  file(id){const j=jobs.get(id);return j?.status==='done'?{path:path.join(j.dir,'output.mp4'),name:j.fileName}:null;},
  shutdown(){closing=true;for(const j of jobs.values())if(!terminal.has(j.status)){j.controller?.abort();j.status='error';j.error='Xuất bị gián đoạn do máy chủ dừng. Hãy xuất lại.';persist(j);}}
 };
}
