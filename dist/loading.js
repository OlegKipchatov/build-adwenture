const panel=document.querySelector('#loading'), label=panel.querySelector('p');
const main=document.querySelector('main');
export const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
export const stage=async text=>{
  main.inert=true;
  main.setAttribute('aria-busy','true');
  panel.hidden=false;
  label.textContent=text;
  await paint();
};
export const ready=()=>{
  panel.hidden=true;
  main.inert=false;
  main.setAttribute('aria-busy','false');
};
export const fail=error=>{
  console.error(error);
  panel.hidden=false;
  panel.querySelector('i').hidden=true;
  label.textContent=error.message==='webgl'?'Для игры нужна поддержка WebGL 2':'Не удалось загрузить мир';
  const retry=panel.querySelector('button');
  retry.hidden=false;
  retry.onclick=()=>location.reload();
};
export const prepare=async data=>{
  let worker;
  try{
    worker=new Worker(new URL('./world-worker.js',import.meta.url),{type:'module'});
    return await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=worker.onmessageerror=reject;
      worker.postMessage(data);
    });
  }catch{
    const {generate}=await import('./world-init.js');
    return generate(structuredClone(data));
  }finally{worker?.terminate();}
};
