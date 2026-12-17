/**
 * Pure-Node Three.js 3-Tier LOD Binary glTF (.glb) Pre-Generator
 * Generates 44 distinct 3D mall asset archetypes × 3 explicit LOD tiers (lod0, lod1, lod2) = 132 .glb files
 * into public/assets/images/models/<folder>/ + public/assets/images/models/manifest.json
 *
 * LOD 0 (Far > 20m):       Rough geometric blockout (1-3 simple primitives, matte neutral/base color)
 * LOD 1 (Mid 10.5m..20m):  Beveled/rounded shapes, color-blocked multi-part structure, PBR metal/roughness
 * LOD 2 (Near <= 10.5m):   100% full craftsmanship (trim, glass, LEDs, chrome hardware, layered detail)
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const OUTPUT_ROOT = path.resolve(process.cwd(), 'public/assets/images/models');

// ============================================================================
// 1. PURE-NODE SPEC-COMPLIANT GLTF 2.0 BINARY (.GLB) SERIALIZER
// ============================================================================

function padTo4(n) {
  return (n + 3) & ~3;
}

function exportGroupToGlbBuffer(rootGroup, assetName) {
  rootGroup.updateMatrixWorld(true);

  const materialsList = [];
  const materialMap = new Map();
  const bufferChunks = [];
  const bufferViews = [];
  const accessors = [];
  const meshes = [];
  const nodes = [];

  let currentByteOffset = 0;

  function appendBinaryChunk(typedArray, target) {
    const byteOffset = padTo4(currentByteOffset);
    const padBytes = byteOffset - currentByteOffset;
    if (padBytes > 0) {
      bufferChunks.push(Buffer.alloc(padBytes, 0));
      currentByteOffset = byteOffset;
    }
    const rawBuf = Buffer.from(
      typedArray.buffer,
      typedArray.byteOffset,
      typedArray.byteLength
    );
    bufferChunks.push(rawBuf);
    const viewIndex = bufferViews.length;
    const view = {
      buffer: 0,
      byteOffset,
      byteLength: rawBuf.byteLength
    };
    if (target) view.target = target;
    bufferViews.push(view);
    currentByteOffset += rawBuf.byteLength;
    return viewIndex;
  }

  function registerMaterial(mat) {
    const m = mat || new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.8 });
    const key = [
      m.color ? m.color.getHexString() : 'cccccc',
      (m.roughness ?? 0.75).toFixed(3),
      (m.metalness ?? 0.0).toFixed(3),
      m.emissive ? m.emissive.getHexString() : '000000',
      (m.emissiveIntensity ?? 0).toFixed(2),
      m.transparent ? (m.opacity ?? 1).toFixed(3) : '1.000',
      m.side === THREE.DoubleSide ? 'D' : 'S'
    ].join('|');

    if (materialMap.has(key)) return materialMap.get(key);

    const c = m.color || new THREE.Color(0xcccccc);
    const opacity = m.transparent ? Math.max(0.05, Math.min(1, m.opacity ?? 1)) : 1.0;

    const gltfMat = {
      name: m.name || `mat_${materialsList.length}`,
      pbrMetallicRoughness: {
        baseColorFactor: [
          Number(c.r.toFixed(4)),
          Number(c.g.toFixed(4)),
          Number(c.b.toFixed(4)),
          Number(opacity.toFixed(4))
        ],
        metallicFactor: Number((m.metalness ?? 0.0).toFixed(4)),
        roughnessFactor: Number((m.roughness ?? 0.75).toFixed(4))
      }
    };

    if (m.emissive && (m.emissiveIntensity ?? 0) > 0.001) {
      const ei = Math.min(1.0, m.emissiveIntensity ?? 1.0);
      if (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0) {
        gltfMat.emissiveFactor = [
          Number(Math.min(1, m.emissive.r * ei).toFixed(4)),
          Number(Math.min(1, m.emissive.g * ei).toFixed(4)),
          Number(Math.min(1, m.emissive.b * ei).toFixed(4))
        ];
      }
    }

    if (m.transparent && opacity < 0.999) {
      gltfMat.alphaMode = 'BLEND';
    }
    if (m.side === THREE.DoubleSide) {
      gltfMat.doubleSided = true;
    }

    const idx = materialsList.length;
    materialsList.push(gltfMat);
    materialMap.set(key, idx);
    return idx;
  }

  let totalTriangles = 0;

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geom = obj.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr || posAttr.count === 0) return;

    if (!geom.getAttribute('normal')) {
      geom.computeVertexNormals();
    }
    const normAttr = geom.getAttribute('normal');
    const uvAttr = geom.getAttribute('uv');
    const indexAttr = geom.getIndex();

    // Positions + exact min/max (required by glTF 2.0 spec)
    const posArray = new Float32Array(posAttr.count * 3);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      posArray[i * 3] = x;
      posArray[i * 3 + 1] = y;
      posArray[i * 3 + 2] = z;
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }

    const posView = appendBinaryChunk(posArray, 34962); // ARRAY_BUFFER
    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: posAttr.count,
      type: 'VEC3',
      min,
      max
    });

    const attributes = { POSITION: posAcc };

    if (normAttr && normAttr.count === posAttr.count) {
      const normArray = new Float32Array(normAttr.count * 3);
      for (let i = 0; i < normAttr.count; i++) {
        normArray[i * 3] = normAttr.getX(i);
        normArray[i * 3 + 1] = normAttr.getY(i);
        normArray[i * 3 + 2] = normAttr.getZ(i);
      }
      const normView = appendBinaryChunk(normArray, 34962);
      const normAcc = accessors.length;
      accessors.push({
        bufferView: normView,
        componentType: 5126,
        count: normAttr.count,
        type: 'VEC3'
      });
      attributes.NORMAL = normAcc;
    }

    if (uvAttr && uvAttr.count === posAttr.count) {
      const uvArray = new Float32Array(uvAttr.count * 2);
      for (let i = 0; i < uvAttr.count; i++) {
        uvArray[i * 2] = uvAttr.getX(i);
        uvArray[i * 2 + 1] = 1.0 - uvAttr.getY(i);
      }
      const uvView = appendBinaryChunk(uvArray, 34962);
      const uvAcc = accessors.length;
      accessors.push({
        bufferView: uvView,
        componentType: 5126,
        count: uvAttr.count,
        type: 'VEC2'
      });
      attributes.TEXCOORD_0 = uvAcc;
    }

    const primitive = {
      attributes,
      material: registerMaterial(Array.isArray(obj.material) ? obj.material[0] : obj.material),
      mode: 4 // TRIANGLES
    };

    if (indexAttr && indexAttr.count > 0) {
      const useUint32 = posAttr.count > 65535;
      const idxArray = useUint32
        ? new Uint32Array(indexAttr.count)
        : new Uint16Array(indexAttr.count);
      for (let i = 0; i < indexAttr.count; i++) {
        idxArray[i] = indexAttr.getX(i);
      }
      const idxView = appendBinaryChunk(idxArray, 34963); // ELEMENT_ARRAY_BUFFER
      const idxAcc = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: useUint32 ? 5125 : 5123, // UNSIGNED_INT / UNSIGNED_SHORT
        count: indexAttr.count,
        type: 'SCALAR'
      });
      primitive.indices = idxAcc;
      totalTriangles += Math.floor(indexAttr.count / 3);
    } else {
      totalTriangles += Math.floor(posAttr.count / 3);
    }

    const meshIdx = meshes.length;
    meshes.push({
      name: obj.name || `mesh_${meshIdx}`,
      primitives: [primitive]
    });

    // Decompose world transform relative to rootGroup
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    obj.matrixWorld.decompose(pos, quat, scl);

    const node = {
      name: obj.name || `node_${nodes.length}`,
      mesh: meshIdx
    };
    if (pos.lengthSq() > 1e-8) {
      node.translation = [
        Number(pos.x.toFixed(5)),
        Number(pos.y.toFixed(5)),
        Number(pos.z.toFixed(5))
      ];
    }
    if (
      Math.abs(quat.x) > 1e-6 ||
      Math.abs(quat.y) > 1e-6 ||
      Math.abs(quat.z) > 1e-6 ||
      Math.abs(quat.w - 1) > 1e-6
    ) {
      node.rotation = [
        Number(quat.x.toFixed(6)),
        Number(quat.y.toFixed(6)),
        Number(quat.z.toFixed(6)),
        Number(quat.w.toFixed(6))
      ];
    }
    if (
      Math.abs(scl.x - 1) > 1e-5 ||
      Math.abs(scl.y - 1) > 1e-5 ||
      Math.abs(scl.z - 1) > 1e-5
    ) {
      node.scale = [
        Number(scl.x.toFixed(5)),
        Number(scl.y.toFixed(5)),
        Number(scl.z.toFixed(5))
      ];
    }
    nodes.push(node);
  });

  // Pad final BIN chunk to 4-byte boundary
  const finalBinLength = padTo4(currentByteOffset);
  if (finalBinLength > currentByteOffset) {
    bufferChunks.push(Buffer.alloc(finalBinLength - currentByteOffset, 0));
  }
  const binBuffer = Buffer.concat(bufferChunks);

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'AEON-Mall-LOD-Pipeline-v1',
      extras: { assetName }
    },
    scene: 0,
    scenes: [
      {
        name: assetName,
        nodes: nodes.map((_, i) => i)
      }
    ],
    nodes,
    meshes,
    materials: materialsList,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.byteLength }]
  };

  let jsonStr = JSON.stringify(gltfJson);
  let jsonBuf = Buffer.from(jsonStr, 'utf8');
  const paddedJsonLen = padTo4(jsonBuf.byteLength);
  if (paddedJsonLen > jsonBuf.byteLength) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(paddedJsonLen - jsonBuf.byteLength, 0x20)]);
  }

  const totalLength = 12 + 8 + jsonBuf.byteLength + 8 + binBuffer.byteLength;
  const glb = Buffer.alloc(totalLength);

  // Header
  glb.writeUInt32LE(0x46546c67, 0); // 'glTF'
  glb.writeUInt32LE(2, 4); // version 2
  glb.writeUInt32LE(totalLength, 8);

  // JSON Chunk
  glb.writeUInt32LE(jsonBuf.byteLength, 12);
  glb.writeUInt32LE(0x4e4f534a, 16); // 'JSON'
  jsonBuf.copy(glb, 20);

  // BIN Chunk
  const binHeaderOff = 20 + jsonBuf.byteLength;
  glb.writeUInt32LE(binBuffer.byteLength, binHeaderOff);
  glb.writeUInt32LE(0x004e4942, binHeaderOff + 4); // 'BIN\0'
  binBuffer.copy(glb, binHeaderOff + 8);

  // Dispose temporary geometries/materials
  rootGroup.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose();
    }
  });

  return { buffer: glb, triangles: totalTriangles };
}

// ============================================================================
// 2. GEOMETRY & MATERIAL HELPERS
// ============================================================================

function mat(color, roughness = 0.72, metalness = 0.0, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra
  });
}

function lod0Mat(color) {
  // Matte ultra-lightweight distant blockout material
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.94,
    metalness: 0.0
  });
}

function glassMat(color = 0xcceeff, opacity = 0.32) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity
  });
}

function ledMat(color = 0xfff3d1, intensity = 0.85) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.0
  });
}

function addBox(g, w, h, d, x, y, z, material, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

function addCyl(g, rt, rb, h, segs, x, y, z, material, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

function addSphere(g, r, ws, hs, x, y, z, material, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}

function createRoundedSlabGeo(w, d, thickness, radius = 0.06, bevel = 0.015, curveSegs = 3) {
  const r = Math.min(radius, w * 0.45, d * 0.45);
  const hw = w * 0.5;
  const hd = d * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSegments: 1,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: curveSegs
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function addRoundedSlab(g, w, h, d, radius, bevel, x, y, z, material, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(createRoundedSlabGeo(w, d, h, radius, bevel), material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

// ============================================================================
// 3. COMPOSITE 3-TIER ASSET BUILDERS (LOD 0 / LOD 1 / LOD 2)
// ============================================================================

function buildTable(tier, accent = 0xc59a6d) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.4, 0.74, 0.84, 0, 0.37, 0, lod0Mat(accent));
    return g;
  }
  const wood = mat(accent, 0.48, 0.04);
  const metal = mat(0x2d323c, 0.34, 0.72);
  if (tier === 1) {
    addRoundedSlab(g, 1.42, 0.06, 0.86, 0.08, 0.012, 0, 0.73, 0, wood);
    for (const sx of [-0.58, 0.58]) {
      for (const sz of [-0.32, 0.32]) {
        addCyl(g, 0.028, 0.022, 0.71, 8, sx, 0.355, sz, metal);
      }
    }
    return g;
  }
  // LOD 2: chamfered top, perimeter brass inlay, steel apron frame, foot pads, decor tray
  const brass = mat(0xd8b45c, 0.22, 0.88);
  addRoundedSlab(g, 1.44, 0.055, 0.88, 0.09, 0.014, 0, 0.735, 0, wood);
  addBox(g, 1.24, 0.04, 0.68, 0, 0.685, 0, metal);
  for (const sx of [-0.6, 0.6]) {
    for (const sz of [-0.34, 0.34]) {
      addCyl(g, 0.028, 0.021, 0.69, 12, sx, 0.355, sz, metal);
      addCyl(g, 0.025, 0.027, 0.03, 12, sx, 0.015, sz, brass);
    }
  }
  addBox(g, 1.16, 0.02, 0.025, 0, 0.2, 0, metal);
  addRoundedSlab(g, 0.28, 0.02, 0.18, 0.03, 0.004, 0, 0.77, 0, mat(0xf4efe8, 0.35, 0.05));
  addCyl(g, 0.035, 0.028, 0.08, 12, -0.05, 0.81, 0, mat(0xffffff, 0.28, 0.05));
  addCyl(g, 0.028, 0.034, 0.07, 10, 0.06, 0.805, 0.01, mat(0x4b7d4c, 0.65, 0.0));
  return g;
}

function buildChair(tier, seatColor = 0x5c4a3d) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.52, 0.46, 0.52, 0, 0.23, 0, lod0Mat(seatColor));
    addBox(g, 0.52, 0.42, 0.09, 0, 0.65, -0.21, lod0Mat(seatColor));
    return g;
  }
  const seat = mat(seatColor, 0.62, 0.04);
  const leg = mat(0x2b2e36, 0.38, 0.68);
  if (tier === 1) {
    addRoundedSlab(g, 0.5, 0.07, 0.48, 0.07, 0.015, 0, 0.45, 0, seat);
    addRoundedSlab(g, 0.48, 0.06, 0.4, 0.08, 0.012, 0, 0.69, -0.22, seat, Math.PI / 2 - 0.12, 0, 0);
    for (const sx of [-0.2, 0.2]) {
      for (const sz of [-0.19, 0.19]) {
        addCyl(g, 0.018, 0.014, 0.44, 8, sx, 0.22, sz, leg);
      }
    }
    return g;
  }
  const brass = mat(0xdab862, 0.24, 0.88);
  const wood = mat(0x9b6d46, 0.48, 0.05);
  addRoundedSlab(g, 0.52, 0.075, 0.5, 0.09, 0.018, 0, 0.455, 0.01, seat);
  addRoundedSlab(g, 0.5, 0.06, 0.38, 0.09, 0.015, 0, 0.72, -0.22, seat, Math.PI / 2 - 0.14, 0, 0);
  // Armrests & frame
  for (const sx of [-0.25, 0.25]) {
    addBox(g, 0.04, 0.035, 0.38, sx, 0.62, -0.02, wood);
    addCyl(g, 0.015, 0.015, 0.17, 10, sx, 0.535, 0.14, leg);
    addCyl(g, 0.015, 0.015, 0.28, 10, sx, 0.58, -0.2, leg);
  }
  for (const sx of [-0.21, 0.21]) {
    for (const sz of [-0.2, 0.2]) {
      addCyl(g, 0.018, 0.013, 0.43, 10, sx, 0.225, sz, leg, sz * 0.28, 0, -sx * 0.28);
      addCyl(g, 0.015, 0.016, 0.03, 10, sx * 1.04, 0.015, sz * 1.04, brass);
    }
  }
  return g;
}

function buildCabinet(tier, bodyHex = 0xf4f0ea, accentHex = 0xc89d68) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.35, 1.05, 0.56, 0, 0.525, 0, lod0Mat(bodyHex));
    return g;
  }
  const body = mat(bodyHex, 0.42, 0.06);
  const accent = mat(accentHex, 0.38, 0.12);
  if (tier === 1) {
    addBox(g, 1.36, 0.94, 0.56, 0, 0.53, 0, body);
    addBox(g, 1.3, 0.08, 0.5, 0, 0.04, 0, mat(0x2a2d34, 0.55, 0.2));
    addRoundedSlab(g, 1.4, 0.05, 0.6, 0.04, 0.01, 0, 1.02, 0, accent);
    return g;
  }
  const brass = mat(0xdfbc63, 0.2, 0.9);
  addBox(g, 1.32, 0.08, 0.5, 0, 0.04, 0, mat(0x262930, 0.48, 0.3));
  addBox(g, 1.36, 0.92, 0.54, 0, 0.54, -0.01, body);
  addRoundedSlab(g, 1.42, 0.055, 0.62, 0.05, 0.012, 0, 1.025, 0, accent);
  // Two beveled front cabinet doors + handles + LED shadow line
  for (const sx of [-0.33, 0.33]) {
    addBox(g, 0.62, 0.82, 0.025, sx, 0.54, 0.272, mat(bodyHex, 0.34, 0.04));
    addCyl(g, 0.01, 0.01, 0.22, 10, sx > 0 ? 0.08 : -0.08, 0.58, 0.3, brass);
  }
  addBox(g, 1.3, 0.016, 0.016, 0, 0.985, 0.285, ledMat(0xffe8b5, 0.75));
  return g;
}

function buildShelf(tier, frameHex = 0x2f343d, shelfHex = 0xd9be9b) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.6, 2.05, 0.52, 0, 1.025, 0, lod0Mat(shelfHex));
    return g;
  }
  const frame = mat(frameHex, 0.36, 0.65);
  const shelf = mat(shelfHex, 0.5, 0.05);
  if (tier === 1) {
    addBox(g, 1.6, 2.02, 0.06, 0, 1.01, -0.22, mat(0xebe7df, 0.65, 0.02));
    for (const sx of [-0.78, 0.78]) addBox(g, 0.05, 2.04, 0.48, sx, 1.02, 0, frame);
    for (const y of [0.16, 0.66, 1.16, 1.66, 2.02]) {
      addBox(g, 1.56, 0.04, 0.46, 0, y, 0.01, shelf);
    }
    return g;
  }
  const trim = mat(0xd8b25a, 0.24, 0.85);
  addBox(g, 1.6, 2.04, 0.05, 0, 1.02, -0.23, mat(0xf2eee8, 0.58, 0.02));
  addBox(g, 1.62, 0.14, 0.52, 0, 0.07, 0, frame);
  for (const sx of [-0.78, 0, 0.78]) addBox(g, 0.045, 2.04, 0.48, sx, 1.02, 0, frame);
  const prodColors = [0xd6534a, 0x3b78b8, 0xe8b54c, 0x4ca172, 0xc8749c];
  for (let i = 0; i < 4; i++) {
    const y = 0.46 + i * 0.42;
    addBox(g, 1.54, 0.036, 0.45, 0, y, 0.01, shelf);
    addBox(g, 1.54, 0.015, 0.018, 0, y + 0.018, 0.235, trim);
    addBox(g, 1.48, 0.012, 0.014, 0, y - 0.022, 0.18, ledMat(0xfff0cc, 0.75));
    // Stylized folded items / boxes on shelves
    for (let k = -2; k <= 2; k++) {
      addBox(
        g,
        0.21,
        0.18 + ((i + k + 4) % 3) * 0.04,
        0.24,
        k * 0.28,
        y + 0.11 + ((i + k + 4) % 3) * 0.02,
        0.02,
        mat(prodColors[(i * 3 + k + 10) % prodColors.length], 0.62, 0.06)
      );
    }
  }
  addBox(g, 1.64, 0.12, 0.52, 0, 2.06, 0, frame);
  return g;
}

function buildSignboard(tier, brandHex = 0xb81d6f) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.96, 2.05, 0.24, 0, 1.025, 0, lod0Mat(brandHex));
    return g;
  }
  const steel = mat(0xc4ccd6, 0.26, 0.84);
  const brand = mat(brandHex, 0.34, 0.12);
  if (tier === 1) {
    addRoundedSlab(g, 1.04, 0.1, 0.46, 0.08, 0.015, 0, 0.05, 0, steel);
    addBox(g, 0.88, 1.88, 0.14, 0, 1.04, 0, mat(0x20242c, 0.38, 0.5));
    addBox(g, 0.78, 0.38, 0.16, 0, 1.72, 0, brand);
    addBox(g, 0.78, 1.18, 0.155, 0, 0.86, 0, mat(0xf6f7fa, 0.3, 0.05));
    return g;
  }
  addRoundedSlab(g, 1.08, 0.1, 0.5, 0.1, 0.018, 0, 0.05, 0, steel);
  addBox(g, 0.92, 1.94, 0.14, 0, 1.07, 0, mat(0x1f232b, 0.32, 0.65));
  for (const sx of [-0.46, 0.46]) addCyl(g, 0.032, 0.032, 1.96, 12, sx, 1.08, 0, steel);
  addBox(g, 0.84, 0.4, 0.155, 0, 1.78, 0, ledMat(brandHex, 0.65));
  addBox(g, 0.82, 1.24, 0.15, 0, 0.9, 0, ledMat(0xf5f8ff, 0.45));
  // Directory colored zone stripes on both faces
  const dirs = [0xe63946, 0x2a9d8f, 0xe9c46a, 0x457b9d, 0xb81d6f];
  dirs.forEach((col, i) => {
    addBox(g, 0.66, 0.12, 0.165, 0, 1.32 - i * 0.21, 0, mat(col, 0.35, 0.1));
  });
  addBox(g, 0.86, 1.86, 0.175, 0, 1.1, 0, glassMat(0xe8f4ff, 0.18));
  return g;
}

function buildPerimeterWall(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 4.0, 3.6, 0.34, 0, 1.8, 0, lod0Mat(0xefeae4));
    return g;
  }
  const plaster = mat(0xf5f0ea, 0.66, 0.02);
  const marble = mat(0xd8d1c7, 0.35, 0.08);
  if (tier === 1) {
    addBox(g, 4.0, 3.6, 0.3, 0, 1.8, 0, plaster);
    addBox(g, 4.02, 0.24, 0.36, 0, 0.12, 0, marble);
    addBox(g, 4.02, 0.18, 0.38, 0, 3.52, 0, marble);
    return g;
  }
  const wood = mat(0xc79b6b, 0.46, 0.05);
  const gold = mat(0xdab75e, 0.22, 0.88);
  addBox(g, 4.0, 3.6, 0.28, 0, 1.8, 0, plaster);
  addBox(g, 4.02, 0.26, 0.36, 0, 0.13, 0, marble);
  addBox(g, 4.02, 0.2, 0.38, 0, 3.52, 0, marble);
  addBox(g, 4.02, 0.035, 0.37, 0, 0.27, 0, gold);
  addBox(g, 4.02, 0.035, 0.37, 0, 3.38, 0, gold);
  for (let i = -8; i <= 8; i++) {
    addBox(g, 0.08, 2.9, 0.04, i * 0.22, 1.82, 0.155, wood);
  }
  // Wall sconces
  for (const sx of [-1.25, 1.25]) {
    addCyl(g, 0.045, 0.045, 0.36, 12, sx, 2.38, 0.21, ledMat(0xfff1cf, 0.85));
    addBox(g, 0.08, 0.06, 0.08, sx, 2.38, 0.18, gold);
  }
  return g;
}

function buildPlanter(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.72, 0.62, 0.72, 0, 0.31, 0, lod0Mat(0xdcd5cb));
    addSphere(g, 0.48, 7, 6, 0, 1.25, 0, lod0Mat(0x467b46), 1, 1.15, 1);
    return g;
  }
  const pot = mat(0xe6dfd6, 0.46, 0.06);
  const bark = mat(0x6d4c37, 0.86, 0.0);
  const leaf = mat(0x3f7c42, 0.68, 0.02);
  if (tier === 1) {
    addCyl(g, 0.38, 0.29, 0.62, 10, 0, 0.31, 0, pot);
    addCyl(g, 0.045, 0.065, 0.72, 8, 0, 0.86, 0, bark);
    addSphere(g, 0.42, 10, 8, 0, 1.38, 0, leaf);
    addSphere(g, 0.3, 9, 7, -0.22, 1.18, 0.14, mat(0x4f8f4d, 0.68, 0.02));
    addSphere(g, 0.28, 9, 7, 0.24, 1.22, -0.12, mat(0x366d39, 0.7, 0.02));
    return g;
  }
  const brass = mat(0xd8b45c, 0.24, 0.88);
  const soil = mat(0x3d2e24, 0.94, 0.0);
  addCyl(g, 0.4, 0.3, 0.62, 18, 0, 0.31, 0, pot);
  addCyl(g, 0.415, 0.415, 0.045, 18, 0, 0.61, 0, brass);
  addCyl(g, 0.315, 0.315, 0.045, 18, 0, 0.025, 0, brass);
  addCyl(g, 0.36, 0.36, 0.03, 14, 0, 0.605, 0, soil);
  // Multi-branch indoor olive/ficus tree
  addCyl(g, 0.042, 0.068, 0.65, 10, 0, 0.86, 0, bark);
  addCyl(g, 0.024, 0.035, 0.42, 8, -0.12, 1.18, 0.06, bark, 0.2, 0, 0.45);
  addCyl(g, 0.022, 0.034, 0.44, 8, 0.13, 1.2, -0.05, bark, -0.18, 0, -0.42);
  const clusters = [
    [0, 1.56, 0, 0.34, 0x3f7e43],
    [-0.26, 1.36, 0.14, 0.26, 0x4f9150],
    [0.27, 1.4, -0.12, 0.27, 0x356d39],
    [-0.14, 1.42, -0.22, 0.23, 0x4a884b],
    [0.18, 1.32, 0.22, 0.24, 0x579a55],
    [0, 1.78, 0.03, 0.22, 0x5ca359],
    [-0.2, 1.18, -0.04, 0.19, 0x366b3a]
  ];
  for (const [cx, cy, cz, r, hex] of clusters) {
    addSphere(g, r, 10, 8, cx, cy, cz, mat(hex, 0.64, 0.03), 1.08, 0.88, 1.04);
  }
  return g;
}

function buildPartition(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 2.2, 2.2, 0.14, 0, 1.1, 0, lod0Mat(0xc9a074));
    return g;
  }
  const wood = mat(0xc79968, 0.48, 0.05);
  const frame = mat(0x282c34, 0.36, 0.7);
  if (tier === 1) {
    addBox(g, 2.24, 0.08, 0.34, 0, 0.04, 0, frame);
    addBox(g, 2.24, 0.07, 0.14, 0, 2.18, 0, frame);
    for (const sx of [-1.08, 1.08]) addBox(g, 0.07, 2.18, 0.14, sx, 1.1, 0, frame);
    for (let i = -4; i <= 4; i++) addBox(g, 0.06, 2.08, 0.09, i * 0.22, 1.11, 0, wood);
    return g;
  }
  const brass = mat(0xdcb860, 0.22, 0.88);
  addRoundedSlab(g, 2.28, 0.08, 0.38, 0.06, 0.012, 0, 0.04, 0, mat(0xe6e0d6, 0.36, 0.08));
  addBox(g, 2.24, 0.06, 0.14, 0, 2.19, 0, brass);
  for (const sx of [-1.09, 1.09]) addBox(g, 0.06, 2.16, 0.14, sx, 1.12, 0, brass);
  for (let i = -6; i <= 6; i++) {
    addBox(g, 0.05, 2.08, 0.095, i * 0.155, 1.12, 0, wood, 0, 0.32, 0);
  }
  addBox(g, 1.96, 1.05, 0.02, 0, 1.15, 0, glassMat(0xf4efe8, 0.28));
  return g;
}

function buildPictureFrame(tier, artHex = 0xd98a6c) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.24, 1.62, 0.08, 0, 1.35, 0, lod0Mat(artHex));
    return g;
  }
  const gold = mat(0xd6b05c, 0.26, 0.84);
  const cream = mat(0xf7f3ec, 0.72, 0.02);
  if (tier === 1) {
    addBox(g, 1.26, 1.64, 0.06, 0, 1.35, 0, gold);
    addBox(g, 1.14, 1.52, 0.068, 0, 1.35, 0.005, cream);
    addBox(g, 0.96, 1.32, 0.072, 0, 1.35, 0.008, mat(artHex, 0.56, 0.04));
    return g;
  }
  // LOD 2: gallery stand + double-matted frame + abstract art composition + top picture lamp
  const dark = mat(0x232730, 0.38, 0.65);
  addRoundedSlab(g, 0.96, 0.05, 0.44, 0.05, 0.01, 0, 0.025, 0, dark);
  for (const sx of [-0.42, 0.42]) addCyl(g, 0.018, 0.022, 1.98, 10, sx, 1.02, -0.02, dark);
  addBox(g, 1.26, 1.64, 0.07, 0, 1.36, 0, gold);
  addBox(g, 1.16, 1.54, 0.076, 0, 1.36, 0.006, cream);
  addBox(g, 0.98, 1.34, 0.08, 0, 1.36, 0.01, mat(artHex, 0.48, 0.05));
  addSphere(g, 0.24, 14, 12, 0.1, 1.54, 0.052, mat(0xf4d27a, 0.4, 0.1), 1, 1, 0.12);
  addBox(g, 0.62, 0.42, 0.015, -0.1, 1.04, 0.052, mat(0x2f4d6b, 0.5, 0.05));
  addBox(g, 1.14, 1.5, 0.012, 0, 1.36, 0.06, glassMat(0xffffff, 0.16));
  // Gallery lamp bar
  addBox(g, 0.54, 0.036, 0.06, 0, 2.26, 0.16, gold);
  addBox(g, 0.48, 0.018, 0.035, 0, 2.24, 0.16, ledMat(0xfff1cc, 0.9));
  return g;
}

function buildAtmMachine(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.88, 1.85, 0.72, 0, 0.925, 0, lod0Mat(0x1b5ca8));
    return g;
  }
  const body = mat(0x1c5ea8, 0.38, 0.24);
  const silver = mat(0xd2d8e2, 0.28, 0.75);
  if (tier === 1) {
    addBox(g, 0.88, 1.84, 0.68, 0, 0.92, 0, body);
    addBox(g, 0.76, 0.44, 0.06, 0, 1.34, 0.34, mat(0x132030, 0.2, 0.2));
    addBox(g, 0.78, 0.12, 0.24, 0, 0.96, 0.38, silver);
    return g;
  }
  addBox(g, 0.9, 1.86, 0.66, 0, 0.93, -0.02, body);
  addBox(g, 0.82, 0.22, 0.12, 0, 1.72, 0.34, ledMat(0x47b5ff, 0.8));
  addBox(g, 0.76, 0.48, 0.05, 0, 1.34, 0.33, mat(0x121922, 0.24, 0.3));
  addBox(g, 0.62, 0.38, 0.02, 0, 1.34, 0.355, ledMat(0x7dd3fc, 0.72));
  addRoundedSlab(g, 0.82, 0.09, 0.28, 0.04, 0.01, 0, 0.98, 0.38, silver);
  addBox(g, 0.28, 0.025, 0.18, -0.14, 1.03, 0.39, mat(0x262b33, 0.4, 0.55));
  addBox(g, 0.18, 0.03, 0.05, 0.22, 1.04, 0.36, ledMat(0x22c55e, 0.8));
  addBox(g, 0.42, 0.07, 0.05, 0, 0.78, 0.33, mat(0x14171d, 0.42, 0.45));
  for (const sx of [-0.42, 0.42]) addBox(g, 0.05, 0.64, 0.22, sx, 1.34, 0.38, silver);
  return g;
}

function buildMassageChair(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.92, 1.18, 1.42, 0, 0.59, 0, lod0Mat(0x483834));
    return g;
  }
  const leather = mat(0x4e3932, 0.52, 0.06);
  const shell = mat(0xdcc8b4, 0.26, 0.32);
  if (tier === 1) {
    addRoundedSlab(g, 0.88, 0.34, 1.24, 0.16, 0.03, 0, 0.26, 0, shell);
    addRoundedSlab(g, 0.66, 0.2, 0.72, 0.12, 0.02, 0, 0.52, 0.06, leather);
    addRoundedSlab(g, 0.66, 0.22, 0.78, 0.12, 0.02, 0, 0.94, -0.36, leather, 1.1, 0, 0);
    addBox(g, 0.64, 0.36, 0.44, 0, 0.36, 0.58, leather, 0.35, 0, 0);
    return g;
  }
  const gold = mat(0xdab868, 0.22, 0.86);
  addRoundedSlab(g, 0.92, 0.22, 1.26, 0.18, 0.025, 0, 0.14, 0, mat(0x232022, 0.4, 0.35));
  for (const sx of [-0.42, 0.42]) {
    addRoundedSlab(g, 0.16, 0.62, 1.12, 0.06, 0.02, sx, 0.52, -0.02, shell);
    addBox(g, 0.02, 0.04, 0.86, sx * 1.16, 0.56, 0.02, ledMat(0x74d4ff, 0.75));
  }
  addRoundedSlab(g, 0.66, 0.18, 0.7, 0.12, 0.025, 0, 0.48, 0.08, leather);
  addRoundedSlab(g, 0.66, 0.2, 0.82, 0.12, 0.025, 0, 0.94, -0.38, leather, 1.08, 0, 0);
  addRoundedSlab(g, 0.46, 0.14, 0.24, 0.06, 0.02, 0, 1.22, -0.56, mat(0x63483f, 0.55, 0.04), 0.7, 0, 0);
  // Calf/foot massage pods
  for (const sx of [-0.18, 0.18]) {
    addCyl(g, 0.14, 0.15, 0.44, 14, sx, 0.34, 0.58, leather, 0.42, 0, 0);
  }
  // Control screen arm
  addCyl(g, 0.015, 0.015, 0.24, 8, 0.46, 0.78, 0.3, gold, 0, 0, -0.3);
  addBox(g, 0.16, 0.22, 0.02, 0.5, 0.92, 0.3, ledMat(0x9be7ff, 0.7), -0.35, -0.4, 0);
  return g;
}

function buildNpc(tier, role) {
  const g = new THREE.Group();
  const palette =
    role === 'sales'
      ? { top: 0x1e2c44, bottom: 0x19202e, hair: 0x261a14, accent: 0xe6b85c, skin: 0xf0c7ae }
      : role === 'pg'
        ? { top: 0xd92662, bottom: 0xd92662, hair: 0x3b2316, accent: 0xffffff, skin: 0xf2cab2 }
        : { top: 0x3b7a9e, bottom: 0x344154, hair: 0x2a1d17, accent: 0xe88b5a, skin: 0xeec4ab };

  if (tier === 0) {
    addBox(g, 0.44, 1.38, 0.28, 0, 0.69, 0, lod0Mat(palette.top));
    addSphere(g, 0.14, 6, 6, 0, 1.54, 0, lod0Mat(palette.skin));
    return g;
  }

  const topM = mat(palette.top, 0.64, 0.04);
  const botM = mat(palette.bottom, 0.7, 0.04);
  const skinM = mat(palette.skin, 0.56, 0.02);
  const hairM = mat(palette.hair, 0.48, 0.08);
  const shoeM = mat(0x1f2228, 0.38, 0.12);
  const accM = mat(palette.accent, 0.44, 0.12);

  if (tier === 1) {
    // Shaped torso, legs, arms, head + hair
    for (const sx of [-0.1, 0.1]) {
      addCyl(g, 0.062, 0.05, 0.78, 8, sx, 0.39, 0, role === 'pg' ? skinM : botM);
      addBox(g, 0.09, 0.07, 0.18, sx, 0.035, 0.03, shoeM);
    }
    if (role === 'pg') {
      addCyl(g, 0.14, 0.24, 0.44, 10, 0, 0.76, 0, botM);
    }
    addCyl(g, 0.17, 0.14, 0.48, 10, 0, 1.12, 0, topM);
    for (const sx of [-0.21, 0.21]) {
      addCyl(g, 0.045, 0.038, 0.5, 8, sx, 1.04, 0, role === 'pg' ? skinM : topM, 0, 0, sx * 0.4);
    }
    addSphere(g, 0.125, 10, 8, 0, 1.52, 0, skinM);
    addSphere(g, 0.135, 10, 8, 0, 1.56, -0.02, hairM, 1.02, 0.92, 1.05);
    return g;
  }

  // LOD 2: refined proportions, collar/sash/badge/bag/hair bun
  for (const sx of [-0.095, 0.095]) {
    addCyl(g, 0.062, 0.044, 0.76, 12, sx, 0.41, 0, role === 'pg' ? skinM : botM);
    addRoundedSlab(g, 0.095, 0.065, 0.2, 0.035, 0.008, sx, 0.035, 0.035, shoeM);
  }
  if (role === 'pg') {
    addCyl(g, 0.13, 0.25, 0.46, 16, 0, 0.78, 0, botM);
    // Diagonal brand sash
    addBox(g, 0.07, 0.48, 0.24, 0, 1.15, 0.01, accM, 0, 0, 0.42);
  } else {
    addCyl(g, 0.16, 0.15, 0.22, 12, 0, 0.84, 0, botM);
  }
  addCyl(g, 0.17, 0.135, 0.46, 14, 0, 1.14, 0, topM);
  addCyl(g, 0.048, 0.052, 0.09, 10, 0, 1.39, 0, skinM);
  // Arms & hands
  for (const sx of [-0.21, 0.21]) {
    addCyl(g, 0.044, 0.036, 0.46, 10, sx, 1.07, 0.02, role === 'pg' ? skinM : topM, -0.15, 0, sx * 0.45);
    addSphere(g, 0.038, 8, 8, sx * 1.12, 0.83, 0.06, skinM);
  }
  // Head + sculpted hair
  addSphere(g, 0.12, 14, 12, 0, 1.53, 0, skinM, 0.94, 1.05, 0.98);
  addSphere(g, 0.132, 14, 10, 0, 1.57, -0.02, hairM, 1.02, 0.94, 1.05);
  if (role === 'sales') {
    // Neat bun + name badge + clipboard
    addSphere(g, 0.065, 10, 8, 0, 1.58, -0.14, hairM);
    addBox(g, 0.07, 0.04, 0.015, 0.07, 1.24, 0.155, accM);
    addBox(g, 0.18, 0.24, 0.016, -0.22, 0.96, 0.16, mat(0x2a2f3a, 0.35, 0.35), -0.4, 0.2, 0);
  } else if (role === 'pg') {
    // Long flowing back hair + promotional mini tablet
    addBox(g, 0.22, 0.38, 0.08, 0, 1.34, -0.11, hairM);
    addBox(g, 0.22, 0.15, 0.016, 0.24, 1.02, 0.18, ledMat(0xffe1ee, 0.65), -0.2, -0.25, 0);
  } else {
    // Customer shopping bag in hand + scarf/collar accent
    addCyl(g, 0.085, 0.09, 0.05, 12, 0, 1.36, 0, accM);
    addBox(g, 0.24, 0.28, 0.11, 0.28, 0.66, 0.08, accM);
    addBox(g, 0.14, 0.09, 0.015, 0.28, 0.82, 0.08, mat(0xffffff, 0.4, 0.1));
  }
  return g;
}

function buildSecurityGuard(tier) {
  const g = new THREE.Group();
  const policeShirt = mat(0x1e3a5f, 0.54, 0.08);
  const policePants = mat(0x132238, 0.62, 0.06);
  const capNavy = mat(0x142642, 0.48, 0.1);
  const visorBlack = mat(0x12151c, 0.16, 0.42);
  const beltBlack = mat(0x181a20, 0.34, 0.24);
  const bootBlack = mat(0x14171d, 0.22, 0.28);
  const gold = mat(0xe6be4c, 0.22, 0.9);
  const silver = mat(0xd4dce6, 0.24, 0.88);
  const skinM = mat(0xe8bca0, 0.58, 0.02);
  const hairM = mat(0x1f1814, 0.5, 0.06);
  const redAccent = mat(0xc81e2b, 0.42, 0.12);

  if (tier === 0) {
    addBox(g, 0.5, 1.52, 0.32, 0, 0.76, 0, lod0Mat(0x1e3a5f));
    addSphere(g, 0.145, 7, 6, 0, 1.66, 0, lod0Mat(0xe8bca0));
    addCyl(g, 0.16, 0.14, 0.09, 8, 0, 1.79, 0, lod0Mat(0x142642));
    return g;
  }

  if (tier === 1) {
    for (const sx of [-0.11, 0.11]) {
      addCyl(g, 0.072, 0.056, 0.84, 8, sx, 0.43, 0, policePants);
      addBox(g, 0.11, 0.09, 0.23, sx, 0.045, 0.04, bootBlack);
    }
    addCyl(g, 0.19, 0.17, 0.24, 10, 0, 0.9, 0, policePants);
    addBox(g, 0.4, 0.07, 0.26, 0, 0.98, 0, beltBlack);
    addBox(g, 0.07, 0.055, 0.04, 0, 0.98, 0.135, gold);
    addCyl(g, 0.21, 0.165, 0.52, 10, 0, 1.24, 0, policeShirt);
    for (const sx of [-0.25, 0.25]) {
      addCyl(g, 0.054, 0.044, 0.54, 8, sx, 1.18, 0.01, policeShirt, 0, 0, sx * 0.35);
      addSphere(g, 0.044, 7, 7, sx * 1.1, 0.91, 0.04, skinM);
    }
    addSphere(g, 0.13, 10, 8, 0, 1.65, 0, skinM);
    // Peaked police cap
    addCyl(g, 0.155, 0.132, 0.11, 12, 0, 1.78, -0.01, capNavy);
    addBox(g, 0.19, 0.02, 0.12, 0, 1.73, 0.12, visorBlack, 0.16, 0, 0);
    addBox(g, 0.05, 0.05, 0.02, 0, 1.79, 0.14, gold);
    return g;
  }

  // LOD 2: Full police-style mall security uniform detail
  for (const sx of [-0.11, 0.11]) {
    addCyl(g, 0.074, 0.056, 0.84, 14, sx, 0.44, 0, policePants);
    // Side trouser stripe
    addBox(g, 0.014, 0.78, 0.03, sx * 1.64, 0.48, 0, gold);
    // Polished combat/patrol boot
    addRoundedSlab(g, 0.11, 0.09, 0.24, 0.036, 0.01, sx, 0.045, 0.045, bootBlack);
    addCyl(g, 0.062, 0.058, 0.11, 12, sx, 0.11, 0, bootBlack);
  }
  // Pelvis & Tactical utility belt
  addCyl(g, 0.19, 0.175, 0.22, 14, 0, 0.9, 0, policePants);
  addRoundedSlab(g, 0.42, 0.072, 0.28, 0.05, 0.008, 0, 0.98, 0, beltBlack);
  addBox(g, 0.072, 0.056, 0.035, 0, 0.98, 0.142, gold);
  // Side baton on left hip + radio holster on right hip
  addCyl(g, 0.018, 0.016, 0.42, 10, -0.23, 0.82, -0.02, mat(0x16181f, 0.3, 0.4), 0.18, 0, 0.12);
  addBox(g, 0.065, 0.13, 0.05, 0.23, 0.98, 0.02, mat(0x191d24, 0.4, 0.3));
  addCyl(g, 0.006, 0.006, 0.14, 8, 0.24, 1.1, 0.02, beltBlack);

  // Broad muscular police uniform torso
  addCyl(g, 0.215, 0.165, 0.52, 16, 0, 1.24, 0, policeShirt);
  // Collar & dark navy tie
  addCyl(g, 0.072, 0.088, 0.06, 12, 0, 1.5, 0, policeShirt);
  addBox(g, 0.042, 0.34, 0.022, 0, 1.29, 0.175, mat(0x111a2b, 0.45, 0.08));
  // Chest pockets + gold shield badge + nameplate
  addBox(g, 0.095, 0.095, 0.018, -0.095, 1.31, 0.172, mat(0x1a3252, 0.56, 0.08));
  addBox(g, 0.095, 0.095, 0.018, 0.095, 1.31, 0.172, mat(0x1a3252, 0.56, 0.08));
  addCyl(g, 0.034, 0.026, 0.016, 6, 0.095, 1.375, 0.182, gold, Math.PI / 2, 0, 0);
  addBox(g, 0.082, 0.024, 0.014, -0.095, 1.375, 0.182, silver);
  // Shoulder epaulets (gold stripes with red trim)
  for (const sx of [-0.18, 0.18]) {
    addBox(g, 0.11, 0.022, 0.056, sx, 1.495, 0, redAccent, 0, 0, sx > 0 ? -0.16 : 0.16);
    addBox(g, 0.07, 0.026, 0.048, sx, 1.502, 0, gold, 0, 0, sx > 0 ? -0.16 : 0.16);
  }
  // Shoulder radio mic clip
  addBox(g, 0.048, 0.068, 0.032, -0.16, 1.42, 0.145, beltBlack);
  addBox(g, 0.014, 0.014, 0.01, -0.16, 1.44, 0.165, ledMat(0x22ff66, 0.9));

  // Arms & Hands
  for (const sx of [-0.255, 0.255]) {
    addCyl(g, 0.056, 0.044, 0.48, 12, sx, 1.21, 0.02, policeShirt, -0.12, 0, sx * 0.36);
    addBox(g, 0.045, 0.065, 0.018, sx * 1.12, 1.36, 0.01, gold, 0, 0, sx * 0.36);
    addSphere(g, 0.044, 10, 10, sx * 1.12, 0.94, 0.06, skinM);
  }

  // Neck, Head, Sunglasses & Peaked Police Cap
  addCyl(g, 0.056, 0.062, 0.1, 12, 0, 1.54, 0, skinM);
  addSphere(g, 0.126, 14, 12, 0, 1.66, 0, skinM, 0.95, 1.06, 0.98);
  addSphere(g, 0.128, 12, 10, 0, 1.68, -0.03, hairM, 1.0, 0.85, 1.0);
  // Aviator dark glasses
  for (const sx of [-0.046, 0.046]) {
    addBox(g, 0.056, 0.034, 0.016, sx, 1.675, 0.118, visorBlack);
  }
  addBox(g, 0.03, 0.008, 0.014, 0, 1.682, 0.12, gold);
  // Peaked Police Cap with gold braided cord & crest star
  addCyl(g, 0.132, 0.132, 0.055, 16, 0, 1.755, -0.005, capNavy);
  addCyl(g, 0.172, 0.134, 0.075, 16, 0, 1.815, -0.015, capNavy);
  addCyl(g, 0.136, 0.136, 0.018, 16, 0, 1.742, 0.002, gold);
  addBox(g, 0.21, 0.018, 0.13, 0, 1.734, 0.115, visorBlack, 0.18, 0, 0);
  addCyl(g, 0.028, 0.028, 0.016, 8, 0, 1.805, 0.145, gold, Math.PI / 2, 0, 0);
  addCyl(g, 0.014, 0.014, 0.018, 6, 0, 1.805, 0.152, redAccent, Math.PI / 2, 0, 0);

  return g;
}

function buildVnd500kNote(tier) {
  const g = new THREE.Group();
  // Authentic Vietnamese 500,000 VND polymer banknote dimensions: 152mm × 65mm
  const cyanPolymer = mat(0x2ba8c8, 0.32, 0.08);
  const deepBlue = mat(0x166d93, 0.36, 0.1);
  const paleAqua = mat(0x9ee5f2, 0.28, 0.06);
  const goldFoil = mat(0xe2c066, 0.24, 0.72);
  const clearWindow = glassMat(0xc8f4ff, 0.42);

  if (tier === 0) {
    addBox(g, 0.152, 0.004, 0.065, 0, 0.002, 0, lod0Mat(0x2ba8c8));
    return g;
  }
  if (tier === 1) {
    addBox(g, 0.152, 0.003, 0.065, 0, 0.0015, 0, cyanPolymer);
    addBox(g, 0.132, 0.0034, 0.052, 0, 0.0016, 0, paleAqua);
    addBox(g, 0.036, 0.0038, 0.044, -0.044, 0.0018, 0, deepBlue);
    addBox(g, 0.022, 0.0038, 0.034, 0.048, 0.0018, 0, clearWindow);
    return g;
  }
  // LOD 2: Multi-layered 500,000 VND banknote with polymer window, portrait medallion & gold numeral stripe
  addBox(g, 0.152, 0.0024, 0.065, 0, 0.0012, 0, cyanPolymer);
  addBox(g, 0.138, 0.0027, 0.055, 0, 0.0013, 0, paleAqua);
  addBox(g, 0.058, 0.003, 0.046, 0.002, 0.0015, 0, cyanPolymer);
  addCyl(g, 0.02, 0.02, 0.0032, 14, -0.04, 0.0016, 0, deepBlue);
  addBox(g, 0.028, 0.0032, 0.014, 0.046, 0.0016, -0.017, deepBlue);
  addBox(g, 0.026, 0.0032, 0.012, -0.048, 0.0016, 0.019, goldFoil);
  addBox(g, 0.024, 0.0032, 0.032, 0.05, 0.0016, 0.008, clearWindow);
  addBox(g, 0.006, 0.0033, 0.063, 0.022, 0.0016, 0, goldFoil);
  return g;
}

// --- SHOP-SPECIFIC ASSETS ---

function buildBbqGrillTable(tier) {
  const g = buildTable(tier, 0x7b4c2f);
  if (tier === 0) return g;
  const steel = mat(0xbfc7d2, 0.24, 0.86);
  addCyl(g, 0.21, 0.21, 0.03, tier === 1 ? 10 : 18, 0, 0.765, 0, steel);
  addCyl(g, 0.17, 0.17, 0.02, tier === 1 ? 10 : 18, 0, 0.775, 0, mat(0x222226, 0.5, 0.6));
  if (tier === 2) {
    addCyl(g, 0.14, 0.14, 0.012, 16, 0, 0.782, 0, ledMat(0xff5e1a, 0.85));
    // Side dipping bowls & grill grates
    for (let i = -2; i <= 2; i++) {
      addBox(g, 0.3, 0.008, 0.012, 0, 0.79, i * 0.055, steel);
    }
    for (const sx of [-0.45, 0.45]) {
      addCyl(g, 0.06, 0.045, 0.035, 12, sx, 0.78, 0.18, mat(0x1f1e22, 0.35, 0.05));
    }
  }
  return g;
}

function buildBbqShojiBooth(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 2.6, 2.2, 1.9, 0, 1.1, 0, lod0Mat(0x9a643d));
    return g;
  }
  const wood = mat(0x8c5633, 0.56, 0.04);
  const paper = mat(0xfbf5e6, 0.78, 0.0);
  const seat = mat(0x8e2424, 0.62, 0.04);
  if (tier === 1) {
    addBox(g, 2.6, 2.15, 0.1, 0, 1.075, -0.92, paper);
    addBox(g, 2.64, 0.1, 0.14, 0, 2.15, -0.92, wood);
    addBox(g, 2.4, 0.48, 0.54, 0, 0.24, -0.6, seat);
    addBox(g, 2.4, 0.48, 0.54, 0, 0.24, 0.6, seat);
    return g;
  }
  addBox(g, 2.6, 2.15, 0.06, 0, 1.075, -0.93, ledMat(0xfff4da, 0.35));
  for (let i = -3; i <= 3; i++) addBox(g, 0.05, 2.18, 0.1, i * 0.42, 1.09, -0.92, wood);
  for (const y of [0.5, 1.1, 1.65, 2.16]) addBox(g, 2.64, 0.055, 0.12, 0, y, -0.92, wood);
  for (const sz of [-0.6, 0.6]) {
    addBox(g, 2.38, 0.38, 0.54, 0, 0.19, sz, wood);
    addRoundedSlab(g, 2.34, 0.12, 0.5, 0.06, 0.015, 0, 0.44, sz, seat);
    addRoundedSlab(g, 2.34, 0.42, 0.1, 0.05, 0.012, 0, 0.72, sz + (sz > 0 ? 0.22 : -0.22), seat);
  }
  return g;
}

function buildBbqExhaustHood(tier) {
  const g = new THREE.Group();
  const copper = mat(0xb86d3d, 0.28, 0.84);
  if (tier === 0) {
    addCyl(g, 0.16, 0.22, 1.8, 7, 0, 1.9, 0, lod0Mat(0x99603b));
    return g;
  }
  addCyl(g, 0.11, 0.11, 1.4, tier === 1 ? 10 : 18, 0, 2.25, 0, copper);
  addCyl(g, 0.11, 0.28, 0.36, tier === 1 ? 10 : 18, 0, 1.38, 0, copper);
  if (tier === 2) {
    const brass = mat(0xe0be67, 0.2, 0.9);
    addCyl(g, 0.29, 0.29, 0.035, 18, 0, 1.2, 0, brass);
    addCyl(g, 0.13, 0.13, 0.08, 16, 0, 1.92, 0, brass);
    addCyl(g, 0.22, 0.22, 0.02, 16, 0, 1.22, 0, ledMat(0xffd28a, 0.75));
  }
  return g;
}

function buildCafeBarCounter(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 3.2, 1.12, 0.92, 0, 0.56, 0, lod0Mat(0x6e3528));
    return g;
  }
  const redWood = mat(0x7c2d23, 0.44, 0.08);
  const marble = mat(0xf2ece4, 0.28, 0.06);
  if (tier === 1) {
    addBox(g, 3.2, 1.02, 0.84, 0, 0.51, 0, redWood);
    addRoundedSlab(g, 3.3, 0.08, 0.94, 0.06, 0.012, 0, 1.06, 0, marble);
    return g;
  }
  const brass = mat(0xdab85e, 0.22, 0.88);
  addBox(g, 3.2, 1.02, 0.82, 0, 0.51, 0, redWood);
  addRoundedSlab(g, 3.32, 0.08, 0.94, 0.07, 0.015, 0, 1.06, 0, marble);
  for (let i = -7; i <= 7; i++) addBox(g, 0.06, 0.88, 0.04, i * 0.2, 0.5, 0.42, mat(0x9a563b, 0.48, 0.05));
  addBox(g, 3.16, 0.03, 0.03, 0, 0.98, 0.43, ledMat(0xffe7b3, 0.8));
  addBox(g, 0.96, 0.52, 0.42, -0.78, 1.36, 0.04, glassMat(0xe8f6ff, 0.34));
  addBox(g, 0.98, 0.03, 0.44, -0.78, 1.62, 0.04, brass);
  return g;
}

function buildCafeRoundTable(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addCyl(g, 0.46, 0.46, 0.74, 8, 0, 0.37, 0, lod0Mat(0x9e6a45));
    return g;
  }
  const top = mat(0xab754d, 0.42, 0.06);
  const iron = mat(0x23262d, 0.34, 0.74);
  addCyl(g, 0.48, 0.48, 0.045, tier === 1 ? 14 : 24, 0, 0.74, 0, top);
  addCyl(g, 0.04, 0.045, 0.7, tier === 1 ? 10 : 14, 0, 0.37, 0, iron);
  addCyl(g, 0.26, 0.28, 0.04, tier === 1 ? 12 : 20, 0, 0.02, 0, iron);
  if (tier === 2) {
    addCyl(g, 0.495, 0.495, 0.022, 24, 0, 0.735, 0, mat(0xd8b45c, 0.22, 0.88));
    // Iced coffee cup + pastry plate
    addCyl(g, 0.042, 0.03, 0.12, 12, -0.1, 0.82, 0.06, mat(0x52311d, 0.28, 0.05));
    addCyl(g, 0.08, 0.06, 0.015, 14, 0.14, 0.77, -0.05, mat(0xffffff, 0.25, 0.05));
  }
  return g;
}

function buildEspressoMachine(tier) {
  const g = new THREE.Group();
  const chrome = mat(0xd4dce6, 0.18, 0.9);
  const body = mat(0x8e1e20, 0.3, 0.4);
  if (tier === 0) {
    addBox(g, 0.78, 0.52, 0.5, 0, 0.26, 0, lod0Mat(0x8e1e20));
    return g;
  }
  addBox(g, 0.78, 0.48, 0.46, 0, 0.26, 0, body);
  addBox(g, 0.74, 0.08, 0.18, 0, 0.06, 0.26, chrome);
  if (tier === 2) {
    addBox(g, 0.76, 0.04, 0.44, 0, 0.52, 0, chrome);
    for (const sx of [-0.2, 0.2]) {
      addCyl(g, 0.048, 0.042, 0.09, 12, sx, 0.34, 0.24, chrome);
      addCyl(g, 0.014, 0.014, 0.14, 8, sx, 0.3, 0.34, mat(0x1b1c20, 0.45, 0.1), Math.PI / 2, 0, 0);
      addCyl(g, 0.035, 0.028, 0.07, 10, sx, 0.57, 0, mat(0xffffff, 0.28, 0.05));
    }
    addBox(g, 0.18, 0.08, 0.02, 0, 0.42, 0.24, ledMat(0x9be7ff, 0.75));
  }
  return g;
}

function buildBakeryGelatoCase(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 2.2, 1.24, 0.96, 0, 0.62, 0, lod0Mat(0xf2d9c2));
    return g;
  }
  const base = mat(0xf6efe6, 0.36, 0.06);
  const gold = mat(0xd8b45c, 0.22, 0.86);
  if (tier === 1) {
    addBox(g, 2.2, 0.74, 0.92, 0, 0.37, 0, base);
    addBox(g, 2.16, 0.48, 0.86, 0, 0.98, 0, glassMat(0xe4f5ff, 0.34));
    return g;
  }
  addBox(g, 2.22, 0.74, 0.92, 0, 0.37, 0, base);
  addBox(g, 2.24, 0.05, 0.94, 0, 0.75, 0, gold);
  addBox(g, 2.18, 0.5, 0.86, 0, 1.02, 0, glassMat(0xe4f5ff, 0.28));
  addBox(g, 2.2, 0.03, 0.88, 0, 1.27, 0, gold);
  addBox(g, 2.08, 0.02, 0.02, 0, 1.24, 0.38, ledMat(0xfff4d4, 0.85));
  // Colorful gelato tubs inside showcase
  const flavors = [0xffb7c5, 0xfef08a, 0x93c5fd, 0xa7f3d0, 0xd97742, 0xfde68a];
  flavors.forEach((hex, idx) => {
    addRoundedSlab(g, 0.28, 0.14, 0.48, 0.04, 0.015, -0.82 + idx * 0.33, 0.86, 0, mat(hex, 0.42, 0.02));
  });
  return g;
}

function buildBakeryBreadRack(tier) {
  const g = buildShelf(tier, 0x5c3e2a, 0xd8a872);
  if (tier === 2) {
    // Warm artisan bread loaves accent
    const bread = mat(0xc78038, 0.76, 0.0);
    for (let i = 0; i < 3; i++) {
      addSphere(g, 0.13, 10, 8, -0.45 + i * 0.45, 0.56, 0.06, bread, 1.5, 0.65, 0.9);
    }
  }
  return g;
}

function buildSportTreadmill(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.92, 1.38, 1.96, 0, 0.69, 0, lod0Mat(0x2c323c));
    return g;
  }
  const dark = mat(0x22262e, 0.36, 0.65);
  const accent = mat(0xe63946, 0.34, 0.22);
  if (tier === 1) {
    addBox(g, 0.86, 0.18, 1.92, 0, 0.12, 0, dark);
    for (const sx of [-0.38, 0.38]) addBox(g, 0.07, 1.18, 0.1, sx, 0.72, -0.78, dark, 0.16, 0, 0);
    addBox(g, 0.84, 0.28, 0.22, 0, 1.28, -0.66, dark, -0.35, 0, 0);
    addBox(g, 0.78, 0.04, 1.88, 0, 0.21, 0, accent);
    return g;
  }
  const chrome = mat(0xd4dce6, 0.2, 0.88);
  addBox(g, 0.88, 0.16, 1.94, 0, 0.12, 0, dark);
  addBox(g, 0.62, 0.03, 1.62, 0, 0.205, 0.08, mat(0x16181d, 0.86, 0.04)); // running belt
  for (const sx of [-0.42, 0.42]) {
    addBox(g, 0.06, 0.04, 1.88, sx, 0.21, 0, accent);
    addBox(g, 0.065, 1.18, 0.09, sx, 0.74, -0.78, dark, 0.15, 0, 0);
    addCyl(g, 0.022, 0.022, 0.52, 10, sx, 1.02, -0.48, chrome, Math.PI / 2, 0, 0);
  }
  // Thin modern console screen
  addBox(g, 0.82, 0.26, 0.06, 0, 1.3, -0.66, dark, -0.38, 0, 0);
  addBox(g, 0.48, 0.2, 0.015, 0, 1.32, -0.62, ledMat(0x52c4ff, 0.75), -0.38, 0, 0);
  return g;
}

function buildSportBenchRack(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.48, 1.48, 1.68, 0, 0.74, 0, lod0Mat(0x343a46));
    return g;
  }
  const steel = mat(0x282d36, 0.34, 0.76);
  const pad = mat(0x1f2228, 0.66, 0.04);
  const chrome = mat(0xd6dee8, 0.18, 0.92);
  const plate = mat(0xd9383a, 0.42, 0.3);
  if (tier === 1) {
    addBox(g, 0.38, 0.12, 1.38, 0, 0.48, 0.16, pad);
    for (const sx of [-0.56, 0.56]) addBox(g, 0.08, 1.44, 0.08, sx, 0.72, -0.48, steel);
    addCyl(g, 0.022, 0.022, 1.84, 8, 0, 1.24, -0.44, chrome, 0, 0, Math.PI / 2);
    return g;
  }
  // Extended ergonomic bench cushion + sturdy uprights + loaded barbell
  addRoundedSlab(g, 0.4, 0.12, 1.42, 0.06, 0.018, 0, 0.48, 0.16, pad);
  addBox(g, 0.1, 0.38, 1.26, 0, 0.22, 0.16, steel);
  addBox(g, 1.28, 0.07, 1.46, 0, 0.035, -0.04, steel);
  for (const sx of [-0.56, 0.56]) {
    addBox(g, 0.08, 1.48, 0.08, sx, 0.74, -0.48, steel);
    addBox(g, 0.09, 0.08, 0.2, sx, 1.2, -0.38, plate);
  }
  addCyl(g, 0.02, 0.02, 1.96, 12, 0, 1.26, -0.44, chrome, 0, 0, Math.PI / 2);
  for (const sx of [-0.78, -0.84, 0.78, 0.84]) {
    addCyl(g, 0.2, 0.2, 0.04, 16, sx, 1.26, -0.44, plate, 0, 0, Math.PI / 2);
  }
  return g;
}

function buildSportSpinBike(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 0.58, 1.12, 1.24, 0, 0.56, 0, lod0Mat(0x282d36));
    return g;
  }
  const frame = mat(0x22262e, 0.32, 0.72);
  const accent = mat(0xef4444, 0.34, 0.25);
  const chrome = mat(0xd8e0ea, 0.2, 0.9);
  addBox(g, 0.54, 0.06, 1.16, 0, 0.04, 0, frame);
  addCyl(g, 0.24, 0.24, 0.06, tier === 1 ? 12 : 22, 0, 0.44, -0.36, chrome, 0, 0, Math.PI / 2);
  addBox(g, 0.08, 0.62, 0.68, 0, 0.48, 0.04, frame, 0.2, 0, 0);
  addCyl(g, 0.024, 0.028, 0.52, 10, 0, 0.78, 0.32, chrome, -0.18, 0, 0);
  addBox(g, 0.18, 0.07, 0.26, 0, 1.02, 0.36, mat(0x191b20, 0.6, 0.05));
  addCyl(g, 0.024, 0.028, 0.58, 10, 0, 0.82, -0.32, chrome, 0.22, 0, 0);
  addCyl(g, 0.02, 0.02, 0.48, 10, 0, 1.06, -0.4, frame, 0, 0, Math.PI / 2);
  if (tier === 2) {
    addCyl(g, 0.16, 0.16, 0.075, 18, 0, 0.44, -0.36, accent, 0, 0, Math.PI / 2);
    addBox(g, 0.16, 0.12, 0.025, 0, 1.14, -0.42, ledMat(0x52c4ff, 0.75), -0.4, 0, 0);
    for (const sx of [-0.14, 0.14]) {
      addBox(g, 0.09, 0.03, 0.11, sx, 0.26, 0.08, frame);
    }
  }
  return g;
}

function buildSportScooter(tier) {
  const g = new THREE.Group();
  const dark = mat(0x22262e, 0.34, 0.68);
  const accent = mat(0xff6b2b, 0.32, 0.25);
  if (tier === 0) {
    addBox(g, 0.44, 1.08, 1.08, 0, 0.54, 0, lod0Mat(0xff6b2b));
    return g;
  }
  addBox(g, 0.18, 0.05, 0.66, 0, 0.14, 0.04, dark);
  for (const sz of [-0.42, 0.42]) {
    addCyl(g, 0.11, 0.11, 0.05, tier === 1 ? 10 : 18, 0, 0.11, sz, mat(0x181a1f, 0.78, 0.05), 0, 0, Math.PI / 2);
  }
  addCyl(g, 0.02, 0.024, 0.94, 10, 0, 0.62, -0.34, accent, -0.18, 0, 0);
  addCyl(g, 0.018, 0.018, 0.46, 10, 0, 1.04, -0.26, dark, 0, 0, Math.PI / 2);
  if (tier === 2) {
    addBox(g, 0.06, 0.05, 0.08, 0, 1.06, -0.28, ledMat(0xfff5d6, 0.85));
    addBox(g, 0.15, 0.015, 0.58, 0, 0.172, 0.04, accent);
  }
  return g;
}

function buildClothingRack(tier, accentHex = 0xe60012) {
  const g = new THREE.Group();
  if (tier === 0) {
    addBox(g, 1.56, 1.52, 0.56, 0, 0.76, 0, lod0Mat(accentHex));
    return g;
  }
  const steel = mat(0x282c34, 0.3, 0.76);
  const chrome = mat(0xd8dfe8, 0.18, 0.9);
  addBox(g, 1.54, 0.05, 0.54, 0, 0.025, 0, steel);
  for (const sx of [-0.74, 0.74]) addCyl(g, 0.02, 0.02, 1.48, 8, sx, 0.76, 0, steel);
  addCyl(g, 0.018, 0.018, 1.52, 10, 0, 1.48, 0, chrome, 0, 0, Math.PI / 2);
  const garmentCols = [accentHex, 0xf2f0ec, 0x26466d, 0xd8a862, 0x3b6e57];
  const count = tier === 1 ? 5 : 9;
  for (let i = 0; i < count; i++) {
    const x = -0.58 + (i / (count - 1)) * 1.16;
    addBox(g, 0.09, 0.66, 0.36, x, 1.1, 0, mat(garmentCols[i % garmentCols.length], 0.78, 0.02));
  }
  if (tier === 2) {
    addBox(g, 0.42, 0.16, 0.04, 0, 1.62, 0, mat(accentHex, 0.36, 0.08));
  }
  return g;
}

function buildDisplayTable(tier, woodHex = 0xd9be9b, accentHex = 0xe60012) {
  const g = buildTable(tier, woodHex);
  if (tier >= 1) {
    const stackCols = [accentHex, 0xf4f2ee, 0x32527a, 0xc89a64];
    for (let i = 0; i < (tier === 1 ? 3 : 6); i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      addBox(
        g,
        0.32,
        0.16,
        0.26,
        -0.42 + col * 0.42,
        0.84 + row * 0.04,
        row === 0 ? -0.14 : 0.16,
        mat(stackCols[i % stackCols.length], 0.8, 0.02)
      );
    }
  }
  return g;
}

function buildSalonStylingChair(tier) {
  const g = new THREE.Group();
  const chrome = mat(0xd8e0ea, 0.18, 0.92);
  const leather = mat(0xf4d8df, 0.46, 0.06);
  if (tier === 0) {
    addBox(g, 0.68, 0.98, 0.68, 0, 0.49, 0, lod0Mat(0xe8bcc8));
    return g;
  }
  addCyl(g, 0.28, 0.3, 0.04, tier === 1 ? 12 : 20, 0, 0.02, 0, chrome);
  addCyl(g, 0.045, 0.055, 0.44, 10, 0, 0.24, 0, chrome);
  addRoundedSlab(g, 0.58, 0.12, 0.56, 0.1, 0.02, 0, 0.52, 0, leather);
  addRoundedSlab(g, 0.56, 0.1, 0.46, 0.1, 0.018, 0, 0.78, -0.24, leather, Math.PI / 2 - 0.15, 0, 0);
  if (tier === 2) {
    for (const sx of [-0.31, 0.31]) addBox(g, 0.06, 0.24, 0.46, sx, 0.66, -0.02, leather);
    addBox(g, 0.38, 0.025, 0.14, 0, 0.22, 0.36, chrome);
  }
  return g;
}

function buildSalonShampooBed(tier) {
  const g = new THREE.Group();
  const leather = mat(0x2a242c, 0.48, 0.06);
  const basin = mat(0xffffff, 0.18, 0.12);
  if (tier === 0) {
    addBox(g, 0.78, 0.94, 1.56, 0, 0.47, 0, lod0Mat(0x3a323d));
    return g;
  }
  addBox(g, 0.74, 0.46, 1.12, 0, 0.24, 0.16, leather);
  addRoundedSlab(g, 0.68, 0.14, 0.88, 0.1, 0.02, 0, 0.54, 0.24, leather, -0.22, 0, 0);
  addBox(g, 0.64, 0.64, 0.54, 0, 0.32, -0.52, mat(0xf4eef2, 0.32, 0.06));
  addCyl(g, 0.28, 0.18, 0.22, tier === 1 ? 12 : 20, 0, 0.72, -0.52, basin);
  if (tier === 2) {
    addCyl(g, 0.022, 0.022, 0.2, 10, 0.18, 0.86, -0.64, mat(0xd8e0ea, 0.18, 0.9));
  }
  return g;
}

function buildSalonMirrorVanity(tier) {
  const g = new THREE.Group();
  const gold = mat(0xe6c164, 0.2, 0.9);
  const vanity = mat(0xfaf2f4, 0.34, 0.05);
  if (tier === 0) {
    addBox(g, 1.24, 2.15, 0.44, 0, 1.075, 0, lod0Mat(0xf4e3e8));
    return g;
  }
  addBox(g, 1.24, 0.8, 0.44, 0, 0.4, 0, vanity);
  addCyl(g, 0.56, 0.56, 0.06, tier === 1 ? 14 : 28, 0, 1.52, -0.14, gold, Math.PI / 2, 0, 0);
  addCyl(g, 0.5, 0.5, 0.07, tier === 1 ? 14 : 28, 0, 1.52, -0.13, mat(0xcfd8e3, 0.08, 0.92), Math.PI / 2, 0, 0);
  if (tier === 2) {
    addCyl(g, 0.53, 0.53, 0.075, 28, 0, 1.52, -0.132, ledMat(0xfff0d4, 0.85), Math.PI / 2, 0, 0);
    addBox(g, 1.28, 0.04, 0.48, 0, 0.81, 0, gold);
  }
  return g;
}

function buildVascaraPedestal(tier) {
  const g = new THREE.Group();
  const blush = mat(0xf6e6e8, 0.32, 0.06);
  const gold = mat(0xe0be67, 0.2, 0.9);
  if (tier === 0) {
    addCyl(g, 0.46, 0.46, 0.94, 8, 0, 0.47, 0, lod0Mat(0xf0d6da));
    return g;
  }
  addCyl(g, 0.44, 0.48, 0.88, tier === 1 ? 14 : 24, 0, 0.44, 0, blush);
  addCyl(g, 0.46, 0.46, 0.04, tier === 1 ? 14 : 24, 0, 0.9, 0, gold);
  if (tier === 2) {
    // Designer handbag silhouette resting on top
    addRoundedSlab(g, 0.28, 0.22, 0.13, 0.03, 0.01, 0, 1.03, 0, mat(0x9b2242, 0.38, 0.1));
    addBox(g, 0.14, 0.08, 0.02, 0, 1.18, 0, gold);
  }
  return g;
}

function buildJewelryVitrine(tier, isWatch = false) {
  const g = new THREE.Group();
  const baseHex = isWatch ? 0x1d232e : 0xf7f2eb;
  const gold = mat(0xe6c15f, 0.18, 0.92);
  if (tier === 0) {
    addBox(g, 1.38, 1.16, 0.68, 0, 0.58, 0, lod0Mat(baseHex));
    return g;
  }
  addBox(g, 1.38, 0.74, 0.66, 0, 0.37, 0, mat(baseHex, 0.34, 0.08));
  addBox(g, 1.34, 0.38, 0.62, 0, 0.94, 0, glassMat(0xeef8ff, 0.28));
  if (tier === 2) {
    addBox(g, 1.4, 0.04, 0.68, 0, 0.75, 0, gold);
    addBox(g, 1.36, 0.03, 0.64, 0, 1.14, 0, gold);
    addBox(g, 1.26, 0.018, 0.018, 0, 1.12, 0.28, ledMat(0xfff5d6, 0.9));
    // Velvet presentation busts / watch cushions
    const velvet = mat(isWatch ? 0x16293d : 0x7a1622, 0.78, 0.02);
    for (const sx of [-0.38, 0, 0.38]) {
      addBox(g, 0.22, 0.12, 0.24, sx, 0.83, 0, velvet);
      addCyl(g, 0.032, 0.032, 0.02, 12, sx, 0.9, 0, gold);
    }
  }
  return g;
}

function buildWinmartGondola(tier) {
  const g = new THREE.Group();
  const red = mat(0xd82027, 0.4, 0.1);
  const white = mat(0xf4f5f7, 0.46, 0.06);
  if (tier === 0) {
    addBox(g, 2.4, 1.92, 0.92, 0, 0.96, 0, lod0Mat(0xe8e4dc));
    return g;
  }
  addBox(g, 2.4, 1.88, 0.1, 0, 0.94, 0, white);
  addBox(g, 2.42, 0.14, 0.92, 0, 0.07, 0, red);
  for (const y of [0.54, 1.0, 1.46]) addBox(g, 2.38, 0.04, 0.86, 0, y, 0, white);
  if (tier === 2) {
    addBox(g, 2.44, 0.14, 0.32, 0, 1.94, 0, red);
    const cols = [0xe63946, 0x2a9d8f, 0xf4a261, 0x457b9d, 0xfbbf24];
    for (let row = 0; row < 3; row++) {
      for (const side of [-0.26, 0.26]) {
        for (let k = -4; k <= 4; k++) {
          addBox(g, 0.2, 0.24, 0.2, k * 0.25, 0.26 + row * 0.46, side, mat(cols[(row + k + 10) % cols.length], 0.56, 0.05));
        }
      }
    }
  }
  return g;
}

function buildWinmartChiller(tier) {
  const g = new THREE.Group();
  const frame = mat(0x28323e, 0.36, 0.54);
  if (tier === 0) {
    addBox(g, 2.4, 2.15, 0.86, 0, 1.075, 0, lod0Mat(0xcde4f5));
    return g;
  }
  addBox(g, 2.4, 2.14, 0.82, 0, 1.07, -0.02, frame);
  addBox(g, 2.26, 1.62, 0.72, 0, 1.18, 0.06, mat(0xeef6fc, 0.3, 0.06));
  if (tier === 2) {
    addBox(g, 2.32, 0.18, 0.86, 0, 2.08, 0, mat(0xd82027, 0.36, 0.1));
    addBox(g, 2.2, 0.025, 0.025, 0, 1.94, 0.38, ledMat(0xd6f2ff, 0.9));
    for (const y of [0.68, 1.08, 1.48]) addBox(g, 2.22, 0.03, 0.62, 0, y, 0.06, mat(0xdde6ef, 0.28, 0.3));
    addBox(g, 2.28, 1.56, 0.03, 0, 1.18, 0.42, glassMat(0xd8f3ff, 0.24));
  }
  return g;
}

function buildWinmartCheckout(tier) {
  const g = new THREE.Group();
  const red = mat(0xd82027, 0.38, 0.1);
  const belt = mat(0x1f232a, 0.84, 0.05);
  if (tier === 0) {
    addBox(g, 2.2, 0.94, 0.98, 0, 0.47, 0, lod0Mat(0xd82027));
    return g;
  }
  addBox(g, 2.2, 0.88, 0.92, 0, 0.44, 0, red);
  addBox(g, 1.34, 0.04, 0.56, -0.34, 0.9, 0, belt);
  addBox(g, 0.74, 0.04, 0.86, 0.68, 0.9, 0, mat(0xd4dce6, 0.24, 0.82));
  if (tier === 2) {
    addBox(g, 0.34, 0.24, 0.04, 0.52, 1.18, -0.18, mat(0x1b1e24, 0.3, 0.4));
    addBox(g, 0.3, 0.2, 0.015, 0.52, 1.18, -0.155, ledMat(0x7dd3fc, 0.72));
    addCyl(g, 0.02, 0.02, 0.24, 8, 0.52, 1.0, -0.18, mat(0x282c34, 0.3, 0.7));
  }
  return g;
}

function buildWinmartProduceIsland(tier) {
  const g = new THREE.Group();
  const wood = mat(0xb88652, 0.56, 0.04);
  if (tier === 0) {
    addBox(g, 2.1, 0.98, 1.36, 0, 0.49, 0, lod0Mat(0x7ca44e));
    return g;
  }
  addBox(g, 2.1, 0.78, 1.34, 0, 0.39, 0, wood);
  const produceCols = [0x4c9a3d, 0xe84a3c, 0xf2b724, 0xf27d24];
  produceCols.forEach((col, i) => {
    addBox(g, 0.44, 0.18, 1.1, -0.72 + i * 0.48, 0.86, 0, mat(col, 0.66, 0.02));
  });
  if (tier === 2) {
    addBox(g, 2.16, 0.06, 1.4, 0, 0.78, 0, mat(0x2e6f3e, 0.46, 0.06));
  }
  return g;
}

function buildVehicleTucson(tier) {
  const g = new THREE.Group();
  const paint = mat(0xe6ecf2, 0.2, 0.58);
  const tire = mat(0x191b20, 0.84, 0.04);
  if (tier === 0) {
    addBox(g, 1.88, 1.56, 4.48, 0, 0.78, 0, lod0Mat(0xdce2e8));
    return g;
  }
  addRoundedSlab(g, 1.86, 0.76, 4.42, 0.24, 0.05, 0, 0.66, 0, paint);
  addRoundedSlab(g, 1.6, 0.62, 2.28, 0.22, 0.04, 0, 1.28, -0.18, glassMat(0x1f2d3d, 0.78));
  for (const sx of [-0.88, 0.88]) {
    for (const sz of [-1.34, 1.34]) {
      addCyl(g, 0.36, 0.36, 0.24, tier === 1 ? 12 : 22, sx, 0.36, sz, tire, 0, 0, Math.PI / 2);
      if (tier === 2) {
        addCyl(g, 0.22, 0.22, 0.255, 16, sx, 0.36, sz, mat(0xd8e0ea, 0.18, 0.9), 0, 0, Math.PI / 2);
      }
    }
  }
  if (tier === 2) {
    // Parametric LED headlights & full-width red taillight bar
    addBox(g, 1.66, 0.16, 0.08, 0, 0.72, 2.22, mat(0x1a1e26, 0.32, 0.6));
    for (const sx of [-0.66, 0.66]) addBox(g, 0.32, 0.1, 0.09, sx, 0.74, 2.23, ledMat(0xf0f8ff, 0.92));
    addBox(g, 1.68, 0.09, 0.08, 0, 0.84, -2.22, ledMat(0xef233c, 0.92));
    addRoundedSlab(g, 1.52, 0.06, 2.1, 0.18, 0.015, 0, 1.6, -0.18, paint);
  }
  return g;
}

function buildVehicleVinfastScooter(tier) {
  const g = new THREE.Group();
  const body = mat(0xe63946, 0.22, 0.44);
  const tire = mat(0x191b20, 0.84, 0.04);
  if (tier === 0) {
    addBox(g, 0.68, 1.12, 1.82, 0, 0.56, 0, lod0Mat(0xd63644));
    return g;
  }
  for (const sz of [-0.62, 0.62]) {
    addCyl(g, 0.24, 0.24, 0.12, tier === 1 ? 12 : 20, 0, 0.24, sz, tire, 0, 0, Math.PI / 2);
  }
  addRoundedSlab(g, 0.52, 0.34, 1.05, 0.12, 0.03, 0, 0.54, -0.22, body);
  addBox(g, 0.42, 0.68, 0.28, 0, 0.68, 0.52, body, -0.18, 0, 0);
  addRoundedSlab(g, 0.38, 0.12, 0.74, 0.08, 0.02, 0, 0.78, -0.24, mat(0x23252c, 0.58, 0.06));
  addCyl(g, 0.02, 0.02, 0.64, 10, 0, 1.06, 0.46, mat(0x282c34, 0.3, 0.7), 0, 0, Math.PI / 2);
  if (tier === 2) {
    addCyl(g, 0.08, 0.08, 0.06, 16, 0, 0.96, 0.62, ledMat(0xfff6dd, 0.92), Math.PI / 2, 0, 0);
    addBox(g, 0.26, 0.06, 0.05, 0, 0.68, -0.78, ledMat(0xff2a36, 0.9));
    for (const sx of [-0.26, 0.26]) {
      addCyl(g, 0.01, 0.01, 0.16, 8, sx, 1.14, 0.46, mat(0xd4dce6, 0.2, 0.88));
    }
  }
  return g;
}

function buildShowroomPlinth(tier) {
  const g = new THREE.Group();
  if (tier === 0) {
    addCyl(g, 2.3, 2.4, 0.22, 10, 0, 0.11, 0, lod0Mat(0xdfe4ec));
    return g;
  }
  addCyl(g, 2.35, 2.45, 0.2, tier === 1 ? 18 : 36, 0, 0.1, 0, mat(0xebeef4, 0.24, 0.2));
  if (tier === 2) {
    addCyl(g, 2.42, 2.42, 0.04, 36, 0, 0.19, 0, ledMat(0x52c4ff, 0.85));
    addCyl(g, 2.48, 2.48, 0.04, 36, 0, 0.02, 0, mat(0xd8b45c, 0.2, 0.9));
  }
  return g;
}

// ============================================================================
// 4. MASTER ASSET CATALOG (44 ARCHETYPES × 3 LOD TIERS = 132 .GLB FILES)
// ============================================================================

const ASSET_CATALOG = [
  // Shared Mall Assets (14)
  { id: 'shared/table', folder: 'shared', name: 'table', category: 'furniture', builder: (t) => buildTable(t, 0xc99c6d) },
  { id: 'shared/chair', folder: 'shared', name: 'chair', category: 'furniture', builder: (t) => buildChair(t, 0x5c4a3d) },
  { id: 'shared/cabinet', folder: 'shared', name: 'cabinet', category: 'furniture', builder: (t) => buildCabinet(t) },
  { id: 'shared/shelf', folder: 'shared', name: 'shelf', category: 'furniture', builder: (t) => buildShelf(t) },
  { id: 'shared/signboard', folder: 'shared', name: 'signboard', category: 'signage', builder: (t) => buildSignboard(t) },
  { id: 'shared/perimeter_wall', folder: 'shared', name: 'perimeter_wall', category: 'architecture', builder: (t) => buildPerimeterWall(t) },
  { id: 'shared/planter', folder: 'shared', name: 'planter', category: 'decor', builder: (t) => buildPlanter(t) },
  { id: 'shared/partition', folder: 'shared', name: 'partition', category: 'architecture', builder: (t) => buildPartition(t) },
  { id: 'shared/picture_frame', folder: 'shared', name: 'picture_frame', category: 'decor', builder: (t) => buildPictureFrame(t) },
  { id: 'shared/machine_atm', folder: 'shared', name: 'machine_atm', category: 'machine', builder: (t) => buildAtmMachine(t) },
  { id: 'shared/machine_massage', folder: 'shared', name: 'machine_massage', category: 'machine', builder: (t) => buildMassageChair(t) },
  { id: 'shared/npc_sales', folder: 'shared', name: 'npc_sales', category: 'npc', builder: (t) => buildNpc(t, 'sales') },
  { id: 'shared/npc_pg', folder: 'shared', name: 'npc_pg', category: 'npc', builder: (t) => buildNpc(t, 'pg') },
  { id: 'shared/npc_customer', folder: 'shared', name: 'npc_customer', category: 'npc', builder: (t) => buildNpc(t, 'customer') },
  { id: 'shared/npc_security_guard', folder: 'shared', name: 'npc_security_guard', category: 'npc', builder: (t) => buildSecurityGuard(t) },
  { id: 'shared/vnd_500k_note', folder: 'shared', name: 'vnd_500k_note', category: 'prop', builder: (t) => buildVnd500kNote(t) },

  // BBQ Shop (3)
  { id: 'bbq/bbq_grill_table', folder: 'bbq', name: 'bbq_grill_table', category: 'furniture', builder: (t) => buildBbqGrillTable(t) },
  { id: 'bbq/bbq_shoji_booth', folder: 'bbq', name: 'bbq_shoji_booth', category: 'furniture', builder: (t) => buildBbqShojiBooth(t) },
  { id: 'bbq/bbq_exhaust_hood', folder: 'bbq', name: 'bbq_exhaust_hood', category: 'machine', builder: (t) => buildBbqExhaustHood(t) },

  // Highlands Coffee (3)
  { id: 'highlands/cafe_bar_counter', folder: 'highlands', name: 'cafe_bar_counter', category: 'furniture', builder: (t) => buildCafeBarCounter(t) },
  { id: 'highlands/cafe_round_table', folder: 'highlands', name: 'cafe_round_table', category: 'furniture', builder: (t) => buildCafeRoundTable(t) },
  { id: 'highlands/cafe_espresso_machine', folder: 'highlands', name: 'cafe_espresso_machine', category: 'machine', builder: (t) => buildEspressoMachine(t) },

  // Bakery & Gelato (2)
  { id: 'bakery/bakery_gelato_case', folder: 'bakery', name: 'bakery_gelato_case', category: 'machine', builder: (t) => buildBakeryGelatoCase(t) },
  { id: 'bakery/bakery_bread_rack', folder: 'bakery', name: 'bakery_bread_rack', category: 'furniture', builder: (t) => buildBakeryBreadRack(t) },

  // Sport Pavilion (4)
  { id: 'sport/sport_treadmill', folder: 'sport', name: 'sport_treadmill', category: 'machine', builder: (t) => buildSportTreadmill(t) },
  { id: 'sport/sport_bench_rack', folder: 'sport', name: 'sport_bench_rack', category: 'machine', builder: (t) => buildSportBenchRack(t) },
  { id: 'sport/sport_spin_bike', folder: 'sport', name: 'sport_spin_bike', category: 'machine', builder: (t) => buildSportSpinBike(t) },
  { id: 'sport/sport_scooter', folder: 'sport', name: 'sport_scooter', category: 'vehicle', builder: (t) => buildSportScooter(t) },

  // Uniqlo (2)
  { id: 'uniqlo/uniqlo_rack', folder: 'uniqlo', name: 'uniqlo_rack', category: 'furniture', builder: (t) => buildClothingRack(t, 0xe60012) },
  { id: 'uniqlo/uniqlo_display_table', folder: 'uniqlo', name: 'uniqlo_display_table', category: 'furniture', builder: (t) => buildDisplayTable(t, 0xd8be9b, 0xe60012) },

  // Canifa (2)
  { id: 'canifa/canifa_wall_shelf', folder: 'canifa', name: 'canifa_wall_shelf', category: 'furniture', builder: (t) => buildShelf(t, 0x3b4858, 0xe5d3bc) },
  { id: 'canifa/canifa_island_table', folder: 'canifa', name: 'canifa_island_table', category: 'furniture', builder: (t) => buildDisplayTable(t, 0xe0ccb2, 0xc81e30) },

  // Beauty Salon (3)
  { id: 'salon/salon_styling_chair', folder: 'salon', name: 'salon_styling_chair', category: 'furniture', builder: (t) => buildSalonStylingChair(t) },
  { id: 'salon/salon_shampoo_bed', folder: 'salon', name: 'salon_shampoo_bed', category: 'machine', builder: (t) => buildSalonShampooBed(t) },
  { id: 'salon/salon_mirror_vanity', folder: 'salon', name: 'salon_mirror_vanity', category: 'furniture', builder: (t) => buildSalonMirrorVanity(t) },

  // Vascara (2)
  { id: 'vascara/vascara_pedestal', folder: 'vascara', name: 'vascara_pedestal', category: 'furniture', builder: (t) => buildVascaraPedestal(t) },
  { id: 'vascara/vascara_wall_display', folder: 'vascara', name: 'vascara_wall_display', category: 'furniture', builder: (t) => buildShelf(t, 0xd8b45c, 0xf8ebee) },

  // Kim Dung Jewelry & Watch (2)
  { id: 'kimdung/jewelry_glass_vitrine', folder: 'kimdung', name: 'jewelry_glass_vitrine', category: 'furniture', builder: (t) => buildJewelryVitrine(t, false) },
  { id: 'kimdung/watch_showcase_cabinet', folder: 'kimdung', name: 'watch_showcase_cabinet', category: 'furniture', builder: (t) => buildJewelryVitrine(t, true) },

  // WinMart Supermarket (4)
  { id: 'winmart/winmart_gondola_shelf', folder: 'winmart', name: 'winmart_gondola_shelf', category: 'furniture', builder: (t) => buildWinmartGondola(t) },
  { id: 'winmart/winmart_chiller_cabinet', folder: 'winmart', name: 'winmart_chiller_cabinet', category: 'machine', builder: (t) => buildWinmartChiller(t) },
  { id: 'winmart/winmart_checkout_counter', folder: 'winmart', name: 'winmart_checkout_counter', category: 'furniture', builder: (t) => buildWinmartCheckout(t) },
  { id: 'winmart/winmart_produce_island', folder: 'winmart', name: 'winmart_produce_island', category: 'furniture', builder: (t) => buildWinmartProduceIsland(t) },

  // Vehicle Showroom (3)
  { id: 'showroom/vehicle_tucson_suv', folder: 'showroom', name: 'vehicle_tucson_suv', category: 'vehicle', builder: (t) => buildVehicleTucson(t) },
  { id: 'showroom/vehicle_vinfast_scooter', folder: 'showroom', name: 'vehicle_vinfast_scooter', category: 'vehicle', builder: (t) => buildVehicleVinfastScooter(t) },
  { id: 'showroom/showroom_plinth', folder: 'showroom', name: 'showroom_plinth', category: 'architecture', builder: (t) => buildShowroomPlinth(t) }
];

fs.mkdirSync(OUTPUT_ROOT, { recursive: true });

const manifest = {
  version: 1,
  baseUrl: '/assets/images/models',
  lodThresholdsMeters: {
    lod0Far: 20.0,
    lod1Mid: 10.5,
    lod2Near: 0.0
  },
  totalAssets: ASSET_CATALOG.length,
  totalGlbFiles: ASSET_CATALOG.length * 3,
  totalBytes: 0,
  assets: {}
};

let totalBytes = 0;

for (const def of ASSET_CATALOG) {
  const folderPath = path.join(OUTPUT_ROOT, def.folder);
  fs.mkdirSync(folderPath, { recursive: true });

  const lodUrls = [];
  const lodBytes = [];
  const lodTriangles = [];

  for (const tier of [0, 1, 2]) {
    const group = def.builder(tier);
    const { buffer, triangles } = exportGroupToGlbBuffer(group, `${def.name}_lod${tier}`);
    const fileName = `${def.name}_lod${tier}.glb`;
    const filePath = path.join(folderPath, fileName);
    fs.writeFileSync(filePath, buffer);

    lodUrls.push(`/assets/images/models/${def.folder}/${fileName}`);
    lodBytes.push(buffer.byteLength);
    lodTriangles.push(triangles);
    totalBytes += buffer.byteLength;
  }

  manifest.assets[def.id] = {
    id: def.id,
    folder: def.folder,
    name: def.name,
    category: def.category,
    lods: lodUrls,
    bytes: lodBytes,
    triangles: lodTriangles
  };
}

manifest.totalBytes = totalBytes;
fs.writeFileSync(
  path.join(OUTPUT_ROOT, 'manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);

console.log(
  `Generated ${manifest.totalGlbFiles} GLB files (${manifest.totalAssets} archetypes × 3 LODs) = ${(totalBytes / 1024).toFixed(1)} KB total into ${OUTPUT_ROOT}`
);
