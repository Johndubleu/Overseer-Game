import * as THREE from 'three';
import { BUILDING_DEFS, GRID_SIZE, type BuildingKind } from '../data/defs';
import { gridToWorld, type Building, type Colonizer, type GameState, type ResourceNode } from '../state/gameState';

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  frontierGroup: THREE.Group;
  mindGroup: THREE.Group;
  cubeGroup: THREE.Group;
  resourceMeshes: Map<string, THREE.Object3D>;
  buildingMeshes: Map<string, THREE.Object3D>;
  colonizerMeshes: Map<string, THREE.Group>;
  mergeOverlayGroup: THREE.Group;
  ghostGroup: THREE.Group;
  gridHelper: THREE.GridHelper;
  sunLight: THREE.DirectionalLight;
  ambientLight: THREE.AmbientLight;
  mindStarMap: THREE.Mesh;
  qcCoreMesh: THREE.Mesh;
}

function createProceduralGroundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512; // Increased resolution
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  
  // Base warmer grass
  ctx.fillStyle = '#4a6750';
  ctx.fillRect(0, 0, 512, 512);

  // Dirt/Stone speckling
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = Math.random();
    // Warmer variations
    ctx.fillStyle = r > 0.8 ? 'rgba(150, 160, 110, 0.25)' : r > 0.4 ? 'rgba(30, 40, 20, 0.3)' : 'rgba(100, 80, 60, 0.15)';
    ctx.fillRect(x, y, Math.random() * 4, Math.random() * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14); // Adjusted repeat for scale
  return tex;
}

function createWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#7c5334';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(42,24,12,0.28)';
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(220, 32, 20);
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#18345c');
  grad.addColorStop(0.48, '#5b94c4');
  grad.addColorStop(0.75, '#c8dfe8');
  grad.addColorStop(1.0, '#3c5643');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false });
  return new THREE.Mesh(geo, mat);
}

