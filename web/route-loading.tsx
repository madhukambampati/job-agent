import React,{Suspense,useEffect,useState} from 'react';

// Keep the navigation and privacy controls mounted if a split bundle fails.
// A new document is needed to retry a rejected ES module in the browser cache.
function Recovery({name,failed=false}:{name:string,failed?:boolean}) {
  return <div className="wrap loading-page" role={failed?'alert':'status'}>
    <h1>{failed?'Couldn’t open '+name:name+' is taking longer than usual'}</h1>
    <p>{failed?'A required part of this page could not load. Check your connection and try again.':'You can keep waiting or reload the page.'}</p>
    <p>Reloading clears unsaved changes in this tab. Your saved data stays in this browser.</p>
    <div className="actions"><button className="primary" onClick={()=>location.reload()}>Reload {name}</button>
      <a href="/jobs/">Find jobs</a></div>
  </div>;
}

function Loading({name}:{name:string}) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{
    const timer=setTimeout(()=>setSlow(true),6000);
    return ()=>clearTimeout(timer);
  },[]);
  return slow ? <Recovery name={name}/> :
    <div className="wrap loading-page ck-loading" role="status">Loading {name}…</div>;
}

export default class WorkspaceRoute extends React.Component<{name:string,children:React.ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  render() {
    const {name,children}=this.props;
    return this.state.failed ? <Recovery name={name} failed/> :
      <Suspense fallback={<Loading name={name}/>}>{children}</Suspense>;
  }
}
