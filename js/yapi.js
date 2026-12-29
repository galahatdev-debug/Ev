/* Ev modeli - geometri kütüphanesi.
   Her yüzey bir ızgara "parça"dır (nu x nv). Aynı ızgara hem ekranda çizilir hem de
   ışık hesaplayıcıya gider; bu yüzden ışık haritası her zaman modele tam oturur.
   Eksenler: x doğu, y yukarı, z güney. Birim metre. */
'use strict';
window.EV = (function () {
  const E = { mats: {}, nodes: [], patches: [], lights: [], emit: [], ATLAS: 2048 };
  let cur = null, M = [1,0,0,0, 0,1,0,0, 0,0,1,0], opt = {};

  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => { const l = len(a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [lerp(a[0],b[0],t), lerp(a[1],b[1],t), lerp(a[2],b[2],t)];
  const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(A[i*4]*B[j]+A[i*4+1]*B[4+j]+A[i*4+2]*B[8+j]+(j===3?A[i*4+3]:0)); return r; };
  const app = (A, p) => [A[0]*p[0]+A[1]*p[1]+A[2]*p[2]+A[3], A[4]*p[0]+A[5]*p[1]+A[6]*p[2]+A[7], A[8]*p[0]+A[9]*p[1]+A[10]*p[2]+A[11]];
  const T = (x, y, z) => [1,0,0,x, 0,1,0,y, 0,0,1,z];
  const RX = a => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,-s,0, 0,s,c,0]; };
  const RY = a => { const c = Math.cos(a), s = Math.sin(a); return [c,0,s,0, 0,1,0,0, -s,0,c,0]; };
  const RZ = a => { const c = Math.cos(a), s = Math.sin(a); return [c,-s,0,0, s,c,0,0, 0,0,1,0]; };
  const ID = [1,0,0,0, 0,1,0,0, 0,0,1,0];

  /* tekrarlanabilir rastgelelik ve yumuşak gürültü */
  E.rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  E.noise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x-i, g = y-j, a = f*f*(3-2*f), b = g*g*(3-2*g); return lerp(lerp(hash(i,j,s),hash(i+1,j,s),a), lerp(hash(i,j+1,s),hash(i+1,j+1,s),a), b) * 2 - 1; };
  Object.assign(E, { cross, sub, len, nrm, lerp, mix3, mul, app, T, RX, RY, RZ, ID });

  E.mat = (name, o) => { E.mats[name] = Object.assign({ name, color: '#ffffff', rough: .6, f0: .04, metal: 0, bump: 0, scale: [1, 1] }, o); return name; };

  /* node: birlikte hareket eden parça grubu. poz(t) dünya matrisini verir. */
  E.node = (name, room, o, fn) => {
    const n = Object.assign({ name, room, id: E.nodes.length + 1, bake: [0], poz: null }, o); E.nodes.push(n);
    const p = cur, po = opt; cur = n; opt = Object.assign({}, o && o.opt); fn(n); cur = p; opt = po; return n;
  };
  E.at = (m, fn) => { const s = M; M = mul(M, m); fn(); M = s; };
  E.set = (o, fn) => { const s = opt; opt = Object.assign({}, opt, o); fn(); opt = s; };
  E.don = (px, py, pz, axis, ang) => t => mul(T(px,py,pz), mul((axis === 'x' ? RX : axis === 'y' ? RY : RZ)(ang * t), T(-px,-py,-pz)));
  E.kay = (dx, dy, dz) => t => T(dx*t, dy*t, dz*t);

  /* ana ilkel: ızgara parça */
  E.patch = (mat, nu, nv, f, o) => {
    o = Object.assign({}, opt, o); const W = nu + 1, H = nv + 1, n = W * H;
    const P = new Float32Array(n*3), N = new Float32Array(n*3), U = new Float32Array(n*2), g = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = app(M, f(i/nu, j/nv)); g.push(p); P.set(p, (j*W+i)*3); }
    const at = (i, j) => { if (o.wu) i = (i + nu) % nu; else i = Math.max(0, Math.min(nu, i)); if (o.wv) j = (j + nv) % nv; else j = Math.max(0, Math.min(nv, j)); return g[j*W+i]; };
    const nn = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let a = sub(at(i+1,j), at(i-1,j)), b = sub(at(i,j+1), at(i,j-1)), c = cross(a, b);
      if (len(a) < 1e-6 || len(c) < 1e-12) { const jj = j < H/2 ? j+1 : j-1; a = sub(at(i+1,jj), at(i-1,jj)); c = cross(a, b); }
      if (len(c) < 1e-14) { const ii = i < W/2 ? i+1 : i-1; b = sub(at(ii,j+1), at(ii,j-1)); c = cross(a, b); }
      nn.push(nrm(c));
    }
    let fl = !!o.flip;
    if (o.c) { const c = app(M, o.c); let s = 0; for (let k = 0; k < n; k += Math.max(1, n>>5)) { const q = sub(g[k], c), m = nn[k]; s += q[0]*m[0]+q[1]*m[1]+q[2]*m[2]; } fl = s < 0; }
    if (o.n) { const q = nn[n>>1]; const d = app([M[0],M[1],M[2],0,M[4],M[5],M[6],0,M[8],M[9],M[10],0], o.n); fl = q[0]*d[0]+q[1]*d[1]+q[2]*d[2] < 0; }
    for (let k = 0; k < n; k++) { const s = fl ? -1 : 1; N[k*3] = nn[k][0]*s; N[k*3+1] = nn[k][1]*s; N[k*3+2] = nn[k][2]*s; }
    let w = 0, h = 0;
    for (const j of [0, nv>>1, nv]) { let s = 0; for (let i = 0; i < nu; i++) s += len(sub(g[j*W+i+1], g[j*W+i])); w = Math.max(w, s); }
    for (const i of [0, nu>>1, nu]) { let s = 0; for (let j = 0; j < nv; j++) s += len(sub(g[(j+1)*W+i], g[j*W+i])); h = Math.max(h, s); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i/nu, v = j/nv, k = (j*W+i)*2; const q = o.uv ? o.uv(u, v, g[j*W+i]) : [u*w + (o.uo||0), v*h + (o.vo||0)]; U[k] = q[0]; U[k+1] = q[1]; }
    const I = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j*W+i, b = a+1, c = a+W, d = c+1; fl ? I.push(a,c,b, b,c,d) : I.push(a,b,c, b,d,c); }
    const p = { mat, node: cur, nu, nv, P, N, U, I, w, h, den: o.den || 1, flags: o.flags || 0, ac: o.ac || '', tag: o.tag || (cur && cur.tag) || '', room: o.room || cur.room, charts: [] };
    E.patches.push(p); return p;
  };

  const IX = { x: 0, y: 1, z: 2 };
  /* eksene paralel dikdörtgen. x: (z,y)  y: (x,z)  z: (x,y) ; doku dünya metresiyle */
  E.R = (mat, ax, c, a0, b0, a1, b1, dir, o = {}) => {
    const f = ax === 'x' ? (u, v) => [c, lerp(b0,b1,v), lerp(a0,a1,u)] : ax === 'y' ? (u, v) => [lerp(a0,a1,u), c, lerp(b0,b1,v)] : (u, v) => [lerp(a0,a1,u), lerp(b0,b1,v), c];
    const n = [0,0,0]; n[IX[ax]] = dir; const oo = o.o || [0, 0];
    return E.patch(mat, 1, 1, f, Object.assign({ n, uv: o.fit ? (u, v) => [u, v] : (u, v) => { const a = lerp(a0,a1,u) - oo[0], b = lerp(b0,b1,v) - oo[1]; return o.sw ? [b, a] : [a, b]; } }, o));
  };
  E.B = (mat, x0, y0, z0, x1, y1, z1, o = {}) => {
    const s = o.skip || ''; const m = k => (o.m && o.m[k]) || mat;
    if (!s.includes('+x')) E.R(m('+x'), 'x', x1, z0, y0, z1, y1, 1, o); if (!s.includes('-x')) E.R(m('-x'), 'x', x0, z0, y0, z1, y1, -1, o);
    if (!s.includes('+y')) E.R(m('+y'), 'y', y1, x0, z0, x1, z1, 1, o); if (!s.includes('-y')) E.R(m('-y'), 'y', y0, x0, z0, x1, z1, -1, o);
    if (!s.includes('+z')) E.R(m('+z'), 'z', z1, x0, y0, x1, y1, 1, o); if (!s.includes('-z')) E.R(m('-z'), 'z', z0, x0, y0, x1, y1, -1, o);
  };
  /* köşeleri yuvarlatılmış kutu */
  E.RB = (mat, x0, y0, z0, x1, y1, z1, r, o = {}) => {
    const lo = [x0,y0,z0], hi = [x1,y1,z1], q = o.q || 3, mid = o.mid || 1, k = q*2 + mid, s = o.skip || '';
    const par = (i, a) => { const L = hi[a]-lo[a], t = Math.round(i*k); return t <= q ? lo[a] + r*(1-Math.cos(t/q*Math.PI/2)) * 1 : t >= q+mid ? hi[a] - r*(1-Math.cos((k-t)/q*Math.PI/2)) : lo[a]+r + (L-2*r)*(t-q)/mid; };
    const c = [(x0+x1)/2, (y0+y1)/2, (z0+z1)/2];
    for (let a = 0; a < 3; a++) for (const d of [0, 1]) {
      if (s.includes((d ? '+' : '-') + 'xyz'[a])) continue; const b = (a+1)%3, e = (a+2)%3;
      E.patch(mat, k, k, (u, v) => { const p = [0,0,0]; p[a] = d ? hi[a] : lo[a]; p[b] = par(u, b); p[e] = par(v, e); const i = p.map((x, j) => Math.min(hi[j]-r, Math.max(lo[j]+r, x))), dd = nrm(sub(p, i)); return [i[0]+dd[0]*r, i[1]+dd[1]*r, i[2]+dd[2]*r]; }, Object.assign({ c }, o));
    }
  };
  E.C = (mat, p0, p1, r0, r1, n = 16, o = {}) => {
    const ax = nrm(sub(p1, p0)), a = nrm(cross(ax, Math.abs(ax[1]) > .9 ? [1,0,0] : [0,1,0])), b = cross(ax, a);
    const pt = (t, h, r) => { const c = Math.cos(t*2*Math.PI)*r, s = Math.sin(t*2*Math.PI)*r, q = mix3(p0, p1, h); return [q[0]+a[0]*c+b[0]*s, q[1]+a[1]*c+b[1]*s, q[2]+a[2]*c+b[2]*s]; };
    E.patch(mat, n, 1, (u, v) => pt(u, v, lerp(r0, r1, v)), Object.assign({ wu: 1, c: mix3(p0, p1, .5) }, o));
    const cap = (h, r, d) => r > 0 && E.patch(o.cap || mat, n, 1, (u, v) => pt(u, h, r*v), Object.assign({ wu: 1, n: [ax[0]*d, ax[1]*d, ax[2]*d], uv: (u, v) => [.5+Math.cos(u*2*Math.PI)*v*r, .5+Math.sin(u*2*Math.PI)*v*r] }, o));
    if (o.caps !== 0) { if (o.caps !== 1) cap(0, r0, -1); cap(1, r1, 1); }
  };
  /* boru: nokta listesi (Catmull-Rom) ya da fonksiyon */
  E.crv = pts => t => { const n = pts.length-1, x = Math.min(n-1e-6, Math.max(0, t*n)), i = Math.floor(x), u = x-i, g = k => pts[Math.max(0, Math.min(n, k))], a = g(i-1), b = g(i), c = g(i+1), d = g(i+2); return [0,1,2].map(k => .5*(2*b[k]+(c[k]-a[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(-a[k]+3*b[k]-3*c[k]+d[k])*u*u*u)); };
  E.TB = (mat, path, r, n = 8, seg = 24, o = {}) => {
    const f = Array.isArray(path) ? E.crv(path) : path, cl = !!o.kapali, pr = [], fr = [];
    for (let i = 0; i <= seg; i++) pr.push(f(cl ? (i % seg)/seg : i/seg));
    let up = null;
    for (let i = 0; i <= seg; i++) { const a = pr[cl ? (i-1+seg)%seg : Math.max(0, i-1)], b = pr[cl ? (i+1)%seg : Math.min(seg, i+1)], t = nrm(sub(b, a)); if (!up) up = Math.abs(t[1]) > .9 ? [1,0,0] : [0,1,0]; let s = nrm(cross(t, up)); const q = cross(s, t); if (!cl) up = q; else if (o.duz) up = o.duz; fr.push([s, q]); }
    const R = typeof r === 'function' ? r : () => r;
    E.patch(mat, n, seg, (u, v) => { const i = Math.round(v*seg), a = u*2*Math.PI + (o.faz || 0), rr = R(v), [s, q] = fr[i], c = Math.cos(a)*rr, d = Math.sin(a)*rr*(o.yas || 1); return [0,1,2].map(k => pr[i][k]+s[k]*c+q[k]*d); }, Object.assign({ wu: 1, wv: cl, flip: 1 }, o));
  };
  E.ring = (c, ex, ey, r) => t => { const a = t*2*Math.PI, x = Math.cos(a)*r, y = Math.sin(a)*r; return [0,1,2].map(k => c[k]+ex[k]*x+ey[k]*y); };
  /* torna: [yarıçap, yükseklik] listesi */
  E.LT = (mat, c, prof, n = 20, o = {}) => E.patch(mat, n, prof.length-1, (u, v) => { const [r, y] = prof[Math.round(v*(prof.length-1))], a = u*2*Math.PI; const sx = o.sx || 1, sz = o.sz || 1; return [c[0]+Math.cos(a)*r*sx, c[1]+y, c[2]+Math.sin(a)*r*sz]; }, Object.assign({ wu: 1, flip: 0 }, o));
  /* yastık */
  E.pillow = (mat, m, w, h, t, o = {}) => E.at(m, () => { for (const d of [1, -1]) E.patch(d > 0 ? mat : (o.arka || mat), 14, 12, (u, v) => { const x = u*2-1, y = v*2-1, e = Math.pow(Math.max(0, (1-x*x)*(1-y*y)), .42), k = 1-.10*(1-Math.abs(y))*Math.abs(x)**6, q = 1-.10*(1-Math.abs(x))*Math.abs(y)**6; return [x*w/2*k, y*h/2*q, d*(e*t/2*(1+.10*E.noise(u*4, v*4, o.s || 3)))]; }, Object.assign({ n: [0,0,d], uv: (u, v) => [u, 1-v] }, o)); });

  /* ışık haritası yerleşimi: en büyük yoğunluğu arar, raf yöntemiyle dizer */
  E.pack = () => {
    const S = E.ATLAS, items = [];
    for (const p of E.patches) { p.charts = []; if (p.flags & 32) continue; for (let b = 0; b < p.node.bake.length; b++) { const c = { p, b, x: 0, y: 0, w: 0, h: 0 }; p.charts.push(c); items.push(c); } }
    const tryD = D => {
      for (const c of items) { const d = D * c.p.den * (c.b && c.p.node.gol ? .7 : 1); c.w = Math.max(c.p.nu > 1 ? 4 : 2, Math.min(S-4, Math.ceil(c.p.w*d)+1)); c.h = Math.max(c.p.nv > 1 ? 4 : 2, Math.min(S-4, Math.ceil(c.p.h*d)+1)); c.r = c.h > c.w; }
      const s = items.slice().sort((a, b) => Math.min(b.w,b.h)-Math.min(a.w,a.h) || Math.max(b.w,b.h)-Math.max(a.w,a.h));
      let x = 0, y = 0, sh = 0;
      for (const c of s) { const w = (c.r ? c.h : c.w)+2, h = (c.r ? c.w : c.h)+2; if (x+w > S) { x = 0; y += sh; sh = 0; } if (y+h > S) return false; c.x = x+1; c.y = y+1; x += w; sh = Math.max(sh, h); }
      return true;
    };
    let lo = 10, hi = 220; for (let k = 0; k < 14; k++) { const m = (lo+hi)/2; tryD(m) ? lo = m : hi = m; } tryD(lo); E.density = lo; return items;
  };
  E.chartUV = (c, u, v) => { let a = u*(c.w-1)+.5, b = v*(c.h-1)+.5; if (c.r) { const t = a; a = b; b = t; } return [(c.x+a)/E.ATLAS, (c.y+b)/E.ATLAS]; };
  return E;
})();
