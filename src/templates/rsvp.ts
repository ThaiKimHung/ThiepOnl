import type {WeddingData} from '../lib/types';
import type {RefNode} from './shared/ReferenceHero';
const elements=(node:RefNode):RefNode[]=>[node,...node.c.flatMap(child=>typeof child==='string'?[]:elements(child))];
/** Preserve the source form layout while applying the wedding's optional RSVP fields. */
export function configureRsvpForm(source:RefNode,options:WeddingData['rsvp']):RefNode{
 if(elements(source).some(node=>node.t==='textarea'&&['text','msg'].includes(node.a.name)))return source;
 const includesField=(node:RefNode,name:string)=>elements(node).some(el=>['input','select','textarea'].includes(el.t)&&el.a.name===name);
 const visit=(node:RefNode):RefNode=>({...node,c:node.c.filter(child=>typeof child==='string'||!(!options.askCount&&/(^|\s)lx-seats(\s|$)/.test(child.a.class||'')||(child.t==='label'||['input','select','textarea'].includes(child.t))&&(!options.askCount&&includesField(child,'count')||!options.askPhone&&includesField(child,'phone')))).map(child=>typeof child==='string'?child:visit(child))});
 const form=visit(source);
 if(options.askPhone&&!includesField(form,'phone')){
  const phone:RefNode={t:'label',a:{class:'lx-phone'},c:['Số điện thoại',{t:'input',a:{name:'phone',type:'tel',inputmode:'tel',autocomplete:'tel',maxlength:'20'},c:[]}]};
  const index=form.c.findIndex(child=>typeof child!=='string'&&elements(child).some(el=>el.t==='button'&&el.a.type==='submit'));
  form.c.splice(index<0?form.c.length:index,0,phone);
 }
 return form;
}
