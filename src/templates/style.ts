/** CSS declarations may contain quoted SVG data URIs with semicolons and nested url(). */
export function referenceStyle(css:string,resolveUrl:(url:string)=>string|undefined):Record<string,string>{
 const declarations:string[]=[];let start=0,depth=0,quote='',escaped=false;
 for(let i=0;i<css.length;i++){
  const ch=css[i];if(escaped){escaped=false;continue;}if(ch==='\\'){escaped=true;continue;}
  if(quote){if(ch===quote)quote='';continue;}
  if(ch==='"'||ch==="'"){quote=ch;continue;}
  if(ch==='(')depth++;else if(ch===')')depth=Math.max(0,depth-1);
  else if(ch===';'&&depth===0){declarations.push(css.slice(start,i));start=i+1;}
 }
 declarations.push(css.slice(start));const style:Record<string,string>={};
 for(const declaration of declarations){
  const colon=declaration.indexOf(':');if(colon<0)continue;
  const property=declaration.slice(0,colon).trim(),value=declaration.slice(colon+1).trim();
  if(!property||/expression\(|javascript:/i.test(value))continue;
  let missing=false;
  const local=value.replace(/url\(\s*(?:(["'])([\s\S]*?)\1|([^)]*?))\s*\)/g,(all,_quote,quoted,unquoted)=>{
   const url=String(quoted??unquoted).trim();if(url.startsWith('data:')||url.startsWith('#'))return all;
   const resolved=resolveUrl(url);if(!resolved){missing=true;return all;}return `url("${resolved}")`;
  });
  if(missing)continue;
  const key=property.startsWith('--')?property:property.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g,(_match,char:string)=>char.toUpperCase());style[key]=local;
 }
 return style;
}
