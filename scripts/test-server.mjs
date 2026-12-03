import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thiep-e2e-'));
const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,DATA_DIR:dir,PORT:process.env.TEST_PORT||'43981',NODE_ENV:'production',ADMIN_KEY:''},stdio:'inherit'});
const cleanup=()=>{child.kill('SIGTERM');};process.on('SIGTERM',cleanup);process.on('SIGINT',cleanup);
child.once('exit',code=>{fs.rmSync(dir,{recursive:true,force:true});process.exit(code||0);});
