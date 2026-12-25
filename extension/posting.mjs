// This allowlist describes public detail pages only. It grants no permission to fill
// forms. Discard query strings, fragments and any path that might hold an account.
const uuid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const posting = new RegExp('^/[a-z0-9_-]+/'+uuid+'/?$','i');
const ashbyPosting = new RegExp('^/[a-z0-9_-]+(?:[.][a-z0-9_-]+)*/'+uuid+'/?$','i');
const greenhouse = /^\/[a-z0-9_-]+\/jobs\/\d{1,20}\/?$/i;
// Posting hosts are distinct from login/SSO and profiling hosts. A
// company path, job reference and expected suffix are all required.
const workdayHost = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.wd\d{1,3}\.myworkdayjobs\.com$/;
const icimsHost = /^(?:careers|jobs)-[a-z0-9](?:[a-z0-9-]{0,53}[a-z0-9])?\.icims\.com$/;
const icims = /^\/jobs\/[1-9]\d{0,19}\/[\w.,%~-]+\/job\/?$/;
const smartRecruiters = /^\/[a-z\d_-]{1,128}\/[1-9]\d{0,19}(?:-[\w.,%~-]+)?\/?$/i;
const workday = /^\/(?:[a-z]{2}-[a-z]{2}\/)?[\w-]+\/job\/(?:[\w.,%~-]+\/)?[\w.,%~-]+_[\w-]+\/?$/i;

