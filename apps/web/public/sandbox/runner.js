/* Runs one snippet at a time in a dedicated worker and relays its output to the parent page. */
(function () {
  "use strict";
  var MAX_LINES = 500;
  var worker = null;
  var lines = 0;
  // Everything before the user's code is on one line, so error line numbers only need -1.
  var PRELUDE = [
    "(function(){",
    "var post=self.postMessage.bind(self);",
    "var fmt=function(v){if(typeof v==='string')return v;if(v instanceof Error)return v.name+': '+v.message;try{var s=JSON.stringify(v,function(k,x){return typeof x==='bigint'?x.toString()+'n':x===undefined?'undefined':x;});return s===undefined?String(v):s;}catch(e){return String(v);}};",
    "['log','info','warn','error','debug'].forEach(function(k){console[k]=function(){post({type:'log',level:k,text:Array.prototype.map.call(arguments,fmt).join(' ')});};});",
    "self.addEventListener('unhandledrejection',function(e){post({type:'error',text:'Uncaught (in promise) '+fmt(e.reason)});});",
    "['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','indexedDB','caches','BroadcastChannel','Worker','SharedWorker','WebTransport'].forEach(function(k){try{Object.defineProperty(self,k,{value:undefined,configurable:false});}catch(e){}});",
    "self.onmessage=null;",
    "})();",
  ].join("");

  function send(msg) { parent.postMessage(msg, "*"); }
  function stop() { if (worker) { worker.terminate(); worker = null; } }

  window.addEventListener("message", function (e) {
    if (e.source !== parent) return;
    var m = e.data || {};
    if (m.type === "stop") { stop(); return; }
    if (m.type !== "run" || typeof m.code !== "string" || m.code.length > 100000) return;
    stop();
    lines = 0;
    var id = m.id;
    // WebKit redacts uncaught worker exceptions even in the worker's error
    // event. Catch them at the source without eval or a less isolated frame.
    var src = PRELUDE + "try{\n" + m.code +
      "\n}catch(reason){self.postMessage({type:'error',text:String(reason)});}" +
      "self.postMessage({type:'done'});";
    var url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = function (ev) {
      var d = ev.data || {};
      if (d.type === "log" || d.type === "error") {
        lines++;
        if (lines > MAX_LINES) { if (lines === MAX_LINES + 1) send({ id: id, type: "error", text: "Output stopped after " + MAX_LINES + " lines." }); stop(); send({ id: id, type: "done" }); return; }
        send({ id: id, type: d.type, level: d.level, text: String(d.text).slice(0, 2000) });
      } else if (d.type === "done") send({ id: id, type: "done" });
    };
    worker.onerror = function (ev) {
      ev.preventDefault();
      var line = ev.lineno ? " (line " + Math.max(1, ev.lineno - 1) + ")" : "";
      send({ id: id, type: "error", text: (ev.message && ev.message !== "Script error." ? ev.message : "Could not run this code. Check the JavaScript syntax.") + line });
      send({ id: id, type: "done" });
    };
  });
  send({ type: "ready" });
})();
