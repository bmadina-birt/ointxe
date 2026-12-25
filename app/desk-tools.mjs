import {uploaded,articleHTML} from './news.mjs';

// El servidor solo recibe los píxeles de la copia preparada para la web.
export async function uploadPhoto(file,section=''){
  if(!file?.type.startsWith('image/')||file.type==='image/svg+xml'||file.size>20000000)throw Error('photo');
  const bitmap=await createImageBitmap(file);
  const factor=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*factor));
  canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  const ctx=canvas.getContext('2d',{alpha:section==='partners'});
  if(section!=='partners'){ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);}
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const encode=(mime,quality)=>new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
  let photo=await encode('image/webp',.84);
  if(photo?.type!=='image/webp'||photo.size>1600000)photo=await encode('image/jpeg',.72);
  if(!photo||photo.size>1600000)throw Error('photo');
  const res=await fetch(section?'/api/gestion/'+section+'/archivo':'/api/fotos',{method:'POST',headers:{'X-Club-Request':'1','Content-Type':photo.type},
    body:photo,cache:'no-store',redirect:'error'});
  if(!res.ok)throw Error(res.status===403?'auth':'upload');
  const {id}=await res.json();
  if(section?!/^pic-[a-f0-9-]{36}$/.test(id):!uploaded(id))throw Error('upload');
  return id;
}

// El formato se limita a texto, énfasis, subtítulos y listas. Nunca se persiste HTML.
export function formattedText(root){
  function read(node){
    if(node.nodeType===3)return node.nodeValue.replaceAll('\u00a0',' ');
    if(node.tagName==='BR')return '\n';
    const children=Array.from(node.childNodes,read).join('');
    const inside=children.trim();
    if(!inside)return children;
    switch(node.tagName){
      case 'STRONG':case 'B':return children.replace(inside,()=>'**'+inside+'**');
      case 'EM':case 'I':return children.replace(inside,()=>'__'+inside+'__');
      case 'LI':return '\n- '+inside+'\n';
      case 'H3':return '\n## '+inside+'\n';
      case 'P':case 'DIV':return '\n'+inside+'\n';
      default:return children;
    }
  }
  return read(root).trim().replace(/\n+/g,'\n');
}
export function attachComposer(root,copy,esc,onChange){
  const area=root.querySelector('[data-prose]');
  area.innerHTML=articleHTML(copy.body,esc);
  const record=()=>{copy.body=formattedText(area);onChange();};
  area.oninput=record;
  area.ondrop=e=>e.preventDefault();
  area.onpaste=e=>{
    e.preventDefault();
    document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
  };
  root.querySelectorAll('[data-format]').forEach(button=>{
    button.onmousedown=e=>e.preventDefault();
    button.onclick=()=>{
      area.focus();
      const command=button.dataset.format;
      const selection=window.getSelection();
      if(!area.contains(selection.anchorNode))return;
      if(command==='formatBlock'){
        const element=selection.anchorNode.nodeType===3?selection.anchorNode.parentElement:selection.anchorNode;
        document.execCommand(command,false,element.closest('h3')?'p':'h3');
      }else document.execCommand(command,false);
      record();
    };
  });
}