export function initScene(container: HTMLElement): SceneContext {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x9bc0cf, 0.0085);

  const camera = new THREE.PerspectiveCamera(
    65,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.1,
    400
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);
  
  // Make renderer element unfocusable to prevent some focus glitches
  renderer.domElement.tabIndex = -1;
  renderer.domElement.style.outline = 'none';

  const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.5); // Softer ambient
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.1); // Slightly softer sun
  sunLight.position.set(35, 58, 28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  // Improved shadow tuning
  sunLight.shadow.camera.left = -60;
  sunLight.shadow.camera.right = 60;
  sunLight.shadow.camera.top = 60;
  sunLight.shadow.camera.bottom = -60;
  sunLight.shadow.bias = -0.0005; 
  scene.add(sunLight);

  // 1. FRONTIER (Surface)
  const frontierGroup = new THREE.Group();
  frontierGroup.add(createSkyDome());
  
  // Add distant horizon ring
  const horizonGeo = new THREE.CylinderGeometry(110, 115, 20, 64, 1, true);
  const horizonMat = new THREE.MeshBasicMaterial({ color: 0x5a7d65, side: THREE.BackSide, transparent: true, opacity: 0.8 });
  const horizon = new THREE.Mesh(horizonGeo, horizonMat);
  horizon.position.y = 8;
  frontierGroup.add(horizon);

  const groundTex = createProceduralGroundTexture();
  const woodTex = createWoodTexture();
  scene.userData.woodTex = woodTex;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  frontierGroup.add(ground);

  // Colony Beacon at origin
  const beaconBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.8, 0.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 })
  );
  beaconBase.position.y = 0.3;
  frontierGroup.add(beaconBase);

  const beaconSpire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.6, 7.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55 })
  );
  beaconSpire.position.y = 4;
  frontierGroup.add(beaconSpire);

  const gridHelper = new THREE.GridHelper(120, 120 / GRID_SIZE, 0x38bdf8, 0x64748b);
  gridHelper.position.y = 0.04;
  gridHelper.visible = false;
  frontierGroup.add(gridHelper);

  const mergeOverlayGroup = new THREE.Group();
  frontierGroup.add(mergeOverlayGroup);

  const ghostGroup = new THREE.Group();
  ghostGroup.visible = false;
  frontierGroup.add(ghostGroup);

  scene.add(frontierGroup);

  // 2. ROBOT'S MIND (offset chamber)
  const mindGroup = new THREE.Group();
  mindGroup.position.set(0, 140, 0);

  // Enclosed dome & boundary ring to block Frontier fog bleed
  const mindDome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x041321, roughness: 0.5, metalness: 0.6, side: THREE.BackSide, depthWrite: false })
  );
  mindDome.position.y = 0;
  mindGroup.add(mindDome);

  const ringGlow = new THREE.Mesh(
    new THREE.TorusGeometry(18.5, 0.25, 16, 64),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.9 })
  );
  ringGlow.position.y = 0.3;
  ringGlow.rotation.x = Math.PI / 2;
  mindGroup.add(ringGlow);

  const mindFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(18, 18, 0.6, 32),
    new THREE.MeshStandardMaterial({ color: 0xe2f8ff, roughness: 0.3, metalness: 0.15 })
  );
  mindFloor.position.y = -0.3;
  mindGroup.add(mindFloor);

  const mindStarMap = new THREE.Mesh(
    new THREE.TorusGeometry(6.5, 0.14, 12, 64),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.8 })
  );
  mindStarMap.position.y = 4.2;
  mindStarMap.rotation.x = Math.PI / 2.4;
  mindGroup.add(mindStarMap);

  const alcoveData = [
    { col: 0x38bdf8, label: 'Research Core' },
    { col: 0x818cf8, label: 'Blueprint Vault' },
    { col: 0x2dd4bf, label: 'Armor Matrix' },
  ];
  alcoveData.forEach((data, i) => {
    const angle = (i / 3) * Math.PI * 2;
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 5.2, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: data.col, emissiveIntensity: 0.3 })
    );
    pillar.position.set(Math.cos(angle) * 12, 2.8, Math.sin(angle) * 12);
    pillar.lookAt(0, 2.8, 0);
    mindGroup.add(pillar);

    // Canvas label sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx2d = canvas.getContext('2d')!;
    ctx2d.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx2d.fillRect(0, 0, 256, 64);
    ctx2d.strokeStyle = '#22d3ee';
    ctx2d.lineWidth = 4;
    ctx2d.strokeRect(2, 2, 252, 60);
    ctx2d.fillStyle = '#cffafe';
    ctx2d.font = 'bold 22px sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(data.label, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(Math.cos(angle) * 12, 6.2, Math.sin(angle) * 12);
    sprite.scale.set(3.2, 0.8, 1);
    mindGroup.add(sprite);
  });
  scene.add(mindGroup);

  // 3. QUANTUM CUBE INTERIOR (9x9x6 workshop)
  const cubeGroup = new THREE.Group();
  cubeGroup.position.set(160, 0, 0);
  const roomMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.4, side: THREE.BackSide });
  const roomBox = new THREE.Mesh(new THREE.BoxGeometry(9, 6, 9), roomMat);
  roomBox.position.y = 3;
  cubeGroup.add(roomBox);

  const qcCoreMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9, wireframe: true })
  );
  qcCoreMesh.position.set(0, 2.4, 0);
  cubeGroup.add(qcCoreMesh);

  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.0, 1.2),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 })
  );
  bench.position.set(-2.6, 0.5, -2.4);
  cubeGroup.add(bench);
  scene.add(cubeGroup);

  return {
    scene,
    camera,
    renderer,
    frontierGroup,
    mindGroup,
    cubeGroup,
    resourceMeshes: new Map(),
    buildingMeshes: new Map(),
    colonizerMeshes: new Map(),
    mergeOverlayGroup,
    ghostGroup,
    gridHelper,
    sunLight,
    ambientLight,
    mindStarMap,
    qcCoreMesh,
  };
}

function createResourceMesh(node: ResourceNode, woodTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  if (node.kind === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.4, 2.4, 6),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 })
    );
    trunk.position.y = 1.2;
    g.add(trunk);
    const crown1 = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 2.6, 7),
      new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.85 })
    );
    crown1.position.y = 3.1;
    g.add(crown1);
    const crown2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 2.1, 7),
      new THREE.MeshStandardMaterial({ color: 0x3f8a54, roughness: 0.85 })
    );
    crown2.position.y = 4.3;
    g.add(crown2);
  } else if (node.kind === 'stone') {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.35, 0),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95 })
    );
    rock.position.y = 0.9;
    g.add(rock);
  } else {
    const ore = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.25, 0),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.4 })
    );
    ore.position.y = 0.9;
    g.add(ore);
    const vein = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.35 })
    );
    vein.position.set(0.45, 1.3, 0.25);
    g.add(vein);
  }
  g.position.set(node.x, 0, node.z);
  return g;
}

