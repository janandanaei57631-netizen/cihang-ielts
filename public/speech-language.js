// English word cards contain a word, while sentences and Chinese readings use
// their own entry points. Reject mixed labels rather than guessing what to say.
export function prepareSpeechText(text,lang='en'){
 const value=String(text??'').normalize('NFC').trim();
 if(!value)return {error:'没有可朗读的内容'};
 if(lang==='en'&&(/[\u3400-\u9fff]/u.test(value)||/\/[ˈˌəɪʊɛæɑɔʌɒθðʃʒŋɜɹɡː]/u.test(value)))return {error:'英文朗读内容包含中文或音标，请只选择英文单词、短语或句子。'};
 return {text:value};
}
export function englishLocale(value){return value==='en-GB'?'en-GB':'en-US';}
export function preferDevicePronunciation(text,lang){return lang==='en'&&/^tentative$/i.test(String(text).trim());}
