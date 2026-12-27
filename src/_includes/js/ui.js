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
  // FRAGMENT de controls/glass/runtime.ts, registro shadcn de Bilal Abdullah Gürşen
  // https://liquidglass.onemorethink.dev/r/liquid-glass.json
  // Textura de fotografía HTML con origen superior. Borde exterior y contenido en CSS.
  const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uBack;
uniform vec2 uPhoto, uHalf, uCenter, uLightDir;
uniform float uUnit, uBevel, uRadius, uRefract, uBlurC, uFrost;
uniform vec3 uFrostCenter;
const float uDisp=.16, uMag=.028, uBlurE=1.1, uBlurShift=0., uInner=.12;
const float uRim=.82, uCaustic=.45, uLightMix=.9, uTopRefl=.12;
const vec3 uSurface=vec3(1.);
out vec4 outColor;
vec2 local;
vec2 q;
float dist;
vec2 qH;
float h;
vec2 qHx;
vec2 qHy;
vec3 normal;
float depth;
float edge;
vec2 qDx;
vec2 qDy;
vec2 sdfSlope;
vec2 sdfDir;
vec2 refr;
vec2 origin;
vec2 magnified;
vec2 atG;
vec2 uvG;
float disp;
vec2 atR;
vec2 uvR;
vec2 stR;
float lod;
vec4 texelR;
vec2 uvGreen;
vec2 stG;
vec4 texelG;
vec2 atB;
vec2 uvB;
vec2 stB;
vec4 texelB;
vec3 glass;
float nx;
float up;
float left;
float right;
float down;
float lightCos;
float facing;
vec3 rimCol;
float away;
float lean;
float rimW;

