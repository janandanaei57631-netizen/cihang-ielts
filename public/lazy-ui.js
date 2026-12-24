// Synchronous navigation guards stay available before optional feature code loads.
export function lazyUI(loader,defaults={}){
 let instance=null,pending=null;
 const ensure=()=>{if(instance)return Promise.resolve(instance);if(!pending)pending=Promise.resolve().then(loader).then(ui=>{instance=ui;return ui;}).catch(error=>{pending=null;throw error;});return pending;};
 return new Proxy({ensure},{get(target,key){if(key==='ensure')return ensure;if(instance)return instance[key];if(Object.hasOwn(defaults,key))return defaults[key];return (...args)=>ensure().then(ui=>ui[key](...args));}});
}