function createBuildingMesh(b: Building, woodTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(GRID_SIZE * 0.92, 0.16, GRID_SIZE * 0.92),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
  );
  pad.position.y = 0.08;
  g.add(pad);

  if (b.kind === 'solar_panel') {
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 1.6, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 })
    );
    mast.position.y = 0.8;
    g.add(mast);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.14, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.2 })
    );
    panel.position.y = 1.75;
    panel.rotation.x = 0.42;
    g.add(panel);
  } else if (b.kind === 'quantum_cube') {
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 4.4, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0891b2, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.18 })
    );
    shell.position.y = 2.4;
    g.add(shell);
  } else if (b.kind === 'sidewalk') {
    pad.material = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
  } else if (b.kind === 'lantern') {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.14, 2.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 })
    );
    post.position.y = 1.4;
    g.add(post);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
    );
    bulb.position.y = 2.9;
    g.add(bulb);
  } else {
  // Building polish: warm emissive windows, trim bands, subtle foundation edges
  const body = new THREE.Group();
  
  // Base geometry
  const main = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 4.2, 2.8), // Doubled height
    new THREE.MeshStandardMaterial({
      map: b.kind === 'shelter' || b.kind === 'forester_lodge' ? woodTex : undefined,
      color: b.kind === 'smelter' ? 0x57534e : b.kind === 'bakery' ? 0xd97706 : 0xe2e8f0,
      roughness: 0.75,
    })
  );
  main.position.y = 2.1; // Adjusted
  body.add(main);
  
  // Trim bands
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.4, 3.2), // Scaled
    new THREE.MeshStandardMaterial({ color: 0x334155 })
  );
  trim.position.y = 4.0; // Adjusted
  body.add(trim);

  // Warm windows (emissive)
  if (b.kind === 'shelter' || b.kind === 'bakery') {
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 1.2), // Scaled
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.6 })
    );
    win.position.set(0, 2.4, 1.41); // Adjusted
    body.add(win);
  }

  // Distincive Silhouettes
  if (b.kind === 'shelter') {
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 3.0, 2.0, 4), new THREE.MeshStandardMaterial({ color: 0x991b1b }));
    roof.position.y = 5.2; // Adjusted
    roof.rotation.y = Math.PI / 4;
    body.add(roof);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    chimney.position.set(0.8, 5.0, 0); // Adjusted
    body.add(chimney);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.1), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    door.position.set(0, 1.0, 1.4); // Adjusted
    body.add(door);
  } else if (b.kind === 'forester_lodge') {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 3.2), new THREE.MeshStandardMaterial({ color: 0x3f2e1e }));
    roof.position.y = 2.1;
    body.add(roof);
    const logs = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 6), new THREE.MeshStandardMaterial({ color: 0x854d0e }));
    logs.position.set(1.1, 0.6, -1.1);
    logs.rotation.z = Math.PI/2;
    body.add(logs);
  } else if (b.kind === 'storage') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 2), new THREE.MeshStandardMaterial({ map: woodTex }));
    crate.position.y = 0.8;
    body.add(crate);
  } else if (b.kind === 'farm') {
    const crops = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 2.4), new THREE.MeshStandardMaterial({ color: 0x166534 }));
    crops.position.y = 0.1;
    body.add(crops);
  } else if (b.kind === 'well') {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.5, 12), new THREE.MeshStandardMaterial({ color: 0xa8a29e }));
    ring.position.y = 0.75;
    body.add(ring);
  } else if (b.kind === 'mill') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.8, 4, 8), new THREE.MeshStandardMaterial({ color: 0xe5e7eb }));
    tower.position.y = 2;
    body.add(tower);
    const sails = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.2), new THREE.MeshStandardMaterial({ color: 0x374151 }));
    sails.position.y = 3.5;
    body.add(sails);
  } else if (b.kind === 'bakery') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb45309 }));
    dome.position.y = 1.0;
    body.add(dome);
  } else if (b.kind === 'smelter') {
    const furnace = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: 0x262626 }));
    furnace.position.y = 1.0;
    body.add(furnace);
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.4), new THREE.MeshStandardMaterial({ color: 0xff4500, emissive: 0xff0000 }));
    fire.position.set(0, 0.8, 1);
    body.add(fire);
  }

  g.add(body);
  // Increase building scale
  g.scale.set(1.0, 2.2, 1.0);
  
  // Base scale already set on 'g' at line 433, scaleY applied in updateVisuals

  }

  g.position.set(b.x, 0, b.z);
  g.rotation.y = b.rotationY || 0;
  return g;
}

