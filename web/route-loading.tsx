import React,{Suspense,useEffect,useState} from 'react';

type Part = {name:string} & ({onBack:()=>void,backLabel:string}|{onBack?:never,backLabel?:never});
type Failure = 'download'|'display';

// A failed dynamic import stays rejected for the lifetime of a document.
// Keep the enclosing form and its local edits mounted. Never automatically
// retry a send, clear site data or reload the tab.
function Recovery({name,onBack,backLabel,failure}:Part & {failure?:Failure}) {
  if (onBack) return <section className="panel" role={failure?'alert':'status'}>
    <h2>{name}{failure?' is unavailable':' is taking longer than usual'}</h2>
    <p>{failure==='download'?'A file did not load. Save any edits before reloading the page to try again.'
      : failure?'This section could not be displayed. Check Tracker before restarting an application.'
      :'Keep waiting or return to your job.'}</p>
    <button type="button" className="primary" autoFocus={!!failure} onClick={onBack}>{backLabel}</button>
  </section>;
  const failed=!!failure;
  return <div className="wrap loading-page" role={failed?'alert':'status'}>
    <h1>{failed?'Couldn’t open '+name:name+' is taking longer than usual'}</h1>
    <p>{failure==='display'?'An error prevented this page from displaying. Try reloading or return to Jobs.'
      : failed?'A required part of this page could not load. Check your connection and try again.':'You can keep waiting or reload the page.'}</p>
    <p>Reloading clears unsaved changes in this tab. Your saved data stays in this browser.</p>
    <div className="actions"><button className="primary" onClick={()=>location.reload()}>Reload {name}</button>
      <a href="/jobs/">Find jobs</a></div>
  </div>;
}

function Loading(props:Part) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{
    const timer=setTimeout(()=>setSlow(true),6000);
    return ()=>clearTimeout(timer);
  },[]);
  return slow ? <Recovery {...props}/> :
    <div className="wrap loading-page ck-loading" role="status">Loading {props.name}…</div>;
}

export default class WorkspaceRoute extends React.Component<Part & {children:React.ReactNode}> {
  state={failure:undefined as Failure|undefined};
  static getDerivedStateFromError(error:unknown) {
    // Keep only a category. Never display, persist or transmit private error text.
    const download = error instanceof Error && /dynamically imported module|module script|importing a module|preload css|load failed|chunkloaderror/i.test(error.message);
    return {failure:download?'download':'display'};
  }
  render() {
    const {children,...part}=this.props;
    return this.state.failure ? <Recovery {...part} failure={this.state.failure}/> :
      <Suspense fallback={<Loading {...part}/>}>{children}</Suspense>;
  }
}
