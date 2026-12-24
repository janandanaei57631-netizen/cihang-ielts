// SPDX-License-Identifier: LGPL-3.0-only
// Adapted from rany2/edge-tts drm.py, copyright rany <rany@riseup.net>.
// https://github.com/rany2/edge-tts ; license in /licenses/edge-tts.txt.
export const EDGE_CLIENT='6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
const rol=n=>((n<<16)|(n>>>16))>>>0;
const mul=(a,b)=>Math.imul(a,b)>>>0;
const rotr=(n,r)=>(n>>>r)|(n<<(32-r));
const s0=n=>(rotr(n,7)^rotr(n,18)^(n>>>3))>>>0;
const s1=n=>(rotr(n,17)^rotr(n,19)^(n>>>10))>>>0;
const wordsLE=bytes=>{const padded=new Uint8Array(Math.ceil(bytes.length/8)*8);padded.set(bytes);const view=new DataView(padded.buffer);return Array.from({length:padded.length/4},(_,i)=>view.getUint32(i*4,true));};
function expand(w,start=16){for(let i=start;i<64;i++)w[i]=(s1(w[i-2])+w[i-7]+s0(w[i-15])+w[i-16])>>>0;}
function rounds(initial,w,start=0){
 let [a,b,c,d,e,f,g,h]=initial;
 for(let i=start;i<64;i++){
  const k=start===14&&i===14?0xc9dc06a7:K[i];
  const t1=(h+(rotr(e,6)^rotr(e,11)^rotr(e,25))+(g^(e&(f^g)))+k+w[i])>>>0;
  const t2=((rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)|(c&(a|b))))>>>0;
  [a,b,c,d,e,f,g,h]=[(t1+t2)>>>0,a,b,c,(d+t1)>>>0,e,f,g];
 }
 return [a,b,c,d,e,f,g,h];
}
function digestToken(data){
 const first=new Uint8Array(8);first.set(data.slice(0,7),1);const prefix=new DataView(first.buffer);
 const w=Array(14).fill(0);w.push(prefix.getUint32(0),prefix.getUint32(4));
 for(let i=16;i<30;i++){
  let n=SCHEDULE[i-16];
  if(i-2>=14)n+=i===16?(s1(w[i-2])^0x000b92c0)>>>0:s1(w[i-2]);
  if(i-7>=14)n+=w[i-7];
  if(i-15>=14)n+=i===29?(s0(w[i-15])^0x059c0b80)>>>0:s0(w[i-15]);
  w.push(n>>>0);
 }
 w.push((s1(w[28])+w[23]+s0(w[15])+w[14]+0xc9dc06a7-K[14])>>>0);expand(w,31);
 let state=rounds(SEED,w,14).map((n,i)=>(n+IV[i])>>>0);
 const length=57+data.length,zeros=((55-length)%64+64)%64,padded=new Uint8Array(data.length-7+1+zeros+8);
 padded.set(data.slice(7));padded[data.length-7]=0x80;new DataView(padded.buffer).setBigUint64(padded.length-8,BigInt(length)*8n);
 for(let offset=0;offset<padded.length;offset+=64){const view=new DataView(padded.buffer,offset,64),block=Array.from({length:16},(_,i)=>view.getUint32(i*4));expand(block);state=rounds(state,block).map((n,i)=>(n+state[i])>>>0);}
 const result=new DataView(new ArrayBuffer(32));state.forEach((n,i)=>result.setUint32(i*4,n));return new Uint8Array(result.buffer);
}
export async function edgeToken(now=Date.now()){
 const seconds=Math.floor(now/1000)+11644473600,ticks=BigInt(seconds-seconds%300)*10000000n;
 const data=new TextEncoder().encode(ticks+EDGE_CLIENT),digest=digestToken(data),keys=new DataView(digest.buffer);
 const a=(keys.getUint32(0,true)|1)>>>0,b=(keys.getUint32(4,true)|1)>>>0,factors=[mul(a,0x82893933),mul(b,0x82893933)];
 const terms=COEFFICIENTS.map(([n],i)=>mul(n,factors[i%2])),offsets=COEFFICIENTS.map(([,n])=>n);
 const padded=new Uint8Array(data.length+1);padded.set(data,1);
 wordsLE(padded).forEach((n,i)=>{let term=mul(n,i%2?b:a),offset=mul(rol(n),i%2?0xc31713db:0xef0569fb);if(i===0){term=(term+mul(0xf2f90b1a,factors[0]))>>>0;offset=(offset+0x0b1a0000)>>>0;}terms.push(term);offsets.push(offset);});
 let swapped=0,last=0,state=0,total=0;
 for(let i=0;i<terms.length;i+=2){
  const x=terms[i],y=terms[i+1],q=mul(rol((offsets[i]+x)>>>0),0x76f50f34);
  swapped=(swapped+mul(rol(q),0xc3efea97)+q)>>>0;
  const r=mul(rol((offsets[i+1]+y)>>>0),0x1881ce3c);last=(mul(rol(r),0x35bd1ec9)+r)>>>0;swapped=(swapped+last)>>>0;
  state=(mul(state,a)+x)>>>0;for(const factor of [0xcf98b111,0x87085b9f,0x12ceb96d,0x257e1d83])state=mul(rol(state),factor);
  total=(total+state)>>>0;let t=(mul(state,b)+y)>>>0;t=mul(rol(t),0xa27416f5);t=mul(rol(t),0xd38396ff);state=mul(rol(mul(rol(t),0x7c932b89)),0xbfa49f69);total=(total+state)>>>0;
 }
 const result=new DataView(new ArrayBuffer(8));result.setUint32(0,last^state,true);result.setUint32(4,swapped^total,true);
 return hex(new Uint8Array(result.buffer))+'-'+hex(digest);
}
const IV=[1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225];
const SEED=[4255104674,2435071207,3192492180,3442351626,1811967817,79508907,4272990180,66059218];
const SCHEDULE=[3945054110,358115615,2696978146,217723578,2787307148,3520959633,3235718560,4192668342,4039316851,1884868174,1904797190,15051571,3529027680,1920361828];
const K=[1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298];
const COEFFICIENTS=[[3895366065,3005677776],[1155409094,2296378653],[1005282748,693190712],[3365689651,3005795295],[2367603217,3557143765],[827258325,652566332],[3911487921,1618477510],[4037392853,2192753147],[101076211,4199654362],[3665427040,545047652],[3201434976,1010595059],[2314848760,3536931681],[905590982,3137643201],[3410617286,3311559015]];
