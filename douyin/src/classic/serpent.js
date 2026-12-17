import * as T from 'three';
import { COLS } from '../core/constants.js';
import { spine, headPose } from './path.js';
import { head } from './head.js';

const steps = 4,
  slices = 8;
const side = Float32Array.from({ length: slices + 1 }, (_, i) => Math.cos((Math.PI * i) / slices));
const height = side.map((y) => Math.sqrt(Math.max(0, 1 - y * y)));
const vertexShader = `
 attribute vec3 sweep;
 varying vec2 tex;
 uniform float start, end, clock;
 void main(){
   float left=end-uv.x;
   float taper=clamp(left/1.86,0.,1.);
   float radius=.435*taper*(2.-taper);
   float sway=sin(clock*5.-(uv.x-start)*2.1)*(.042+.105*(1.-taper))*smoothstep(0.,1.,uv.x-start);
   vec3 p=position+vec3(sweep.xy*(radius*uv.y+sway),sweep.z*radius);
   tex=vec2(uv.x-start,uv.y);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`;
const fragmentShader = `
 varying vec2 tex;
 uniform vec3 hue; uniform float power,clock;
 void main(){
   if(tex.x<0.)discard;
   float y=tex.y;
   float row=floor(y*2.5+.5);
   float v=fract(y*2.5+.5)-.5;
   float u=fract(tex.x*2.32+row*.5+.95*v*v);
   float aa=min(.23,fwidth(tex.x)*2.);
   float ridge=1.-smoothstep(.05,.12+aa,abs(u-.78));
   float highlight=1.-smoothstep(.02,.08+aa,abs(u-.55));
   float shade=.55+.49*sqrt(max(0.,1.-y*y))-.18*y;
   float spots=smoothstep(.19,.42,abs(y))*smoothstep(.05,.95,cos(tex.x*3.9+sign(y)*1.7));
   vec3 body=hue*(shade-.27*ridge-.28*spots+.09*highlight);
   body+=vec3(.165,.12,.035)*exp(-6.*(y+.18)*(y+.18));
   body=mix(body,vec3(.92,.79,.39),smoothstep(.70,.84,y));
   body=mix(body,vec3(.085,.11,.036),smoothstep(.79,.93,abs(y)));
   if(power>0.){
     float shimmer=pow(.5+.5*cos(tex.x*1.68-clock*11.+y*1.4),5.);
     body+=power*(.18+.48*shimmer)*mix(hue,vec3(1.),.65)*(1.-smoothstep(.68,.92,abs(y)));
   }
   gl_FragColor=vec4(body,1.);
 }`;

