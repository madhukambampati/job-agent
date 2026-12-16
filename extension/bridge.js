function attachCareerKit(siteOrigin) {
  // Packaged inside a closure with the build's fixed siteOrigin. This is a
  // top-frame isolated script on Home, Jobs, Apply and Autopilot. There is no website API to read
  // the extension's records or trigger a field scan.
  if (location.origin!==siteOrigin || window!==top || !/^\/(?:apply\/|autopilot\/|jobs\/(?:[a-z0-9-]+\/)*)?$/.test(location.pathname)) return;
  let pending=null;
  const announce=(type,detail)=>document.dispatchEvent(new CustomEvent(type,{detail:JSON.stringify(detail),cancelable:true}));
  function forget() {
    if (!pending) return;
    const id=pending.id;
    clearTimeout(pending.timer);
    pending=null;
    chrome.runtime.sendMessage({kind:'forget',id}).catch(()=>{});
  }
  function ready() {
    if (!chrome.runtime.id) return;
    document.documentElement.dataset.careerkitBridge='1';
    document.documentElement.dataset.careerkitReview='1';
    document.documentElement.dataset.careerkitVersion=chrome.runtime.getManifest().version;
    document.dispatchEvent(new Event('careerkit:connected'));
  }
  ready();
  window.addEventListener('pageshow',ready);
  window.addEventListener('pagehide',forget);
  document.addEventListener('careerkit:cancel',e=>{if (pending && pending.id===e.detail) forget();});
  chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if (sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('popup.html') ||
        message?.kind!=='careerkit-return-job' || !pending || message.id!==pending.id ||
        message.link!==pending.link || Date.now()>=pending.expires ||
        typeof message.description!=='string' || message.description.length>100000 ||
        !(message.validUntil===null || Number.isFinite(message.validUntil) && message.validUntil>Date.now())) {
      respond({accepted:false}); return;
    }
    const accepted=!announce('careerkit:posting',message);
    if (accepted) forget();
    respond({accepted});
  });

  // Arm a single listener for the synchronous React handler of a real button
  // activation. Page scripts and events from other documents cannot start one.
  window.addEventListener('click',event=>{
    if (!event.isTrusted || !navigator.userActivation.isActive || !document.hasFocus() ||
        !chrome.runtime.id || event.button!==0) return;
    const practice=event.target.closest?.('.workspace-bar button#careerkit-test-bridge');
    if (practice && !practice.disabled && practice.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) {
      const failed=()=>document.dispatchEvent(new Event('careerkit:test-unavailable'));
      chrome.runtime.sendMessage({kind:'practice',id:crypto.randomUUID(),until:Date.now()+8000})
        .then(result=>{if (!result?.accepted) failed();}).catch(failed);
      return;
    }
    const button=event.target.closest?.('dialog[open].apply-sheet button');
    if (!button || button.disabled || !button.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return;
    const kind=button.id==='careerkit-read-job'?'read':button.id==='careerkit-send-job'?'prepare':
      button.id==='careerkit-review-pack'?'review':'';
    if (!kind) return;
    const deliver=signal=>{
      if (typeof signal.detail!=='string' || signal.detail.length>700000) return;
      let payload;
      try { payload=JSON.parse(signal.detail); } catch { return; }
      if (payload?.kind!==kind || !navigator.userActivation.isActive) return;
      signal.preventDefault();
      forget();
      const id=payload.id;
      const reply=accepted=>announce('careerkit:reply',{id,kind,accepted});
      if (kind==='read') {
        const url=new URL(payload.url);
        pending={id,link:url.origin+url.pathname,expires:Date.now()+600000,timer:setTimeout(forget,600000)};
      }
      chrome.runtime.sendMessage(payload).then(answer=>{
        if (answer?.accepted!==true && pending?.id===id) forget();
        reply(answer?.accepted===true);
      }).catch(()=>{ if (pending?.id===id) forget(); reply(false); });
    };
    button.addEventListener('careerkit:offer',deliver,{once:true});
    const disarm=()=>button.removeEventListener('careerkit:offer',deliver);
    window.addEventListener('click',disarm,{once:true});
    setTimeout(disarm,0);
  },true);
}
