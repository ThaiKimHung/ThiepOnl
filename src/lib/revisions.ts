import { normalize } from './defaults';
import type { PatchRequest, WeddingData, WeddingPatch } from './types';
export type DraftStatus = 'loading'|'saved'|'dirty'|'saving'|'conflict'|'error';
export interface DraftSnapshot { data: WeddingData|null; status: DraftStatus; error: Error|null }
export interface DraftApi {get(slug:string):Promise<WeddingData>;patch(slug:string,r:PatchRequest):Promise<WeddingData>}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const IMMUTABLE=new Set(['slug','revision','createdAt','updatedAt','schemaVersion','views']);
export class WeddingDraftStore {
 private snapshot:DraftSnapshot={data:null,status:'loading',error:null};
 private baseline:WeddingData|null=null;
 private changes:WeddingPatch={};
 private listeners=new Set<()=>void>();
 private timer:ReturnType<typeof setTimeout>|undefined;
 private loading:Promise<void>|null=null;
 private saving:Promise<WeddingData>|null=null;
 private disposed=false;
 constructor(readonly slug:string,private remote:DraftApi,private delay=650){}
 getSnapshot=()=>this.snapshot;
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
 private emit(patch:Partial<DraftSnapshot>){this.snapshot={...this.snapshot,...patch};this.listeners.forEach(l=>l());}
 private data(){return this.baseline?normalize({...this.baseline,...this.changes}):null;}
 load=async()=>{
  if(this.loading)return this.loading;
  // Đã có dữ liệu sạch (mở lại trang): tải lại ngầm, mất mạng thì vẫn dùng bản đang có.
  const before=this.baseline,quiet=!!before&&this.snapshot.status==='saved';
  this.loading=(async()=>{try{
   const fresh=normalize(await this.remote.get(this.slug));
   // Trong lúc chờ mà đã lưu xong bản mới hơn thì không lùi về bản vừa tải.
   if(this.baseline!==before)return;
   this.baseline=fresh;this.emit({data:this.data(),status:Object.keys(this.changes).length?'dirty':'saved',error:null});
  }catch(e){if(!quiet)this.emit({status:'error',error:e as Error});}finally{this.loading=null;}})();return this.loading;
 };
 edit=(patch:WeddingPatch|((w:WeddingData)=>WeddingData))=>{
  const current=this.snapshot.data;if(!current)return;
  const next=typeof patch==='function'?patch(current):{...current,...patch};
  for(const [key,value] of Object.entries(next)) {
   if(IMMUTABLE.has(key)||same(value,current[key as keyof WeddingData]))continue;
   (this.changes as Record<string,unknown>)[key]=value;
  }
  this.emit({data:this.data(),status:this.snapshot.status==='conflict'?'conflict':'dirty',error:this.snapshot.status==='conflict'?this.snapshot.error:null});
  clearTimeout(this.timer);if(this.snapshot.status!=='conflict')this.timer=setTimeout(()=>{void this.flush().catch(()=>{});},this.delay);
 };
 flush=():Promise<WeddingData>=>{
  clearTimeout(this.timer);
  if(this.saving)return this.saving;
  if(this.snapshot.status==='conflict')return Promise.reject(this.snapshot.error||new Error('Cần giải quyết xung đột trước khi lưu'));
  this.saving=this.saveLoop().finally(()=>{this.saving=null;});return this.saving;
 };
 private async saveLoop():Promise<WeddingData>{
  if(!this.baseline){await this.load();if(!this.baseline)throw this.snapshot.error||new Error('Chưa tải được thiệp');}
  let rebases=0;
  while(Object.keys(this.changes).length){
   const sent={...this.changes};const before=this.baseline!;this.emit({status:'saving',error:null});
   try {
    const saved=normalize(await this.remote.patch(this.slug,{baseRevision:before.revision,changes:sent}));
    for(const key of Object.keys(sent) as (keyof WeddingPatch)[])if(same(this.changes[key],sent[key]))delete this.changes[key];
    this.baseline=saved;this.emit({data:this.data(),status:Object.keys(this.changes).length?'dirty':'saved',error:null});
   }catch(caught){
    const e=caught as Error&{status?:number;current?:WeddingData};
    if(e.status===409){
     let fresh:WeddingData;
     try{fresh=e.current?normalize(e.current):normalize(await this.remote.get(this.slug));}
     catch(reloadError){this.emit({status:'error',error:reloadError as Error});throw reloadError;}
     const overlap=Object.keys(this.changes).some(key=>!same(before[key as keyof WeddingData],fresh[key as keyof WeddingData])&&!same(this.changes[key as keyof WeddingPatch],fresh[key as keyof WeddingData]));
     if(!overlap&&++rebases<=3){this.baseline=fresh;this.emit({data:this.data()});continue;}
     this.emit({status:'conflict',error:new Error('Cùng một mục đã được sửa ở tab khác. Bản nháp vẫn được giữ; tải lại để dùng bản đã lưu.')});
    }else this.emit({status:'error',error:e});
    throw this.snapshot.error||e;
   }
  }
  this.emit({status:'saved',error:null});return this.baseline!;
 }
 reload=async()=>{if(this.saving)await this.saving.catch(()=>{});clearTimeout(this.timer);this.changes={};await this.load();};
 dispose(){this.disposed=true;clearTimeout(this.timer);this.listeners.clear();}
}
