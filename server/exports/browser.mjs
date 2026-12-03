import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
export function browserPath(){
 if(process.env.CHROMIUM_PATH)return process.env.CHROMIUM_PATH;
 const cache=process.env.PLAYWRIGHT_BROWSERS_PATH||path.join(os.homedir(),process.platform==='darwin'?'Library/Caches/ms-playwright':'.cache/ms-playwright');
 if(!fs.existsSync(cache))return undefined;
 const dirs=fs.readdirSync(cache).filter(n=>/^chromium-\d+$/.test(n)).sort((a,b)=>Number(b.split('-')[1])-Number(a.split('-')[1]));
 for(const dir of dirs){for(const rel of ['chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing','chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing','chrome-linux/chrome','chrome-linux64/chrome']){const f=path.join(cache,dir,rel);if(fs.existsSync(f))return f;}}
 return undefined;
}
