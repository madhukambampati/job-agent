// Shows one fixed alert. It has no fetch handler and stores nothing.
self.addEventListener('push',event=>event.waitUntil(self.registration.showNotification('AspirantsForYou',{
  body:'An application needs you, or an employer replied.',tag:'apply',renotify:true,icon:'/app-icon-192.png',badge:'/app-icon-192.png',
})));
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const page=new URL('/one-tap/#needs',self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:'window'}).then(async list=>{
    const open=list.find(client=>new URL(client.url).pathname==='/one-tap/');
    if(!open) return self.clients.openWindow(page);
    await open.navigate(page).catch(()=>null);
    return open.focus();
  }));
});
