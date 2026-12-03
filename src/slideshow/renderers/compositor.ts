import { sourceTransitions } from './source-transitions';

type State = {canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; programs: Map<string, WebGLProgram>; textures: WebGLTexture[]};
let state: State | null | undefined;
function getState(): State | null {
 if(state !== undefined) return state;
 const canvas=document.createElement('canvas'), gl=canvas.getContext('webgl2',{premultipliedAlpha:false});
 if(!gl) return state=null;
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const textures=[gl.createTexture(),gl.createTexture()];if(!textures[0] || !textures[1]) return state=null;
 return state={canvas,gl,programs:new Map(),textures:textures as WebGLTexture[]};
}
function compile(gl: WebGL2RenderingContext, source: string): WebGLProgram {
 const shader=(type:number, text:string)=>{const s=gl.createShader(type);if(!s)throw Error('shader');gl.shaderSource(s,text);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s;};
 const program=gl.createProgram();if(!program)throw Error('program');
 const vertex=shader(gl.VERTEX_SHADER,'#version 300 es\nin vec2 pos; out vec2 vUv; void main(){vUv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}');
 const fragment=shader(gl.FRAGMENT_SHADER,`#version 300 es\nprecision highp float; in vec2 vUv; out vec4 o; uniform sampler2D from, to; uniform float progress, ratio; vec4 getFromColor(vec2 uv){return texture(from,uv);} vec4 getToColor(vec2 uv){return texture(to,uv);}\n${source}\nvoid main(){o=transition(vUv);}`);
 gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.bindAttribLocation(program,0,'pos');gl.linkProgram(program);gl.deleteShader(vertex);gl.deleteShader(fragment);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'link');return program;
}
/** Returns false when WebGL2 is unavailable or a driver cannot compile a shader. */
export function compositeSourceTransition(ctx: CanvasRenderingContext2D, from: HTMLCanvasElement, to: HTMLCanvasElement, id: string, progress: number, params: Record<string, unknown>): boolean {
 const spec=sourceTransitions[id], s=getState();if(!spec || !s) return false;
 const {gl,canvas}=s;
 try {
  if(canvas.width!==from.width || canvas.height!==from.height){canvas.width=from.width;canvas.height=from.height;}
  let program=s.programs.get(id);if(!program){program=compile(gl,spec.glsl);s.programs.set(id,program);}gl.useProgram(program);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,1);
  [from,to].forEach((image,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,s.textures[i]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.uniform1i(gl.getUniformLocation(program!,i?'to':'from'),i);});
  gl.uniform1f(gl.getUniformLocation(program,'progress'),progress);gl.uniform1f(gl.getUniformLocation(program,'ratio'),canvas.width/canvas.height);
  for(const [name,type] of Object.entries(spec.paramsTypes)){const v=params[name] ?? spec.defaultParams[name],loc=gl.getUniformLocation(program,name);if(type==='float' && typeof v==='number')gl.uniform1f(loc,v);else if(type==='int' && typeof v==='number')gl.uniform1i(loc,v);else if(Array.isArray(v) && v.every(x=>typeof x==='number')){if(type==='vec2' && v.length===2)gl.uniform2fv(loc,v);if(type==='vec3' && v.length===3)gl.uniform3fv(loc,v);if(type==='vec4' && v.length===4)gl.uniform4fv(loc,v);}}
  gl.viewport(0,0,canvas.width,canvas.height);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);ctx.drawImage(canvas,0,0);return true;
 } catch { return false; }
}
