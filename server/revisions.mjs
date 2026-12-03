import { migrateWedding } from './migrate.mjs';
const ALLOWED=new Set(['template','groom','bride','brideFirst','mainDate','mainTime','showLunar','headline','inviteTitle','inviteText','quote','quoteAuthor','guestGreeting','thanks','cover','cover2','gallery','events','story','schedule','dressCode','music','rsvp','wishes','sections','order','fonts','colors','effects','share','led','slideshow','photoWall','gift']);
export function applyPatch(w,request) {
 const {baseRevision,changes}=request||{};const current=migrateWedding(w);
 if(!Number.isSafeInteger(baseRevision)||baseRevision<0)throw Object.assign(new Error('Cần revision của bản đang sửa'),{status:400});
 if(baseRevision!==current.revision)throw Object.assign(new Error('Thiệp đã được sửa ở nơi khác. Hãy kiểm tra thay đổi trước khi lưu.'),{status:409,revision:current.revision,current});
 if(!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(k=>!ALLOWED.has(k)))throw Object.assign(new Error('Thay đổi chứa trường không được phép'),{status:400});
 for(const [key,value] of Object.entries(changes)) {
  const example=current[key];
  if(example!==undefined&&example!==null&&(Array.isArray(example)?!Array.isArray(value):typeof example==='object'?value===null||typeof value!=='object'||Array.isArray(value):typeof value!==typeof example))throw Object.assign(new Error('Giá trị không hợp lệ: '+key),{status:400});
 }
 return migrateWedding({...current,...structuredClone(changes),slug:current.slug,createdAt:current.createdAt,views:current.views,revision:current.revision+1,updatedAt:new Date().toISOString()});
}
