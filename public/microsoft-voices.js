const names={
 'en-US':['AvaMultilingual','AndrewMultilingual','EmmaMultilingual','BrianMultilingual','Ava','Andrew','Emma','Brian','Jenny','Guy','Aria','Ana','Christopher','Eric','Michelle','Roger','Steffan'],
 'en-GB':['Sonia','Ryan','Libby','Maisie','Thomas'],
 'zh-CN':['Xiaoxiao','Yunxi']
};
export const MICROSOFT_VOICES=Object.entries(names).flatMap(([lang,list])=>list.map(name=>({
 name:'Microsoft '+name.replace('Multilingual',' Multilingual')+' (Natural)',
 shortName:lang+'-'+name+'Neural',voiceURI:'cihang-microsoft:'+lang+'-'+name+'Neural',lang,cloud:true,localService:false
})));
export function microsoftEquivalent(voiceURI,voices=MICROSOFT_VOICES){
 if(!/microsoft/i.test(voiceURI)||voiceURI.startsWith('cihang-microsoft:'))return null;
 const key=voiceURI.toLowerCase().replace(/[^a-z0-9]/g,'');
 return voices.filter(v=>v.cloud).find(v=>{
  const parts=v.shortName.split('-'),name=parts[2].replace('Neural','').toLowerCase();
  const locale=key.includes('unitedstates')?'en-US':key.includes('unitedkingdom')?'en-GB':/enus/.test(key)?'en-US':/engb/.test(key)?'en-GB':null;
  return (!locale||v.lang===locale)&&key.includes(name)&&(!key.includes('multilingual')||name.includes('multilingual'));
 })??null;
}
