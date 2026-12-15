/* detraOS — Neutral Graphite Web-OS + Live Bayer 8x8 Shader Synth + Drag/Resize + Tab-Complete Terminal */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     1. FULL-BLEED ANIMATED WALLPAPER + AMBIENT EMBERS (NO CURSOR REACTION)
     ========================================================= */
  const WALLPAPERS = [
    { name: 'STUDIO',   url: './assets/wallpapers/wp-studio.jpg',   mono: false },
    { name: 'FLAME',    url: './assets/wallpapers/wp-flame.jpg',    mono: false },
    { name: 'TALISMAN', url: './assets/wallpapers/wp-talisman.jpg', mono: false },
  ];

  const PAL_DEFAULT_WP = { 2: 0, 0: 1, 1: 2 }; // MONO->STUDIO, EMBER->FLAME, ARCH->TALISMAN

  const shaderCfg = {
    mode: 0,      // 0 = STUDIO, 1 = FLAME, 2 = TALISMAN
    blur: 14,     // 0..24 px frosted glass blur
    speed: 0.6,   // 0..2.5x ember particle speed
    intensity: 0.88, // wallpaper brightness
    palette: 2,   // 2 = MONO (default with STUDIO), 0 = EMBER, 1 = ARCH
    glass: 0.78,  // crisp smoked obsidian window opacity (0.30..0.92)
  };

  const canvas = document.getElementById('ditherCanvas');
  const wpStage = document.getElementById('wallpaperStage');
  const wpImgA = document.getElementById('wallpaperImgA');
  const wpImgB = document.getElementById('wallpaperImgB');
  const themeWave = document.getElementById('themeWave');
  const hudCoords = document.getElementById('shaderCoords');
  const hudFps = document.getElementById('shaderFps');
  const waybarBadge = document.getElementById('waybarShaderBadge');
  let wpFrontIsA = true;
  let lastWpUrl = WALLPAPERS[0].url;

  // Silently preload secondary wallpapers so switching themes is instant
  setTimeout(() => {
    WALLPAPERS.slice(1).forEach((w) => {
      const im = new Image();
      im.src = w.url;
    });
  }, 600);

  function triggerThemeWave(sourceEl) {
    if (!themeWave || reducedMotion) return;
    if (sourceEl && sourceEl.getBoundingClientRect) {
      const r = sourceEl.getBoundingClientRect();
      themeWave.style.setProperty('--wx', Math.round(r.left + r.width / 2) + 'px');
      themeWave.style.setProperty('--wy', Math.round(r.top + r.height / 2) + 'px');
    }
    themeWave.classList.remove('is-rippling');
    void themeWave.offsetWidth;
    themeWave.classList.add('is-rippling');
  }

  function initShader(el) {
    const ctx = el.getContext('2d');
    if (!ctx) return null;

    const PARTICLE_COLORS = [
      ['255, 168, 88', '245, 118, 48', '255, 214, 150'], // EMBER fire sparks
      ['82, 224, 168', '42, 178, 128', '175, 248, 218'], // JADE emerald sparks
      ['236, 236, 242', '185, 185, 198', '255, 255, 255'], // MONO ash dust
    ];

    let w = 1, h = 1, dpr = 1;
    let lastNow = performance.now();
    let fpsFrames = 0;
    let fpsStamp = lastNow;
    let rafId = 0;

    function spawn(randomY) {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 10 + Math.random() * 60,
        r: 0.9 + Math.random() * 2.4,
        vy: 14 + Math.random() * 34,
        vx: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.22 + Math.random() * 0.52,
        ci: Math.floor(Math.random() * 3),
      };
    }

    const particles = [];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, window.innerWidth);
      h = Math.max(1, window.innerHeight);
      el.width = Math.floor(w * dpr);
      el.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!particles.length) {
        for (let i = 0; i < 42; i++) particles.push(spawn(true));
      }
      if (reducedMotion) render(performance.now());
    }

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !reducedMotion && !rafId) {
        lastNow = performance.now();
        fpsStamp = lastNow;
        fpsFrames = 0;
        rafId = requestAnimationFrame(loop);
      }
    });

    function render(now) {
      const dt = Math.min((now - lastNow) * 0.001, 0.05);
      lastNow = now;

      fpsFrames += 1;
      if (now - fpsStamp >= 500) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsStamp));
        if (hudFps) hudFps.textContent = Math.min(fps, 144) + ' FPS';
        fpsFrames = 0;
        fpsStamp = now;
      }

      ctx.clearRect(0, 0, w, h);
      if (shaderCfg.speed <= 0.01) return;

      const pal = PARTICLE_COLORS[shaderCfg.palette] || PARTICLE_COLORS[0];
      const sp = shaderCfg.speed;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.y -= pt.vy * sp * dt;
        pt.phase += dt * 1.4 * sp;
        pt.x += (pt.vx + Math.sin(pt.phase) * 12) * sp * dt;
        if (pt.y < -20 || pt.x < -30 || pt.x > w + 30) {
          particles[i] = spawn(false);
          continue;
        }
        const fade = Math.min(1, pt.y / (h * 0.22)) * Math.min(1, (h - pt.y) / (h * 0.12));
        const a = Math.max(0, pt.alpha * fade * (0.7 + 0.3 * Math.sin(pt.phase * 1.8)));
        const rgb = pal[pt.ci];
        const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, pt.r * 3.4);
        grad.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
        grad.addColorStop(0.4, `rgba(${rgb}, ${(a * 0.45).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function loop(now) {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      render(now);
      rafId = requestAnimationFrame(loop);
    }

    resize();
    if (!reducedMotion) rafId = requestAnimationFrame(loop);

    return {
      pulse() {
        for (let i = 0; i < 16; i++) {
          const p = spawn(false);
          p.y = h * (0.72 + Math.random() * 0.28);
          p.vy *= 1.6;
          p.alpha = 0.72;
          particles.push(p);
        }
        if (particles.length > 72) particles.splice(0, particles.length - 72);
      },
      redraw() {
        if (reducedMotion) render(performance.now());
      },
    };
  }

  const shaderApi = canvas ? initShader(canvas) : null;

  function syncShaderUI() {
    const wp = WALLPAPERS[shaderCfg.mode] || WALLPAPERS[0];
    if (wpImgA && wpImgB && wp.url !== lastWpUrl) {
      const nextEl = wpFrontIsA ? wpImgB : wpImgA;
      const prevEl = wpFrontIsA ? wpImgA : wpImgB;
      nextEl.style.backgroundImage = `url('${wp.url}')`;
      nextEl.classList.add('is-active');
      prevEl.classList.remove('is-active');
      wpFrontIsA = !wpFrontIsA;
      lastWpUrl = wp.url;
    }
    if (wpStage) wpStage.classList.toggle('is-mono', wp.mono);
    if (waybarBadge) waybarBadge.textContent = wp.name + ' · ' + Math.round(shaderCfg.glass * 100) + '%';
    if (hudCoords) hudCoords.textContent = 'HYPRPAPER';
    document.body.dataset.pal = String(shaderCfg.palette);

    document.querySelectorAll('[data-shader-mode]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.shaderMode) === shaderCfg.mode);
    });
    document.querySelectorAll('[data-shader-pal]').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.shaderPal) === shaderCfg.palette);
    });
    const cellOut = document.getElementById('valCell');
    const speedOut = document.getElementById('valSpeed');
    const intOut = document.getElementById('valInt');
    const glassOut = document.getElementById('valGlass');
    if (cellOut) cellOut.textContent = shaderCfg.blur + 'px';
    if (speedOut) speedOut.textContent = shaderCfg.speed.toFixed(1) + 'x';
    if (intOut) intOut.textContent = Math.round(shaderCfg.intensity * 100) + '%';
    if (glassOut) glassOut.textContent = Math.round(shaderCfg.glass * 100) + '%';
    document.documentElement.style.setProperty('--win-alpha', String(shaderCfg.glass));
    document.documentElement.style.setProperty('--win-blur', shaderCfg.blur + 'px');
    document.documentElement.style.setProperty('--wp-bright', String(shaderCfg.intensity));
    const rCell = document.getElementById('rngCell');
    const rSpeed = document.getElementById('rngSpeed');
    const rInt = document.getElementById('rngInt');
    const rGlass = document.getElementById('rngGlass');
    if (rCell) rCell.value = String(shaderCfg.blur);
    if (rSpeed) rSpeed.value = String(shaderCfg.speed);
    if (rInt) rInt.value = String(shaderCfg.intensity);
    if (rGlass) rGlass.value = String(shaderCfg.glass);
    if (typeof syncEyeThemeTag === 'function') syncEyeThemeTag();
    if (typeof syncIframePalette === 'function') syncIframePalette();
    if (shaderApi) shaderApi.redraw();
  }

  document.querySelectorAll('[data-shader-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      shaderCfg.mode = Number(btn.dataset.shaderMode);
      syncShaderUI();
      if (shaderApi) shaderApi.pulse();
    });
  });
  document.querySelectorAll('[data-shader-pal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPal = Number(btn.dataset.shaderPal);
      shaderCfg.palette = nextPal;
      if (typeof PAL_DEFAULT_WP[nextPal] === 'number') {
        shaderCfg.mode = PAL_DEFAULT_WP[nextPal];
      }
      syncShaderUI();
      triggerThemeWave(btn);
      if (shaderApi) shaderApi.pulse();
    });
  });
  const rngCell = document.getElementById('rngCell');
  const rngSpeed = document.getElementById('rngSpeed');
  const rngInt = document.getElementById('rngInt');
  const rngGlass = document.getElementById('rngGlass');
  if (rngCell) rngCell.addEventListener('input', () => { shaderCfg.blur = Number(rngCell.value); syncShaderUI(); });
  if (rngSpeed) rngSpeed.addEventListener('input', () => { shaderCfg.speed = Number(rngSpeed.value); syncShaderUI(); });
  if (rngInt) rngInt.addEventListener('input', () => { shaderCfg.intensity = Number(rngInt.value); syncShaderUI(); });
  if (rngGlass) rngGlass.addEventListener('input', () => { shaderCfg.glass = Number(rngGlass.value); syncShaderUI(); });

  const pulseBtn = document.getElementById('shaderPulseBtn');
  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => {
      if (shaderApi) shaderApi.pulse();
    });
  }

  /* =========================================================
     2. PROJECT DATA & LIVE EMBEDDED BROWSER WINDOW
     ========================================================= */
  const PROJECTS = [
    {
      id: 'kronos',
      num: '01',
      title: 'KRONOS Detailing',
      kind: 'live · можно кликать',
      url: 'detra.os/demos/kronos-detailing',
      embedUrl: './demos/kronos-detailing/',
      primaryUrl: './demos/kronos-detailing/',
      secondaryLabel: '',
      secondaryUrl: '',
    },
    {
      id: 'orderflow',
      num: '02',
      title: 'OrderFlow Bot + CRM',
      kind: 'live · TG/VK бот + CRM',
      url: 'detra.os/demos/orderflow-bot',
      embedUrl: './demos/orderflow-bot/',
      primaryUrl: './demos/orderflow-bot/',
      secondaryLabel: '',
      secondaryUrl: '',
    },
    {
      id: 'tcpproxy',
      num: '03',
      title: 'tcpproxy (C11)',
      kind: 'live · epoll / TLS SNI',
      url: 'detra.os/demos/tcpproxy-viewer',
      embedUrl: './demos/tcpproxy-viewer/',
      primaryUrl: './demos/tcpproxy-viewer/',
      secondaryLabel: 'GitHub ↗',
      secondaryUrl: 'https://github.com/detralattteee/tcpproxy',
    },
    {
      id: 'cleanstation',
      num: '04',
      title: 'Clean Station Music',
      kind: 'прод · защита от iframe',
      url: 'https://cleanstationmusic.ru',
      embedUrl: '',
      primaryUrl: 'https://cleanstationmusic.ru/',
      secondaryLabel: 'Приёмка миксов ↗',
      secondaryUrl: 'https://cleanstationmusic.ru/review/demo',
    },
  ];

  let activeProject = 0;
  let isScaled = true;

  const pFrame = document.getElementById('pFrame');
  const pFrameBox = document.getElementById('pFrameBox');
  const pProdView = document.getElementById('pProdView');
  const pReloadBtn = document.getElementById('pReloadBtn');
  const pZoomBtn = document.getElementById('pZoomBtn');

  function syncIframePalette() {
    const palStr = String(shaderCfg.palette);
    if (pFrame) {
      try {
        const doc = pFrame.contentDocument;
        if (doc && doc.documentElement) {
          doc.documentElement.dataset.pal = palStr;
        }
      } catch {
        // Ignore cross-origin
      }
    }
    const pPrimary = document.getElementById('pPrimary');
    const item = PROJECTS[activeProject];
    if (pPrimary && item) {
      pPrimary.href = item.embedUrl ? item.primaryUrl + '?pal=' + palStr : item.primaryUrl;
    }
  }

  if (pFrame) {
    pFrame.addEventListener('load', () => {
      pFrame.classList.remove('is-loading');
      try {
        const doc = pFrame.contentDocument;
        if (doc) {
          // Hide inner "← В портфолио" links so clicking inside embedded browser doesn't nest detraOS
          doc.querySelectorAll('a[href="../../index.html"]').forEach((a) => {
            a.style.display = 'none';
          });
          if (doc.documentElement) {
            doc.documentElement.dataset.pal = String(shaderCfg.palette);
          }
        }
      } catch {
        // Ignore cross-origin
      }
    });
  }

  function selectProject(idx) {
    activeProject = (idx + PROJECTS.length) % PROJECTS.length;
    const item = PROJECTS[activeProject];
    const pUrl = document.getElementById('pUrl');
    const pKind = document.getElementById('pKind');
    const pPrimary = document.getElementById('pPrimary');
    const pSecondary = document.getElementById('pSecondary');

    if (pUrl) pUrl.textContent = item.url;
    if (pKind) pKind.textContent = item.kind;
    if (pPrimary) pPrimary.href = item.embedUrl ? item.primaryUrl + '?pal=' + shaderCfg.palette : item.primaryUrl;
    if (pSecondary) {
      if (item.secondaryUrl) {
        pSecondary.textContent = item.secondaryLabel;
        pSecondary.href = item.secondaryUrl;
        pSecondary.hidden = false;
      } else {
        pSecondary.hidden = true;
      }
    }

    if (item.embedUrl) {
      if (pProdView) pProdView.hidden = true;
      if (pFrameBox) pFrameBox.hidden = false;
      if (pReloadBtn) pReloadBtn.hidden = false;
      if (pZoomBtn) pZoomBtn.hidden = false;
      if (pFrame && pFrame.getAttribute('src') !== item.embedUrl) {
        pFrame.classList.add('is-loading');
        pFrame.src = item.embedUrl;
      }
    } else {
      if (pFrameBox) pFrameBox.hidden = true;
      if (pProdView) pProdView.hidden = false;
      if (pReloadBtn) pReloadBtn.hidden = true;
      if (pZoomBtn) pZoomBtn.hidden = true;
    }

    document.querySelectorAll('[data-proj-tab]').forEach((tab) => {
      const on = Number(tab.dataset.projTab) === activeProject;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  if (pReloadBtn) {
    pReloadBtn.addEventListener('click', () => {
      const item = PROJECTS[activeProject];
      if (pFrame && item && item.embedUrl) {
        pFrame.src = item.embedUrl;
      }
    });
  }

  if (pZoomBtn && pFrameBox) {
    pZoomBtn.addEventListener('click', () => {
      isScaled = !isScaled;
      pFrameBox.classList.toggle('is-scaled', isScaled);
      pZoomBtn.textContent = isScaled ? '80%' : '100%';
    });
  }

  document.querySelectorAll('[data-proj-tab]').forEach((tab) => {
    tab.addEventListener('click', () => selectProject(Number(tab.dataset.projTab)));
  });

  /* =========================================================
     3. HYPRLAND WINDOW MANAGER (Drag, Corner Resize, Focus, Min, Max, Close, Presets)
     ========================================================= */
  const desktopEl = document.getElementById('osDesktop');
  const waybarFocused = document.getElementById('waybarFocused');
  const winEls = Array.from(document.querySelectorAll('.os-win'));
  const windows = {};
  let zTop = 20;
  let activeWinId = 'projects';
  let activeMobileApp = 'profile';

  const WIN_LABELS = {
    profile: '~/profile.md',
    projects: '~/projects',
    terminal: 'eye.ascii · zsh',
    shader: 'shader.glsl',
    contact: '~/contact.tg',
  };

  winEls.forEach((el) => {
    const id = el.dataset.win;
    windows[id] = {
      id,
      el,
      open: id !== 'contact',
      maximized: false,
      prevRect: null,
    };
  });

  function isMobile() {
    return window.innerWidth <= 920;
  }

  function syncDockAndBar() {
    document.querySelectorAll('[data-app-launch]').forEach((btn) => {
      const id = btn.dataset.appLaunch;
      const w = windows[id];
      if (!w) return;
      if (isMobile()) {
        btn.classList.toggle('is-open', id === activeMobileApp);
        btn.classList.toggle('is-focused', id === activeMobileApp);
      } else {
        btn.classList.toggle('is-open', w.open);
        btn.classList.toggle('is-focused', w.open && activeWinId === id);
      }
    });

    if (desktopEl) {
      const anyOpen = Object.values(windows).some((w) => w.open);
      desktopEl.classList.toggle('is-empty', !isMobile() && !anyOpen);
    }

    if (waybarFocused) {
      waybarFocused.textContent = isMobile()
        ? WIN_LABELS[activeMobileApp] || '~/detra'
        : (activeWinId && windows[activeWinId] && windows[activeWinId].open ? WIN_LABELS[activeWinId] : '~/desktop');
    }
  }

  function focusWindow(id, raiseZ = true) {
    const w = windows[id];
    if (!w) return;
    if (isMobile()) {
      activeMobileApp = id;
      Object.values(windows).forEach((item) => {
        item.el.classList.toggle('is-mobile-active', item.id === id);
      });
      syncDockAndBar();
      return;
    }
    w.open = true;
    w.el.classList.remove('is-closed');
    if (raiseZ) {
      zTop += 1;
      w.el.style.zIndex = String(zTop);
    }
    activeWinId = id;
    Object.values(windows).forEach((item) => {
      item.el.classList.toggle('is-focused', item.id === id);
    });
    syncDockAndBar();
  }

  function closeWindow(id) {
    const w = windows[id];
    if (!w || isMobile()) return;
    w.open = false;
    w.maximized = false;
    w.el.classList.remove('is-maximized', 'is-focused');
    w.el.classList.add('is-closed');
    if (activeWinId === id) {
      const remaining = Object.values(windows)
        .filter((x) => x.open)
        .sort((a, b) => Number(b.el.style.zIndex || 0) - Number(a.el.style.zIndex || 0));
      activeWinId = remaining[0] ? remaining[0].id : null;
      if (activeWinId) focusWindow(activeWinId);
    }
    syncDockAndBar();
  }

  function toggleMaximize(id) {
    const w = windows[id];
    if (!w || isMobile()) return;
    focusWindow(id);
    if (!w.maximized) {
      w.prevRect = {
        left: w.el.style.left,
        top: w.el.style.top,
        width: w.el.style.width,
        height: w.el.style.height,
      };
      w.maximized = true;
      w.el.classList.add('is-maximized');
    } else {
      w.maximized = false;
      w.el.classList.remove('is-maximized');
      if (w.prevRect) {
        w.el.style.left = w.prevRect.left;
        w.el.style.top = w.prevRect.top;
        w.el.style.width = w.prevRect.width;
        w.el.style.height = w.prevRect.height;
      }
    }
  }

  function setWinBox(id, x, y, w, h, open) {
    const item = windows[id];
    if (!item) return;
    item.maximized = false;
    item.el.classList.remove('is-maximized');
    item.el.style.left = Math.round(x) + 'px';
    item.el.style.top = Math.round(y) + 'px';
    item.el.style.width = Math.round(w) + 'px';
    item.el.style.height = Math.round(h) + 'px';
    item.open = open;
    item.el.classList.toggle('is-closed', !open);
  }

  function applyPreset(presetName) {
    document.querySelectorAll('[data-preset]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.preset === presetName);
    });

    if (isMobile()) {
      focusWindow(presetName === 'lab' ? 'terminal' : presetName === 'focus' ? 'projects' : 'profile');
      return;
    }

    const rect = desktopEl ? desktopEl.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight - 104 };
    const W = Math.max(rect.width, 960);
    const H = Math.max(rect.height, 560);
    const pad = 24;
    const gap = 16;
    const innerW = W - pad * 2;
    const innerH = H - pad * 2;

    if (presetName === 'desktop') {
      const leftW = Math.round(innerW * 0.36);
      const rightW = innerW - leftW - gap;
      const topLeftH = Math.max(398, Math.round(innerH * 0.56));
      const botLeftH = innerH - topLeftH - gap;

      setWinBox('profile', pad, pad, leftW, topLeftH, true);
      setWinBox('terminal', pad, pad + topLeftH + gap, leftW, botLeftH, true);
      setWinBox('projects', pad + leftW + gap, pad, rightW, innerH, true);
      setWinBox('shader', pad + Math.round((innerW - 580) / 2), pad + Math.round((innerH - 220) / 2), 580, 220, false);
      setWinBox('contact', pad + Math.round((innerW - 520) / 2), pad + Math.round((innerH - 340) / 2), 520, 340, false);
      focusWindow('projects');
    } else if (presetName === 'focus') {
      const leftW = Math.round(innerW * 0.32);
      const rightW = innerW - leftW - gap;
      setWinBox('profile', pad, pad, leftW, innerH, true);
      setWinBox('projects', pad + leftW + gap, pad, rightW, innerH, true);
      setWinBox('terminal', pad + 40, pad + 40, 520, 360, false);
      setWinBox('shader', pad + 80, pad + 80, 520, 210, false);
      setWinBox('contact', pad + Math.round((innerW - 520) / 2), pad + Math.round((innerH - 340) / 2), 520, 340, false);
      focusWindow('projects');
    } else if (presetName === 'lab') {
      const leftW = Math.round(innerW * 0.56);
      const rightW = innerW - leftW - gap;
      const topRightH = Math.round(innerH * 0.48);
      const botRightH = innerH - topRightH - gap;
      setWinBox('terminal', pad, pad, leftW, innerH, true);
      setWinBox('shader', pad + leftW + gap, pad, rightW, topRightH, true);
      setWinBox('contact', pad + leftW + gap, pad + topRightH + gap, rightW, botRightH, true);
      setWinBox('profile', pad, pad, 460, 340, false);
      setWinBox('projects', pad + 140, pad + 30, 740, 500, false);
      focusWindow('terminal');
    } else if (presetName === 'clean') {
      Object.keys(windows).forEach((id) => {
        windows[id].open = false;
        windows[id].el.classList.add('is-closed');
        windows[id].el.classList.remove('is-focused');
      });
      activeWinId = null;
      syncDockAndBar();
      if (shaderApi) shaderApi.pulse(0.5, 0.5);
    }
  }

  // Bind focus (click raises z-index; Hyprland follow_mouse switches focus on hover without burying floating windows)
  winEls.forEach((el) => {
    const id = el.dataset.win;
    el.addEventListener('pointerdown', () => focusWindow(id, true));
    el.addEventListener('pointerenter', () => {
      if (isMobile() || document.body.classList.contains('is-win-dragging')) return;
      if (!windows[id] || !windows[id].open || activeWinId === id) return;
      focusWindow(id, false);
    });

    const bar = el.querySelector('.win-bar');
    if (bar) {
      bar.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        toggleMaximize(id);
      });

      bar.addEventListener('pointerdown', (e) => {
        if (isMobile() || e.target.closest('button') || windows[id].maximized) return;
        e.preventDefault();
        focusWindow(id);
        const deskRect = desktopEl.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = parseFloat(el.style.left) || 0;
        const origTop = parseFloat(el.style.top) || 0;
        const winW = el.offsetWidth;
        const winH = el.offsetHeight;
        el.classList.add('is-dragging');
        document.body.classList.add('is-win-dragging');

        function onMove(ev) {
          const nx = Math.max(6, Math.min(deskRect.width - winW - 6, origLeft + (ev.clientX - startX)));
          const ny = Math.max(6, Math.min(deskRect.height - Math.min(winH, 90) - 6, origTop + (ev.clientY - startY)));
          el.style.left = Math.round(nx) + 'px';
          el.style.top = Math.round(ny) + 'px';
        }
        function onUp() {
          el.classList.remove('is-dragging');
          document.body.classList.remove('is-win-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    const resizer = el.querySelector('.win-resize');
    if (resizer) {
      resizer.addEventListener('pointerdown', (e) => {
        if (isMobile() || windows[id].maximized) return;
        e.preventDefault();
        e.stopPropagation();
        focusWindow(id);
        const deskRect = desktopEl.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const origW = el.offsetWidth;
        const origH = el.offsetHeight;
        const origLeft = parseFloat(el.style.left) || 0;
        const origTop = parseFloat(el.style.top) || 0;
        el.classList.add('is-dragging');
        document.body.classList.add('is-win-dragging');

        function onMove(ev) {
          const nw = Math.max(320, Math.min(deskRect.width - origLeft - 8, origW + (ev.clientX - startX)));
          const nh = Math.max(150, Math.min(deskRect.height - origTop - 8, origH + (ev.clientY - startY)));
          el.style.width = Math.round(nw) + 'px';
          el.style.height = Math.round(nh) + 'px';
        }
        function onUp() {
          el.classList.remove('is-dragging');
          document.body.classList.remove('is-win-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        }
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    const btnClose = el.querySelector('[data-win-close]');
    const btnMin = el.querySelector('[data-win-min]');
    const btnMax = el.querySelector('[data-win-max]');
    if (btnClose) btnClose.addEventListener('click', (e) => { e.stopPropagation(); closeWindow(id); });
    if (btnMin) btnMin.addEventListener('click', (e) => { e.stopPropagation(); closeWindow(id); });
    if (btnMax) btnMax.addEventListener('click', (e) => { e.stopPropagation(); toggleMaximize(id); });
  });

  document.querySelectorAll('[data-app-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.appLaunch;
      if (isMobile()) {
        focusWindow(id);
        return;
      }
      const w = windows[id];
      if (!w) return;
      if (!w.open) focusWindow(id);
      else if (activeWinId === id) closeWindow(id);
      else focusWindow(id);
    });
  });

  document.querySelectorAll('[data-open-win]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.openWin;
      focusWindow(id);
      if (id === 'contact') {
        const inp = document.getElementById('quickNote');
        if (inp) setTimeout(() => inp.focus(), 140);
      }
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  // Global keyboard shortcuts (Esc closes contact modal, Alt+1..4 switch presets)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && windows.contact && windows.contact.open) {
      closeWindow('contact');
    } else if (e.altKey && e.key >= '1' && e.key <= '4') {
      e.preventDefault();
      applyPreset(['desktop', 'focus', 'lab', 'clean'][Number(e.key) - 1]);
    }
  });

  /* =========================================================
     4. INTERACTIVE TERMINAL (zsh + History + Tab Autocomplete)
     ========================================================= */
  const termLog = document.getElementById('termLog');
  const termInput = document.getElementById('termInput');
  const termHistory = [];
  let histPos = -1;

  const COMPLETIONS = [
    'help',
    'projects',
    'open cleanstation',
    'open kronos',
    'open orderflow',
    'open tcpproxy',
    'shader wave',
    'shader vortex',
    'shader grid',
    'shader pulse',
    'stack',
    'price',
    'tg',
    'tile',
    'clean',
    'clear',
  ];

  function termPrint(lines, cls) {
    if (!termLog) return;
    lines.forEach((txt) => {
      const div = document.createElement('div');
      div.className = 't-line' + (cls ? ' ' + cls : '');
      div.textContent = txt;
      termLog.appendChild(div);
    });
    termLog.scrollTop = termLog.scrollHeight;
  }

  function runCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    termHistory.push(cmd);
    histPos = termHistory.length;
    termPrint(['detra@arch ~ % ' + cmd], 't-cmd');

    const parts = cmd.toLowerCase().split(/\s+/);
    const head = parts[0];
    const arg = parts[1] || '';

    if (head === 'help' || head === '?') {
      termPrint([
        'Команды (Tab — автодополнение, ↑/↓ — история):',
        '  projects          — список проектов',
        '  open <имя>        — cleanstation | kronos | orderflow | tcpproxy',
        '  shader <арг>      — wave | vortex | grid | ember | arch | mono | pulse',
        '  opacity <0.35..0.95> — плотность стекла окон',
        '  stack / fetch     — стек и инфа о системе',
        '  price             — ориентиры по форматам и срокам',
        '  tg / contact      — открыть окно связи @detrra',
        '  tile / clean      — вернуть тайлинг / чистые обои',
        '  clear             — очистить терминал',
      ], 't-out');
    } else if (head === 'ls' || head === 'projects') {
      termPrint([
        '01  kronos         [live]  детейлинг + шторка До/После + калькулятор',
        '02  orderflow      [live]  симулятор TG/VK-бота + живая CRM',
        '03  tcpproxy       [live]  асинхронный C11 epoll/SNI прокси',
        '04  cleanstation   [прод]  cleanstationmusic.ru (3D + CRM + 3 бота)',
      ], 't-out');
    } else if (head === 'open') {
      const map = { kronos: 0, '1': 0, '01': 0, orderflow: 1, '2': 1, '02': 1, tcpproxy: 2, '3': 2, '03': 2, cleanstation: 3, '4': 3, '04': 3 };
      if (arg in map) {
        selectProject(map[arg]);
        focusWindow('projects');
        termPrint(['-> ~/projects :: ' + PROJECTS[map[arg]].title], 't-ok');
      } else if (arg === 'contact' || arg === 'tg') {
        focusWindow('contact');
        termPrint(['-> ~/contact.tg'], 't-ok');
      } else if (arg === 'shader') {
        focusWindow('shader');
        termPrint(['-> shader.glsl'], 't-ok');
      } else {
        termPrint(['Попробуй: open cleanstation | kronos | orderflow | tcpproxy'], 't-warn');
      }
    } else if (head === 'shader') {
      if (arg === 'wave' || arg === 'silk') { shaderCfg.mode = 0; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = SILK'], 't-ok'); }
      else if (arg === 'vortex' || arg === 'aurora') { shaderCfg.mode = 1; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = AURORA'], 't-ok'); }
      else if (arg === 'grid' || arg === 'orbit') { shaderCfg.mode = 2; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = ORBIT'], 't-ok'); }
      else if (arg === 'ember') { shaderCfg.palette = 0; syncShaderUI(); termPrint(['shader.palette = EMBER'], 't-ok'); }
      else if (arg === 'arch') { shaderCfg.palette = 1; syncShaderUI(); termPrint(['shader.palette = ARCH'], 't-ok'); }
      else if (arg === 'mono') { shaderCfg.palette = 2; syncShaderUI(); termPrint(['shader.palette = MONO'], 't-ok'); }
      else if (arg === 'pulse') { if (shaderApi) shaderApi.pulse(0.5, 0.5); termPrint(['shader.pulse() -> OK'], 't-ok'); }
      else {
        focusWindow('shader');
        termPrint(['Использование: shader wave | vortex | grid | ember | arch | mono | pulse'], 't-out');
      }
    } else if (head === 'stack' || head === 'fetch' || head === 'neofetch' || head === 'whoami') {
      termPrint([
        'detra@arch // Игорь Лебедев (Ярославль)',
        '  frontend : JS / TS / HTML / CSS / WebGL / Three.js',
        '  backend  : Python (aiogram) / PHP 8 / Node.js / SQLite / PG',
        '  systems  : C11 / C++ / Linux / epoll / TCP / TLS / Nginx',
        '  telegram : @detrra   github: detralattteee',
      ], 't-out');
    } else if (head === 'price' || head === 'formats') {
      termPrint([
        'Форматы (первый рабочий билд за 1–2 дня, исходники твои):',
        '  • Бот автозаписи (TG/VK)   — 2–3 дня · от 15 000 ₽',
        '  • Сайт с нуля              — 4–5 дней · от 20 000 ₽',
        '  • Сайт + боты + мини-CRM   — 5–7 дней · от 30 000 ₽',
      ], 't-out');
    } else if (head === 'tg' || head === 'contact') {
      focusWindow('contact');
      copyText('@detrra', 'Скопировал @detrra');
      termPrint(['-> ~/contact.tg открыт, @detrra скопирован'], 't-ok');
    } else if (head === 'tile' || head === 'reset') {
      applyPreset('desktop');
      termPrint(['-> hyprland layout reset'], 't-ok');
    } else if (head === 'clean') {
      applyPreset('clean');
    } else if (head === 'opacity' || head === 'glass') {
      const v = parseFloat(arg);
      if (!Number.isNaN(v) && v >= 0.35 && v <= 0.95) {
        shaderCfg.glass = v;
        syncShaderUI();
        termPrint(['hyprland.window_opacity = ' + v.toFixed(2)], 't-ok');
      } else {
        termPrint(['Использование: opacity 0.35 .. 0.95 (сейчас ' + shaderCfg.glass.toFixed(2) + ')'], 't-out');
      }
    } else if (head === 'clear') {
      if (termLog) termLog.innerHTML = '';
    } else {
      termPrint(['zsh: command not found: ' + head + ' (введи help)'], 't-warn');
    }
  }

  if (termInput) {
    termInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runCommand(termInput.value);
        termInput.value = '';
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const cur = termInput.value.trim().toLowerCase();
        if (!cur) return;
        const match = COMPLETIONS.find((c) => c.startsWith(cur));
        if (match) termInput.value = match;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (histPos > 0) {
          histPos -= 1;
          termInput.value = termHistory[histPos] || '';
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histPos < termHistory.length - 1) {
          histPos += 1;
          termInput.value = termHistory[histPos] || '';
        } else {
          histPos = termHistory.length;
          termInput.value = '';
        }
      }
    });
  }

  document.querySelectorAll('[data-term-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runCommand(btn.dataset.termCmd);
      if (termInput) termInput.focus();
    });
  });

  termPrint(['detra@arch ~ % neofetch --short'], 't-cmd');
  termPrint([
    '  os     detraOS 2.6 (Hyprland · Bayer 8×8 WebGL)',
    '  dev    Игорь Лебедев · Ярославль · tg @detrra',
    '  stack  C11 · JS/TS · WebGL · Python · PHP 8 · SQL',
    '  work   4 проекта готовы (прод + 3 live-демо)',
  ], 't-out');
  termPrint(['Введи "help" (Tab — автодополнение) или жми кнопки ниже.'], 't-muted');

  /* =========================================================
     5. CLOCK, TOAST, COPY & CONTACT BRIEF BUILDER
     ========================================================= */
  const clockEl = document.getElementById('waybarClock');
  function updateClock() {
    if (!clockEl) return;
    const d = new Date();
    clockEl.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  updateClock();
  setInterval(updateClock, 15000);

  const toastEl = document.getElementById('toast');
  let toastTimer = 0;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2000);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(label);
    }
  }

  document.querySelectorAll('[data-copy-tg]').forEach((btn) => {
    btn.addEventListener('click', () => copyText('@detrra', 'Скопировал @detrra'));
  });

  const noteInput = document.getElementById('quickNote');
  const sendBtn = document.getElementById('quickSendBtn');
  const topicChips = document.querySelectorAll('[data-topic]');
  let selectedTopic = 'Сайт с нуля (от 20 000 ₽)';

  function syncTg() {
    if (!sendBtn) return;
    const note = noteInput ? noteInput.value.trim() : '';
    const parts = ['Привет! Пишу с detraOS.'];
    if (selectedTopic) parts.push('Тема: ' + selectedTopic + '.');
    if (note) parts.push(note);
    sendBtn.href = 'https://t.me/detrra?text=' + encodeURIComponent(parts.join(' '));
  }

  topicChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedTopic = chip.dataset.topic;
      topicChips.forEach((c) => {
        const on = c === chip;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      syncTg();
    });
  });

  if (noteInput) noteInput.addEventListener('input', syncTg);

  /* =========================================================
     6. REALISTIC 3D-SHADED ASCII EYE (Tracks Cursor + Theme-Synced Iris & Pupil)
     ========================================================= */
  const eyePane = document.getElementById('eyePane');
  const zshPane = document.getElementById('zshPane');
  const eyeCanvas = document.getElementById('asciiEyeCanvas');
  const eyeAnglesEl = document.getElementById('eyeAngles');
  const eyeThemeTagEl = document.getElementById('eyeThemeTag');
  let activeTermTab = 'eye';

  function setTermTab(tabName) {
    activeTermTab = tabName;
    if (eyePane) eyePane.hidden = tabName !== 'eye';
    if (zshPane) zshPane.hidden = tabName !== 'zsh';
    document.querySelectorAll('[data-term-tab]').forEach((b) => {
      const on = b.dataset.termTab === tabName;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (tabName === 'zsh' && termInput) {
      setTimeout(() => termInput.focus(), 40);
    }
  }

  document.querySelectorAll('[data-term-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setTermTab(btn.dataset.termTab);
    });
  });

  // Anime iris + hair palettes matched to FLAME (ruby eyes + black hair) & TALISMAN (icy-cyan eyes + emerald hair)
  const EYE_THEMES = [
    {
      name: 'FLAME · RUBY',
      limbus: [62, 10, 14],
      irisDark: [152, 18, 26],
      irisMid: [232, 42, 48],
      irisBright: [255, 138, 104],
      glowCrescent: [255, 218, 184],
      pupilCore: [10, 4, 5],
      pupilSpark: [255, 166, 92],
      skinTone: [122, 104, 96],
      hairDark: [26, 24, 26],
      hairLight: [82, 48, 40],
      liner: [244, 234, 228],
      catchTint: [255, 250, 244],
    },
    {
      name: 'TALISMAN · ICE',
      limbus: [14, 56, 54],
      irisDark: [32, 128, 122],
      irisMid: [112, 216, 208],
      irisBright: [200, 248, 244],
      glowCrescent: [238, 255, 254],
      pupilCore: [4, 14, 14],
      pupilSpark: [236, 74, 78],
      skinTone: [106, 122, 118],
      hairDark: [18, 66, 52],
      hairLight: [48, 152, 116],
      liner: [234, 248, 246],
      catchTint: [246, 255, 255],
    },
    {
      name: 'CLEAN STATION',
      limbus: [42, 42, 48],
      irisDark: [96, 96, 106],
      irisMid: [172, 172, 184],
      irisBright: [228, 228, 236],
      glowCrescent: [248, 248, 250],
      pupilCore: [5, 5, 7],
      pupilSpark: [236, 236, 242],
      skinTone: [106, 106, 112],
      hairDark: [52, 52, 58],
      hairLight: [142, 142, 152],
      liner: [244, 243, 240],
      catchTint: [255, 255, 255],
    },
  ];

  function syncEyeThemeTag() {
    const th = EYE_THEMES[shaderCfg.palette] || EYE_THEMES[0];
    if (eyeThemeTagEl) {
      eyeThemeTagEl.textContent =
        shaderCfg.palette === 2
          ? 'BRAND: CLEAN STATION · MONO'
          : 'EYE: ' + th.name + ' · клик — моргнуть';
    }
  }

  function lerp3(a, b, t) {
    const k = Math.max(0, Math.min(1, t));
    return [
      Math.round(a[0] + (b[0] - a[0]) * k),
      Math.round(a[1] + (b[1] - a[1]) * k),
      Math.round(a[2] + (b[2] - a[2]) * k),
    ];
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function initAsciiEye(el) {
    const ctx = el.getContext('2d');
    if (!ctx) return null;

    const SCLERA_RAMP = ' .,:;+=*#%@';
    const IRIS_RAMP = ' .,:;+*#%@';

    const state = {
      mouseX: window.innerWidth * 0.68,
      mouseY: window.innerHeight * 0.36,
      yaw: 0.14,
      pitch: -0.05,
      targetYaw: 0.14,
      targetPitch: -0.05,
      pupilScale: 1.0,
      targetPupilScale: 1.0,
      blink: 0,
      blinkPhase: 0,
      nextBlinkAt: performance.now() + 5000,
      microX: 0,
      microY: 0,
      nextMicroAt: performance.now() + 1000,
      w: 0,
      h: 0,
      dpr: 1,
    };

    function resize() {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      state.w = rect.width;
      state.h = rect.height;
      el.width = Math.floor(rect.width * state.dpr);
      el.height = Math.floor(rect.height * state.dpr);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    }

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(resize);
      ro.observe(el);
    }
    window.addEventListener('resize', resize, { passive: true });

    window.addEventListener(
      'pointermove',
      (e) => {
        state.mouseX = e.clientX;
        state.mouseY = e.clientY;
      },
      { passive: true }
    );

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      state.blinkPhase = 0.001;
      state.targetPupilScale = 1.24;
      setTimeout(() => { state.targetPupilScale = 1.0; }, 260);
    });

    function triggerPulse() {
      state.targetPupilScale = 1.30;
      setTimeout(() => { state.targetPupilScale = 0.92; }, 220);
      setTimeout(() => { state.targetPupilScale = 1.0; }, 440);
    }

    if (pulseBtn) pulseBtn.addEventListener('click', triggerPulse);

    function draw(now) {
      if (activeTermTab !== 'eye' || !windows.terminal || !windows.terminal.open) return;
      if (state.w < 20 || state.h < 20) resize();
      if (state.w < 20 || state.h < 20) return;

      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = state.mouseX - cx;
      const dy = state.mouseY - cy;
      const dist = Math.hypot(dx, dy);

      if (now > state.nextMicroAt) {
        state.microX = (Math.random() - 0.5) * 0.018;
        state.microY = (Math.random() - 0.5) * 0.012;
        state.nextMicroAt = now + 750 + Math.random() * 1400;
      }

      const normX = Math.max(-1, Math.min(1, dx / Math.max(window.innerWidth * 0.42, 260)));
      const normY = Math.max(-1, Math.min(1, dy / Math.max(window.innerHeight * 0.42, 220)));
      state.targetYaw = normX * 0.42 + state.microX;
      state.targetPitch = normY * 0.28 + state.microY;

      const nearFactor = Math.max(0, 1 - dist / 420);
      const basePupil = 1.04 - nearFactor * 0.22;
      state.yaw += (state.targetYaw - state.yaw) * 0.18;
      state.pitch += (state.targetPitch - state.pitch) * 0.18;
      state.pupilScale += (basePupil * state.targetPupilScale - state.pupilScale) * 0.14;

      if (state.blinkPhase === 0 && now > state.nextBlinkAt && !reducedMotion) {
        state.blinkPhase = 0.001;
        state.nextBlinkAt = now + 3600 + Math.random() * 4200;
      }
      if (state.blinkPhase > 0) {
        state.blinkPhase += 0.095;
        if (state.blinkPhase >= 1) {
          state.blinkPhase = 0;
          state.blink = 0;
        } else {
          const p = state.blinkPhase;
          state.blink = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
          state.blink = state.blink * state.blink * (3 - 2 * state.blink);
        }
      }

      if (eyeAnglesEl) {
        const yDeg = Math.round((state.yaw * 180) / Math.PI);
        const pDeg = Math.round((-state.pitch * 180) / Math.PI);
        const ys = (yDeg >= 0 ? '+' : '-') + String(Math.abs(yDeg)).padStart(2, '0');
        const ps = (pDeg >= 0 ? '+' : '-') + String(Math.abs(pDeg)).padStart(2, '0');
        eyeAnglesEl.textContent = 'YAW ' + ys + '° · PITCH ' + ps + '°';
      }

      const th = EYE_THEMES[shaderCfg.palette] || EYE_THEMES[0];
      ctx.clearRect(0, 0, state.w, state.h);

      // Dense manga-panel ASCII grid filling 100% of the window edge-to-edge
      const fontSize = Math.max(7.2, Math.min(9.8, Math.min(state.w / 64, state.h / 28)));
      const cellW = fontSize * 0.61;
      const cellH = fontSize * 1.04;
      const cols = Math.floor(state.w / cellW);
      const rows = Math.floor(state.h / cellH);
      const offX = (state.w - cols * cellW) * 0.5;
      const offY = (state.h - rows * cellH) * 0.5;

      ctx.font = '500 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = 'top';

      // MONO mode: render the authentic interlocking Clean Station chain-link emblem in monochrome ASCII
      if (shaderCfg.palette === 2) {
        if (eyeAnglesEl) eyeAnglesEl.textContent = 'CLEANSTATIONMUSIC.RU · 60 FPS';
        const s = Math.min(state.w * 0.44, state.h * 0.68);
        const cx0 = state.w * 0.5;
        const cy0 = state.h * 0.46;
        const t = now * 0.0014;
        const sheenPos = ((t * 0.55) % 3.2) - 1.6;
        const LOGO_RAMP = ' .:-=+*#%@';

        function capsuleRingSDF(px, py, cx, halfSeg, rMid, halfThick) {
          const lx = px - cx;
          const clampedX = Math.max(-halfSeg, Math.min(halfSeg, lx));
          const dCenter = Math.hypot(lx - clampedX, py);
          return Math.abs(dCenter - rMid) - halfThick;
        }

        const shiftX = 0.34;
        const halfSeg = 0.21;
        const rMid = 0.35;
        const halfThick = 0.115;
        const gapPad = 0.048;

        for (let r = 0; r < rows; r++) {
          const py = offY + r * cellH;
          const ny = (py + cellH * 0.5 - cy0) / s;
          for (let c = 0; c < cols; c++) {
            const px = offX + c * cellW;
            const nx = (px + cellW * 0.5 - cx0) / s;

            const dL = capsuleRingSDF(nx, ny, -shiftX, halfSeg, rMid, halfThick);
            const dR = capsuleRingSDF(nx, ny,  shiftX, halfSeg, rMid, halfThick);

            // True over/under interlock: top crossing L over R, bottom crossing R over L
            const inL = dL <= 0 && !(ny > 0.02 && dR < gapPad);
            const inR = dR <= 0 && !(ny < -0.02 && dL < gapPad);

            if (inL || inR) {
              const d = inL ? dL : dR;
              const edge = smoothstep(0.0, -halfThick * 0.85, d);
              const sheen = Math.exp(-Math.pow((nx * 0.85 + ny * 0.55) - sheenPos, 2) * 14.0);
              const wave = 0.5 + 0.5 * Math.sin(nx * 5.0 - t * 1.4 + ny * 2.0);
              const lum = Math.min(1, 0.50 + edge * 0.36 + sheen * 0.34 + wave * 0.06);
              const ch = LOGO_RAMP[Math.min(LOGO_RAMP.length - 1, Math.floor(lum * (LOGO_RAMP.length - 1)))];
              const v = Math.round(135 + lum * 116);
              ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 4)})`;
              ctx.fillText(ch, px, py);
            } else if ((r + c) % 4 === 0 && Math.abs(nx) < 1.35 && Math.abs(ny) < 0.78) {
              const bgA = 0.07 + 0.04 * Math.sin(t + nx * 2.2 + ny * 1.8);
              ctx.fillStyle = `rgba(210, 210, 220, ${bgA.toFixed(3)})`;
              ctx.fillText('·', px, py);
            }
          }
        }

        // Crisp Clean Station mono caption below the emblem
        ctx.save();
        ctx.font = '600 ' + Math.max(9.5, Math.min(11.5, state.w * 0.026)).toFixed(1) + 'px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(244, 243, 240, 0.72)';
        ctx.fillText('C L E A N   S T A T I O N', cx0, cy0 + s * 0.64);
        ctx.restore();
        return;
      }

      // Expressive manga close-up face proportions (adapts cleanly to portrait mobile cut-in!)
      const isPortrait = state.h > state.w * 1.08;
      const scale = isPortrait ? state.w * 0.49 : Math.min(state.w * 0.44, state.h * 0.80);
      const centerX = state.w * 0.50;
      const centerY = state.h * (isPortrait ? 0.49 : 0.47);
      const panelCutY = isPortrait ? 0.82 : 99;

      // Subtle Live2D head/hair parallax opposite gaze
      const parX = state.yaw * 0.04;
      const parY = state.pitch * 0.03;

      // Gaze offset for the anime iris inside the eye aperture
      const gazeX = 0.02 + state.yaw * 0.46;
      const gazeY = state.pitch * 0.34;
      const blink = state.blink;

      // Distinct character geometry: FLAME (fierce slanted tsurime + vertical slit) vs TALISMAN (wide hypnotic gaze + concentric rune rings)
      const isTalisman = shaderCfg.palette === 1;
      const irisRX = isTalisman ? 0.355 : 0.315;
      const irisRY = isTalisman ? 0.395 : 0.355;
      const pScale = state.pupilScale;

      // Iconic twin anime specular catchlights
      const c1x = gazeX - 0.145;
      const c1y = gazeY - 0.125;
      const c2x = gazeX + 0.155;
      const c2y = gazeY + 0.125;

      const tPulse = now * 0.0022;

      for (let r = 0; r < rows; r++) {
        const py = offY + r * cellH;
        const y = (py + cellH * 0.5 - centerY) / scale;

        for (let c = 0; c < cols; c++) {
          const px = offX + c * cellW;
          const x = (px + cellW * 0.5 - centerX) / scale;

          // Subtle parallax-shifted face/hair coords
          const fx = x + parX;
          const fy = y + parY;

          let ch = '';
          let rgb = null;
          let alpha = 1;

          // On tall portrait mobile screens, frame the anime face as a crisp manga cut-in panel
          if (isPortrait && Math.abs(y) >= panelCutY) {
            const borderDist = Math.abs(Math.abs(y) - panelCutY);
            if (borderDist < 0.032) {
              ch = '=';
              rgb = th.liner;
              alpha = 0.65;
            } else if ((c % 3 === 0) && (r % 2 === 0)) {
              ch = '·';
              rgb = th.hairDark;
              alpha = 0.28;
            }
            if (ch && rgb) {
              ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(2) + ')';
              ctx.fillText(ch, px, py);
            }
            continue;
          }

          // ---------- 0. ANIME FACE CONTOUR GEOMETRY (cheekbone, jaw, nose bridge) ----------
          // Sharp anime cheekbone sweeping gracefully down into chin/jawline on the right
          const cheekX = 0.96 - Math.max(0, fy - 0.04) * 0.44 - Math.max(0, fy - 0.38) * 0.28;
          // Delicate anime nose bridge curving down on the left, flaring slightly to nose tip
          const noseBridgeX = -0.84 - Math.sin(Math.max(0, fy + 0.28) * 1.9) * 0.06;
          // Manga shadow wedge under the nose tip (lower-left face anchor)
          const noseTipY = 0.44;
          const inNoseShadow =
            fy > noseTipY - 0.08 &&
            fy < noseTipY + 0.13 &&
            fx > noseBridgeX - 0.04 &&
            fx < noseBridgeX + 0.12 * (1 - Math.abs(fy - noseTipY) / 0.13);

          // ---------- 1. SWEEPING ANIME HAIR & FRAMING LOCKS (stops cleanly above eyelids!) ----------
          // Outer-left hair framing only the far edge (keeps nose bridge & face unobstructed)
          const leftHairEdge = -1.00 - Math.max(0, fy + 0.05) * 0.16 + Math.sin(fy * 5.0) * 0.03;
          const inHairLeft = fx < leftHairEdge;

          // Outer-right dramatic framing anime hair locks cascading outside the cheekbone & jaw
          const rightHairEdge = cheekX + 0.045 + Math.sin(fy * 6.0 + 0.4) * 0.025;
          const inHairRight = fx > rightHairEdge;

          // Layered manga fringe: FLAME has heavy jagged samurai bangs; TALISMAN has center-parted sweeping curtains
          const topFringe = isTalisman
            ? -0.58 + Math.abs(fx) * 0.14 + Math.sin(fx * 5.0) * 0.035
            : -0.46 + Math.sin(fx * 10.5 + 0.5) * 0.055 + Math.cos(fx * 18.0) * 0.02;
          const inTopHair = fy < topFringe;

          // Character-specific bangs
          const bang1X = isTalisman ? -0.56 + (fy + 0.68) * 0.22 : -0.32 + (fy + 0.65) * 0.18;
          const bang1W = Math.max(0, (isTalisman ? 0.15 : 0.11) - (fy + 0.68) * 0.38);
          const inBang1 = fy < (isTalisman ? -0.32 : -0.26) && Math.abs(fx - bang1X) < bang1W;

          const bang2X = isTalisman ? 0.56 - (fy + 0.68) * 0.22 : 0.48 - (fy + 0.68) * 0.26;
          const bang2W = Math.max(0, (isTalisman ? 0.16 : 0.14) - (fy + 0.68) * 0.40);
          const inBang2 = fy < -0.32 && Math.abs(fx - bang2X) < bang2W;

          const inHair = inHairLeft || inHairRight || inTopHair || inBang1 || inBang2;

          if (inHair) {
            const strandWave = Math.sin((fx * 15 - fy * 5.5) + Math.sin(fy * 4.2) * 1.1);
            const hlBand = Math.exp(-Math.pow(fy + 0.46 + fx * 0.10, 2) * 34);
            const bright = strandWave > 0.48 || hlBand > 0.56;
            ch = strandWave > 0.50 ? '/' : strandWave > 0.02 ? '|' : strandWave > -0.48 ? '#' : ':';
            if (inHairRight || inBang2) ch = strandWave > 0.35 ? '\\' : ch;
            rgb = bright ? th.hairLight : th.hairDark;
            alpha = bright ? 0.86 : 0.62;
          } else {
            // ---------- 2. SHARP SHONEN/SEINEN ANIME EYE APERTURE ----------
            const ex = (x - 0.02) / 0.72;
            const exSq = ex * ex;

            // Character-specific brow: FLAME has sharp fierce battle brow; TALISMAN has high calm arched brow
            const browY = isTalisman
              ? -0.45 - 0.072 * (1 - Math.min(1, exSq)) + 0.042 * ex
              : -0.34 - 0.038 * (1 - Math.min(1, exSq)) - 0.092 * ex;
            const browThick = (isTalisman ? 0.022 : 0.032) * (1 - Math.abs(ex) * 0.34);
            const onBrow = Math.abs(x - 0.02) < 0.78 && Math.abs(y - browY) < browThick;

            if (exSq < 1.0) {
              // Distinct eyelid silhouette: FLAME = narrow slanted tsurime squint; TALISMAN = wide hypnotic almond
              const archTop = Math.pow(1 - exSq, isTalisman ? 0.48 : 0.60);
              const archBot = Math.pow(1 - exSq, isTalisman ? 0.66 : 0.82);
              const baseTop = isTalisman
                ? -0.37 * archTop - 0.022 * ex
                : -0.24 * archTop - 0.110 * ex;
              const baseBot = isTalisman
                ? 0.28 * archBot - 0.018 * ex
                : 0.175 * archBot - 0.090 * ex;
              const span = baseBot - baseTop;
              const effTop = baseTop + span * blink * 0.96;
              const effBot = baseBot - span * blink * 0.04;

              if (y > effTop && y < effBot && blink < 0.96) {
                const distFromTop = y - effTop;
                const distFromBot = effBot - y;
                const topShadow = smoothstep(0.015, 0.145, distFromTop);
                const botAO = smoothstep(0.0, 0.045, distFromBot);

                const squashX = 1 - Math.abs(state.yaw) * 0.22;
                const ix = (x - gazeX) / (irisRX * squashX);
                const iy = (y - gazeY) / irisRY;
                const ir = Math.hypot(ix, iy);

                const dc1 = Math.hypot((x - c1x) * 1.15, (y - c1y) * 0.92);
                const dc2 = Math.hypot(x - c2x, y - c2y);

                if (dc1 < 0.074 && distFromTop > 0.018) {
                  ch = dc1 < 0.042 ? '@' : '*';
                  rgb = th.catchTint;
                  alpha = 1.0;
                } else if (dc2 < 0.032 && distFromTop > 0.018) {
                  ch = '+';
                  rgb = th.catchTint;
                  alpha = 0.96;
                } else if (ir < 1.0) {
                  // Character-specific pupil & iris architecture
                  const ang = Math.atan2(iy, ix);
                  const ax = Math.abs(ix);
                  const ay = Math.abs(iy);

                  if (isTalisman) {
                    // TALISMAN: circular hypnotic pupil with crimson talisman dot + 2 crisp mystic concentric rings
                    const pLim = 0.33 * pScale;
                    if (ir < pLim) {
                      if (ir < 0.11) {
                        ch = 'o';
                        rgb = th.pupilSpark;
                        alpha = 1.0;
                      } else if (ir > pLim - 0.06) {
                        ch = ':';
                        rgb = th.glowCrescent;
                        alpha = 0.92;
                      } else {
                        ch = ' ';
                        rgb = th.pupilCore;
                        alpha = 0.95;
                      }
                    } else {
                      const limbus = smoothstep(0.80, 1.0, ir);
                      const ring1 = Math.exp(-Math.pow((ir - 0.54) * 14.0, 2));
                      const ring2 = Math.exp(-Math.pow((ir - 0.76) * 16.0, 2));
                      const spokes = 0.5 + 0.5 * Math.cos(ang * 8.0 + tPulse * 0.6);
                      const lowerGlow = smoothstep(0.08, 0.78, iy) * (1 - limbus) * 0.55;
                      let lum = (0.30 + ring1 * 0.62 + ring2 * 0.48 + spokes * 0.14 + lowerGlow) * (1 - limbus * 0.72);
                      lum = Math.max(0.08, Math.min(1.0, lum * (0.38 + 0.62 * topShadow)));
                      if (limbus > 0.52) {
                        ch = limbus > 0.78 ? '@' : '#';
                        rgb = lerp3(th.irisDark, th.limbus, limbus);
                      } else if (ring1 > 0.58 || ring2 > 0.62) {
                        ch = ring1 > 0.72 ? '=' : 'o';
                        rgb = lerp3(th.irisBright, th.glowCrescent, 0.7);
                      } else {
                        ch = IRIS_RAMP[Math.min(IRIS_RAMP.length - 1, Math.floor(lum * IRIS_RAMP.length))];
                        rgb = lum > 0.5
                          ? lerp3(th.irisMid, th.irisBright, (lum - 0.5) * 2)
                          : lerp3(th.irisDark, th.irisMid, lum * 2);
                      }
                      rgb = lerp3([8, 16, 15], rgb, 0.46 + 0.54 * topShadow);
                    }
                  } else {
                    // FLAME: fierce vertical katana-slit diamond pupil + blazing radial fire striations
                    const slitDist = ax * 2.15 + ay * 0.68;
                    const pupilLim = 0.48 * pScale;
                    if (slitDist < pupilLim) {
                      if (ax < 0.045 && ay < 0.34 * pScale) {
                        ch = '|';
                        rgb = th.pupilSpark;
                        alpha = 0.96;
                      } else if (slitDist > pupilLim - 0.085) {
                        ch = '/';
                        rgb = th.irisBright;
                        alpha = 0.90;
                      } else {
                        ch = ' ';
                        rgb = th.pupilCore;
                        alpha = 0.96;
                      }
                    } else {
                      const limbus = smoothstep(0.76, 1.0, ir);
                      const flameRays = Math.pow(0.5 + 0.5 * Math.sin(ang * 16.0 + Math.sin(ir * 10.0 - tPulse * 1.4) * 1.2), 1.4);
                      const lowerFlame = smoothstep(0.02, 0.76, iy) * (1 - limbus) * smoothstep(0.26, 0.68, ir);
                      let lum = (0.32 + flameRays * 0.52 + lowerFlame * 0.78) * (1 - limbus * 0.75);
                      lum = Math.max(0.08, Math.min(1.0, lum * (0.32 + 0.68 * topShadow)));
                      if (limbus > 0.50) {
                        ch = limbus > 0.76 ? '@' : '#';
                        rgb = lerp3(th.irisDark, th.limbus, limbus);
                      } else if (lowerFlame > 0.38) {
                        ch = lowerFlame > 0.60 ? '#' : '*';
                        rgb = lerp3(th.irisBright, th.glowCrescent, lowerFlame);
                      } else if (flameRays > 0.70) {
                        const deg = ((ang * 180) / Math.PI + 360) % 180;
                        ch = deg < 26 || deg > 154 ? '-' : deg < 68 ? '\\' : deg < 112 ? '|' : '/';
                        rgb = lerp3(th.irisMid, th.irisBright, lum);
                      } else {
                        ch = IRIS_RAMP[Math.min(IRIS_RAMP.length - 1, Math.floor(lum * IRIS_RAMP.length))];
                        rgb = lum > 0.52
                          ? lerp3(th.irisMid, th.irisBright, (lum - 0.52) / 0.48)
                          : lerp3(th.irisDark, th.irisMid, lum / 0.52);
                      }
                      rgb = lerp3([14, 6, 8], rgb, 0.44 + 0.56 * topShadow);
                    }
                  }
                } else {
                  // Clean anime sclera (soft top shadow band, restrained brightness so iris pops!)
                  const cornerShade = smoothstep(1.0, 0.50, Math.abs(ex));
                  const sLum = Math.max(0.10, Math.min(0.86, (0.30 + 0.64 * topShadow) * (0.76 + 0.24 * botAO) * (0.50 + 0.50 * cornerShade)));
                  const idx = Math.min(SCLERA_RAMP.length - 1, Math.floor(sLum * SCLERA_RAMP.length));
                  ch = SCLERA_RAMP[idx];
                  const v = Math.round(82 + sLum * 138);
                  rgb = [v, v, v + 3];
                  alpha = 0.88;
                }
              } else {
                const aboveTop = effTop - y;
                const belowBot = y - effBot;

                if (aboveTop >= 0 && aboveTop < 0.088) {
                  // Thick dramatic anime upper eyeliner (heavier toward outer corner)
                  const lashThick = 0.046 + Math.max(0, ex) * 0.024;
                  ch = aboveTop < lashThick ? (Math.abs(ex) > 0.66 ? (ex > 0 ? '\\' : '/') : '#') : '=';
                  rgb = th.liner;
                  alpha = aboveTop < lashThick ? 0.98 : 0.72;
                } else if (aboveTop >= 0.105 && aboveTop < 0.140 && Math.abs(ex) < 0.82) {
                  // Crisp manga double-eyelid fold
                  ch = '-';
                  rgb = th.skinTone;
                  alpha = 0.78 * (1 - exSq * 0.45);
                } else if (belowBot >= 0 && belowBot < 0.040 && ex > -0.64 && ex < 0.88) {
                  // Clean anime lower lash line
                  ch = belowBot < 0.022 ? '_' : '.';
                  rgb = th.liner;
                  alpha = 0.72;
                } else if (onBrow) {
                  ch = ex > 0.25 ? '\\' : ex < -0.35 ? '/' : '=';
                  rgb = th.liner;
                  alpha = 0.88;
                } else if (belowBot > 0.065 && belowBot < 0.23 && ex > -0.58 && ex < 0.76 && ((c + r) % 3 === 0)) {
                  // Crisp anime cheek blush / under-eye manga hatch lines
                  ch = '/';
                  rgb = th.irisMid;
                  alpha = 0.42 * (1 - (belowBot - 0.065) / 0.165);
                } else if (y > 0.45 && y < 0.59 && x > -0.54 && x < -0.06) {
                  // Confident subtle manga half-smirk curving gently up toward the cheek
                  const tLip = (x + 0.54) / 0.48;
                  const lipCurve = 0.545 - Math.pow(tLip, 1.8) * 0.065;
                  if (Math.abs(y - lipCurve) < 0.017) {
                    ch = tLip > 0.68 ? '/' : tLip > 0.35 ? '-' : '_';
                    rgb = th.liner;
                    alpha = 0.52;
                  } else if (tLip > 0.25 && tLip < 0.62 && Math.abs(y - (lipCurve + 0.048)) < 0.014) {
                    ch = '.';
                    rgb = th.skinTone;
                    alpha = 0.44;
                  } else if ((c + r) % 2 === 0) {
                    ch = '.';
                    rgb = th.skinTone;
                    alpha = 0.28;
                  }
                } else if ((c + r) % 2 === 0 && fy > topFringe) {
                  // Warm manga screentone skin texture (eliminates dead black void)
                  const shade = smoothstep(-0.35, 0.72, y);
                  ch = shade > 0.68 && c % 4 === 0 ? ':' : '.';
                  rgb = th.skinTone;
                  alpha = 0.26 + shade * 0.14;
                }
              }
            } else {
              // Seamless upturned anime eyeliner wing directly extending outer corner
              const wingY = -0.052 - (x - 0.72) * 0.46;
              const onWing = x >= 0.72 && x < 0.90 && Math.abs(y - wingY) < 0.040 * (1 - (x - 0.72) / 0.22);

              // Readable nose bridge contour + nose tip shadow on the left
              const onNose = fy > -0.34 && fy < noseTipY + 0.04 && Math.abs(fx - noseBridgeX) < 0.032;

              // Readable anime cheekbone / jawline contour on the right
              const onCheek = fy > -0.18 && fy < 0.74 && Math.abs(fx - cheekX) < 0.036;

              if (onWing) {
                ch = x < 0.83 ? '#' : '/';
                rgb = th.liner;
                alpha = 0.96;
              } else if (onBrow) {
                ch = x > 0.02 ? '\\' : '/';
                rgb = th.liner;
                alpha = 0.84;
              } else if (inNoseShadow) {
                ch = fy > noseTipY ? '/' : ':';
                rgb = th.skinTone;
                alpha = 0.72;
              } else if (onNose) {
                ch = fy > 0.16 ? '/' : '|';
                rgb = th.liner;
                alpha = 0.64;
              } else if (onCheek) {
                ch = fy > 0.12 ? '/' : '|';
                rgb = th.liner;
                alpha = 0.72;
              } else if (fx > noseBridgeX && fx < cheekX) {
                // Manga halftone skin tone inside face contour
                const edgeShade = smoothstep(0.0, 0.35, cheekX - fx) * smoothstep(0.0, 0.25, fx - noseBridgeX);
                if ((c + r) % 2 === 0) {
                  ch = edgeShade < 0.45 ? ':' : '.';
                  rgb = th.skinTone;
                  alpha = 0.26 + (1 - edgeShade) * 0.18;
                }
              } else if ((c + r) % 2 === 0) {
                // Soft shadow on left bridge / off-face background
                ch = ':';
                rgb = th.hairDark;
                alpha = 0.36;
              }
            }
          }

          if (ch && ch !== ' ' && rgb) {
            ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(2) + ')';
            ctx.fillText(ch, px, py);
          }
        }
      }
    }

    function loop(now) {
      if (!document.hidden) draw(now);
      requestAnimationFrame(loop);
    }

    resize();
    syncEyeThemeTag();
    requestAnimationFrame(loop);
    return { draw, resize };
  }

  if (eyeCanvas) initAsciiEye(eyeCanvas);

  selectProject(0);
  syncShaderUI();
  syncTg();
  applyPreset('desktop');

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (isMobile()) focusWindow(activeMobileApp);
      else applyPreset('desktop');
    }, 150);
  });
})();