void main() {
  vec2 uSize = uPhoto * uUnit;
  float uDevicePx = 1.0 / uUnit;
  vec3 uFrostEdge = mix(uFrostCenter,vec3(.85,.93,1.),.29);
  local = gl_FragCoord.xy / uUnit - uHalf;
  local.y = -local.y;
  q = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  dist = ( ( length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) ) - uRadius );

  qH = ( ( abs( local ) - uHalf ) + vec2( uRadius ) );
  h = sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qH, 0.0 ) ) + min( max( qH.x, qH.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) );
  qHx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qHy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  normal = normalize( vec3( ( - ( ( vec2( ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHx, 0.0 ) ) + min( max( qHx.x, qHx.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ), ( sqrt( ( 1.0 - pow( ( 1.0 - pow( clamp( ( ( - ( ( length( max( qHy, 0.0 ) ) + min( max( qHy.x, qHy.y ), 0.0 ) ) - uRadius ) ) / uBevel ), 0.0, 1.0 ), 0.7142857142857143 ) ), 2.0 ) ) ) - h ) ) / vec2( 1.25 ) ) * vec2( 42.0 ) ) ), 1.0 ) );
  depth = clamp( ( 1.0 - h ), 0.0, 1.0 );
  edge = 1.0 - smoothstep(0.0, uBevel*.35, -dist);
  qDx = ( ( abs( ( local + vec2( 1.25, 0.0 ) ) ) - uHalf ) + vec2( uRadius ) );
  qDy = ( ( abs( ( local + vec2( 0.0, 1.25 ) ) ) - uHalf ) + vec2( uRadius ) );
  sdfSlope = vec2( ( ( ( length( max( qDx, 0.0 ) ) + min( max( qDx.x, qDx.y ), 0.0 ) ) - uRadius ) - dist ), ( ( ( length( max( qDy, 0.0 ) ) + min( max( qDy.x, qDy.y ), 0.0 ) ) - uRadius ) - dist ) );
  sdfDir = ( dot( sdfSlope, sdfSlope ) > 0.0 ) ? normalize( sdfSlope ) : vec2( 0.0 );

  refr = ( - ( ( sdfDir * vec2( uRefract ) ) * vec2( pow( edge, 1.6 ) ) ) );
  origin = uCenter;
  magnified = ( local * vec2( ( 1.0 / ( ( uMag * h ) + 1.0 ) ) ) );
  atG = ( ( ( origin + magnified ) + refr ) * vec2( uUnit ) );
  uvG = clamp( vec2( ( atG.x / uSize.x ), ( atG.y / uSize.y ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  disp = ( uDisp * 0.35 );
  atR = ( ( ( origin + magnified ) + ( refr * vec2( ( disp + 1.0 ) ) ) ) * vec2( uUnit ) );
  uvR = clamp( vec2( ( atR.x / uSize.x ), ( atR.y / uSize.y ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stR = uvR;
  lod = max( ( mix( uBlurC, uBlurE, pow( edge, 1.3 ) ) + uBlurShift ), 0.0 );
  texelR = textureLod( uBack, stR, lod );
  uvGreen = uvG;
  stG = uvGreen;
  texelG = textureLod( uBack, stG, lod );
  atB = ( ( ( origin + magnified ) + ( refr * vec2( ( 1.0 - disp ) ) ) ) * vec2( uUnit ) );
  uvB = clamp( vec2( ( atB.x / uSize.x ), ( atB.y / uSize.y ) ), vec2( 0.0005, 0.0005 ), vec2( 0.9995, 0.9995 ) );
  stB = uvB;
  texelB = textureLod( uBack, stB, lod );
  glass = vec3( ( texelR.xyz + ( vec3( ( 1.0 - texelR.w ) ) * uSurface ) ).x, ( texelG.xyz + ( vec3( ( 1.0 - texelG.w ) ) * uSurface ) ).y, ( texelB.xyz + ( vec3( ( 1.0 - texelB.w ) ) * uSurface ) ).z );

  nx = ( local.x / uHalf.x );
  glass = ( glass * pow( clamp( ( vec3( 1.0 ) - ( vec3( 1.0, 1.0, 0.72 ) * vec3( ( ( ( ( (1.0 - smoothstep(-.05,.75,local.y/uHalf.y)) * ( ( nx * -0.12 ) + 1.0 ) ) * uTopRefl ) * 0.6 ) + 0.02 ) ) ) ), vec3( 0.0 ), vec3( 1.0 ) ), vec3( 0.45454545454545453 ) ) );

  glass = mix( glass, mix( uFrostCenter, uFrostEdge, pow( depth, 1.6 ) ), uFrost );

  up = clamp( ( - sdfDir.y ), 0.0, 1.0 );
  left = clamp( ( - sdfDir.x ), 0.0, 1.0 );
  right = clamp( sdfDir.x, 0.0, 1.0 );
  down = clamp( sdfDir.y, 0.0, 1.0 );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.19 ), ( uBevel * -0.024 ), dist ) * ( ( ( up + ( left * 0.6 ) ) + ( right * 0.3 ) ) + ( down * 0.15 ) ) ) * uInner ) * 2.2 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( smoothstep( ( uBevel * -0.73 ), ( uBevel * -0.13 ), dist ) * left ) * uInner ) * 2.0 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );
  glass = ( glass * vec3( pow( clamp( ( 1.0 - ( ( ( exp( ( - pow( abs( ( ( dist + ( uBevel * 0.45 ) ) / ( uBevel * 0.26 ) ) ), 2.0 ) ) ) * ( ( ( ( right * 0.9 ) + ( up * 0.5 ) ) + ( left * 0.4 ) ) + ( down * 0.3 ) ) ) * uInner ) * 1.5 ) ), 0.0, 1.0 ), 0.45454545454545453 ) ) );

  lightCos = dot( sdfDir, uLightDir );
  facing = clamp( lightCos, 0.0, 1.0 );
  rimCol = mix( vec3( 1.0, 1.0, 1.0 ), mix( vec3( 0.82, 0.9, 1.08 ), vec3( 1.2, 0.95, 0.78 ), (1.0 - smoothstep(-.5,.1,nx)) ), ( down * 0.6 ) );
  away = clamp( ( - lightCos ), 0.0, 1.0 );
  lean = ( uLightMix * 0.4 );
  rimCol = mix( rimCol, vec3( 0.12, 0.6, 1.2 ), ( mix( left, away, lean ) * 0.85 ) );
  rimW = max( ( uDevicePx * 1.1 ), 1.0 );
  glass = ( glass + ( rimCol * vec3( ( ( ( (1.0 - smoothstep(0.,rimW*1.6,abs(dist+rimW*1.8))) * mix( ( ( ( ( pow( right, 2.0 ) * exp( ( - pow( abs( ( local.y / 30.0 ) ), 2.0 ) ) ) ) * 0.9 ) + ( pow( down, 2.0 ) * 0.2 ) ) + ( pow( left, 2.0 ) * 0.55 ) ), ( ( pow( facing, 2.0 ) * 0.9 ) + ( pow( away, 2.0 ) * 0.55 ) ), lean ) ) * uRim ) + ( ( pow( clamp( ( 1.0 - normal.z ), 0.0, 1.0 ), 6.0 ) * mix( right, facing, lean ) ) * 0.02 ) ) ) ) );

  glass = ( glass + ( vec3( 1.0, 0.92, 0.86 ) * vec3( ( ( smoothstep( 0.72, 0.98, depth ) * down ) * uCaustic ) ) ) );


  outColor = vec4(clamp(glass,0.,1.),1.);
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
    const uniforms = new Map();
    const loc = name => {
      if (!uniforms.has(name)) uniforms.set(name,gl.getUniformLocation(program,name));
      return uniforms.get(name);
    };
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) return null;
    buffer.addEventListener('webglcontextlost', () => {
      draw = null;
      for (const [,layer] of surfaces) layer.remove();
    });
    return (el, layer, tint, frost, bevel, blur) => {
      const rect = el.getBoundingClientRect();
      const bounds = photo.getBoundingClientRect();
      const cover = Math.max(bounds.width/photo.naturalWidth, bounds.height/photo.naturalHeight);
      const w = photo.naturalWidth * cover, h = photo.naturalHeight * cover;
      const [px,py] = getComputedStyle(photo).objectPosition.split(' ').map(v => parseFloat(v)/100);
      const fixed = el.matches('.cabecera__barra');
      if (fixed) {
        const fade = Math.max(0, Math.min(1,(bounds.bottom-rect.bottom)/110));
        layer.style.opacity = String(fade * .64);
        if (!fade) return;
      }
      const cx = rect.left + rect.width/2 - bounds.left - (bounds.width-w)*px;
      const cy = rect.top + rect.height/2 - bounds.top - (bounds.height-h)*py;
      const unit = Math.min(devicePixelRatio || 1, 1.5);
      const width = el.offsetWidth, height = el.offsetHeight;
      if (!width || !height || !Number.isFinite(cx+cy)) return;
      const bw = Math.round(width * unit), bh = Math.round(height * unit);
      if (buffer.width !== bw) buffer.width = bw;
      if (buffer.height !== bh) buffer.height = bh;
      if (layer.width !== bw) layer.width = bw;
      if (layer.height !== bh) layer.height = bh;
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
      gl.uniform3fv(loc('uFrostCenter'), tint);
      const dx = fixed ? light : -.62;
      const norm = Math.hypot(dx,1);
      gl.uniform2f(loc('uLightDir'),dx/norm,-1/norm);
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
  lens('.hero-lg__lado', [.96,.98,1], .69, 32, 4.55, .72);
  lens('.hero-lg__ctas .btn--fantasma', [.025,.065,.14], .69, 23, 2.6, .76);
  lens('.hero__ctas .btn--wa', [.16,.88,.54], .87, 22, 2.6, .6);
  lens('.cabecera__barra', [.035,.09,.16], .58, 24, 2.85, .64);

  const nav = surfaces.find(([el])=>el.matches('.cabecera__barra'));
  let draw, frame = 0, visible = false, light = -.65;
  // Al desplazar la página, solo cambia la lente de la barra fija.
  function updateNav() {
    if (!nav || !draw || !visible || frame || solid.matches) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!solid.matches && draw) draw(...nav);
    });
  }
  if (nav) {
    window.addEventListener('scroll', updateNav, {passive:true});
    nav[0].addEventListener('pointermove', e=>{
      if (quiet.matches || e.pointerType !== 'mouse') return;
      const rect = nav[0].getBoundingClientRect();
      light = ((e.clientX-rect.left)/rect.width-.5)*3;
      updateNav();
    },{passive:true});
    nav[0].addEventListener('pointerleave',()=>{light=-.65;updateNav()});
  }
  function refresh() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (solid.matches) {
      for (const [,layer] of surfaces) layer.remove();
      return;
    }
    if (!visible && nav) nav[1].style.opacity = '0';
    if (!visible || !photo.complete || !photo.naturalWidth) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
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
  for (const [el] of surfaces) resize.observe(el);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(photo);
  photo.addEventListener('load', () => { draw = undefined; refresh(); });
  solid.addEventListener('change', refresh);
  window.addEventListener('resize', refresh, {passive:true});
})();
