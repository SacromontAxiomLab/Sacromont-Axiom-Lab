// 极简 service worker：只为让浏览器认为站点"可安装"，不做缓存
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) { /* 直通，不缓存，保证内容永远最新 */ });