function createColonizerMesh(c: Colonizer): THREE.Group {
  const g = new THREE.Group();
  const bodyColor =
    c.job === 'farmer' ? 0x65a30d : c.job === 'woodcutter' ? 0xb45309 : c.job === 'miner' ? 0x475569 : 0x38bdf8;
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.85, 4, 8),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.7 })
  );
  torso.position.y = 0.95;
  g.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 })
  );
  head.position.y = 1.72;
  g.add(head);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.45, 0.35),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 })
  );
  pack.position.set(0, 1.15, -0.35);
  pack.name = 'carryPack';
  pack.visible = false;
  g.add(pack);

  g.position.set(c.x, 0, c.z);
  return g;
}

export function syncResourceNodeVisibility(ctx: SceneContext, state: GameState): void {
  const woodTex = ctx.scene.userData.woodTex as THREE.CanvasTexture;
  for (const n of state.resourceNodes) {
    let mesh = ctx.resourceMeshes.get(n.id);
    if (!mesh) {
      mesh = createResourceMesh(n, woodTex);
      ctx.resourceMeshes.set(n.id, mesh);
      ctx.frontierGroup.add(mesh);
    }
    if (n.remaining <= 0) {
      const s = Math.max(0.08, n.regrowProgress * 0.65);
      mesh.scale.set(s, s, s);
      mesh.visible = n.regrowProgress > 0.05;
    } else {
      const ratio = 0.55 + 0.45 * (n.remaining / Math.max(1, n.maxRemaining));
      mesh.scale.set(ratio, ratio, ratio);
      mesh.visible = true;
    }
  }
}

export function applyZoneAtmosphere(ctx: SceneContext, state: GameState): void {
  ctx.frontierGroup.visible = state.zone === 'frontier';
  ctx.mindGroup.visible = state.zone === 'mind';
  ctx.cubeGroup.visible = state.zone === 'cube';

  ctx.gridHelper.visible = state.zone === 'frontier' && state.camera.topDown;
  if (state.zone === 'frontier') {
    ctx.scene.fog = new THREE.FogExp2(0x9bc0cf, 0.0085);
    ctx.ambientLight.color.setHex(0xdbeafe);
    ctx.ambientLight.intensity = 0.72;
  } else if (state.zone === 'mind') {
    ctx.scene.fog = new THREE.FogExp2(0x041321, 0.006);
    ctx.ambientLight.color.setHex(0xcffafe);
    ctx.ambientLight.intensity = 1.25;
  } else {
    ctx.scene.fog = new THREE.FogExp2(0x090d16, 0.03);
    ctx.ambientLight.color.setHex(0x38bdf8);
    ctx.ambientLight.intensity = 0.55;
  }
}

export function syncCameraFromState(ctx: SceneContext, state: GameState): void {
  if (state.zone === 'mind') {
    // Eye height is roughly EYE_HEIGHT (2.0)
    // The camera should look around, not be fixed.
    // The previous implementation was:
    // ctx.camera.position.set(0, 153, 20);
    // ctx.camera.lookAt(0, 142.5, -1);
    
    // We want camera to be inside at eye height (y=2.0, relative to mindGroup y=140).
    // So absolute Y position should be 140 + 2.0 = 142.0.
    
    // Wait, the mindGroup position is 140.
    // So if the camera position is relative to the scene,
    // it should be at y = 142.0.
    
    ctx.camera.position.set(state.camera.x, state.camera.y + 140, state.camera.z);
    
    // Look direction from yaw/pitch
    const lookX = state.camera.x + Math.sin(state.camera.yaw) * Math.cos(state.camera.pitch) * 12;
    const lookY = (state.camera.y + 140) + Math.sin(state.camera.pitch) * 12;
    const lookZ = state.camera.z - Math.cos(state.camera.yaw) * Math.cos(state.camera.pitch) * 12;
    ctx.camera.lookAt(lookX, lookY, lookZ);
    return;
  }
  if (state.zone === 'cube') {
    ctx.camera.position.set(160, 2.4, 3.2);
    ctx.camera.lookAt(160, 2.0, -2.0);
    return;
  }
  if (state.camera.topDown) {
    ctx.camera.position.set(state.camera.x, Math.max(24, state.camera.y), state.camera.z);
    ctx.camera.lookAt(state.camera.x, 0, state.camera.z - 0.01);
    return;
  }
  ctx.camera.position.set(state.camera.x, state.camera.y, state.camera.z);
  const lookX = state.camera.x + Math.sin(state.camera.yaw) * Math.cos(state.camera.pitch) * 12;
  const lookY = state.camera.y + Math.sin(state.camera.pitch) * 12;
  const lookZ = state.camera.z - Math.cos(state.camera.yaw) * Math.cos(state.camera.pitch) * 12;
  ctx.camera.lookAt(lookX, lookY, lookZ);
}

