import type {WeddingData} from '../lib/types';
import type {RefNode} from './shared/ReferenceHero';
const elements=(node:RefNode):RefNode[]=>[node,...node.c.flatMap(child=>typeof child==='string'?[]:elements(child))];
/** Form đã hỏi số người: ô count, dãy nút số vé, hoặc select toàn số. */
const asksCount=(form:RefNode)=>elements(form).some(el=>el.a.name==='count'||/(^|\s)lx-seats(\s|$)/.test(el.a.class||'')||el.t==='select'&&!el.a.name&&el.c.every(o=>typeof o==='string'||/^\d+$/.test(o.a.value??String(o.c[0]??'').trim())));
/**
 * Preserve the source form layout while applying the wedding's optional RSVP fields.
 * `addCount`: thiệp thật thêm ô số người cho mẫu nguồn không có (dong-co, o-liu…), nếu không mọi phản hồi đều tính một người.
 */
export function configureRsvpForm(source:RefNode,options:WeddingData['rsvp'],addCount=false):RefNode{
 if(elements(source).some(node=>node.t==='textarea'&&['text','msg'].includes(node.a.name)))return source;
 const includesField=(node:RefNode,name:string)=>elements(node).some(el=>['input','select','textarea'].includes(el.t)&&el.a.name===name);
 const visit=(node:RefNode):RefNode=>({...node,c:node.c.filter(child=>typeof child==='string'||!(!options.askCount&&/(^|\s)lx-seats(\s|$)/.test(child.a.class||'')||(child.t==='label'||['input','select','textarea'].includes(child.t))&&(!options.askCount&&includesField(child,'count')||!options.askPhone&&includesField(child,'phone')))).map(child=>typeof child==='string'?child:visit(child))});
 const form=visit(source);
 const beforeSubmit=(field:RefNode)=>{
  const index=form.c.findIndex(child=>typeof child!=='string'&&elements(child).some(el=>el.t==='button'&&el.a.type==='submit'));
  form.c.splice(index<0?form.c.length:index,0,field);
 };
 // Dùng cùng lớp với ô tên của mẫu để ô thêm vào trông giống các ô khác.
 const style=form.c.find((child):child is RefNode=>typeof child!=='string'&&child.t==='label'&&includesField(child,'name'));
 const inputStyle=style&&elements(style).find(el=>el.t==='input');
 const added=(label:string,attrs:Record<string,string>,cls:string):RefNode=>({t:'label',a:{class:style?.a.class||cls},c:[label,{t:'input',a:{...attrs,...(inputStyle?.a.class?{class:inputStyle.a.class}:{})},c:[]}]});
 if(addCount&&options.askCount&&!asksCount(form))beforeSubmit(added('Số người tham dự (tính cả bạn)',{name:'count',type:'number',inputmode:'numeric',min:'1',max:'20'},'lx-count'));
 if(options.askPhone&&!includesField(form,'phone'))beforeSubmit(added('Số điện thoại',{name:'phone',type:'tel',inputmode:'tel',autocomplete:'tel',maxlength:'20'},'lx-phone'));
 return form;
}
