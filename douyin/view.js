import {
  CanvasTexture, Color, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera,
  PlaneGeometry, SRGBColorSpace, Scene, Texture, WebGLRenderer,
} from 'three';
import { pointerToCanvasUV } from './pointer-coordinates.js';

function safeBox(width, height, snapshot, scene) {
  const safe = snapshot?.safeArea;
  if (!safe) {
    return {
      left: width * 0.06,
      top: height * 0.15,
      right: width * (scene === 'detail' ? 0.94 : 0.81),
      bottom: height * (scene === 'detail' ? 0.92 : 0.75),
    };
  }
  const area = {
    left: Math.max(0, safe.left),
    top: Math.max(0, safe.top),
    right: Math.min(width, safe.right),
    bottom: Math.min(height, safe.bottom),
  };
  let candidates = [area];
  for (const avoid of snapshot.avoidAreas || []) {
    candidates = candidates.flatMap((box) => {
      const left = Math.max(box.left, avoid.left);
      const right = Math.min(box.right, avoid.right);
      const top = Math.max(box.top, avoid.top);
      const bottom = Math.min(box.bottom, avoid.bottom);
      if (left >= right || top >= bottom) return [box];
      return [
        { ...box, right: left },
        { ...box, left: right },
        { ...box, bottom: top },
        { ...box, top: bottom },
      ].filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
    });
  }
  const size = ({ left, top, right, bottom }) => (right - left) * (bottom - top);
  return candidates.sort((a, b) => size(b) - size(a))[0] || area;
}

