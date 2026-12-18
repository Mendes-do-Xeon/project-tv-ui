(() => {
  if (window.__PC_TVBOX_NAV_INSTALLED__) return;
  const host = location.hostname || '';
  const path = location.pathname || '';
  if (host === '127.0.0.1' || host === 'localhost') return;

  // YouTube TV Enhancer: HD Thumbnails + Built-in Microphone Button
  if (host.includes('youtube.com') && path.startsWith('/tv')) {
    window.__PC_TVBOX_NAV_INSTALLED__ = true;

    const upgradeUrl = (u) => {
      if (!u || typeof u !== 'string') return u;
      if (u.includes('i.ytimg.com/vi/') && /\/(hqdefault|mqdefault|default)\.jpg/.test(u)) {
        return u.replace(/\/(hqdefault|mqdefault|default)\.jpg/, '/sddefault.jpg');
      }
      return u;
    };

    const upgradeThumbs = () => {
      document.querySelectorAll('img').forEach(img => {
        if (img.src && img.src.includes('i.ytimg.com/vi/')) {
          const next = upgradeUrl(img.src);
          if (next !== img.src) img.src = next;
        }
      });
      document.querySelectorAll('[style*="i.ytimg.com"]').forEach(el => {
        const bg = el.style.backgroundImage;
        if (bg) {
          const next = upgradeUrl(bg);
          if (next !== bg) el.style.backgroundImage = next;
        }
      });
    };

    const obs = new MutationObserver(upgradeThumbs);
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });
    setInterval(upgradeThumbs, 1800);

    // Floating Microphone Voice Search Button inside YouTube TV
    const micBtn = document.createElement('button');
    micBtn.id = '__tvbox_yt_mic';
    micBtn.textContent = '🎙 Pesquisar por Voz';
    Object.assign(micBtn.style, {
      position: 'fixed', top: '22px', right: '28px', zIndex: '2147483647',
      background: 'rgba(20, 24, 34, 0.86)', color: '#fff', border: '1px solid rgba(255,255,255,0.22)',
      borderRadius: '999px', padding: '10px 18px', fontSize: '15px', fontWeight: '700',
      fontFamily: 'Segoe UI, sans-serif', cursor: 'pointer', backdropFilter: 'blur(12px)'
    });
    micBtn.onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return;
      const rec = new SR();
      rec.lang = 'pt-BR';
      micBtn.textContent = '🔴 Ouvindo...';
      rec.onresult = (ev) => {
        const q = ev.results[0][0].transcript;
        location.href = `https://www.youtube.com/tv#/search?q=${encodeURIComponent(q)}`;
      };
      rec.onend = () => { micBtn.textContent = '🎙 Pesquisar por Voz'; };
      rec.onerror = () => { micBtn.textContent = '🎙 Pesquisar por Voz'; };
      rec.start();
    };
    const attachMic = () => {
      if (document.body && !document.getElementById('__tvbox_yt_mic')) {
        document.body.appendChild(micBtn);
      }
    };
    setTimeout(attachMic, 800);
    setInterval(attachMic, 2500);
    return;
  }

  window.__PC_TVBOX_NAV_INSTALLED__ = true;

  const style = document.createElement('style');
  style.textContent = `
    [data-tvbox-focus="true"] {
      outline: 4px solid #ffffff !important;
      outline-offset: 3px !important;
      box-shadow: 0 0 0 8px rgba(229, 9, 20, 0.55), 0 10px 30px rgba(0, 0, 0, 0.75) !important;
      transform: scale(1.035) !important;
      transition: transform 0.14s ease, box-shadow 0.14s ease !important;
      z-index: 99999 !important;
      position: relative !important;
    }
    #__tvbox_toast {
      position: fixed;
      top: 24px;
      right: 28px;
      background: rgba(15, 17, 24, 0.9);
      color: #fff;
      font-family: 'Segoe UI', system-ui, sans-serif;
      font-size: 16px;
      font-weight: 600;
      padding: 10px 18px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.18);
      backdrop-filter: blur(12px);
      z-index: 2147483647;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease;
    }
    body.__tvbox_hide_cursor, body.__tvbox_hide_cursor * {
      cursor: none !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);

  let toastTimer = null;
  function showToast(msg) {
    let el = document.getElementById('__tvbox_toast');
    if (!el) {
      el = document.createElement('div');
      el.id = '__tvbox_toast';
      (document.body || document.documentElement).appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 1600);
  }

  let cursorTimer = null;
  window.addEventListener('mousemove', () => {
    document.body && document.body.classList.remove('__tvbox_hide_cursor');
    clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => {
      document.body && document.body.classList.add('__tvbox_hide_cursor');
    }, 3000);
  }, { passive: true });

  const SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    '[role="button"]',
    '[role="link"]',
    '[tabindex]:not([tabindex="-1"])',
    'input:not([type="hidden"]):not([disabled])',
    '.title-card a',
    '.slider-item a',
    '.profile-link',
    '[data-testid*="set-item"]',
    '[data-testid*="card"]'
  ].join(',');

  let currentEl = null;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 18 || rect.height < 18) return false;
    if (rect.bottom < -200 || rect.top > window.innerHeight + 600) return false;
    if (rect.right < -200 || rect.left > window.innerWidth + 600) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) return false;
    return true;
  }

  function getCandidates() {
    const raw = Array.from(document.querySelectorAll(SELECTOR));
    const seen = new Set();
    const out = [];
    for (const el of raw) {
      if (seen.has(el) || !isVisible(el)) continue;
      seen.add(el);
      out.push(el);
    }
    return out;
  }

  function setFocus(el) {
    if (currentEl && currentEl.isConnected) {
      currentEl.removeAttribute('data-tvbox-focus');
    }
    currentEl = el;
    if (currentEl) {
      currentEl.setAttribute('data-tvbox-focus', 'true');
      try { currentEl.focus({ preventScroll: true }); } catch {}
      try {
        currentEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      } catch {}
    }
  }

  function getActiveVideo() {
    const vids = Array.from(document.querySelectorAll('video')).filter(v => {
      const r = v.getBoundingClientRect();
      return r.width > 300 && r.height > 200;
    });
    return vids[0] || null;
  }

  function move(dir) {
    document.body && document.body.classList.add('__tvbox_hide_cursor');
    const video = getActiveVideo();
    if (video && !video.paused && (dir === 'left' || dir === 'right')) {
      video.currentTime = Math.max(0, video.currentTime + (dir === 'right' ? 10 : -10));
      showToast(dir === 'right' ? '+10s' : '-10s');
      return;
    }

    const candidates = getCandidates();
    if (!candidates.length) return;
    if (!currentEl || !currentEl.isConnected || !isVisible(currentEl)) {
      const first = candidates.find(el => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.left >= 0 && r.top < window.innerHeight;
      }) || candidates[0];
      setFocus(first);
      return;
    }

    const cur = currentEl.getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    const cy = cur.top + cur.height / 2;

    let best = null;
    let bestScore = Infinity;

    for (const el of candidates) {
      if (el === currentEl) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width / 2;
      const ey = r.top + r.height / 2;
      const dx = ex - cx;
      const dy = ey - cy;

      if (dir === 'right' && dx <= 8) continue;
      if (dir === 'left' && dx >= -8) continue;
      if (dir === 'down' && dy <= 8) continue;
      if (dir === 'up' && dy >= -8) continue;

      const primary = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
      const secondary = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
      const score = primary + secondary * 2.6;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    if (best) setFocus(best);
  }

  function ok() {
    const video = getActiveVideo();
    if (video && (!currentEl || !currentEl.isConnected)) {
      if (video.paused) { video.play().catch(() => {}); showToast('Reproduzindo'); }
      else { video.pause(); showToast('Pausado'); }
      return;
    }
    if (currentEl && currentEl.isConnected) {
      if (currentEl.tagName === 'INPUT' || currentEl.tagName === 'TEXTAREA') {
        currentEl.focus();
        showToast('Digite pelo celular');
      } else {
        currentEl.click();
      }
    }
  }

  function back() {
    const closeBtn = document.querySelector(
      '.previewModal-close, [aria-label="Close"], [aria-label="Fechar"], [data-uia="control-nav-back"], button[data-testid="back-button"]'
    );
    if (closeBtn && isVisible(closeBtn)) {
      closeBtn.click();
      return;
    }
    if (history.length > 1) {
      history.back();
    }
  }

  function playPause() {
    const video = getActiveVideo();
    if (video) {
      if (video.paused) { video.play().catch(() => {}); showToast('Play'); }
      else { video.pause(); showToast('Pause'); }
    }
  }

  function seek(sec) {
    const video = getActiveVideo();
    if (video) {
      video.currentTime = Math.max(0, video.currentTime + sec);
      showToast(sec > 0 ? `+${sec}s` : `${sec}s`);
    }
  }

  window.__PC_TVBOX_CMD__ = (cmd, payload) => {
    if (cmd === 'up' || cmd === 'down' || cmd === 'left' || cmd === 'right') move(cmd);
    else if (cmd === 'ok') ok();
    else if (cmd === 'back') back();
    else if (cmd === 'play_pause') playPause();
    else if (cmd === 'rewind') seek(-10);
    else if (cmd === 'forward') seek(10);
    else if (cmd === 'toast' && payload) showToast(payload);
  };

  setTimeout(() => showToast('Modo TV Ativo'), 600);
})();
