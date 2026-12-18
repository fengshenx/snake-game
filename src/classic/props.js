import * as T from 'three';
import url from '../props.webp';

const atlas = await new T.TextureLoader().loadAsync(url);
atlas.colorSpace = T.SRGBColorSpace;
document.documentElement.style.setProperty('--props', 'url("' + url + '")');

// Camera-facing, depth-tested item art. All symbols share a single atlas.
export function items(scene) {
  const kinds = ['magnet', 'shield', 'axe', 'slow', 'double', 'fruit', 'golden', 'cup', 'stone'];
  const materials = {};
  kinds.forEach((kind, i) => {
    const map = atlas.clone();
    map.repeat.set(1 / 3, 1 / 3);
    map.offset.set((i % 3) / 3, (2 - Math.floor(i / 3)) / 3);
    materials[kind] = new T.SpriteMaterial({ map, alphaTest: 0.08, depthWrite: false });
  });
  const pool = [];
  return function draw(g, t, shadow) {
    let count = 0;
    function put(type, x, y, size) {
      if (!pool[count]) {
        const sprite = new T.Sprite(materials[type]);
        scene.add(sprite);
        pool.push(sprite);
      }
      const sprite = pool[count++];
      sprite.visible = true;
      sprite.material = materials[type];
      sprite.position.set(x, -y, -0.18);
      sprite.scale.setScalar(size);
      shadow(x, y, 0.43);
    }
    for (const f of g.foods) {
      const d = g.magnetPullOffset(f.x, f.y);
      put('fruit', f.x + (d?.ox || 0), f.y + (d?.oy || 0) - 0.038 * Math.sin(t * 4 + f.x), 1.33);
    }
    for (const f of g.pickedFoods || []) put('fruit', f.x, f.y - 0.038 * Math.sin(t * 4 + f.x), 1.33);
    for (const { x, y, nest } of g.stones) if (!nest) put('stone', x, y, 1.25);
    for (const item of [g.powerup, g.gear, g.golden]) {
      if (!item) continue;
      const { type = 'golden', x, y, ttl } = item;
      const pulse = ttl < 3 ? 0.11 * Math.sin(t * 15) : 0.055 * Math.sin(t * 4);
      put(type, x, y, 1.37 + pulse);
    }
    for (let i = count; i < pool.length; i++) pool[i].visible = false;
  };
}
