// A dedicated, script-only callback. Microsoft sends a short-lived PKCE
// authorization code via fragment, never the mailbox token. Clear the
// address before the original tab can collect the response.
(() => {
  const received=Date.now(),lifetime=30000;
  let response=location.hash;
  const invalid=location.search || location.pathname!=='/mail-provider-return/' ||
    window.opener || window.top!==window.self || response.length>16384;
  history.replaceState(null,'',location.pathname);
  if (invalid) return;
  Object.defineProperty(window,'takeMailResponse',{value:state=>{
    const value=response;
    response='';
    // A suspended popup cannot rely on its timer to retire this response.
    const elapsed=Date.now()-received;
    if (!value || elapsed<0 || elapsed>=lifetime) return '';
    return new URLSearchParams(value.slice(1)).get('state')===state ? value : '';
  }});
  setTimeout(()=>{response='';},lifetime);
})();
