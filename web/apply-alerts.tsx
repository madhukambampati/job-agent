import React,{useEffect,useState} from 'react';
import {BellRing} from 'lucide-react';
import {alertSupport,alertsOff,alertsOn,alertsRefresh,alertsWanted} from './lib/alerts.mjs';

const why={
  install:'On iPhone, add this site to your Home Screen from the Share menu. Open it from there, connect it once, and turn alerts on.',
  blocked:'Notifications are blocked for this site. Allow them in your browser settings, then reload.',
  none:'This browser cannot show alerts. Use Chrome on your phone.',
};
export function ApplyAlerts() {
  const [on,setOn]=useState(alertsWanted); const [busy,setBusy]=useState(false); const [message,setMessage]=useState('');
  const support=alertSupport();
  useEffect(()=>{alertsRefresh().catch(()=>{});},[]);
  const act=async()=>{
    setBusy(true);setMessage('');
    try{if(on){await alertsOff();setOn(false);setMessage('Alerts are off on this device.');}else{await alertsOn();setOn(true);}}
    catch(reason){setMessage(reason.message);}finally{setBusy(false);}
  };
  return <section className="ck-panel" id="alerts"><h2><BellRing size={18}/>Phone alerts {on&&<em className="ot-new">On</em>}</h2>
    <p>{on?'This device gets an alert when an application needs you or an employer reply is found.':'Get an alert on this device when a form is ready for your approval or asks you something. The alert names no job or employer.'}</p>
    {support!=='ready'&&!on?<p>{why[support]}</p>:<button className={on?'':'primary'} disabled={busy} onClick={()=>void act()}>{on?'Turn off alerts':'Turn on alerts'}</button>}
    <p role="status">{message}</p></section>;
}
