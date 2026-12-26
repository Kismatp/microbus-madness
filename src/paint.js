// Builds one mesh out of many coloured shapes, so a whole street is a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const colour = new THREE.Color();
const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

const cache = new Map();
const shared = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
const unit = () => shared('box', () => new THREE.BoxGeometry(1, 1, 1));

export class Paint {
  parts = [];
  base = new THREE.Matrix4();

  add(geometry, hex, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], shade = 0 } = {}) {
    const m = new THREE.Matrix4().compose(v1.set(...at), quat.setFromEuler(euler.set(...turn)), v2.set(...size));
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(m.premultiply(this.base));
    colour.set(hex);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    // `shade` darkens the bottom of a shape: dirt and bounce light, for free.
    let lo = Infinity;
    let hi = -Infinity;
    if (shade) for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)); }
    for (let i = 0; i < p.count; i++) {
      const k = shade ? 1 - shade * (1 - (p.getY(i) - lo) / (hi - lo || 1)) ** 2 : 1;
      c[i * 3] = colour.r * k;
      c[i * 3 + 1] = colour.g * k;
      c[i * 3 + 2] = colour.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(g);
    return this;
  }

  box(hex, w, h, d, x, y, z, more = {}) { return this.add(unit(), hex, { at: [x, y, z], size: [w, h, d], ...more }); }
  tube(hex, r, h, x, y, z, more = {}, top = r, sides = 10) {
    return this.add(shared(`t${r},${top},${h},${sides}`, () => new THREE.CylinderGeometry(top, r, h, sides)), hex, { at: [x, y, z], ...more });
  }
  ball(hex, r, x, y, z, more = {}) { return this.add(shared(`b${r}`, () => new THREE.SphereGeometry(r, 12, 9)), hex, { at: [x, y, z], ...more }); }
  pill(hex, r, h, x, y, z, more = {}) { return this.add(shared(`p${r},${h}`, () => new THREE.CapsuleGeometry(r, h, 4, 9)), hex, { at: [x, y, z], ...more }); }

  /** A side view [forward, up] pushed out to `width`, with rounded edges. Forward is -z. */
  side(hex, points, width, round = 0.08, more = {}) {
    const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, width - round * 2), bevelEnabled: round > 0, bevelSize: round, bevelOffset: -round, bevelThickness: round, bevelSegments: 3 });
    g.translate(0, 0, -(width - round * 2) / 2).rotateY(Math.PI / 2);
    return this.add(g, hex, more);
  }

  geometry() { return mergeGeometries(this.parts); }
  mesh(material, shadow = true) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = m.receiveShadow = shadow;
    return m;
  }
}

export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
export const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.08 });

/** A painted sign. Text is drawn in the page's fonts, so load them first. */
export function drawing(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function lettering(ctx, text, x, y, max, size, colour, font = 'Mukta', weight = 800) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  do ctx.font = `${weight} ${size}px ${font}`; while (ctx.measureText(text).width > max && (size -= 2) > 8);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
