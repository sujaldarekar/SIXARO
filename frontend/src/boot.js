// Keep the retry path independent of WebGL and asset initialization.
import('./main.js').catch(error=>{
 console.error('SIXARO initialization failed',error)
 document.body.dataset.screen='ERROR'
 const alert=document.createElement('section')
 alert.setAttribute('role','alert')
 alert.style.cssText='position:fixed;inset:0;z-index:100;padding:30vh 10vw;background:#050914;color:white;font:20px Segoe UI'
 alert.textContent='SIXARO could not start. Check WebGL hardware acceleration and the local server. '
 const retry=document.createElement('button')
 retry.textContent='Reload game'
 retry.onclick=()=>location.reload()
 alert.append(retry)
 document.body.append(alert)
})
