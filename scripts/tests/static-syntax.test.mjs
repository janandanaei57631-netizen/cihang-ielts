import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('all first-party static JavaScript modules parse before publication',async()=>{
 for(const directory of ['public','lib'])for(const name of await readdir(new URL('../../'+directory+'/',import.meta.url))){
  if(!name.endsWith('.js'))continue;const file=fileURLToPath(new URL('../../'+directory+'/'+name,import.meta.url));const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});assert.equal(result.status,0,name+': '+result.stderr);
 }
});
