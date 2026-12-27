/* ============================================================
   SacroMont Axiom Lab — shared script
   - mobile menu toggle / ESC / link close
   - active nav highlight
   - obfuscated contact email (assembled at runtime)
   ============================================================ */
(function(){
  "use strict";

  /* ---------- mobile menu ---------- */
  var burger = document.getElementById('snavBurger');
  var menu = document.getElementById('snavMenu');

  function closeMenu(){
    document.body.classList.remove('menu-open');
    if (burger){
      burger.setAttribute('aria-expanded', 'false');
      burger.setAttribute('aria-label', '打开菜单');
    }
  }
  function openMenu(){
    document.body.classList.add('menu-open');
    if (burger){
      burger.setAttribute('aria-expanded', 'true');
      burger.setAttribute('aria-label', '关闭菜单');
    }
  }
  if (burger && menu){
    burger.addEventListener('click', function(){
      document.body.classList.contains('menu-open') ? closeMenu() : openMenu();
    });
    menu.querySelectorAll('a').forEach(function(a){
      a.addEventListener('click', closeMenu);
    });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape') closeMenu();
    });
  }

  /* ---------- active link ---------- */
  var path = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var map = { 'index.html':'works', 'about.html':'about', 'journal.html':'journal', 'contact.html':'contact', 'music.html':'music', 'stars.html':'sky' };
  var key = (document.body && document.body.getAttribute('data-page')) || map[path];
  document.querySelectorAll('[data-nav]').forEach(function(a){
    if (key && a.getAttribute('data-nav') === key) a.classList.add('on');
  });

  /* ---------- email (assembled at runtime) ---------- */
  var addr = ['contact', '@', 'sacromont', '.', 'cn'].join('');
  document.querySelectorAll('[data-mail]').forEach(function(el){
    el.textContent = addr;
    el.setAttribute('href', 'mailto:' + addr);
  });

  /* ---------- contact form: compose a mailto ---------- */
  var cform = document.getElementById('contactForm');
  if (cform){
    cform.addEventListener('submit', function(e){
      e.preventDefault();
      var v = function(n){ var el = cform.querySelector('[name="' + n + '"]'); return el ? el.value : ''; };
      var name = v('name'), email = v('email'), msg = v('message');
      var subject = '网站留言 — ' + (name || '访客');
      var body = '称呼：' + name + '\n邮箱：' + email + '\n\n' + msg;
      window.location.href = 'mailto:' + addr + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    });
  }

  /* ---------- page fade (only top-level pages; iframe uses the shell) ---------- */
  var topLevel = window.self === window.top;
  if (topLevel){
    var fading = false;
    // Coming back from bfcache: the snapshotted body may still be mid fade-out.
    window.addEventListener('pageshow', function(ev){
      if (!ev.persisted || !document.body) return;
      var body = document.body;
      body.style.animation = 'none';
      if (body.getAnimations) body.getAnimations().forEach(function(a){ a.cancel(); });
      body.style.opacity = '1';
      fading = false;
    });
    document.addEventListener('click', function(e){
      if (fading || e.defaultPrevented) return;
      if (e.button && e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      if (a.target && a.target !== '_self') return;
      if (a.hasAttribute('download')) return;
      var raw = a.getAttribute('href');
      if (!raw || raw.charAt(0) === '#') return;
      var u;
      try { u = new URL(raw, location.href); } catch(err) { return; }
      if (!/\.html$/i.test(u.pathname)) return;
      var sameSite = (u.protocol === 'file:' && location.protocol === 'file:') || u.host === location.host;
      if (!sameSite) return;
      if (u.pathname === location.pathname && u.search === location.search) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      e.preventDefault();
      fading = true;
      var body = document.body;
      var from = parseFloat(window.getComputedStyle(body).opacity);
      if (!isFinite(from)) from = 1;
      if (body.animate){
        body.style.animation = 'none';
        body.animate([{ opacity: from }, { opacity: 0 }], { duration: 180, easing: 'ease', fill: 'forwards' });
        setTimeout(function(){ location.href = u.href; }, 190);
      } else {
        location.href = u.href;
      }
    }, false);
  }
})();
