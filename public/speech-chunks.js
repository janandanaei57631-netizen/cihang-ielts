export function speechChunks(text,limit=220){
 const words=String(text).trim().split(/\s+/).filter(Boolean),chunks=[];let pending='';
 for(const word of words){if(pending&&pending.length+word.length+1>limit){const boundaries=[...pending.matchAll(/[.!?][\"”’']?\s/g)];const end=boundaries.at(-1);const at=end?end.index+end[0].length:0;if(at>=limit*.35){chunks.push(pending.slice(0,at).trim());pending=pending.slice(at).trim();}else{chunks.push(pending);pending='';}}if(pending&&pending.length+word.length+1>limit){chunks.push(pending);pending='';}if(word.length>limit){if(pending){chunks.push(pending);pending='';}for(let i=0;i<word.length;i+=limit)chunks.push(word.slice(i,i+limit));}else pending+=(pending?' ':'')+word;}
 if(pending)chunks.push(pending);return chunks;
}
