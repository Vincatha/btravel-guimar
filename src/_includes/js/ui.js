/* Interacciones y lentes de la web. */
(function () {
  "use strict";

  // --- Menú móvil ---------------------------------------------------------
  var menuBtn = document.querySelector(".cabecera__menu-btn");
  var menuPanel = document.getElementById("menu-movil");
  if (menuBtn && menuPanel) {
    function setMenu(open) {
      menuPanel.classList.toggle('abierto', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    }
    menuBtn.addEventListener('click', () => setMenu(!menuPanel.classList.contains('abierto')));
    menuPanel.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menuPanel.classList.contains('abierto')) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    function closeOutside(e) {
      if (menuPanel.classList.contains('abierto') && !e.target.closest('.cabecera')) setMenu(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    matchMedia('(min-width: 1100px)').addEventListener('change', () => setMenu(false));
  }

  // --- Borde "de scroll" de la cabecera (cristal líquido) --------------
  // La línea inferior de la cabecera solo aparece cuando hay contenido
  // desplazado por debajo; en el tope la cabecera va a ras del fondo.
  var cabecera = document.querySelector(".cabecera");
  if (cabecera) {
    var marcarScroll = function () {
      cabecera.classList.toggle("scrolled", window.scrollY > 8);
    };
    marcarScroll();
    window.addEventListener("scroll", marcarScroll, { passive: true });
  }

  // --- Acordeón FAQ -----------------------------------------------------
  var preguntas = document.querySelectorAll(".faq__pregunta");
  preguntas.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var expandido = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", expandido ? "false" : "true");
      var panel = document.getElementById(btn.getAttribute("aria-controls"));
      if (panel) panel.hidden = expandido;
    });
  });
})();

