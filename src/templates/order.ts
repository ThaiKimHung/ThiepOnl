import {DEFAULT_ORDER} from '../lib/defaults';
import type {SectionKey} from '../lib/types';
interface LayoutNode { a:Record<string,string>; c?:Array<LayoutNode|string> }
interface LayoutItem { k:string; index:number; node?:LayoutNode }
function primaryRole(node?:LayoutNode):string|undefined {
 if(!node)return undefined;
 if(node.a['data-ref-role'])return node.a['data-ref-role'];
 for(const child of node.c||[])if(typeof child!=='string'){const role=primaryRole(child);if(role)return role;}
}
/**
 * Keep each template's native default; apply an explicit user order to its sections.
 * Phần không ứng với mục nào (lời mở đầu, phần trang trí…) đứng nguyên chỗ, không bị đẩy xuống cuối thiệp.
 */
export function orderReferenceLayout<T extends LayoutItem>(layout:T[],order?:readonly SectionKey[]):T[]{
 if(!order||order.length===DEFAULT_ORDER.length&&order.every((key,i)=>key===DEFAULT_ORDER[i]))return layout;
 const rank=new Map<string,number>(order.map((key,i)=>[key,i]));
 const ranked=(item:T)=>item.k==='section'&&rank.has(primaryRole(item.node)||'');
 const sorted=layout.filter(ranked).sort((a,b)=>rank.get(primaryRole(a.node)!)!-rank.get(primaryRole(b.node)!)!);
 let next=0;return layout.map(item=>ranked(item)?sorted[next++]:item);
}
