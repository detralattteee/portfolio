/* detraOS — Neutral Graphite Web-OS + Live Bayer 8x8 Shader Synth + Drag/Resize + Tab-Complete Terminal */
(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     1. LIVE CONTROLLABLE WEBGL BAYER 8x8 SHADER + FPS TELEMETRY
     ========================================================= */
  const shaderCfg = {
    mode: 0,      // 0 = WAVE, 1 = VORTEX, 2 = GRID
    cell: 3,      // 2..8 px
    speed: 1.0,
    intensity: 1.05,
    palette: 0,   // 0 = EMBER (default), 1 = ARCH (arctic blue), 2 = MONO
    glass: 0.80,  // Hyprland smoked window opacity (0.35..0.95)
  };

  const canvas = document.getElementById('ditherCanvas');
  const hudCoords = document.getElementById('shaderCoords');
  const hudFps = document.getElementById('shaderFps');
  const waybarBadge = document.getElementById('waybarShaderBadge');

  function initShader(el) {
    const gl = el.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return null;

    const vertSrc = `
      attribute vec2 a_pos;
      void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
    `;

    const fragSrc = `
      precision highp float;

      uniform vec2  u_res;
      uniform float u_time;
      uniform vec2  u_mouse;
      uniform vec2  u_vel;
      uniform vec3  u_ripple;
      uniform float u_cell;
      uniform float u_intensity;
      uniform float u_mode;
      uniform float u_palette;

      float hash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.02 + vec2(2.3, 5.9);
          a *= 0.5;
        }
        return v;
      }

      float bayer2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }

      void main() {
        float cell = max(2.0, u_cell);
        vec2 cellCoord = floor(gl_FragCoord.xy / cell);
        vec2 uv = (cellCoord * cell + cell * 0.5) / u_res;
        float aspect = u_res.x / max(u_res.y, 1.0);

        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
        vec2 mp = (u_mouse - 0.5) * vec2(aspect, 1.0);

        float dist = length(p - mp);
        float mouseAura = exp(-dist * dist * 4.2);
        float wideAura  = exp(-dist * dist * 1.45);
        vec2 warp = (p - mp) * mouseAura * 0.22 - u_vel * mouseAura * 0.38;

        float clickWave = 0.0;
        if (u_ripple.z > 0.0 && u_ripple.z < 1.0) {
          vec2 rp = (u_ripple.xy - 0.5) * vec2(aspect, 1.0);
          float rd = length(p - rp);
          float rRad = u_ripple.z * 0.96;
          clickWave = exp(-pow((rd - rRad) * 14.0, 2.0)) * (1.0 - u_ripple.z);
          warp += normalize(p - rp + 0.0001) * clickWave * 0.09;
        }

        float t = u_time * 0.11;
        float lum = 0.0;

        if (u_mode < 0.5) {
          vec2 fp = (p + warp) * 1.5;
          float n1 = fbm(fp + vec2(t * 0.6, -t * 0.35));
          float n2 = fbm(fp * 1.15 + vec2(n1 * 1.65) + vec2(-t * 0.25, t * 0.42));
          float rib = p.y * 1.05 - p.x * 0.46 + (n1 - 0.5) * 0.85;
          float ribbon = exp(-rib * rib * 4.4);
          vec2 tr = p - vec2(0.52 * aspect, 0.38);
          float corner = exp(-dot(tr, tr) * 1.9);
          lum = ribbon * (0.38 + 0.48 * n2) * 0.84 + corner * (0.32 + 0.38 * n1) * 0.52;
          lum += wideAura * (0.16 + 0.14 * n2) + mouseAura * (0.30 + 0.16 * n1);
        } else if (u_mode < 1.5) {
          vec2 vp = p - mp * 0.35 + warp;
          float r = length(vp);
          float ang = atan(vp.y, vp.x) + r * 3.2 - t * 2.2;
          float spiral = 0.5 + 0.5 * sin(ang * 3.0 + fbm(vp * 2.2) * 3.5);
          float ring = exp(-pow(r - 0.48, 2.0) * 5.0);
          lum = (spiral * 0.54 + ring * 0.46) * exp(-r * 0.7) + mouseAura * 0.38;
        } else {
          vec2 gp = (p + warp) * 7.5;
          float gx = 0.5 + 0.5 * sin(gp.x + sin(gp.y * 0.45 + t * 2.0));
          float gy = 0.5 + 0.5 * cos(gp.y - cos(gp.x * 0.45 - t * 1.6));
          float field = pow(gx * gy, 1.32);
          lum = field * (0.40 + wideAura * 0.42) + mouseAura * 0.40;
        }

        lum = (lum + clickWave * 0.54) * u_intensity;
        lum = clamp(smoothstep(0.08, 0.95, lum), 0.0, 0.92);

        float threshold = bayer8(cellCoord);
        float levels = 4.0;
        float scaled = lum * levels;
        float band = floor(scaled) + step(threshold, fract(scaled));
        float q = clamp(band / levels, 0.0, 1.0);

        vec3 c0 = vec3(0.024, 0.024, 0.031); // #060608
        vec3 c1; vec3 c2; vec3 c3; vec3 c4;

        if (u_palette < 0.5) {
          // EMBER — Warm Tungsten / Burnt Copper on Obsidian
          c1 = vec3(0.115, 0.052, 0.022);
          c2 = vec3(0.255, 0.122, 0.048);
          c3 = vec3(0.455, 0.235, 0.095);
          c4 = vec3(0.725, 0.450, 0.225);
        } else if (u_palette < 1.5) {
          // ARCH — Deep Arctic Steel Blue
          c1 = vec3(0.025, 0.075, 0.125);
          c2 = vec3(0.055, 0.175, 0.285);
          c3 = vec3(0.110, 0.320, 0.495);
          c4 = vec3(0.260, 0.575, 0.785);
        } else {
          // MONO — Crisp Obsidian Monochrome
          c1 = vec3(0.088, 0.088, 0.096);
          c2 = vec3(0.175, 0.175, 0.190);
          c3 = vec3(0.295, 0.295, 0.315);
          c4 = vec3(0.455, 0.452, 0.480);
        }

        vec3 col = c0;
        if (q > 0.88) col = c4;
        else if (q > 0.62) col = c3;
        else if (q > 0.36) col = c2;
        else if (q > 0.12) col = c1;

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const uVel = gl.getUniformLocation(prog, 'u_vel');
    const uRipple = gl.getUniformLocation(prog, 'u_ripple');
    const uCell = gl.getUniformLocation(prog, 'u_cell');
    const uIntensity = gl.getUniformLocation(prog, 'u_intensity');
    const uMode = gl.getUniformLocation(prog, 'u_mode');
    const uPalette = gl.getUniformLocation(prog, 'u_palette');

    const ptr = { x: 0.65, y: 0.55, tx: 0.65, ty: 0.55, vx: 0, vy: 0, active: false };
    const ripple = { x: 0.5, y: 0.5, age: 2.0 };
    let simTime = 0;
    let lastNow = performance.now();
    let fpsFrames = 0;
    let fpsStamp = lastNow;
    let rafId = 0;

    function resize() {
      const w = Math.max(1, Math.floor(window.innerWidth));
      const h = Math.max(1, Math.floor(window.innerHeight));
      el.width = w;
      el.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      if (reducedMotion) render(performance.now());
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener(
      'pointermove',
      (e) => {
        ptr.tx = e.clientX / Math.max(window.innerWidth, 1);
        ptr.ty = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
        ptr.active = true;
        if (hudCoords) {
          hudCoords.textContent =
            'X:' + String(Math.round(e.clientX)).padStart(4, '0') + ' Y:' + String(Math.round(e.clientY)).padStart(4, '0');
        }
      },
      { passive: true }
    );
    window.addEventListener('pointerleave', () => { ptr.active = false; }, { passive: true });
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (reducedMotion) return;
        if (!e.target.closest('.os-win') && !e.target.closest('.dock') && !e.target.closest('.waybar')) {
          ripple.x = e.clientX / Math.max(window.innerWidth, 1);
          ripple.y = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
          ripple.age = 0.001;
        }
      },
      { passive: true }
    );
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
      simTime += dt * shaderCfg.speed;

      fpsFrames += 1;
      if (now - fpsStamp >= 500) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsStamp));
        if (hudFps) hudFps.textContent = Math.min(fps, 144) + ' FPS';
        fpsFrames = 0;
        fpsStamp = now;
      }

      if (!ptr.active) {
        ptr.tx = 0.62 + Math.cos(simTime * 0.25) * 0.16;
        ptr.ty = 0.56 + Math.sin(simTime * 0.31) * 0.14;
      }
      const px = ptr.x;
      const py = ptr.y;
      ptr.x += (ptr.tx - ptr.x) * 0.09;
      ptr.y += (ptr.ty - ptr.y) * 0.09;
      ptr.vx = ptr.vx * 0.84 + (ptr.x - px) * 4.5;
      ptr.vy = ptr.vy * 0.84 + (ptr.y - py) * 4.5;

      if (ripple.age < 1.2) ripple.age += 0.018;

      gl.uniform1f(uTime, simTime);
      gl.uniform2f(uMouse, ptr.x, ptr.y);
      gl.uniform2f(uVel, ptr.vx, ptr.vy);
      gl.uniform3f(uRipple, ripple.x, ripple.y, ripple.age);
      gl.uniform1f(uCell, shaderCfg.cell);
      gl.uniform1f(uIntensity, shaderCfg.intensity);
      gl.uniform1f(uMode, shaderCfg.mode);
      gl.uniform1f(uPalette, shaderCfg.palette);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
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
      pulse(nx, ny) {
        ripple.x = typeof nx === 'number' ? nx : 0.52;
        ripple.y = typeof ny === 'number' ? ny : 0.52;
        ripple.age = 0.001;
        if (reducedMotion) render(performance.now());
      },
      redraw() {
        if (reducedMotion) render(performance.now());
      },
    };
  }

  const shaderApi = canvas ? initShader(canvas) : null;

  function syncShaderUI() {
    const modeNames = ['WAVE', 'VORTEX', 'GRID'];
    if (waybarBadge) waybarBadge.textContent = modeNames[shaderCfg.mode] + ' · ' + shaderCfg.cell + 'PX';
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
    if (cellOut) cellOut.textContent = shaderCfg.cell + 'px';
    if (speedOut) speedOut.textContent = shaderCfg.speed.toFixed(1) + 'x';
    if (intOut) intOut.textContent = Math.round(shaderCfg.intensity * 100) + '%';
    if (glassOut) glassOut.textContent = Math.round(shaderCfg.glass * 100) + '%';
    document.documentElement.style.setProperty('--win-alpha', String(shaderCfg.glass));
    const rCell = document.getElementById('rngCell');
    const rSpeed = document.getElementById('rngSpeed');
    const rInt = document.getElementById('rngInt');
    const rGlass = document.getElementById('rngGlass');
    if (rCell) rCell.value = String(shaderCfg.cell);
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
      shaderCfg.palette = Number(btn.dataset.shaderPal);
      syncShaderUI();
    });
  });
  const rngCell = document.getElementById('rngCell');
  const rngSpeed = document.getElementById('rngSpeed');
  const rngInt = document.getElementById('rngInt');
  const rngGlass = document.getElementById('rngGlass');
  if (rngCell) rngCell.addEventListener('input', () => { shaderCfg.cell = Number(rngCell.value); syncShaderUI(); });
  if (rngSpeed) rngSpeed.addEventListener('input', () => { shaderCfg.speed = Number(rngSpeed.value); syncShaderUI(); });
  if (rngInt) rngInt.addEventListener('input', () => { shaderCfg.intensity = Number(rngInt.value); syncShaderUI(); });
  if (rngGlass) rngGlass.addEventListener('input', () => { shaderCfg.glass = Number(rngGlass.value); syncShaderUI(); });

  const pulseBtn = document.getElementById('shaderPulseBtn');
  if (pulseBtn) {
    pulseBtn.addEventListener('click', () => {
      if (shaderApi) shaderApi.pulse(0.5 + (Math.random() - 0.5) * 0.25, 0.5 + (Math.random() - 0.5) * 0.25);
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
    const pad = 16;
    const gap = 12;
    const innerW = W - pad * 2;
    const innerH = H - pad * 2;

    if (presetName === 'desktop') {
      const leftW = Math.round(innerW * 0.39);
      const rightW = innerW - leftW - gap;
      const topLeftH = Math.round(innerH * 0.48);
      const botLeftH = innerH - topLeftH - gap;
      const botRightH = Math.max(158, Math.min(184, Math.round(innerH * 0.25)));
      const topRightH = innerH - botRightH - gap;

      setWinBox('profile', pad, pad, leftW, topLeftH, true);
      setWinBox('terminal', pad, pad + topLeftH + gap, leftW, botLeftH, true);
      setWinBox('projects', pad + leftW + gap, pad, rightW, topRightH, true);
      setWinBox('shader', pad + leftW + gap, pad + topRightH + gap, rightW, botRightH, true);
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
      if (arg === 'wave') { shaderCfg.mode = 0; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = WAVE'], 't-ok'); }
      else if (arg === 'vortex') { shaderCfg.mode = 1; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = VORTEX'], 't-ok'); }
      else if (arg === 'grid') { shaderCfg.mode = 2; syncShaderUI(); if (shaderApi) shaderApi.pulse(); termPrint(['shader.mode = GRID'], 't-ok'); }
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

  // Anime iris + hair + manga screentone palettes synced with EMBER / ARCH / MONO
  const EYE_THEMES = [
    {
      name: 'EMBER',
      limbus: [68, 24, 10],
      irisDark: [148, 52, 16],
      irisMid: [228, 122, 42],
      irisBright: [255, 198, 118],
      glowCrescent: [255, 232, 178],
      pupilCore: [10, 5, 4],
      pupilSpark: [255, 186, 102],
      skinTone: [122, 104, 96],
      hairDark: [64, 52, 48],
      hairLight: [148, 114, 92],
      liner: [242, 234, 226],
      catchTint: [255, 250, 242],
    },
    {
      name: 'ARCH',
      limbus: [10, 42, 74],
      irisDark: [18, 92, 152],
      irisMid: [58, 172, 242],
      irisBright: [146, 224, 255],
      glowCrescent: [218, 246, 255],
      pupilCore: [3, 8, 15],
      pupilSpark: [140, 224, 255],
      skinTone: [98, 112, 124],
      hairDark: [46, 56, 68],
      hairLight: [112, 150, 182],
      liner: [236, 246, 252],
      catchTint: [244, 252, 255],
    },
    {
      name: 'MONO',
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
    if (eyeThemeTagEl) eyeThemeTagEl.textContent = 'IRIS: ' + th.name + ' · клик — моргнуть';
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

      // Large iconic anime vertical-oval iris (fills height cleanly between lids)
      const irisRX = 0.335;
      const irisRY = 0.385;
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

          // Layered manga fringe at top of forehead (cleanly clears the eyebrow!)
          const topFringe = -0.52 + Math.sin(fx * 6.2 + 0.4) * 0.055 + Math.cos(fx * 12.5) * 0.025;
          const inTopHair = fy < topFringe;

          // Two slender pointed anime bang locks sweeping lightly over the temples (stop above brow/lid!)
          const bang1X = -0.50 + (fy + 0.68) * 0.34;
          const bang1W = Math.max(0, 0.14 - (fy + 0.68) * 0.42);
          const inBang1 = fy < -0.35 && Math.abs(fx - bang1X) < bang1W;

          const bang2X = 0.50 - (fy + 0.68) * 0.28;
          const bang2W = Math.max(0, 0.15 - (fy + 0.68) * 0.44);
          const inBang2 = fy < -0.35 && Math.abs(fx - bang2X) < bang2W;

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

            // Sharp expressive arched anime eyebrow cleanly visible below bangs
            const browY = -0.39 - 0.068 * (1 - Math.min(1, exSq)) + 0.052 * ex;
            const browThick = 0.028 * (1 - Math.abs(ex) * 0.36);
            const onBrow = Math.abs(x - 0.02) < 0.78 && Math.abs(y - browY) < browThick;

            if (exSq < 1.0) {
              // Crisp stylized anime upper curve + sleek slightly-upturned lower lid
              const archTop = Math.pow(1 - exSq, 0.54);
              const archBot = Math.pow(1 - exSq, 0.76);
              const baseTop = -0.31 * archTop - 0.055 * ex;
              const baseBot = 0.23 * archBot - 0.052 * ex;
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
                  // STYLIZED ANIME IRIS + 4-POINT STAR-CROSSHAIR PUPIL + CONCENTRIC RINGS
                  const ang = Math.atan2(iy, ix);
                  const ax = Math.abs(ix);
                  const ay = Math.abs(iy);

                  // Crisp 4-point star-diamond pupil silhouette
                  const starDist = (ax * 1.28 + ay * 0.90) - 0.36 * Math.min(ax, ay);
                  const pupilLim = 0.46 * pScale;

                  if (starDist < pupilLim) {
                    // Glowing thin 4-point anime star crosshair inside the dark pupil!
                    const onCrossH = ay < 0.055 && ax < 0.26 * pScale;
                    const onCrossV = ax < 0.068 && ay < 0.30 * pScale;
                    const centerCore = Math.hypot(ix * 1.2, iy) < 0.085;

                    if (centerCore) {
                      ch = '+';
                      rgb = th.catchTint;
                      alpha = 1.0;
                    } else if (onCrossH || onCrossV) {
                      ch = onCrossV && !onCrossH ? '|' : '-';
                      rgb = th.glowCrescent;
                      alpha = 0.94;
                    } else if (starDist > pupilLim - 0.075) {
                      ch = ax > ay ? ':' : '.';
                      rgb = th.pupilSpark;
                      alpha = 0.86;
                    } else {
                      ch = ' ';
                      rgb = th.pupilCore;
                      alpha = 0.94;
                    }
                  } else {
                    const limbus = smoothstep(0.78, 1.0, ir);
                    const rings = 0.5 + 0.5 * Math.cos((ir * 19.5) - tPulse * 0.85);
                    const ringCrisp = smoothstep(0.52, 0.88, rings);
                    const rays = 0.5 + 0.5 * Math.sin(ang * 24.0 + Math.sin(ang * 6.0) * 0.7);
                    const lowerCrescent = smoothstep(0.06, 0.78, iy) * (1 - limbus) * smoothstep(0.32, 0.64, ir);

                    let lum = (0.34 + ringCrisp * 0.45 + rays * 0.16 + lowerCrescent * 0.74) * (1 - limbus * 0.74);
                    lum *= 0.34 + 0.66 * topShadow;
                    lum = Math.max(0.08, Math.min(1.0, lum));

                    if (limbus > 0.50) {
                      ch = limbus > 0.76 ? '@' : '#';
                      rgb = lerp3(th.irisDark, th.limbus, limbus);
                    } else if (lowerCrescent > 0.34 && ringCrisp > 0.38) {
                      ch = lowerCrescent > 0.56 ? '#' : '*';
                      rgb = lerp3(th.irisBright, th.glowCrescent, lowerCrescent);
                    } else if (ringCrisp > 0.68) {
                      const deg = ((ang * 180) / Math.PI + 360) % 180;
                      ch = deg < 26 || deg > 154 ? '|' : deg < 68 ? '/' : deg < 112 ? '-' : '\\';
                      rgb = lerp3(th.irisMid, th.irisBright, lum);
                    } else {
                      ch = IRIS_RAMP[Math.min(IRIS_RAMP.length - 1, Math.floor(lum * IRIS_RAMP.length))];
                      rgb = lum > 0.52
                        ? lerp3(th.irisMid, th.irisBright, (lum - 0.52) / 0.48)
                        : lerp3(th.irisDark, th.irisMid, lum / 0.52);
                    }
                    rgb = lerp3([12, 10, 14], rgb, 0.44 + 0.56 * topShadow);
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
