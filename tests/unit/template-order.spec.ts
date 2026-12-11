import {test,expect} from '@playwright/test';
import {DEFAULT_ORDER} from '../../src/lib/defaults';
test('custom_section_order_moves_sections_and_keeps_cover_and_decoration_positions',async()=>{
 const {orderReferenceLayout}=await import('../../src/templates/order');
 const layout=[{k:'gate',index:0},{k:'hero',index:1},{k:'section',index:2,node:{a:{'data-ref-role':'events'},c:[]}},{k:'extra',index:3},{k:'section',index:4,node:{a:{'data-ref-role':'gallery'},c:[]}},{k:'section',index:5,node:{a:{'data-ref-role':'thanks'},c:[]}}];
 expect(orderReferenceLayout(layout,DEFAULT_ORDER).map(x=>x.index)).toEqual([0,1,2,3,4,5]);
 expect(orderReferenceLayout(layout,['gallery','events','thanks']).map(x=>x.index)).toEqual([0,1,4,3,2,5]);
});
test('reordering_leaves_sections_without_a_user_toggle_where_the_template_put_them',async()=>{
 const {orderReferenceLayout}=await import('../../src/templates/order');
 const section=(index:number,role?:string)=>({k:'section',index,node:{a:(role?{'data-ref-role':role}:{}) as Record<string,string>,c:[]}});
 const layout=[section(0,'other'),section(1,'events'),section(2),section(3,'gallery'),section(4,'other')];
 expect(orderReferenceLayout(layout,['gallery','events']).map(x=>x.index)).toEqual([0,3,2,1,4]);
});