export function updateGhostPreview(
  ctx: SceneContext,
  tool: BuildingKind | null,
  gx: number,
  gz: number,
  mergeHint: 'none' | 'duplex' | 'manor',
  valid: boolean
): void {
  ctx.ghostGroup.clear();
  if (!tool) {
    ctx.ghostGroup.visible = false;
    return;
  }
  const def = BUILDING_DEFS[tool];
  const color = !valid ? 0xef4444 : mergeHint === 'manor' ? 0xf59e0b : mergeHint === 'duplex' ? 0x38bdf8 : 0x22c55e;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(def.footprint.w * GRID_SIZE * 0.94, 1.8, def.footprint.d * GRID_SIZE * 0.94),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42, wireframe: false })
  );
  box.position.set(gridToWorld(gx), 0.9, gridToWorld(gz));
  ctx.ghostGroup.add(box);
  ctx.ghostGroup.visible = true;
}

export function updateVisuals(ctx: SceneContext, state: GameState, dt: number): void {
  const woodTex = ctx.scene.userData.woodTex as THREE.CanvasTexture;
  applyZoneAtmosphere(ctx, state);
  syncResourceNodeVisibility(ctx, state);

  // Sync buildings
  const activeIds = new Set(state.buildings.map((b) => b.id));
  for (const [id, mesh] of ctx.buildingMeshes) {
    if (!activeIds.has(id)) {
      ctx.frontierGroup.remove(mesh);
      ctx.buildingMeshes.delete(id);
    }
  }
  for (const b of state.buildings) {
    let mesh = ctx.buildingMeshes.get(b.id);
    if (!mesh) {
      mesh = createBuildingMesh(b, woodTex);
      ctx.buildingMeshes.set(b.id, mesh);
      ctx.frontierGroup.add(mesh);
    }
    mesh.position.set(b.x, 0, b.z);
    const baseHeight = b.kind === 'quantum_cube' ? 1.0 : 1.4;
    const scaleY = b.complete ? baseHeight : (0.35 + 0.65 * b.progress) * baseHeight;
    mesh.scale.set(1.0, scaleY, 1.0);
  }

  // Sync Duplex & Manor merge banners
  ctx.mergeOverlayGroup.clear();
  for (const grp of state.mergedGroups) {
    const avgX = grp.cells.reduce((s, c) => s + gridToWorld(c.gx), 0) / grp.cells.length;
    const avgZ = grp.cells.reduce((s, c) => s + gridToWorld(c.gz), 0) / grp.cells.length;
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.35, 6),
      new THREE.MeshStandardMaterial({
        color: grp.tier === 'manor' ? 0xf59e0b : 0x38bdf8,
        emissive: grp.tier === 'manor' ? 0xb45309 : 0x0284c7,
        emissiveIntensity: 0.7,
      })
    );
    badge.position.set(avgX, 6.5, avgZ);
    ctx.mergeOverlayGroup.add(badge);
  }

  // Sync colonizers
  const activeColonizerIds = new Set(state.colonizers.map((c) => c.id));
  for (const [id, mesh] of ctx.colonizerMeshes) {
    if (!activeColonizerIds.has(id)) {
      ctx.frontierGroup.remove(mesh);
      ctx.colonizerMeshes.delete(id);
    }
  }
  for (const c of state.colonizers) {
    let mesh = ctx.colonizerMeshes.get(c.id);
    if (!mesh) {
      mesh = createColonizerMesh(c);
      ctx.colonizerMeshes.set(c.id, mesh);
      ctx.frontierGroup.add(mesh);
    }
    mesh.position.set(c.x, 0, c.z);
    const pack = mesh.getObjectByName('carryPack');
    if (pack) pack.visible = Boolean(c.carry);
  }

  ctx.mindStarMap.rotation.z += dt * 0.18;
  ctx.qcCoreMesh.rotation.y += dt * 0.9;
  ctx.qcCoreMesh.rotation.x += dt * 0.45;

  syncCameraFromState(ctx, state);
  ctx.renderer.render(ctx.scene, ctx.camera);
}