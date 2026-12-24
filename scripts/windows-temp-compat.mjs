import os from 'node:os';
import { createHash } from 'node:crypto';
const original=os.userInfo;
os.userInfo=function(...args){
  try{return original.apply(this,args);}
  catch(error){
    if(process.platform!=='win32'||error?.info?.syscall!=='uv_os_get_passwd')throw error;
    // tsx needs a namespace for its temporary folder. The sandbox's Windows
    // account lookup may be unavailable; a checkout-specific name is sufficient.
    return {username:'sites-'+createHash('sha256').update(process.cwd()).digest('hex').slice(0,16),homedir:process.cwd(),uid:-1,gid:-1,shell:null};
  }
};