/*
 * B Travel · Adaptación de liquid-glass a enlaces nativos y fotos de Eleventy.
 * https://github.com/bilalgursen/liquid-glass/tree/64e81488d06060c6e5d3a4625a25d8fcf31afc0b/src/components/liquid-glass/controls/glass
 * physics.ts (stepSpring) + runtime.ts (fragment shader de la lente).
 *
MIT License

Copyright (c) 2026 Bilal Abdullah Gürşen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(function () {
  'use strict';
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const solid = matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)');
  function stepSpring(s, target, omega, zeta, dt) {
    const d = s.x - target;
    if (zeta > 0.9995) {
      const b = s.v + omega * d;
      const e = Math.exp(-omega * dt);
      s.x = target + (d + b * dt) * e;
      s.v = (s.v - omega * b * dt) * e;
    } else {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      const b = (s.v + zeta * omega * d) / wd;
      const e = Math.exp(-zeta * omega * dt);
      const cos = Math.cos(wd * dt);
      const sin = Math.sin(wd * dt);
      const x = e * (d * cos + b * sin);
      s.x = target + x;
      s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
    }
    const settled = Math.abs(s.x - target) < 5e-4 * Math.max(1, Math.abs(target)) && Math.abs(s.v) < 0.005;
    if (settled) { s.x = target; s.v = 0; }
    return !settled;
  }

  // Los botones mantienen el foco, el destino y el comportamiento de un enlace HTML.
  for (const button of document.querySelectorAll('.btn, .wa-fab, .cabecera__menu-btn')) {
    const x = {x: 0, v: 0}, y = {x: 0, v: 0};
    let frame = 0, last = 0, hover = false, target = 0;
    function tick(now) {
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      const a = stepSpring(x, target, target < 0 ? 16 : 17, target < 0 ? .6 : .42, dt);
      const b = stepSpring(y, target, target < 0 ? 16 : 12, target < 0 ? .6 : .34, dt);
      button.style.scale = a || b || target ? (1 + x.x * .022) + ' ' + (1 + y.x * .048) : '';
      frame = a || b ? requestAnimationFrame(tick) : 0;
    }
    function move(to) {
      target = to;
      if (quiet.matches) {
        cancelAnimationFrame(frame);
        frame = x.x = y.x = x.v = y.v = 0;
        button.style.scale = '';
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    button.addEventListener('pointerenter', e => { hover = e.pointerType === 'mouse'; if (hover) move(1); });
    button.addEventListener('pointerdown', () => move(-1));
    button.addEventListener('pointerup', () => move(hover ? 1 : 0));
    const reset = () => { hover = false; move(0); };
    button.addEventListener('pointerleave', reset);
    button.addEventListener('pointercancel', reset);
    button.addEventListener('blur', reset);
    quiet.addEventListener('change', reset);
  }

  const photo = document.querySelector('.hero-lg__fondo img, .ficha-hero__banner img');
  if (!photo || !window.ResizeObserver || !window.IntersectionObserver) return;

  // Una textura común. Conservamos la distancia al borde, el bisel curvo, la
  // dispersión RGB y la luz de runtime.ts. El texto se compone fuera de WebGL.
  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      gl_Position = vec4(p, 0., 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D uBack;
    uniform vec2 uHalf, uCenter, uPhoto;
    uniform float uRadius, uBevel, uRefract, uUnit, uBlurC, uFrost;
    uniform vec3 uTint;
    out vec4 outColor;
    float sdf(vec2 local) {
      vec2 q = abs(local) - uHalf + vec2(uRadius);
      return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - uRadius;
    }
    void main() {
      vec2 local = gl_FragCoord.xy / uUnit - uHalf;
      local.y = -local.y;
      float dist = sdf(local);
      float h = sqrt(1.0 - pow(1.0 - pow(clamp(-dist / uBevel,0.0,1.0),0.7142857143),2.0));
      float depth = clamp(1.0 - h, 0.0, 1.0);
      float edge = 1.0 - smoothstep(0.0, uBevel * 0.35, -dist);
      vec2 sdfSlope = vec2(sdf(local+vec2(1.25,0.0)),sdf(local+vec2(0.0,1.25))) - dist;
      vec2 sdfDir = dot(sdfSlope,sdfSlope) > 0.0 ? normalize(sdfSlope) : vec2(0.0);
      vec2 refr = -sdfDir * uRefract * pow(edge,1.6);
      vec2 magnified = local / (1.0 + .035*h);
      vec2 atG = uCenter + magnified + refr;
      float disp = .12 * .35;
      float lod = max(mix(uBlurC, 1.2, pow(edge,1.3)), 0.0);
      vec3 glass = vec3(textureLod(uBack,(atG + refr*disp)/uPhoto,lod).r,
                        textureLod(uBack,atG/uPhoto,lod).g,
                        textureLod(uBack,(atG - refr*disp)/uPhoto,lod).b);
      glass = mix(glass, uTint, uFrost * (1.0 - .52 * pow(depth,1.6)));
      float facing = max(dot(sdfDir,normalize(vec2(-.65,-1.))),0.);
      float rim = (1.0 - smoothstep(0.,2.4,-dist)) * (.34+.64*facing);
      glass += vec3(.08 * edge * facing);
      outColor = vec4(mix(glass, vec3(1.), rim),1.);
    }`;
  function renderer() {
    const buffer = document.createElement('canvas');
    const gl = buffer.getContext('webgl2', {alpha: false, antialias: false, depth: false});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vertex);
    attach(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const loc = name => gl.getUniformLocation(program, name);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) return null;
    buffer.addEventListener('webglcontextlost', () => { draw = null; });
    return (el, layer, tint, frost, bevel, blur) => {
      const rect = el.getBoundingClientRect();
      const bounds = photo.getBoundingClientRect();
      const cover = Math.max(bounds.width/photo.naturalWidth, bounds.height/photo.naturalHeight);
      const w = photo.naturalWidth * cover, h = photo.naturalHeight * cover;
      const [px,py] = getComputedStyle(photo).objectPosition.split(' ').map(v => parseFloat(v)/100);
      const fixed = el.matches('.cabecera');
      const cx = rect.left + rect.width/2 - bounds.left - (bounds.width-w)*px;
      const cy = rect.top + rect.height/2 - bounds.top - (bounds.height-h)*py - (fixed ? scrollY : 0);
      const unit = Math.min(devicePixelRatio || 1, 1.5);
      const width = el.offsetWidth, height = el.offsetHeight;
      if (!width || !height || !Number.isFinite(cx+cy)) return;
      layer.width = buffer.width = Math.round(width * unit);
      layer.height = buffer.height = Math.round(height * unit);
      gl.viewport(0,0,buffer.width,buffer.height);
      gl.uniform2f(loc('uHalf'), width/2, height/2);
      gl.uniform2f(loc('uPhoto'), w, h);
      gl.uniform2f(loc('uCenter'), cx, cy);
      gl.uniform1f(loc('uUnit'), unit);
      gl.uniform1f(loc('uRadius'), Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius), height/2));
      gl.uniform1f(loc('uBevel'), bevel);
      gl.uniform1f(loc('uRefract'), bevel*.82);
      gl.uniform1f(loc('uBlurC'), Math.max(1,blur-Math.log2(cover)));
      gl.uniform1f(loc('uFrost'), frost);
      gl.uniform3fv(loc('uTint'), tint);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.isContextLost()) return;
      layer.getContext('2d').drawImage(buffer,0,0);
      if (!layer.isConnected) el.prepend(layer);
    };
  }

  const surfaces = [];
  function lens(selector, tint, frost, bevel, blur, opacity) {
    for (const el of document.querySelectorAll(selector)) {
      const layer = document.createElement('canvas');
      layer.className = 'bt-lente';
      layer.setAttribute('aria-hidden','true');
      layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;border-radius:inherit;opacity:'+opacity;
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.style.isolation = 'isolate';
      surfaces.push([el,layer,tint,frost,bevel,blur]);
    }
  }
  const ice = [.965,.982,1];
  lens('.hero-lg__lado', ice, .59, 38, 4.1, .7);
  lens('.cabecera', ice, .6, 24, 3.3, .72);
  lens('.hero-lg__ctas .btn--claro', ice, .74, 23, 2.8, .83);
  lens('.hero-lg__ctas .btn--fantasma', [.025,.065,.14], .69, 23, 2.6, .76);
  lens('.hero__ctas .btn--wa', [.16,.88,.54], .87, 22, 2.6, .6);

  const style = document.createElement('style');
  style.textContent = '.cabecera.scrolled .bt-lente, .cabecera:has(.abierto) .bt-lente {display:none}';
  document.head.append(style);
  let draw, frame = 0, visible = false;
  function refresh() {
    cancelAnimationFrame(frame);
    if (solid.matches) {
      for (const [,layer] of surfaces) layer.remove();
      return;
    }
    if (!visible || !photo.complete || !photo.naturalWidth) return;
    frame = requestAnimationFrame(() => {
      try {
        if (draw === undefined) draw = renderer();
        if (draw) for (const args of surfaces) draw(...args);
      } catch {
        draw = null;
        for (const [,layer] of surfaces) layer.remove();
      }
    });
  }
  const resize = new ResizeObserver(refresh);
  resize.observe(photo);
  for (const [el] of surfaces) if (!el.matches('.cabecera')) resize.observe(el);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(photo);
  photo.addEventListener('load', () => { draw = undefined; refresh(); });
  solid.addEventListener('change', refresh);
  window.addEventListener('resize', refresh, {passive:true});
})();
