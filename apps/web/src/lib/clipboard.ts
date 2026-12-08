/** Works in secure browsers and HTTP school LANs; never persists the copied value. */
export async function copyText(value:string){
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(value);return;}}catch{/* Permission denied: use the local selection fallback. */}
 const previous=document.activeElement,field=document.createElement('textarea');field.value=value;field.readOnly=true;field.style.position='fixed';field.style.top='0';field.style.left='-10000px';document.body.append(field);field.select();field.setSelectionRange(0,value.length);
 try{if(!document.execCommand('copy'))throw new Error('Salin otomatis tidak tersedia. Pilih token lalu salin secara manual.');}finally{field.remove();if(previous instanceof HTMLElement)previous.focus();}
}
