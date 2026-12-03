import {adminKey} from '../lib/api';
import type {ExportJob,ExportRequest} from './types';
async function req<T>(url:string,method='GET',body?:unknown):Promise<T>{const res=await fetch(url,{method,headers:{'x-admin-key':adminKey.get(),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw new Error(data.error||`Lỗi ${res.status}`);return data;}
export function createExport(request:ExportRequest){const {weddingSlug,...body}=request;return req<ExportJob>(`/api/weddings/${encodeURIComponent(weddingSlug)}/exports`,'POST',body);}
export const pollExport=(id:string)=>req<ExportJob>(`/api/exports/${encodeURIComponent(id)}`);
export const cancelExport=(id:string)=>req<ExportJob>(`/api/exports/${encodeURIComponent(id)}/cancel`,'POST');
export async function downloadExport(id:string){const res=await fetch(`/api/exports/${encodeURIComponent(id)}/file`,{headers:{'x-admin-key':adminKey.get()}});if(!res.ok)throw new Error('Không tải được video');return res.blob();}