// Build the swept volume at grid ticks only. Between ticks, move the texture,
// neck and tapered tail with uniforms instead of uploading a new mesh.
export function serpent(scene, player, textures) {
  const capacity = player ? COLS * COLS : 16;
  const path = Array.from({ length: capacity + 3 }, () => ({ x: 0, y: 0 }));
  const geometry = new T.BufferGeometry();
  // A segment straddling two edges can have four visible copies.
  const max = (capacity + 3) * steps * 4;
  const vertices = max * 2 * (slices + 1);
  const pos = new T.BufferAttribute(new Float32Array(vertices * 3), 3);
  const sweep = new T.BufferAttribute(new Float32Array(vertices * 3), 3);
  const uv = new T.BufferAttribute(new Float32Array(vertices * 2), 2);
  const indices = new Uint32Array(max * slices * 6);
  for (let i = 0, k = 0; i < max; i++)
    for (let j = 0; j < slices; j++) {
      const a = i * 2 * (slices + 1) + j,
        b = a + slices + 1;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = a + 1;
      indices[k++] = b;
      indices[k++] = b + 1;
      indices[k++] = a + 1;
    }
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.setAttribute('position', pos.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('sweep', sweep.setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv', uv.setUsage(T.DynamicDrawUsage));
  const uniforms = {
    power: { value: 0 },
    hue: { value: new T.Color() },
    start: { value: 0 },
    end: { value: 0 },
    clock: { value: 0 },
  };
  const surface = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: T.DoubleSide });
  const shadow = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    side: T.DoubleSide,
    fragmentShader:
      'varying vec2 tex; void main(){if(tex.x<0.) discard;gl_FragColor=vec4(.414,.343,.215,1.);}',
  });
  const mesh = new T.Mesh(geometry, surface),
    shade = new T.Mesh(geometry, shadow);
  shade.position.set(0.07, -0.13, -0.72);
  mesh.frustumCulled = shade.frustumCulled = false;
  scene.add(mesh, shade);
  const face = head(scene, player, textures);
  const pose = {};
  let lastPrev, lastCells, lastLength, segments, extent, travel;
  function ring(base, p, x, y) {
    for (let j = 0; j <= slices; j++) {
      pos.setXYZ(base + j, p.x + x, -p.y - y, 0);
      sweep.setXYZ(base + j, -p.dy, -p.dx, height[j]);
      uv.setXY(base + j, p.u, side[j]);
    }
  }
  function span(a, b, x, y) {
    const base = segments++ * (slices + 1) * 2;
    ring(base, a, x, y);
    ring(base + slices + 1, b, x, y);
  }
  function rebuild(cells, prev) {
    const n = spine(cells, prev, path);
    // Relax the corners without cutting across any neighbouring cell.
    let lastX = path[0].x,
      lastY = path[0].y;
    for (let i = 1; i < n - 1; i++) {
      const p = path[i],
        q = path[i + 1],
        x = p.x,
        y = p.y;
      p.x += 0.145 * (lastX + q.x - 2 * x);
      p.y += 0.145 * (lastY + q.y - 2 * y);
      lastX = x;
      lastY = y;
    }
    segments = 0;
    const tail = cells.at(-1),
      old = prev.at(-1);
    travel = Number(tail.x !== old.x || tail.y !== old.y);
    extent = n - 1 + 0.49;
    if (n > 1) {
      const p = path[n - 1],
        q = path[n - 2];
      path[n].x = 2 * p.x - q.x;
      path[n].y = 2 * p.y - q.y;
      let a = {},
        b = {};
      // Round only the corner of a turn. Straight runs need a single span per cell.
      for (let k = 0; k <= n * steps; k++) {
        const u = k / steps;
        const i = Math.min(n - 1, Math.floor(u + 0.5));
        const center = path[i],
          back = path[i - 1] || center,
          next = path[i + 1];
        const x = center.x - back.x,
          y = center.y - back.y,
          X = next.x - center.x,
          Y = next.y - center.y;
        if (i > 1 && i < n - 3 && x === X && y === Y && k % steps !== 2) continue;
        const f = u - i + 0.5;
        const before = (1 - f) * (1 - f) * 0.5,
          after = f * f * 0.5;
        b.u = u;
        b.x = !i ? center.x + u * X : center.x - before * x + after * X;
        b.y = !i ? center.y + u * Y : center.y - before * y + after * Y;
        const tx = x * (1 - f) + X * f,
          ty = y * (1 - f) + Y * f;
        const len = Math.hypot(tx, ty) || 1;
        b.dx = tx / len;
        b.dy = ty / len;
        if (k) {
          const dx = -Math.floor((a.x + 0.5) / COLS) * COLS,
            dy = -Math.floor((a.y + 0.5) / COLS) * COLS;
          const sx =
            Math.min(a.x, b.x) + dx < 0.24 ? COLS : Math.max(a.x, b.x) + dx > COLS - 1.24 ? -COLS : 0;
          const sy =
            Math.min(a.y, b.y) + dy < 0.24 ? COLS : Math.max(a.y, b.y) + dy > COLS - 1.24 ? -COLS : 0;
          span(a, b, dx, dy);
          if (sx) span(a, b, dx + sx, dy);
          if (sy) span(a, b, dx, dy + sy);
          if (sx && sy) span(a, b, dx + sx, dy + sy);
        }
        const tmp = a;
        a = b;
        b = tmp;
      }
    }
    geometry.setDrawRange(0, segments * slices * 6);
    for (const attr of [pos, uv, sweep]) {
      attr.clearUpdateRanges();
      if (segments) attr.addUpdateRange(0, segments * 2 * (slices + 1) * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
  return (cells, prev, dir, mix, paint, time, variant, shield, power = 0, lean = 0, entryLean = 0) => {
    mesh.visible = shade.visible = !!cells;
    if (!cells) {
      face(null);
      return;
    }
    if (prev !== lastPrev || cells !== lastCells || cells.length !== lastLength) {
      rebuild(cells, prev);
      lastPrev = prev;
      lastCells = cells;
      lastLength = cells.length;
    }
    const moved = prev[0].x !== cells[0].x || prev[0].y !== cells[0].y;
    uniforms.start.value = moved ? 1 - mix : 0;
    uniforms.end.value = extent - travel * mix;
    uniforms.clock.value = time;
    uniforms.power.value = power;
    uniforms.hue.value.setHex(paint, T.LinearSRGBColorSpace);
    face(
      headPose(cells, prev, dir, mix, pose, lean, entryLean),
      time,
      variant,
      shield,
      uniforms.hue.value,
    );
  };
}
