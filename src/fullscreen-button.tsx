import { useEffect, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import { useWorkspace } from './ui'

export function FullscreenButton({onError}:{onError:(message:string)=>void}) {
  const {t}=useWorkspace()
  const root=document.documentElement
  const [active,setActive]=useState(()=>document.fullscreenElement===root)
  const [installedFullscreen,setInstalledFullscreen]=useState(
    ()=>matchMedia('(display-mode: fullscreen)').matches&&!document.fullscreenElement,
  )

  useEffect(()=>{
    const display=matchMedia('(display-mode: fullscreen)')
    const update=()=>{
      setActive(document.fullscreenElement===root)
      setInstalledFullscreen(display.matches&&!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange',update)
    display.addEventListener('change',update)
    return ()=>{
      document.removeEventListener('fullscreenchange',update)
      display.removeEventListener('change',update)
    }
  },[root])

  if(installedFullscreen||!document.fullscreenEnabled||typeof root.requestFullscreen!=='function')return null

  const label=active?t('الخروج من ملء الشاشة','Exit full screen'):t('ملء الشاشة','Full screen')
  const Icon=active?Minimize:Maximize

  async function toggle() {
    try {
      if(document.fullscreenElement===root)await document.exitFullscreen()
      else await root.requestFullscreen({navigationUI:'hide'})
    } catch {
      onError(t('تعذّر تغيير وضع ملء الشاشة في هذا المتصفح.','This browser could not change full-screen mode.'))
    }
  }

  return <button className="icon-button" type="button" title={label} aria-label={label} onClick={()=>void toggle()}>
    <Icon size={18} aria-hidden="true"/>
  </button>
}
