// Desktop alerts are optional and local. Never include portal/pack text or
// accept a title, message, URL, notification ID or icon from a page.
const permission = {permissions:['notifications']};
const notification = 'careerkit-activity';
const labels = {
  verification:'Verification checks waiting',
  missing:'Items needing your review',
  confirmed:'New confirmations recorded',
};
const exclusive = task => navigator.locks.request('careerkit-alerts',task);

export async function alertsEnabled(api = chrome) {
  return (await api.storage.local.get('desktopAlerts')).desktopAlerts === true &&
    await api.permissions.contains(permission);
}

// Call synchronously inside the options page click handler. A later disable
// or reset invalidates a pending request, even in a different options tab.
export async function enableAlerts(api = chrome) {
  const prompt = crypto.randomUUID();
  const pending = api.storage.session.set({alertPrompt:prompt});
  const granted = await api.permissions.request(permission).catch(()=>false);
  await pending;
  return exclusive(async()=>{
    if ((await api.storage.session.get('alertPrompt')).alertPrompt !== prompt) return false;
    await api.storage.session.remove('alertPrompt');
    if (!granted || !await api.permissions.contains(permission)) {
      await api.storage.local.remove('desktopAlerts');
      return false;
    }
    await api.storage.local.set({desktopAlerts:true});
    return true;
  });
}

export function disableAlerts(api = chrome) {
  return exclusive(async()=>{
    await api.storage.session.remove('alertPrompt');
    await api.storage.local.remove('desktopAlerts');
    if (await api.permissions.contains(permission)) {
      await api.notifications?.clear(notification).catch(()=>{});
      await api.permissions.remove(permission).catch(()=>{});
    }
  });
}

export async function notifyCount(kind, count, api = chrome) {
  if (!Object.hasOwn(labels,kind) || !Number.isSafeInteger(count) || count < 1 || count > 300) return;
  // An OS denial or an unavailable notification service must never change
  // queue state, block review, or cause a second attempt at a submission.
  try {
    await exclusive(async()=>{
      if (!await alertsEnabled(api)) return;
      await api.notifications.create(notification,{
        type:'basic',title:'AspirantsForYou',iconUrl:api.runtime.getURL('notification.png'),
        message:labels[kind] + ' · ' + count,
      });
    });
  } catch {}
}