function makeImageTexture(image) {
  const texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createView(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.autoClear = false;
  renderer.setClearColor(0x13281a, 1);

  const bgScene = new Scene();
  const bgCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  bgCamera.position.z = 1;
  const bgMaterial = new MeshBasicMaterial({ color: 0x163222 });
  const bgMesh = new Mesh(new PlaneGeometry(2, 2), bgMaterial);
  bgScene.add(bgMesh);

  const bgSource = { temple: './assets/temple.jpg', jungle: './assets/jungle.jpg' };
  const bgTextures = {};
  const bgAspects = {};
  let backgroundName = '';
  let imageAspect = 16 / 9;
  for (const [name, src] of Object.entries(bgSource)) {
    const image = new Image();
    image.onload = () => {
      const texture = makeImageTexture(image);
      bgAspects[name] = image.naturalWidth / image.naturalHeight;
      bgTextures[name] = texture;
      if (backgroundName === name) {
        bgMaterial.map = texture;
        bgMaterial.color.set(0xffffff);
        bgMaterial.needsUpdate = true;
        imageAspect = bgAspects[name] || 16 / 9;
        applyCover();
      }
    };
    image.src = src;
  }

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 390;
  hudCanvas.height = 761;
  const hud = hudCanvas.getContext('2d');
  let hudTexture = makeHudTexture();
  function makeHudTexture() {
    const texture = new CanvasTexture(hudCanvas);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }
  const overlayScene = new Scene();
  const overlayCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 5);
  overlayCamera.position.z = 1;
  const overlayMaterial = new MeshBasicMaterial({
    map: hudTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const overlayMesh = new Mesh(new PlaneGeometry(2, 2), overlayMaterial);
  overlayMesh.renderOrder = 1;
  overlayScene.add(overlayMesh);

  const layers = new Map();
  function makeLayerTexture(surface) {
    const texture = new CanvasTexture(surface);
    texture.colorSpace = SRGBColorSpace;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  }
  function ensureLayer(name, order) {
    let layer = layers.get(name);
    if (!layer) {
      const layerCanvas = document.createElement('canvas');
      layerCanvas.width = 1;
      layerCanvas.height = 1;
      const context = layerCanvas.getContext('2d');
      const texture = makeLayerTexture(layerCanvas);
      const material = new MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new Mesh(new PlaneGeometry(2, 2), material);
      mesh.renderOrder = order;
      mesh.visible = false;
      overlayScene.add(mesh);
      layer = { name, canvas: layerCanvas, context, texture, material, mesh, order };
      layers.set(name, layer);
    }
    return layer;
  }
  function paintLayer(name, rect, drawFn, order = 2) {
    if (!rect || rect.w <= 0 || rect.h <= 0 || !width || !height) return hideLayer(name);
    const layer = ensureLayer(name, order);
    const cw = Math.max(1, Math.round(rect.w * pixelRatio));
    const ch = Math.max(1, Math.round(rect.h * pixelRatio));
    if (layer.canvas.width !== cw || layer.canvas.height !== ch) {
      layer.canvas.width = cw;
      layer.canvas.height = ch;
      layer.texture.dispose();
      layer.texture = makeLayerTexture(layer.canvas);
      layer.material.map = layer.texture;
      layer.material.needsUpdate = true;
    }
    const ctx = layer.context;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const sx = cw / rect.w;
    const sy = ch / rect.h;
    ctx.setTransform(sx, 0, 0, sy, -rect.x * sx, -rect.y * sy);
    ctx.save();
    drawFn(ctx, rect);
    ctx.restore();
    layer.texture.needsUpdate = true;
    layer.mesh.visible = true;
    layer.mesh.scale.set(rect.w / width, rect.h / height, 1);
    layer.mesh.position.set(
      ((rect.x + rect.w / 2) / width) * 2 - 1,
      1 - ((rect.y + rect.h / 2) / height) * 2,
      0,
    );
    return true;
  }
  function hideLayer(name) {
    const layer = layers.get(name);
    if (!layer || !layer.mesh.visible) return false;
    layer.mesh.visible = false;
    return true;
  }
  function hideLayers() {
    let changed = false;
    for (const name of layers.keys()) {
      if (hideLayer(name)) changed = true;
    }
    return changed;
  }

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let box = { left: 0, top: 0, right: 0, bottom: 0 };
  let sceneMode = 'feed';
  let fontFamily = 'sans-serif';
  let board = null;
  let contextLost = false;

  function applyCover() {
    if (!width || !height) return;
    const viewAspect = width / height;
    if (imageAspect > viewAspect) bgMesh.scale.set(imageAspect / viewAspect, 1, 1);
    else bgMesh.scale.set(1, viewAspect / imageAspect, 1);
  }

  const onContextLost = (event) => {
    event?.preventDefault?.();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    hudTexture.needsUpdate = true;
    for (const layer of layers.values()) layer.texture.needsUpdate = true;
    renderer.clear();
    renderer.render(bgScene, bgCamera);
    renderer.clearDepth();
    renderer.render(overlayScene, overlayCamera);
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  function layout(snapshot, scene) {
    const w = Math.max(1, canvas.clientWidth || Math.round(window.innerWidth));
    const h = Math.max(1, canvas.clientHeight || Math.round(window.innerHeight));
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    if (width !== w || height !== h || pixelRatio !== ratio) {
      width = w;
      height = h;
      pixelRatio = ratio;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      const hudWidth = Math.max(1, Math.round(width * pixelRatio));
      const hudHeight = Math.max(1, Math.round(height * pixelRatio));
      if (hudCanvas.width !== hudWidth || hudCanvas.height !== hudHeight) {
        hudCanvas.width = hudWidth;
        hudCanvas.height = hudHeight;
        hudTexture.dispose();
        hudTexture = makeHudTexture();
        overlayMaterial.map = hudTexture;
        overlayMaterial.needsUpdate = true;
      }
    }
    sceneMode = scene === 'detail' ? 'detail' : 'feed';
    box = safeBox(width, height, snapshot, sceneMode);
    applyCover();
  }

  function paintHud(drawFn) {
    if (!width || !height) return;
    hud.setTransform(hudCanvas.width / width, 0, 0, hudCanvas.height / height, 0, 0);
    hud.clearRect(0, 0, width, height);
    drawFn(hud, { box, width, height, scene: sceneMode, fontFamily });
    hudTexture.needsUpdate = true;
  }

  function setBackground(name) {
    const next = name === 'jungle' ? 'jungle' : 'temple';
    if (backgroundName === next && (bgMaterial.map || !bgTextures[next])) return false;
    backgroundName = next;
    const texture = bgTextures[next];
    if (texture) {
      bgMaterial.map = texture;
      bgMaterial.color.set(0xffffff);
      bgMaterial.needsUpdate = true;
      imageAspect = bgAspects[next] || 16 / 9;
      applyCover();
      return true;
    }
    return false;
  }

  return {
    renderer,
    layout,
    setFont(value) {
      fontFamily = value || 'sans-serif';
    },
    getLayout() {
      return { box, width, height, scene: sceneMode, fontFamily };
    },
    setBoard(boardObject) {
      board = boardObject;
    },
    getBoard() {
      return board;
    },
    setBackground,
    paintHud,
    paintLayer,
    hideLayer,
    hideLayers,
    input(event) {
      const uv = pointerToCanvasUV(event, canvas);
      if (!uv) return { x: 0, y: 0, inside: false };
      const x = uv.x * width;
      const y = uv.y * height;
      const inside = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      return { x, y, inside };
    },
    render({ boardRect = null, boardVisible = false } = {}) {
      if (contextLost || !width || !height) return;
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, width, height);
      renderer.clear();
      renderer.render(bgScene, bgCamera);
      renderer.clearDepth();
      if (boardVisible && board && boardRect && boardRect.w > 0 && boardRect.h > 0) {
        const x = boardRect.x;
        const y = height - boardRect.y - boardRect.h;
        renderer.setScissorTest(true);
        renderer.setViewport(x, y, boardRect.w, boardRect.h);
        renderer.setScissor(x, y, boardRect.w, boardRect.h);
        renderer.render(board.scene, board.camera);
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, width, height);
        renderer.clearDepth();
      }
      renderer.render(overlayScene, overlayCamera);
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
      board?.dispose?.();
      for (const texture of Object.values(bgTextures)) texture.dispose();
      hudTexture.dispose();
      for (const layer of layers.values()) {
        layer.texture.dispose();
        layer.mesh.geometry.dispose();
        layer.material.dispose();
      }
      layers.clear();
      bgMesh.geometry.dispose();
      bgMaterial.dispose();
      overlayMesh.geometry.dispose();
      overlayMesh.material.dispose();
      renderer.dispose();
    },
  };
}
