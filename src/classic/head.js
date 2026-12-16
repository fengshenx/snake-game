import * as T from 'three';
import hero from './head.webp';
import viper from './viper.webp';
import { COLS } from '../core/constants.js';

const loader = new T.TextureLoader();
const textures = await Promise.all([hero, viper].map((url) => loader.loadAsync(url)));

// The texture is painted from directly above. Keep that projection while
// giving the crown volume, and leave room past the muzzle for the tongue.
const dome = new T.PlaneGeometry(2.64, 2, 16, 12);
const { position, uv } = dome.attributes;
for (let i = 0; i < position.count; i++) {
  const x = position.getX(i) + 0.22,
    y = position.getY(i);
  const r = x * x + y * y * 1.45;
  position.setXYZ(i, x, y, 0.56 + 0.46 * Math.sqrt(Math.max(0, 1 - r)));
  uv.setXY(i, (x + 1.1) / 2, (y + 1) / 2);
}

export function head(scene, player) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      portrait: { value: textures[player ? 0 : 1] },
      variant: { value: 0 },
      color: { value: new T.Color() },
      clock: { value: 0 },
      shield: { value: 0 },
    },
    vertexShader: `
    varying vec2 st;
    void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    varying vec2 st;
    uniform sampler2D portrait;
    uniform float clock, variant, shield;uniform vec3 color;
    void main(){
      vec4 face=texture2D(portrait,st,-.42);
      if(variant>0. && face.b>face.g && face.b>face.r){
        vec3 tint=variant>=3.?color:variant<1.5 ? vec3(1.,.70,.09):vec3(1.,.18,.08);
        face.rgb=tint*face.b+face.g*.56;
      }
      vec2 p=st-vec2(.91,.5);
      float len=.08+.19*pow(.5+.5*sin(clock*6.),3.);
      float d=abs(abs(p.y-.012*sin(p.x*15.-clock*7.))-max(0.,p.x-len+.064)*.58);
      float tip=(1.-smoothstep(.011,.026,d))*step(0.,p.x)*step(p.x,len);
      vec4 base=vec4(.81,.08,.16,tip);
      if(shield>.5){
        float ring=1.-smoothstep(.01,.05,abs(length(st-vec2(.54,.5))-.45));
        base=mix(base,vec4(.43,1.,1.,1.),ring);
      }
      gl_FragColor=mix(base,vec4(face.rgb,1.),face.a);
    }`,
  });
  const copies = Array.from({ length: 4 }, () => {
    const model = new T.Mesh(dome, material);
    model.renderOrder = 3;
    model.scale.setScalar(player ? 1.07 : 0.89);
    scene.add(model);
    return model;
  });
  return (pose, time, variant, shield, color) => {
    let count = 0;
    if (pose) {
      material.uniforms.clock.value = time;
      material.uniforms.variant.value = variant;
      material.uniforms.color.value.copy(color);
      material.uniforms.shield.value = shield ? 1 : 0;
      const { x, y, angle } = pose;
      const dx = x < 1 ? COLS : x > COLS - 2 ? -COLS : 0;
      const dy = y < 1 ? COLS : y > COLS - 2 ? -COLS : 0;
      for (let i = 0; i <= (dx ? 1 : 0); i++)
        for (let j = 0; j <= (dy ? 1 : 0); j++) {
          const m = copies[count++];
          m.visible = true;
          m.position.set(x + i * dx, -y - j * dy, 0);
          m.rotation.z = -angle;
        }
    }
    for (; count < 4; count++) copies[count].visible = false;
  };
}
