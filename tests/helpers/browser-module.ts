import {build} from 'esbuild';
import path from 'node:path';
/** Bundle source only in the test process; production has no test-only routes. */
export async function browserModule(entry:string,globalName:string){
 const result=await build({entryPoints:[path.resolve(entry)],bundle:true,platform:'browser',format:'iife',globalName,outdir:path.resolve('/tmp/thiep-browser-module'),write:false,external:['/reference/*'],logLevel:'silent'});
 return result.outputFiles.find(f=>f.path.endsWith('.js')||f.path==='<stdout>')!.text;
}
