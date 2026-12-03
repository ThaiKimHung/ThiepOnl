import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
export function outputSize(resolution,aspect){const short={'720p':720,'1080p':1080,'2k':1440,'4k':2160}[resolution];const ratio={'16:9':16/9,'9:16':9/16,'1:1':1,'4:3':4/3,'21:9':21/9,'stage3':16/9+2*9/16+2*.025}[aspect];const even=n=>Math.round(n/2)*2;return ratio>=1?{width:even(short*ratio),height:short}:{width:short,height:even(short/ratio)};}
export function resolveMedia(src,{root,uploads}){
 if(typeof src!=='string'||!src.startsWith('/')||src.startsWith('//')||/[?#\\\0]/.test(src))throw new Error('Tài nguyên xuất phải là tệp cục bộ: '+String(src).slice(0,120));
 let base,relative;
 if(src.startsWith('/uploads/')){base=uploads;relative=src.slice(9);}else if(src.startsWith('/reference/')||src.startsWith('/music/')){base=path.join(root,fs.existsSync(path.join(root,'public'))?'public':'dist');relative=src.slice(1);}else throw new Error('Đường dẫn tài nguyên không được phép');
 const file=path.resolve(base,decodeURIComponent(relative));const allowed=fs.realpathSync(base);
 if(!fs.existsSync(file))throw new Error('Không tìm thấy tài nguyên: '+src);
 const real=fs.realpathSync(file);if(!real.startsWith(allowed+path.sep)||!fs.statSync(real).isFile())throw new Error('Đường dẫn tài nguyên không được phép');return real;
}
export function startEncoder({file,audio,duration,width,height,volume=1,signal}){
 const args=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','png','-i','pipe:0'];
 if(audio)args.push('-stream_loop','-1','-i',audio);
 args.push('-map','0:v:0');if(audio)args.push('-map','1:a:0','-af',`volume=${volume},afade=t=out:st=${Math.max(0,duration-Math.min(2,duration))}:d=${Math.min(2,duration)}`,'-c:a','aac','-ar','48000','-b:a','192k');
 args.push('-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-preset','medium','-r','30','-s',`${width}x${height}`,'-t',String(duration),'-movflags','+faststart',file);
 const proc=spawn(process.env.FFMPEG_PATH||'ffmpeg',args,{shell:false,stdio:['pipe','ignore','pipe']});let errors='';proc.stderr.on('data',d=>{errors=(errors+d).slice(-5000);});proc.stdin.on('error',()=>{});
 const cancel=()=>proc.kill('SIGKILL');signal.addEventListener('abort',cancel,{once:true});
 const done=new Promise((resolve,reject)=>{proc.on('error',e=>reject(new Error('Không chạy được FFmpeg: '+e.message)));proc.on('exit',code=>{signal.removeEventListener('abort',cancel);code===0?resolve():reject(new Error(signal.aborted?'Đã hủy xuất video':'FFmpeg: '+errors));});});done.catch(()=>{});
 return {input:proc.stdin,done,kill:cancel};
}
