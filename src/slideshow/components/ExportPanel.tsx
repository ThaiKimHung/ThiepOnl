import { useEffect, useState } from 'react';
import { adminKey } from '../../lib/api';
import type { Resolution } from '../types';

export interface ExportJob { id: string; status: 'queued'|'running'|'done'|'cancelled'|'error'; progress: number; error?: string; fileUrl?: string }
async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
 const response = await fetch(url, {method, headers:{'x-admin-key':adminKey.get(), ...(body ? {'content-type':'application/json'} : {})}, body:body ? JSON.stringify(body) : undefined});
 const result = await response.json().catch(()=>({}));
 if (!response.ok) throw new Error(result.error || `Lỗi ${response.status}`);
 return result as T;
}
export const exportJobs = {
 create: (slug: string, body: {kind:'slideshow'|'led';baseRevision:number;resolution:Resolution;aspect:'16:9'|'9:16'|'1:1'|'4:3'|'21:9'|'stage3';durationSeconds?:number}) => request<ExportJob>(`/api/weddings/${encodeURIComponent(slug)}/exports`,'POST',body),
 get: (id:string) => request<ExportJob>(`/api/exports/${encodeURIComponent(id)}`),
 cancel: (id:string) => request<ExportJob>(`/api/exports/${encodeURIComponent(id)}/cancel`,'POST'),
};
export function ExportPanel({slug, kind, resolution, aspect, baseRevision, flush, durationSeconds}: {slug:string;kind:'slideshow'|'led';resolution:Resolution;aspect:'16:9'|'9:16'|'1:1'|'4:3'|'21:9'|'stage3';baseRevision:number;flush:()=>Promise<unknown>;durationSeconds?:number}) {
 const key=`thiep-export-${kind}-${slug}`;
 const [job,setJob]=useState<ExportJob|null>(null); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
 useEffect(()=>{const id=localStorage.getItem(key); if(id) exportJobs.get(id).then(setJob).catch(()=>localStorage.removeItem(key));},[key]);
 useEffect(()=>{if(!job || ['done','error','cancelled'].includes(job.status)) return; const timer=window.setInterval(()=>exportJobs.get(job.id).then(setJob).catch(e=>setError(e.message)),1000); return ()=>clearInterval(timer);},[job?.id,job?.status]);
 const start=async()=>{setBusy(true);setError('');try {const saved=await flush(); const revision=typeof saved === 'object' && saved && 'revision' in saved ? Number((saved as {revision:number}).revision) : baseRevision; const next=await exportJobs.create(slug,{kind,baseRevision:revision,resolution,aspect,...(durationSeconds ? {durationSeconds} : {})}); localStorage.setItem(key,next.id);setJob(next);}catch(e){setError((e as Error).message)}finally{setBusy(false)}};
 const download=async()=>{if(!job)return;try{const response=await fetch(job.fileUrl || `/api/exports/${encodeURIComponent(job.id)}/file`,{headers:{'x-admin-key':adminKey.get()}});if(!response.ok)throw new Error(`Lỗi ${response.status}`);const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download=`${kind}-${slug}.mp4`;a.click();URL.revokeObjectURL(url);}catch(e){setError((e as Error).message)}};
 const active=job && !['done','error','cancelled'].includes(job.status);
 return <div className="ss-stack"><p>Video MP4 được tạo trên máy chủ. Bạn có thể chuyển tab trong khi xuất.</p>{active && <div><b>Đang xuất: {Math.round(job.progress * (job.progress <= 1 ? 100 : 1))}%</b><progress max="100" value={job.progress * (job.progress <= 1 ? 100 : 1)}/><button className="ui-btn" onClick={()=>exportJobs.cancel(job.id).then(setJob).catch(e=>setError(e.message))}>Huỷ</button></div>}{job?.status === 'done' && <button className="ui-btn" onClick={download}>Tải video MP4</button>}{job?.status === 'error' && <p className="err">{job.error || 'Xuất video thất bại.'}</p>}{job?.status === 'cancelled' && <p>Đã huỷ xuất video.</p>}<button className="ui-btn primary" disabled={busy || !!active} onClick={start}>{busy ? 'Đang chuẩn bị…' : job ? 'Xuất lại video' : 'Xuất video'}</button>{error && <p className="err">{error}</p>}</div>;
}
