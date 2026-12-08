import {useEffect,useMemo,useRef,useState} from 'react';
import {HEARTBEAT_MS,MONITOR_POLL_MS,heartbeatResult} from '@kanzus/shared';
import {useAuth} from './use-auth';
const jitter=()=>crypto.getRandomValues(new Uint16Array(1))[0]!%2001;
export function useAttemptHeartbeat(unit:string,id:string,status:string|null){const auth=useAuth(),actor=auth.state?.user?.id,csrf=auth.state?.csrfToken;useEffect(()=>{if(!actor||!csrf||!['IN_PROGRESS','LOCKED'].includes(status??''))return;let live=true,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;const send=async()=>{controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),10000);let again=true;try{const r=await fetch(`/api/monitoring/${unit}/attempts/${id}/heartbeat`,{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{'content-type':'application/json','x-csrf-token':csrf},body:'{}'});if(r.status===401){again=false;void auth.refresh();}else if(r.status===403)again=false;else if(r.ok){const value=heartbeatResult.parse(await r.json());again=value.accepted;}}catch{/* Failure is not a violation or proof of disconnection. */}finally{clearTimeout(timeout);if(live&&again)timer=setTimeout(()=>{void send();},HEARTBEAT_MS-1000+jitter());}};timer=setTimeout(()=>{void send();},jitter());return()=>{live=false;if(timer)clearTimeout(timer);controller?.abort();};},[actor,csrf,unit,id,status]);}
// One authorization boundary covers polls, participant/history requests and actions.
// Invalidation is synchronous: abort alone is insufficient once response parsing has begun.
export function useMonitoringAccess(scope:string){
 const auth=useAuth(),key=`${auth.state?.user?.id??''}/${auth.state?.csrfToken??''}/${scope}`,active=useRef(key),[,render]=useState(0);active.current=key;
 const access=useMemo(()=>{
  let generation=0,signedOut=false;const controllers=new Set<AbortController>();
  const value={key,denied:0,ticket:()=>generation,current:()=>active.current===key&&!signedOut,
   signOut(){value.deny(403);signedOut=true;},
   invalidate(){generation++;for(const c of controllers)c.abort();controllers.clear();},
   deny(status:number){if(!value.current())return;value.invalidate();value.denied=status;render(n=>n+1);if(status===401)void auth.refresh();},
   async request<T>(path:string,parse:(response:Response)=>Promise<T>,init:RequestInit={},recover=false):Promise<T>{
    if(!value.current()||(value.denied&&!recover))throw new DOMException('Monitoring scope invalid','AbortError');
    const gen=generation,controller=new AbortController();controllers.add(controller);
    const valid=()=>value.current()&&gen===generation;
    try{
     const response=await fetch(path,{...init,credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000),...(init.signal?[init.signal]:[])])});
     if(!valid())throw new DOMException('Monitoring scope changed','AbortError');
     if(response.status===401||response.status===403){value.deny(response.status);throw new DOMException('Monitoring authorization denied','AbortError');}
     if(!response.ok)throw new Error('Permintaan monitoring gagal. Data terakhir mungkin kedaluwarsa.');
     const result=await parse(response);
     if(!valid())throw new DOMException('Monitoring scope changed','AbortError');
     if(recover&&value.denied){value.denied=0;render(n=>n+1);}
     return result;
    }finally{controllers.delete(controller);}
   }};return value;
 },[key,auth.refresh]);
 useEffect(()=>{const logout=()=>access.signOut();window.addEventListener('kanzus:before-signout',logout);return()=>{access.invalidate();window.removeEventListener('kanzus:before-signout',logout);};},[access]);
 return access;
}
type MonitoringAccess=ReturnType<typeof useMonitoringAccess>;
export function useMonitoring<T>(path:string|null,schema:{parse:(input:unknown)=>T},access:MonitoringAccess){
 const key=`${access.key}/${path??''}`,generation=useRef(0),refreshRef=useRef<()=>Promise<void>>(async()=>{}),stopRef=useRef<()=>void>(()=>{});
 const [record,setRecord]=useState<{key:string;value:T;at:string}|null>(null),[loading,setLoading]=useState(!!path),[error,setError]=useState(''),[stale,setStale]=useState(false);
 useEffect(()=>{
  const gen=++generation.current;setRecord(null);setError('');setStale(false);setLoading(!!path&&!access.denied);
  if(!path){refreshRef.current=async()=>{};return;}
  let live=true,flight=false,failures=0,timer:ReturnType<typeof setTimeout>|undefined,controller:AbortController|undefined;
  const run=async(manual=false)=>{
   if(!live||flight||(!manual&&access.denied))return;if(manual)failures=0;if(timer)clearTimeout(timer);
   flight=true;controller=new AbortController();setLoading(true);
   try{
    const value=await access.request(path,async r=>schema.parse(await r.json()),{signal:controller.signal},manual);
    if(!live||gen!==generation.current||access.denied)return;
    setRecord({key,value,at:new Date().toISOString()});setError('');setStale(false);failures=0;
   }catch(e){if(live&&gen===generation.current&&!access.denied&&access.current()){failures++;setError(e instanceof Error?e.message:'Koneksi monitoring gagal.');setStale(true);}}
   finally{flight=false;if(live&&gen===generation.current){setLoading(false);if(!access.denied&&!document.hidden&&failures<3)timer=setTimeout(()=>{void run();},Math.min(60000,MONITOR_POLL_MS*2**failures)+jitter());}}
  };
  refreshRef.current=()=>run(true);stopRef.current=()=>{if(timer)clearTimeout(timer);controller?.abort();};
  const visibility=()=>{if(timer)clearTimeout(timer);if(!document.hidden&&failures<3&&!access.denied)void run();};
  document.addEventListener('visibilitychange',visibility);if(!document.hidden&&!access.denied)void run();
  return()=>{live=false;generation.current++;if(timer)clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',visibility);};
 },[key,path,schema,access]);
 useEffect(()=>{if(access.denied){stopRef.current();setRecord(null);setError('');setStale(false);setLoading(false);}},[access,access.denied]);
 return {data:!access.denied&&record?.key===key?record.value:null,lastRefresh:!access.denied&&record?.key===key?record.at:null,loading:!access.denied&&loading,error:access.denied?(access.denied===401?'Sesi tidak sah. Silakan masuk kembali.':'Akses monitoring dicabut atau tidak diizinkan.'):error,stale:!access.denied&&stale,refresh:()=>refreshRef.current()};
}
