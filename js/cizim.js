/* Ev modeli - çizim: malzemeler, ışık haritalarının birleştirilmesi, yansımalar, son işlem */
'use strict';
(function (E) {
  const Z = {}; E.cizim = Z; const NG = E.lights.length;
  const lin = v => v <= .04045 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4);
  const renk = h => { const c = parseInt(h.slice(1), 16); return new THREE.Vector3(lin((c>>16)/255), lin((c>>8&255)/255), lin((c&255)/255)); };

  const VS = `attribute vec2 uv2; attribute vec2 uv3; varying vec2 vU, vL, vK; varying vec3 vN, vW; uniform mat4 uTM; varying vec4 vT;
    void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*normal; vU = uv; vL = uv2; vK = uv3; vT = uTM*w; gl_Position = projectionMatrix*viewMatrix*w; }`;
  const FS = `precision highp float; varying vec2 vU, vL, vK; varying vec3 vN, vW; varying vec4 vT;
    uniform sampler2D L0, L1, L2, L3, L4, L5, map, uScr, uMir; uniform samplerCube uEnv; uniform vec3 uG[16], uH[16], uCol, uEmC, uB0, uB1, uPr, uLamp, uGecir; uniform vec2 uSc, uTx; uniform float uMix, uRough, uF0, uMetal, uBump, uEm, uExp, uAvg, uProbe, uKad, uAlpha, uLampK, uHafif, uT;
    vec3 irr(vec2 p, vec3 G[16]){ vec3 a = texture2D(L0,p).rgb, b = texture2D(L1,p).rgb, c = texture2D(L2,p).rgb, d = texture2D(L3,p).rgb, e = texture2D(L4,p).rgb; float f = texture2D(L5,p).r; a*=a*a; b*=b*b; c*=c*c; d*=d*d; e*=e*e; f*=f*f;
      return G[0]*a.r+G[1]*a.g+G[2]*a.b+G[3]*b.r+G[4]*b.g+G[5]*b.b+G[6]*c.r+G[7]*c.g+G[8]*c.b+G[9]*d.r+G[10]*d.g+G[11]*d.b+G[12]*e.r+G[13]*e.g+G[14]*e.b+G[15]*f; }
    float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
    vec3 env(vec3 R, float r){ vec3 a = (uB1-vW)/R, b = (uB0-vW)/R, m = max(a,b); float d = min(min(m.x,m.y),m.z); vec3 q = normalize(vW + R*max(d,.05) - uPr); return textureLod(uEnv, q, max(r*7., log2(max(length(fwidth(R)), 1e-4)*110.))).rgb; }
    void main(){
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
      #ifdef IKI
        if (!gl_FrontFacing) N = -N;
      #endif
      vec3 alb = uCol; vec3 Ng = N;
      #ifdef TEX
        vec2 t = vU/uSc; vec3 q = texture2D(map, t).rgb;
        #ifdef HAV
          float hv = q.r*2.; alb *= mix(1., hv, uHafif > 0. ? .12 : .30);
        #else
          alb *= pow(q, vec3(2.2));
        #endif
        #ifdef BUMP
          { float h = lum(q); vec2 dx = dFdx(t), dy = dFdy(t); float hx = lum(texture2D(map, t+dx).rgb)-h, hy = lum(texture2D(map, t+dy).rgb)-h; vec3 px = dFdx(vW), py = dFdy(vW), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); vec3 g = sign(det)*(hx*r1 + hy*r2)*uBump*.004; N = normalize(abs(det)*N - g); }
        #endif
      #endif
      #ifdef IZGARA
        { vec2 g = abs(fract(vU/uTx)-.5); float e = max(g.x,g.y); alb *= mix(1., .45, smoothstep(.488,.496,e)); }
      #endif
      vec3 I = irr(vL, uG);
      #ifdef KAPI /* kapalıyken: baktığı odanın ışığı */
        I = mix(irr(vK, uH), I, uMix);
      #endif
      #ifdef KAPAK
        I = mix(I, irr(vK, uG), uMix);
      #endif
      #ifdef ACIKHAVA /* lambanın dibindeki duvar bembeyaz yanmasın */
        I *= 1.25/(1. + lum(I)/(uAvg*4.));
      #endif
      #ifdef PERDE
        I = max(I, vec3(uAvg*.20));
      #endif
      #if defined(EMIS) && !defined(GOVDE) /* GOVDE: sönükken odanın ışığını alan lamba */
        I = vec3(uAvg*.55);
      #endif
      vec3 ld = normalize(uLamp - vW); float dN = dot(N, ld) - dot(Ng, ld); I *= clamp(1. + uLampK*dN*1.6, .35, 1.7);
      #ifdef PERDE
        I += uGecir * (.65 + .5*N.z);
      #endif
      float nv = clamp(dot(N,V), 0., 1.), li = lum(I);
      vec3 c = alb*(1.-uMetal)*I/3.14159;
      #ifdef KADIFE
        c += alb*I*uKad*pow(1.-nv, 3.);
      #endif
      vec3 F0 = mix(vec3(uF0), alb, uMetal), F = F0 + (max(vec3(1.-uRough), F0)-F0)*pow(1.-nv, 5.);
      vec3 R = reflect(-V, N); float so = clamp(li/(uAvg*.6+1e-6), 0., 1.); so = mix(so, 1., .25);
      vec3 sp = uProbe > .5 ? vec3(uAvg*.45/3.14159) : env(R, uRough);
      #ifdef EKRAN
        vec3 scr = pow(texture2D(uScr, vU).rgb, vec3(2.2)); c += scr*uEm*1.25/uExp;
      #endif
      #ifdef EMIS
        c += uEmC*uEm*10./uExp;
      #endif
      #ifdef AYNA
        c = uProbe > .5 ? vec3(uAvg*.5/3.14159) : texture2DProj(uMir, vT).rgb*vec3(.90,.93,.92);
      #else
        c += sp*F*so*(1.-.55*uRough*(1.-uMetal));
      #endif
      #ifdef DUZ
        c = uCol/uExp;
      #endif
      gl_FragColor = vec4(c, 1.);
      #ifdef CAM
        float f = .04 + .96*pow(1.-nv, 5.); float a = uAlpha; vec3 g = uCol*max(uAvg, .0)/3.14159*.6;
        #ifdef SU
          a *= .7 + .3*sin(vW.y*70. + uT*22.);
        #endif
        gl_FragColor = vec4(sp*f + g*a, clamp(a + f*.5, 0., 1.));
      #endif
    }`;

  const RT = (w, h, o) => new THREE.WebGLRenderTarget(w, h, Object.assign({ type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false }, o));

  Z.kur = async (canvas, ilerle) => {
    const R = Z.R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!R.capabilities.isWebGL2) throw new Error('webgl2');
    R.outputEncoding = THREE.LinearEncoding; R.toneMapping = THREE.NoToneMapping; R.autoClear = true; R.setClearColor(0, 1); R.info.autoReset = false;
    Z.mobil = matchMedia('(pointer: coarse)').matches; const an = Math.min(8, R.capabilities.getMaxAnisotropy());
    const tex = {}, yuk = (src, f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const t = new THREE.Texture(i); f && f(t); t.needsUpdate = true; ok(t); }; i.onerror = () => no(new Error('resim')); i.src = src; });
    const ad = Object.keys(EV_DOKU); let say = 0; const top = ad.length + EV_ISIK.harita.length, bir = p => p.then(t => { ilerle(++say/top); return t; });
    await Promise.all(ad.map(k => bir(yuk(EV_DOKU[k], t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; t.format = THREE.RGBFormat; })).then(t => tex[k] = t)));
    const L = await Promise.all(EV_ISIK.harita.map(s => bir(yuk(s, t => { t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.format = THREE.RGBFormat; }))));
    const bos = new THREE.DataTexture(new Uint8Array([255,255,255,255]), 1, 1, THREE.RGBAFormat); bos.needsUpdate = true;

    E.ATLAS = EV_ISIK.boy; E.pack(); const ortak = Z.ortak = { uExp: { value: 1 }, uProbe: { value: 0 }, uT: { value: 0 }, L0: { value: L[0] }, L1: { value: L[1] }, L2: { value: L[2] }, L3: { value: L[3] }, L4: { value: L[4] }, L5: { value: L[5] }, uMir: { value: null }, uTM: { value: new THREE.Matrix4() } };
    const vec = () => Array.from({ length: NG }, () => new THREE.Vector3());
    Z.oda = {}; const ES = Z.mobil ? 128 : 256;
    for (const k in E.rooms) { const r = E.rooms[k], b = r.box; const rt = new THREE.WebGLCubeRenderTarget(ES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); const cc = new THREE.CubeCamera(.05, 40, rt); cc.position.set(...r.prob); Z.oda[k] = { cc, rt, kirli: true, u: { uG: { value: vec() }, uAvg: { value: .05 }, uB0: { value: new THREE.Vector3(b[0], b[1], b[2]) }, uB1: { value: new THREE.Vector3(b[3], b[4], b[5]) }, uPr: { value: new THREE.Vector3(...r.prob) }, uEnv: { value: rt.texture }, uLamp: { value: new THREE.Vector3(...r.prob) }, uLampK: { value: 1 }, uGecir: { value: new THREE.Vector3() } } }; }
    Z.isikU = {}; for (const l of E.lights) Z.isikU[l.id] = { uEm: { value: 0 }, uEmC: { value: new THREE.Vector3(...l.renk) } }; Z.ekran = {}; Z.mix = {};

    const mats = {}; const malzeme = (p) => {
      const kp = p.node.bake.length > 1, m = E.mats[p.mat], key = p.mat + '|' + p.room + (kp ? '|' + p.node.name + (p.dis || '') : ''); if (mats[key]) return mats[key]; const o = Z.oda[p.room], d = {};
      const u = Object.assign({}, ortak, o.u, { uCol: { value: renk(m.color).multiplyScalar(m.kz || 1) }, uSc: { value: new THREE.Vector2(...(m.fit ? [1, 1] : m.scale)) }, uTx: { value: new THREE.Vector2(...(m.izgara || [1, 1])) }, map: { value: m.tex ? tex[m.tex] : bos }, uRough: { value: m.rough }, uF0: { value: m.f0 }, uMetal: { value: m.metal }, uBump: { value: m.bump }, uKad: { value: m.kad || 0 }, uAlpha: { value: m.alpha || 1 }, uHafif: { value: m.hafif || 0 }, uMix: { value: 1 }, uScr: { value: bos }, uEm: { value: 0 }, uEmC: { value: new THREE.Vector3() } });
      if (m.tex) d.TEX = 1; if (m.tex === 'hav') d.HAV = 1; if (m.bump) d.BUMP = 1; if (m.iki) d.IKI = 1; if (m.kad) d.KADIFE = 1; if (m.izgara) d.IZGARA = 1; if (m.ayna) d.AYNA = 1; if (m.duz) d.DUZ = 1; if (p.mat === 'perde') d.PERDE = 1; if (p.room === 'teras' && !m.emis) d.ACIKHAVA = 1;
      if (m.emis) { d.EMIS = 1; if (m.govde) d.GOVDE = 1; Object.assign(u, Z.isikU[m.emis]); } if (m.ekran) { d.EKRAN = 1; const s = Z.ekran[m.ekran] || (Z.ekran[m.ekran] = { uScr: { value: bos }, uEm: { value: 0 } }); Object.assign(u, s); }
      if (kp) { d[p.node.gol ? 'KAPAK' : 'KAPI'] = 1; const mx = u.uMix = Z.mix[p.node.name] || (Z.mix[p.node.name] = { value: 0 }), a = p.dis ? Z.oda[p.dis].u : o.u; u.uH = a.uG; if (p.dis) for (const k of ['uEnv', 'uAvg', 'uLamp', 'uB0', 'uB1', 'uPr']) u[k] = { get value() { return (mx.value < .5 ? a : o.u)[k].value; } }; } if (m.glass) d.CAM = 1; if (m.su) d.SU = 1;
      const s = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, defines: d, side: m.iki || m.glass ? THREE.DoubleSide : THREE.FrontSide, extensions: { derivatives: true } });
      if (m.glass) { s.transparent = true; s.depthWrite = false; s.blending = THREE.CustomBlending; s.blendSrc = THREE.OneFactor; s.blendDst = THREE.OneMinusSrcAlphaFactor; s.blendEquation = THREE.AddEquation; s.defines.IKI = 1; }
      return mats[key] = s;
    };
    const S = Z.S = new THREE.Scene(); S.autoUpdate = false; Z.dugum = {}; Z.agac = []; Z.ust = []; const zc = new THREE.Color(), zemin = h => { const v = renk('#'+(h || 0).toString(16).padStart(6, '0')).multiplyScalar(1/ortak.uExp.value); R.setClearColor(zc.setRGB(v.x, v.y, v.z), 1); };
    for (const n of E.nodes) { n.obj = new THREE.Group(); n.obj.matrixAutoUpdate = false; S.add(n.obj); Z.dugum[n.name] = n; const g = new Map(); for (const p of E.patches) if (p.node === n) { const m = malzeme(p), y = n.kesit || n.act || p.kal ? 0 : p.ust ? 1 : Math.min(p.P[1], p.P[p.P.length-2], p.P[(p.nu*3)+1]) > 2.44 ? 1 : 0, k = m.uuid+y; if (!g.has(k)) g.set(k, [m, y, []]); g.get(k)[2].push(p); }
      for (const [m, ustte, ps] of g.values()) { let nv = 0, ni = 0; for (const p of ps) { nv += p.P.length/3; ni += p.I.length; } const P = new Float32Array(nv*3), N = new Float32Array(nv*3), U = new Float32Array(nv*2), A = new Float32Array(nv*2), B = new Float32Array(nv*2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
        for (const p of ps) { P.set(p.P, v*3); N.set(p.N, v*3); U.set(p.U, v*2); p.bas = v; const W = p.nu+1, H = p.nv+1; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (v+j*W+i)*2; if (p.charts[0]) { const a = E.chartUV(p.charts[0], i/p.nu, j/p.nv); A[k] = a[0]; A[k+1] = a[1]; const b = p.charts[1] ? E.chartUV(p.charts[1], i/p.nu, j/p.nv) : a; B[k] = b[0]; B[k+1] = b[1]; } } for (const i of p.I) I[q++] = i+v; v += p.P.length/3; }
        const geo = new THREE.BufferGeometry(); const at = (a, b, c) => geo.setAttribute(a, new THREE.BufferAttribute(b, c)); at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('uv2', A, 2); at('uv3', B, 2); at('aI', new Float32Array(nv).fill(m.defines.CAM && !n.act ? 0 : n.id), 1); geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere();
        const me = new THREE.Mesh(geo, m); me.matrixAutoUpdate = false; me.userData.n = n; if (m.transparent) me.renderOrder = 5; if (n.perde) { me.frustumCulled = false; n.mesh = me; } n.obj.add(me); Z.agac.push(me); if (ustte) Z.ust.push(me); } }
    Z.poz = (n, t) => { if (n.poz) { const m = n.poz(t); n.obj.matrix.set(m[0],m[1],m[2],m[3], m[4],m[5],m[6],m[7], m[8],m[9],m[10],m[11], 0,0,0,1); } n.obj.updateMatrixWorld(true); };
    for (const n of E.nodes) { Z.poz(n, 0); if (n.su || n.kesit) n.obj.visible = false; }

    /* seçim: imlecin altındaki tek noktayı kimlik renkleriyle çizer */
    const idRT = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), px = new Uint8Array(4), idM = new THREE.ShaderMaterial({ blending: THREE.NoBlending, vertexShader: 'attribute float aI; varying float vI, vD; void main(){ vI = aI; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); vD = gl_Position.w; }', fragmentShader: 'varying float vI, vD; void main(){ if (vI < .5) discard; float d = clamp(vD/64., 0., .9999)*255.; gl_FragColor = vec4(floor(vI+.5)/255., floor(d)/255., fract(d), 1.); }' });
    Z.sec = (cam, x, y, w, h) => { cam.setViewOffset(w, h, x, y, 1, 1); S.overrideMaterial = idM; R.setRenderTarget(idRT); R.setClearColor(0, 1); R.clear(); R.render(S, cam); R.readRenderTargetPixels(idRT, 0, 0, 1, 1, px); S.overrideMaterial = null; cam.clearViewOffset(); R.setRenderTarget(null); Z.uzak = px[0] ? (px[1]+px[2]/255)/255*64 : 0; return E.nodes[px[0]-1] || null; }; /* Z.uzak: tıklanan yüzeyin kameraya derinliği */

    /* ayna: aynalanmış kamera + eğik kesme düzlemi */
    const mir = Z.mir = RT(1024, 1024, { depthBuffer: true }), vc = new THREE.PerspectiveCamera(), zm = 3.92+.0145, an_ = Z.dugum.ayna; ortak.uMir.value = mir.texture;
    Z.aynaCiz = cam => { if (cam.position.z < zm || cam.position.y > 2.5) return; const p = cam.position, d = new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0,1,0).applyQuaternion(cam.quaternion); vc.position.set(p.x, p.y, 2*zm-p.z); vc.up.set(up.x, up.y, -up.z); vc.lookAt(p.x+d.x, p.y+d.y, 2*zm-p.z-d.z); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
      ortak.uTM.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse); const pl = new THREE.Plane(new THREE.Vector3(0,0,1), -zm).applyMatrix4(vc.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = vc.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x)+e[8])/e[0], (Math.sign(c.y)+e[9])/e[5], -1, (1+e[10])/e[14]); c.multiplyScalar(2/c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z+1-.003; e[14] = c.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
      an_.obj.visible = false; R.setRenderTarget(mir); R.clear(); R.render(S, vc); an_.obj.visible = true; };

    /* son işlem */
    const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), fs = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); fsq.frustumCulled = false; fs.add(fsq); const VQ = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', pas = (f, u) => new THREE.ShaderMaterial({ vertexShader: VQ, fragmentShader: 'precision highp float; varying vec2 v;' + f, uniforms: u, depthTest: false, depthWrite: false });
    const asagi = pas('uniform sampler2D t; uniform vec2 p; uniform float k, e; void main(){ vec3 c = texture2D(t,v).rgb*4.; c += texture2D(t,v+p*vec2(1,1)).rgb+texture2D(t,v+p*vec2(-1,1)).rgb+texture2D(t,v+p*vec2(1,-1)).rgb+texture2D(t,v+p*vec2(-1,-1)).rgb; c/=8.; if(k>.5){ c = min(c*e, vec3(14.)); float l = max(c.r,max(c.g,c.b)); c *= smoothstep(1.0,2.6,l); } gl_FragColor = vec4(c,1.); }', { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 0 }, e: { value: 1 } });
    const yukari = pas('uniform sampler2D t; uniform vec2 p; void main(){ vec3 c = vec3(0.); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){ float w = (i==0?2.:1.)*(j==0?2.:1.); c += texture2D(t, v+p*vec2(float(i),float(j))).rgb*w; } gl_FragColor = vec4(c/16.*.62, 1.); }', { t: { value: null }, p: { value: new THREE.Vector2() } }); yukari.blending = THREE.AdditiveBlending; yukari.transparent = true;
    const son = pas(`uniform sampler2D t, b; uniform float e, z, k; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      vec3 tm(vec3 c){ float x = min(c.r,min(c.g,c.b)), o = .3*(x < .08 ? x-6.25*x*x : .04); c -= o; float p = max(c.r,max(c.g,c.b)); const float s = .72; if(p < s) return c; float d = 1.-s, n = 1.-d*d/(p+d-s); c *= n/p; float g = 1.-1./(.15*(p-n)+1.); return mix(c, vec3(n), g); }
      void main(){ vec3 c = texture2D(t,v).rgb*e + texture2D(b,v).rgb*.085; c = tm(c); c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1./2.4))-.055, step(.0031308, c)); c += (h(gl_FragCoord.xy+z)-.5)/255.; gl_FragColor = vec4(c*k,1.); }`, { t: { value: null }, b: { value: null }, e: { value: 1 }, z: { value: 0 }, k: { value: 1 } }); Z.son = son;
    const ciz = (m, t) => { fsq.material = m; R.setRenderTarget(t); R.render(fs, oc); }; let ana, zincir = [];
    Z.boyut = (w, h, pr) => { R.setPixelRatio(1); const a = Math.max(2, Math.round(w*pr)), b = Math.max(2, Math.round(h*pr)); R.setSize(a, b, false); if (ana) ana.dispose(); zincir.forEach(t => t.dispose()); const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, stencilBuffer: false, generateMipmaps: false }; ana = new THREE.WebGLMultisampleRenderTarget(a, b, o); ana.samples = Math.min(4, R.capabilities.maxSamples || 4); zincir = []; let x = a, y = b; for (let i = 0; i < 6; i++) { x = Math.max(2, x>>1); y = Math.max(2, y>>1); zincir.push(RT(x, y)); } const s = Math.min(1, 1400/Math.max(a, b)); mir.setSize(Math.round(a*s), Math.round(b*s)); Z.en = a; Z.boy = b; };
    Z.prob = (ad) => { const o = Z.oda[ad]; o.kirli = false; ortak.uProbe.value = 1; const v = []; for (const n of E.nodes) if (n.kesit && n.obj.visible) { n.obj.visible = false; v.push(n); } zemin(Z.gok); for (const k in Z.oda) Z.oda[k].u.uEnv.value = null; /* çizilen küp aynı anda okunamaz */ o.cc.update(R, S); for (const k in Z.oda) Z.oda[k].u.uEnv.value = Z.oda[k].rt.texture; v.forEach(n => n.obj.visible = true); ortak.uProbe.value = 0; };
    Z.kare = (cam, ic) => { R.info.reset(); zemin(ic ? Z.gok : 0x1b1d1f); if (ic) Z.aynaCiz(cam); R.setRenderTarget(ana); R.clear(); R.render(S, cam);
      asagi.uniforms.k.value = 1; asagi.uniforms.e.value = ortak.uExp.value; let t = ana.texture, w = Z.en, h = Z.boy; for (const z of zincir) { asagi.uniforms.t.value = t; asagi.uniforms.p.value.set(1/w, 1/h); ciz(asagi, z); asagi.uniforms.k.value = 0; t = z.texture; w = z.width; h = z.height; } R.autoClear = false; for (let i = zincir.length-1; i > 0; i--) { yukari.uniforms.t.value = zincir[i].texture; yukari.uniforms.p.value.set(1/zincir[i].width, 1/zincir[i].height); ciz(yukari, zincir[i-1]); } R.autoClear = true;
      son.uniforms.t.value = ana.texture; son.uniforms.b.value = zincir[0].texture; son.uniforms.e.value = ortak.uExp.value; son.uniforms.z.value = Math.random()*50; ciz(son, null); };
    return Z;
  };
})(window.EV);
