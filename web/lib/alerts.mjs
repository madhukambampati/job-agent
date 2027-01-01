import {call} from './one-tap.mjs';
import {readLocal,saveLocal} from './local.mjs';

// Phone alerts. The browser gives this site a push address, and only the private
// service receives it. The alert itself has no job or employer in it.
export function alertSupport() {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return Notification.permission === 'denied' ? 'blocked' : 'ready';
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'install' : 'none';
}
const bytes = value => Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c => c.charCodeAt(0));
const sameKey = (subscription,key) => {
  const used = new Uint8Array(subscription.options?.applicationServerKey ?? []);
  return used.length === key.length && used.every((byte,i) => byte === key[i]);
};
async function connect() {
  const {key} = await call('GET','alerts'), wanted = bytes(key);
  await navigator.serviceWorker.register('/alerts.js');
  const worker = await navigator.serviceWorker.ready;
  let subscription = await worker.pushManager.getSubscription();
  // An address made for an older key would fail without a message.
  if (subscription && !sameKey(subscription,wanted)) { await subscription.unsubscribe(); subscription = null; }
  subscription ??= await worker.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:wanted});
  await call('POST','alerts',{address:subscription.endpoint});
}
export async function alertsOn() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are off for this site. Allow them in your browser settings.');
  await connect();
  saveLocal('applyAlerts',true);
}
export async function alertsOff() {
  await call('DELETE','alerts');
  saveLocal('applyAlerts',false);
  const worker = await navigator.serviceWorker?.getRegistration('/alerts.js');
  await (await worker?.pushManager.getSubscription())?.unsubscribe();
}
export const alertsWanted = () => readLocal('applyAlerts',false) === true;
// A browser can replace its address. Sending the current one again is harmless.
export async function alertsRefresh() {
  if (alertsWanted() && alertSupport() === 'ready' && Notification.permission === 'granted') await connect();
}
