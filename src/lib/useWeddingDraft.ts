import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { api } from './api';
import {useNavigate} from 'react-router-dom';
import { WeddingDraftStore } from './revisions';
const stores=new Map<string,WeddingDraftStore>();
const unsaved=(store:WeddingDraftStore)=>['dirty','saving','error','conflict'].includes(store.getSnapshot().status);
let unloadGuardInstalled=false;
export function forgetWeddingDraft(slug:string){stores.get(slug)?.dispose();stores.delete(slug);}
export function useWeddingDraft(slug:string){
 const navigate=useNavigate();
 const store=useMemo(()=>{let s=stores.get(slug);if(!s){s=new WeddingDraftStore(slug,api);stores.set(slug,s);}return s;},[slug]);
 const snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot);
 // Mở lại trang thì lấy bản mới nhất (lượt xem, sửa ở máy khác); đang có thay đổi chưa lưu thì giữ nguyên bản nháp.
 useEffect(()=>{const s=store.getSnapshot();if(!s.data||s.status==='saved')void store.load();return ()=>{if(['dirty','saving'].includes(store.getSnapshot().status))void store.flush().catch(()=>{});};},[store]);
 useEffect(()=>{
  if(!unloadGuardInstalled){
   unloadGuardInstalled=true;
   window.addEventListener('beforeunload',e=>{if([...stores.values()].some(unsaved)){e.preventDefault();e.returnValue='';}});
  }
  const leave=(event:MouseEvent)=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!unsaved(store))return;
   const anchor=(event.target as Element|null)?.closest<HTMLAnchorElement>('a[href]');
   if(!anchor||anchor.target&&anchor.target!=='_self'||anchor.hasAttribute('download'))return;
   const to=new URL(anchor.href,location.href);
   if(to.href===location.href||to.pathname===location.pathname&&to.search===location.search)return;
   event.preventDefault();event.stopPropagation();
   void store.flush().then(()=>{if(to.origin===location.origin)navigate(to.pathname+to.search+to.hash);else location.assign(to.href);}).catch(()=>{});
  };
  document.addEventListener('click',leave,true);
  return()=>document.removeEventListener('click',leave,true);
 },[store,navigate]);
 return {...snapshot,edit:store.edit,flush:store.flush,reload:store.reload};
}
