// No OAuth parameters, credentials, callback URLs or app schemes are stored here.
export const LOGIN_WINDOW_MS=5*60*1000;
const KEY='cihang-login-attempts-v26';
export function loginAttempts(storage,now=Date.now(),add=false){
 let times=[];try{const raw=JSON.parse(storage?.getItem(KEY)??'[]');if(Array.isArray(raw))times=raw.filter(n=>Number.isFinite(n)&&n<=now&&now-n<LOGIN_WINDOW_MS);}catch{}
 if(add)times.push(now);times=times.slice(-10);try{storage?.setItem(KEY,JSON.stringify(times));}catch{}
 return {count:times.length,loop:times.length>=3};
}
export function clearLoginAttempts(storage){try{storage?.removeItem(KEY);}catch{}}
export function mountLoginRecovery(doc=document){
 const root=doc.querySelector('[data-login-recovery]');if(!root)return;let storage;try{storage=doc.defaultView.localStorage;}catch{}
 const signedIn=root.dataset.signedIn==='true',status=root.querySelector('[role=status]'),fallback=root.querySelector('[data-login-fallback]'),anchor=root.querySelector('[data-login-start]');
 const show=()=>{fallback.hidden=false;status.textContent='五分钟内已多次尝试登录。已停止站点自动跳转，请按下方步骤在独立浏览器继续。此检测只覆盖已到达词航页面的尝试。';};
 if(signedIn)clearLoginAttempts(storage);else if(loginAttempts(storage).loop)show();
 anchor?.addEventListener('click',event=>{if(loginAttempts(storage).loop){event.preventDefault();show();return;}loginAttempts(storage,Date.now(),true);});
 root.querySelector('[data-login-retry]')?.addEventListener('click',()=>{clearLoginAttempts(storage);status.textContent='可以手动重试一次；不会自动拉起任何 App。';});
 root.querySelector('[data-login-copy]')?.addEventListener('click',async()=>{const input=root.querySelector('input');try{await doc.defaultView.navigator.clipboard.writeText(input.value);status.textContent='已复制。请自己打开 Safari 或 Chrome，将链接粘贴到地址栏。';}catch{input.focus();input.select();status.textContent='请按 ⌘C（Windows 用 Ctrl+C）复制已选中的网址。';}});
}
if(typeof document!=='undefined')mountLoginRecovery();