export function publicPosting(href) {
  if (typeof href !== 'string' || href.length>4096 || !URL.canParse(href)) return null;
  const {origin,protocol,username,password,hostname,port,pathname} = new URL(href);
  let decoded;
  try { decoded=decodeURIComponent(pathname); } catch { return null; }
  if (href.split(/[?#]/,1)[0]!==origin+pathname || /[\p{Cc}\p{Cf}\\]/u.test(href) ||
      protocol !== 'https:' || username || password || port || origin.length+pathname.length>2048 ||
      /%2f/i.test(pathname) || /[%#?@\\\p{Cc}\p{Cf}]|\/(?:profile|account|login|signin|sign-in|register|signup|apply|application|candidate|user|oauth|auth|verify|password|reset|sso)(?:\/|$)/iu.test(decoded)) return null;
  let provider;
  if (/^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/.test(hostname) && greenhouse.test(pathname)) provider='Greenhouse';
  if (['jobs.lever.co','jobs.eu.lever.co'].includes(hostname) && posting.test(pathname)) provider='Lever';
  if (hostname==='jobs.ashbyhq.com' && ashbyPosting.test(pathname)) provider='Ashby';
  if (workdayHost.test(hostname) && workday.test(pathname) && /_[\w-]*\d[\w-]*\/?$/.test(pathname)) provider='Workday';
  if (hostname==='jobs.smartrecruiters.com' && smartRecruiters.test(pathname)) provider='SmartRecruiters';
  if (icimsHost.test(hostname) && icims.test(pathname)) provider='iCIMS';
  return provider ? {origin,provider,link:origin+pathname} : null;
}

// A retained ATS link narrows the ordinary origin and field approvals. Multiple
// employers share a host, so neither the domain nor the job ID alone is enough.
// Board links, manual applications and fixtures keep the normal permission flow.
const formSuffix = { Greenhouse:'', Lever:'/apply', Ashby:'/application' };
export function postingAllowsForm(url, application, posting) {
  if (!application || !posting) return true;
  let source=publicPosting(posting);
  if (!source && URL.canParse(posting)) {
    // Some transfers keep the employer's application link instead of its detail page.
    const direct=new URL(posting);
    const suffix=direct.pathname.match(/\/(apply|application)\/?$/)?.[1];
    if (suffix) {
      direct.pathname=direct.pathname.replace(/\/(?:apply|application)\/?$/,'');
      source=publicPosting(direct.href);
      if (source && formSuffix[source.provider]!=='/'+suffix) return false;
    }
  }
  if (!source) {
    // An invalid link on a known ATS must not fall back to a generic
    // same-origin permission, which could target a different employer.
    return typeof posting==='string' && URL.canParse(posting) &&
      !/(?:^|\.)(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|myworkdaysite\.com|smartrecruiters\.com|icims\.com)\.?$/i.test(new URL(posting).hostname);
  }
  const suffix=formSuffix[source.provider];
  if (suffix===undefined || application.source!==source.origin || !URL.canParse(url)) return false;
  const target=new URL(url);
  if (url.split(/[?#]/,1)[0]!==target.origin+target.pathname ||
      [...target.searchParams.keys()].some(key=>!/^(?:utm_(?:source|medium|campaign|content|term)|ref|source|gh_src|gh_jid|t)$/i.test(key))) return false;
  if (target.searchParams.has('gh_jid') && (source.provider!=='Greenhouse' ||
      target.searchParams.getAll('gh_jid').some(id=>id!==target.pathname.split('/').filter(Boolean).at(-1)))) return false;
  return !target.username && !target.password && target.origin===source.origin &&
    target.pathname.replace(/\/$/,'')===new URL(source.link).pathname.replace(/\/$/,'')+suffix;
}

// Serialized into the top document's isolated world after a one-time approval.
// Only export rendered text from specific posting elements. JobPosting metadata
// can disqualify a posting. It can never supply hidden draft text or a destination.
export function readPosting({url:expected,provider,allowIncomplete=false}) {
  // A passive anti-abuse badge is present on ordinary ATS pages before any
  // challenge appears. Leave it alone. Stop for a rendered challenge, and for
  // a widget whose state cannot be established.
  const challenged = () => {
    const shown = el => {
      const box=el.getBoundingClientRect();
      return box.width>1 && box.height>1 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
    };
    return [...document.querySelectorAll('input[name*="captcha" i],iframe[src*="captcha" i],iframe[src*="challenges.cloudflare.com" i],[data-sitekey],.g-recaptcha,.h-captcha,.cf-turnstile')].some(el => {
      if (el.closest('.grecaptcha-badge')) return false;
      if (el instanceof HTMLInputElement) return el.type!=='hidden';
      if (el instanceof HTMLIFrameElement) return shown(el);
      const frames=[...el.querySelectorAll('iframe')];
      return frames.length ? frames.some(shown) : el.dataset.size!=='invisible';
    });
  };
  if (window !== window.top || location.href!==expected || document.designMode==='on' ||
      document.querySelector('input[type=password],input[autocomplete~="one-time-code" i],input[autocomplete~="username" i],form[action*="login" i],form[action*="log-in" i],form[action*="sign-in" i],form[action*="signin" i]') || challenged()) return null;
  const sharedDescription='[data-testid="job-description"],[itemprop=description],.job-description';
  const selectors = {
    Greenhouse:['.job__title h1,h1.app-title,.job__title-header h1', '.job__description,#content', '.company-name,.job__company-name'],
    Lever:['.posting-headline h2,.posting-headline h1,.posting-header h2', '[data-qa="job-description"],'+sharedDescription, '.posting-headline .company-name'],
    Ashby:['.ashby-job-posting-heading,[class*="_jobPostingHeader_"] h1', '.ashby-job-posting-description,.ashby-job-posting-job-description,[class*="_jobPostingDescription_"]', '.ashby-job-posting-company-name'],
    Workday:['[data-automation-id="jobPostingHeader"]', '[data-automation-id="jobPostingDescription"]', '[data-automation-id="companyName"]'],
    SmartRecruiters:['.job-title, h1[itemprop="title"]', '#st-jobDescription, .job-description', '.company-name'],
    iCIMS:['.iCIMS_Header h1, .iCIMS_JobTitle', '.iCIMS_JobContent, .iCIMS_JobDescription', '.iCIMS_CompanyName'],
  }[provider];
  if (!selectors) return null;
  const excluded='form,fieldset,label,input,textarea,select,button,dialog,iframe,object,embed,script,style,noscript,template,svg,canvas,[hidden],[aria-hidden=true i],[inert],[role=form],[role=combobox],[role=textbox],[contenteditable]';
  const visible = el => {
    if (!(el instanceof HTMLElement) || el.closest(excluded) ||
        !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true})) return false;
    const rect=el.getBoundingClientRect();
    return (rect.width>0 || el.tagName==='BR') && rect.height>0 && rect.right+scrollX>0 &&
      rect.left<innerWidth && rect.bottom+scrollY>0;
  };
  let remaining=4500;
  function read(element,limit) {
    let text='';
    function visit(el) {
      for (const node of el.childNodes) {
        if (--remaining<0) throw new Error();
        if (node.nodeType===Node.TEXT_NODE) {
          if (node.length+text.length>limit) throw new Error();
          text+=node.data;
        } else if (node.nodeType===Node.ELEMENT_NODE && visible(node)) {
          const block = /^(P|DIV|SECTION|LI|BR|H[1-6])$/.test(node.tagName);
          if (block) text+='\n';
          visit(node);
          if (block) text+='\n';
        }
      }
    }
    visit(element);
    return text.replace(/[^\S\n]+/g,' ').replace(/ *\n[ \n]*/g,'\n').trim();
  }
  const norm = text => text.trim().replace(/\s+/g,' ').toLowerCase();
  function select(specific, fallback, limit) {
    for (const selector of [specific,fallback]) {
      const all=document.querySelectorAll(selector);
      if (all.length>15) throw new Error();
      const matches=Array.from(all).filter(visible);
      // Prefer a specific description over any broader matching wrapper.
      const roots=matches.filter(node=>!matches.some(child=>node!==child && node.contains(child)));
      if (roots.length>1) throw new Error();
      if (roots.length) return read(roots[0],limit);
    }
    return '';
  }
  try {
    const title=select(selectors[0],'[data-testid="job-title"],[itemprop=title],main h1',240).replace(/\s+/g,' ');
    // Lever reuses page sections for unrelated content. Only try that older
    // layout when no description label exists, even if a label is hidden.
    const descriptionSelector=provider==='Lever' && !document.querySelector(selectors[1])
      ? '.posting-page .section-wrapper.page-full-width > .section.page-centered' : selectors[1];
    let description=select(descriptionSelector,sharedDescription,100000);
    // Lever keeps duties and requirements in sections beside the introduction.
    // Read only labelled list sections that share the introduction's parent.
    if (provider==='Lever' && description) {
      const [intro,...others]=Array.from(document.querySelectorAll('[data-qa="job-description"]')).filter(visible);
      if (intro && !others.length) for (const section of intro.parentElement.children) {
        if (section===intro || !visible(section) || section.querySelector('[data-qa="job-description"]') ||
            Array.from(section.querySelectorAll('[data-qa="posting-requirements"]')).filter(visible).length!==1) continue;
        description+='\n'+read(section,100000);
      }
    }
    let company=select(selectors[2],'[data-testid="company-name"],[itemprop=hiringOrganization] [itemprop=name]',240).replace(/\s+/g,' ');
    if (provider==='Greenhouse') company=company.replace(/^at /,'');
    // A dedicated application page may omit the public description. Only
    // the extension's local editor accepts incomplete inputs for manual
    // completion. The website handoff always needs a full posting.
    const partial = allowIncomplete===true && ['Greenhouse','Lever','Ashby'].includes(provider);
    if ((!partial && (!title || description.length<30)) || (!title && !description && !document.querySelector('form')) ||
        description.length>100000 ||
        /[\u202a-\u202e\u2066-\u2069]/u.test(title+description+company) ||
        /\b(?:this (?:job|position|posting|opening) (?:is (?:closed|no longer available)|has (?:closed|expired|been filled))|no longer accepting applications)\b/i.test(title+' '+description)) return null;
    const scripts=document.querySelectorAll('script[type="application/ld+json" i]');
    if (scripts.length>12) return null;
    let job, budget=300000;
    for (const script of scripts) {
      if (script.closest('form,[contenteditable]')) continue;
      const raw=script.textContent;
      if ((budget-=raw.length)<0) return null;
      const data=JSON.parse(raw);
      const entries=Array.isArray(data) ? data : [data];
      for (const item of entries) {
        if (Array.isArray(item?.['@graph'])) entries.push(...item['@graph']);
        if (entries.length>100) return null;
        if (![item?.['@type']].flat().includes('JobPosting')) continue;
        if (job) return null;
        job=item;
      }
    }
    let validUntil=null;
    if (job) {
      if (job.title && norm(job.title)!==norm(title)) return null;
      const organization=job.hiringOrganization?.name;
      if (company && organization && norm(company)!==norm(organization)) return null;
      // Some boards show the company in the tab title and opening paragraph
      // without a dedicated company label. Require all three sources to agree.
      if (!company && typeof organization==='string' && organization.trim() && organization.length<=240 && !/[\r\n\t]/.test(organization)) {
        const name=organization.trim();
        const label=norm(document.title);
        if (description.includes(name) && [name+' - '+title,title+' @ '+name,title+' | '+name,
            'Job Application for '+title+' at '+name].some(text=>norm(text)===label)) company=name;
      }
      if (job.url) {
        const url=new URL(job.url,expected);
        const form=location.pathname.replace(/\/$/,'');
        const posting=partial && provider==='Lever' ? form.replace(/\/apply$/,'')
          : partial && provider==='Ashby' ? form.replace(/\/application$/,'') : form;
        if (url.origin!==location.origin || url.username || url.password ||
            ![form,posting].includes(url.pathname.replace(/\/$/,''))) return null;
      }
      if (job.validThrough!=null) {
        if (typeof job.validThrough!=='string' || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(job.validThrough)) return null;
        validUntil=Date.parse(job.validThrough);
        if (!Number.isFinite(validUntil) || validUntil<=Date.now()) return null;
      }
    }
    return {title,description:description.length<30 ? '' : description,company,validUntil};
  } catch { return null; }
}
