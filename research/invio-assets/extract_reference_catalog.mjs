import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), parser=require('@babel/parser');
const root=path.dirname(new URL(import.meta.url).pathname), catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.json'))), manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
const chunk='files/invio.click/_next/static/chunks/', main=chunk+'7331-6cb2f9c133a8d84c.js', music=chunk+'9255-68c3daa0ea3fc25c.js';
const source=f=>({file:f,url:manifest.downloadedAssets.find(x=>x.file===f)?.url ?? 'https://invio.click/'+f.replace(/^files\/invio\.click\//,''),confidence:'high: statically extracted public source'});
const MISSING=Symbol('nonliteral');
function literal(n){if(!n)return MISSING;if(['StringLiteral','NumericLiteral','BooleanLiteral'].includes(n.type))return n.value;if(n.type==='NullLiteral')return null;if(n.type==='UnaryExpression'&&['!','-','+'].includes(n.operator)){let v=literal(n.argument);if(v===MISSING)return MISSING;return n.operator==='!'?!v:n.operator==='-'?-v:+v}if(n.type==='ArrayExpression'){let a=n.elements.map(literal);return a.some(x=>x===MISSING)?MISSING:a}if(n.type==='ObjectExpression'){let o={};for(let p of n.properties){if(p.type!=='ObjectProperty'||p.computed)return MISSING;let k=p.key.name??p.key.value,v=literal(p.value);if(v!==MISSING)o[k]=v;}return o}return MISSING}
function nodes(file){let ast=parser.parse(fs.readFileSync(path.join(root,file),'utf8'),{sourceType:'unambiguous',errorRecovery:true}),out=[];function walk(n){if(!n||typeof n!=='object')return;if(['ArrayExpression','ObjectExpression','CallExpression','VariableDeclarator'].includes(n.type))out.push(n);for(let [k,v] of Object.entries(n)){if(k==='loc'||k==='tokens'||k==='comments')continue;if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v)}}walk(ast);return out}
const ns=nodes(main), ms=nodes(music);
const templateFile=chunk+'711-2963f72b1bac871e.js', ts=nodes(templateFile);
const transitionFile=chunk+'9399-20c413f1725b9992.js', tr=nodes(transitionFile);
function arrayBy(first, count, nodeset=ns){let n=nodeset.find(n=>n.type==='ArrayExpression'&&n.elements.length===count&&literal(n.elements[0])?.id===first);if(!n)throw Error('Missing '+first);return n.elements.map(literal)}
let layoutNode=ns.find(n=>n.type==='ObjectExpression'&&n.properties.length===28&&n.properties[0]?.key?.name==='single');if(!layoutNode)throw Error('Missing layouts');
let layouts=Object.entries(literal(layoutNode)).map(([id,v])=>({id,...v}));
let templateMetadata=arrayBy('huong-cang',41,ts);
let transitionNode=tr.find(n=>n.type==='ObjectExpression'&&n.properties.length===21&&n.properties[0]?.key?.name==='fade');
if(!transitionNode)throw Error('Missing transitions');
let transitions=Object.entries(literal(transitionNode)).map(([id,v])=>({id,defaultParams:v.defaultParams,paramsTypes:v.paramsTypes}));
let fonts=ns.filter(n=>n.type==='CallExpression'&&n.callee?.name==='eW'&&n.arguments.length>=6&&literal(n.arguments[1])!==MISSING).map(n=>{let v=n.arguments.map(literal);return {id:v[1],name:v[2],group:v[3],weight:v[4],bold:v[5],...(v[6]!==MISSING&&v[6]!==undefined?{italic:v[6]}:{}),...(v[7]!==MISSING&&v[7]!==undefined?{scale:v[7]}:{})}});
let synthFile=chunk+'8978-a0b21b370c7aaad8.js', synthNodes=nodes(synthFile);
let synthRegistry=synthNodes.find(n=>n.type==='ObjectExpression'&&n.properties.some(p=>p.key?.name==='bridal')&&n.properties.some(p=>p.key?.name==='canon'));
let synth=synthRegistry?synthRegistry.properties.flatMap(p=>{let v=literal(p.value);if(v===MISSING&&p.value.type==='Identifier'){let decl=synthNodes.find(n=>n.type==='VariableDeclarator'&&n.id?.name===p.value.name);v=literal(decl?.init)}return v===MISSING?[]:[{key:p.key.name??p.key.value,...v}]}):[];
let presets=arrayBy('album',10), effects=arrayBy('khong',8), backgrounds=arrayBy('bui-sao',11).map(x=>({...x,videoFile:`/slideshow/bg/${x.id}.mp4`,posterFile:`/slideshow/bg/${x.id}.webp`,thumbnailFile:`/slideshow/bg/${x.id}-thumb.webp`})), tracks=arrayBy('pachelbel-canon',5,ms).map(x=>({...x,file:`/music/${x.id}.m4a`}));
let strings=ns.filter(n=>n.type==='ArrayExpression').map(literal).filter(v=>Array.isArray(v)&&v.every(x=>typeof x==='string'));
let motion=strings.find(x=>x.length===5&&x.join(',')==='in,out,left,right,still');
let src=fs.readFileSync(path.join(root,main),'utf8');
let videoFiles=[...new Set([...src.matchAll(/[\w-]+\.mp4/g)].map(x=>x[0]))];
let ledFile='files/invio.click/led/led-config.js',led=fs.readFileSync(path.join(root,ledFile),'utf8');
let applyBody=led.slice(led.indexOf('function apply(c)'),led.indexOf('function apply(c)')+5000);
let ledFields=[...new Set([...applyBody.matchAll(/\b(?:config|cfg|c)\.([A-Za-z_$][\w$]*)/g)].map(x=>x[1]))].sort();
const collection=(items,file,notes)=>({source:source(file),...(notes?{notes}:{}),items});
let result={capturedDate:catalog.capturedDate,method:'Babel AST literal extraction only; no downloaded source executed. Unsupported expressions omitted.',templates:collection(templateMetadata.map(t=>({...t,slug:t.id,detailUrl:`https://invio.click/mau/${t.id}`,previewUrl:`https://invio.click/mau/${t.id}/xem`})),templateFile,'Literal metadata from public JavaScript merged with observed page URLs from catalog.json.'),slideshow:{fonts:collection(fonts,main,'Arguments of font factory calls; runtime font family references omitted.'),transitions:collection(transitions,transitionFile,'Names and literal default parameters from transition registry; shader source omitted.'),layouts:collection(layouts,main),presets:collection(presets,main),effectPacks:collection(effects,main,'Nonliteral properties, including referenced overlays, are omitted.'),backgrounds:collection(backgrounds,main),motion:collection(motion,main,'Five explicit motion values; an additional default/automatic option may be represented outside this array.'),music:collection(tracks,music,'File path assembled from the public source path pattern.'),synthMelodies:collection(synth,synthFile,'Literal metadata and melodies where present; referenced melody arrays and dynamic chords omitted. Synth tracks are distinct from file-based music.'),},led:{pages:{source:{file:'catalog.json',url:catalog.led.source,confidence:'high: browser observation'},items:catalog.led.pages},configReferences:collection(ledFields,ledFile,'Member names referenced in the apply function; nested schema is not complete.')}};
fs.writeFileSync(path.join(root,'reference-data.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({templates:result.templates.items.length,layouts:layouts.length,presets:presets.length,effects:effects.length,backgrounds:backgrounds.length,fonts:fonts.length,transitions:transitions.length,motion:motion.length,music:tracks.length,synth:synth.length,ledFields:ledFields.length}));
