"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { MODEL_OPTIONS, TrapdoorPlayer, TrapdoorRoom } from "@/components/TrapdoorAvatar";
import {
  instantiateGlbAvatar,
  loadGlbTemplate,
  switchGlbAnim,
} from "@/lib/trapdoorGlbLoader";
import {
  createGlbPlayerRig,
  getAvatarSignature,
  GlbAvatarRig,
} from "@/lib/trapdoorAvatar3D";

interface Props {
  players: TrapdoorPlayer[];
  status: TrapdoorRoom["status"];
  answerIndex: 0 | 1 | null;
}

type CameraMode = "front" | "mid" | "top";

interface SplashDroplet {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface WaterRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ConfettiBit {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
  maxLife: number;
}

interface SparkleStar {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

type LabelMap = Map<string, HTMLDivElement>;
type RigMap = Map<string, GlbAvatarRig>;
type SlotCoord = { x: number; z: number };
type SlotMap = Map<string, SlotCoord>;

const STAGE_RX = 7.2;
const STAGE_RZ = 4.2;
const STAGE_TOP_Y = 0.9;
const HOLE_X = 3.05;
const HOLE_Z = -0.2;
const HOLE_R = 2.35;
const WATER_Y = -2.0;

const CAMERA_PRESETS: Record<
  CameraMode,
  { y: number; z: number; lookY: number; lookZ: number }
> = {
  front: { y: 4.8, z: 13.4, lookY: 1.15, lookZ: -0.1 },
  mid: { y: 7.8, z: 14.5, lookY: 0.75, lookZ: 0.0 },
  top: { y: 12.8, z: 12.5, lookY: 0.2, lookZ: 0.2 },
};

function createPoolTileTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#0891b2";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterCausticsTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = "#06b6d4";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 42; i++) {
    const x = (i * 97) % 512;
    const y = (i * 173) % 512;
    const r = 34 + (i % 5) * 14;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, "rgba(186, 245, 255, 0.38)");
    g.addColorStop(0.55, "rgba(103, 232, 249, 0.16)");
    g.addColorStop(1, "rgba(6, 182, 212, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
  ctx.lineWidth = 4;
  for (let row = 0; row < 8; row++) {
    ctx.beginPath();
    const baseY = row * 64 + 32;
    for (let x = 0; x <= 512; x += 16) {
      const y = baseY + Math.sin((x / 512) * Math.PI * 4 + row) * 14;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTrapdoorTexture(
  letter: "A" | "B",
  colorTop: string,
  colorBottom: string
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(15,23,42,0.28)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(256, 10);
  ctx.lineTo(256, 502);
  ctx.stroke();

  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = "900 220px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, 256, 268);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDoubleTrapdoor(
  hx: number,
  hz: number,
  radius: number,
  texture: THREE.CanvasTexture,
  sideColor: string
) {
  const root = new THREE.Group();
  root.position.set(hx, STAGE_TOP_Y - 0.14, hz);

  const makeHalf = (isLeft: boolean) => {
    const shape = new THREE.Shape();
    if (isLeft) {
      shape.absarc(radius, 0, radius - 0.03, Math.PI / 2, Math.PI * 1.5, false);
      shape.closePath();
    } else {
      shape.absarc(-radius, 0, radius - 0.03, -Math.PI / 2, Math.PI / 2, false);
      shape.closePath();
    }

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: false,
      curveSegments: 28,
    });

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const relX = isLeft ? px - radius : px + radius;
      const u = (relX + radius) / (2 * radius);
      const v = (py + radius) / (2 * radius);
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
    geo.rotateX(-Math.PI / 2);

    const topMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.26,
      metalness: 0.06,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: sideColor,
      roughness: 0.45,
      metalness: 0.12,
    });

    const mesh = new THREE.Mesh(geo, [topMat, edgeMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const pivot = new THREE.Group();
    pivot.position.set(isLeft ? -radius : radius, 0, 0);
    pivot.add(mesh);
    return pivot;
  };

  const leftPivot = makeHalf(true);
  const rightPivot = makeHalf(false);
  root.add(leftPivot, rightPivot);

  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.08, 0.09, 14, 48),
    new THREE.MeshStandardMaterial({
      color: "#fde047",
      emissive: "#f59e0b",
      emissiveIntensity: 0.9,
      roughness: 0.18,
    })
  );
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 0.17;
  glowRing.visible = false;
  root.add(glowRing);

  const glowBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.96, radius * 1.04, 3.4, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#fde047",
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  glowBeam.position.y = 1.85;
  glowBeam.visible = false;
  root.add(glowBeam);

  return { root, leftPivot, rightPivot, glowRing, glowBeam };
}

function getTargetAvatarScale(maxCrowd: number): number {
  if (maxCrowd <= 1) return 1.12;
  if (maxCrowd <= 2) return 1.04;
  if (maxCrowd <= 4) return 0.9;
  if (maxCrowd <= 7) return 0.78;
  if (maxCrowd <= 12) return 0.66;
  if (maxCrowd <= 20) return 0.56;
  return Math.max(0.42, 0.56 * Math.sqrt(20 / maxCrowd));
}

function getWorldSlot(zone: "red" | "blue" | "wait", idx: number, total: number): SlotCoord {
  if (zone === "wait") {
    const cols = Math.min(10, Math.max(1, total));
    const row = Math.floor(idx / cols);
    const rowCount = Math.min(cols, total - row * cols);
    const col = idx % cols;
    const maxSpan = row === 0 ? 9.6 : 7.6;
    const span = Math.min(maxSpan, (rowCount - 1) * 1.12);
    const x = rowCount === 1 ? 0 : -span / 2 + (col / (rowCount - 1)) * span;
    const z = Math.min(3.65, 2.6 + row * 0.7);
    return { x, z };
  }

  const cx = zone === "red" ? -HOLE_X : HOLE_X;
  const cz = HOLE_Z;

  if (total === 1) return { x: cx, z: cz + 0.1 };
  if (total === 2) {
    return { x: cx + (idx === 0 ? -1.02 : 1.02), z: cz + 0.12 };
  }
  if (total === 3) {
    const offsets = [
      { x: -1.08, z: 0.52 },
      { x: 0, z: -0.78 },
      { x: 1.08, z: 0.52 },
    ];
    return { x: cx + offsets[idx].x, z: cz + offsets[idx].z };
  }
  if (total === 4) {
    const offsets = [
      { x: -0.98, z: 0.66 },
      { x: 0.98, z: 0.66 },
      { x: -0.78, z: -0.72 },
      { x: 0.78, z: -0.72 },
    ];
    return { x: cx + offsets[idx].x, z: cz + offsets[idx].z };
  }
  if (total <= 7) {
    if (idx === 0) return { x: cx, z: cz };
    const outer = total - 1;
    const ang = ((idx - 1) / outer) * Math.PI * 2 + 0.25;
    return { x: cx + Math.cos(ang) * 1.48, z: cz + Math.sin(ang) * 1.42 };
  }
  if (total <= 15) {
    const inner = 4;
    if (idx < inner) {
      const ang = (idx / inner) * Math.PI * 2 + Math.PI / 4;
      return { x: cx + Math.cos(ang) * 0.78, z: cz + Math.sin(ang) * 0.74 };
    }
    const outer = total - inner;
    const ang = ((idx - inner) / outer) * Math.PI * 2 + 0.15;
    return { x: cx + Math.cos(ang) * 1.78, z: cz + Math.sin(ang) * 1.72 };
  }

  if (idx === 0) return { x: cx, z: cz };
  if (idx <= 6) {
    const ang = ((idx - 1) / 6) * Math.PI * 2 + 0.2;
    return { x: cx + Math.cos(ang) * 0.88, z: cz + Math.sin(ang) * 0.84 };
  }
  const outer = total - 7;
  const ang = ((idx - 7) / outer) * Math.PI * 2;
  return { x: cx + Math.cos(ang) * 1.84, z: cz + Math.sin(ang) * 1.78 };
}

export default function TrapdoorArena3D({ players, status, answerIndex }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<LabelMap>(new Map());
  const [camMode, setCamMode] = useState<CameraMode>("front");
  const camModeRef = useRef<CameraMode>("front");
  camModeRef.current = camMode;

  const propsRef = useRef<Props>({ players, status, answerIndex });
  propsRef.current = { players, status, answerIndex };

  const topScore = useMemo(() => {
    let max = 0;
    for (const p of players) {
      if ((p.score || 0) > max) max = p.score || 0;
    }
    return max;
  }, [players]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#22c3ee");
    scene.fog = new THREE.Fog("#38bdf8", 24, 52);

    const initPreset = CAMERA_PRESETS.front;
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
    camera.position.set(0, initPreset.y, initPreset.z);
    camera.lookAt(0, initPreset.lookY, initPreset.lookZ);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight("#f0f9ff", "#0284c7", 1.25);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#fffdf5", 1.6);
    sunLight.position.set(7, 15, 11);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 42;
    sunLight.shadow.camera.left = -10;
    sunLight.shadow.camera.right = 10;
    sunLight.shadow.camera.top = 9;
    sunLight.shadow.camera.bottom = -9;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const faceFillLight = new THREE.DirectionalLight("#ffffff", 0.9);
    faceFillLight.position.set(-3, 5, 14);
    scene.add(faceFillLight);

    const poolTileTex = createPoolTileTexture();
    const poolFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({ map: poolTileTex, roughness: 0.7 })
    );
    poolFloor.rotation.x = -Math.PI / 2;
    poolFloor.position.y = -4.6;
    poolFloor.receiveShadow = true;
    scene.add(poolFloor);

    const waterTex = createWaterCausticsTexture();
    const waterMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({
        map: waterTex,
        color: "#22d3ee",
        roughness: 0.14,
        metalness: 0.1,
        transparent: true,
        opacity: 0.84,
      })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = WATER_Y;
    waterMesh.receiveShadow = true;
    scene.add(waterMesh);

    const ringConfigs = [
      { x: -9.6, z: -2.2, color: "#fb7185", r: 0.95, phase: 0 },
      { x: 9.6, z: 2.0, color: "#facc15", r: 1.05, phase: 1.8 },
      { x: -8.8, z: 3.1, color: "#a78bfa", r: 0.82, phase: 3.1 },
      { x: 9.2, z: -2.8, color: "#34d399", r: 0.88, phase: 4.5 },
    ];
    const floatRings = ringConfigs.map((cfg) => {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.r, cfg.r * 0.36, 16, 36),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.24, metalness: 0.05 })
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(cfg.x, WATER_Y + 0.18, cfg.z);
      mesh.castShadow = true;
      scene.add(mesh);
      return { mesh, base: cfg };
    });

    const stageShape = new THREE.Shape();
    stageShape.absellipse(0, 0, STAGE_RX, STAGE_RZ, 0, Math.PI * 2, false, 0);

    const leftHole = new THREE.Path();
    leftHole.absarc(-HOLE_X, -HOLE_Z, HOLE_R, 0, Math.PI * 2, true);
    stageShape.holes.push(leftHole);

    const rightHole = new THREE.Path();
    rightHole.absarc(HOLE_X, -HOLE_Z, HOLE_R, 0, Math.PI * 2, true);
    stageShape.holes.push(rightHole);

    const stageGeo = new THREE.ExtrudeGeometry(stageShape, {
      depth: 0.68,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.11,
      bevelSegments: 4,
      curveSegments: 48,
    });
    stageGeo.rotateX(-Math.PI / 2);
    stageGeo.translate(0, 0.11, 0);

    const stageMesh = new THREE.Mesh(stageGeo, [
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.2, metalness: 0.03 }),
      new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.36, metalness: 0.08 }),
    ]);
    stageMesh.castShadow = true;
    stageMesh.receiveShadow = true;
    scene.add(stageMesh);

    const rimMat = new THREE.MeshStandardMaterial({
      color: "#94a3b8",
      roughness: 0.32,
      metalness: 0.22,
    });
    [-HOLE_X, HOLE_X].forEach((hx) => {
      const holeRim = new THREE.Mesh(
        new THREE.TorusGeometry(HOLE_R + 0.03, 0.07, 12, 48),
        rimMat
      );
      holeRim.rotation.x = Math.PI / 2;
      holeRim.position.set(hx, STAGE_TOP_Y + 0.01, HOLE_Z);
      holeRim.receiveShadow = true;
      scene.add(holeRim);
    });

    const redTex = createTrapdoorTexture("A", "#fb7185", "#e11d48");
    const blueTex = createTrapdoorTexture("B", "#60a5fa", "#2563eb");
    const redDoor = createDoubleTrapdoor(-HOLE_X, HOLE_Z, HOLE_R, redTex, "#be123c");
    const blueDoor = createDoubleTrapdoor(HOLE_X, HOLE_Z, HOLE_R, blueTex, "#1d4ed8");
    scene.add(redDoor.root, blueDoor.root);

    const avatarsGroup = new THREE.Group();
    scene.add(avatarsGroup);
    const rigs: RigMap = new Map();

    const droplets: SplashDroplet[] = [];
    const waterRings: WaterRing[] = [];
    const confettiBits: ConfettiBit[] = [];
    const sparkleStars: SparkleStar[] = [];

    const dropletGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const dropletMatWhite = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.14,
      transparent: true,
      opacity: 0.94,
    });
    const dropletMatCyan = new THREE.MeshStandardMaterial({
      color: "#bae6fd",
      roughness: 0.14,
      transparent: true,
      opacity: 0.92,
    });
    const ringGeo = new THREE.RingGeometry(0.24, 0.38, 28);

    const confettiGeo = new THREE.PlaneGeometry(0.22, 0.12);
    const confettiMats = [
      "#facc15",
      "#f43f5e",
      "#38bdf8",
      "#34d399",
      "#a855f7",
      "#fb923c",
    ].map(
      (hex) =>
        new THREE.MeshBasicMaterial({
          color: hex,
          side: THREE.DoubleSide,
        })
    );

    const starGeo = new THREE.OctahedronGeometry(0.14);
    const starMat = new THREE.MeshStandardMaterial({
      color: "#fef08a",
      emissive: "#f59e0b",
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });

    let camShake = 0;

    const spawnWaterSplash = (sx: number, sz: number) => {
      camShake = Math.min(0.42, camShake + 0.22);

      for (let i = 0; i < 28; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 2.8;
        const mesh = new THREE.Mesh(
          dropletGeo,
          i % 2 === 0 ? dropletMatWhite : dropletMatCyan
        );
        mesh.scale.setScalar(0.75 + Math.random() * 1.0);
        mesh.position.set(sx, WATER_Y + 0.12, sz);
        scene.add(mesh);
        droplets.push({
          mesh,
          vx: Math.cos(ang) * spd,
          vy: 5.2 + Math.random() * 4.8,
          vz: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.72 + Math.random() * 0.35,
        });
      }

      for (let k = 0; k < 2; k++) {
        const mat = new THREE.MeshBasicMaterial({
          color: "#ffffff",
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(sx, WATER_Y + 0.05 + k * 0.01, sz);
        ring.scale.setScalar(0.55 + k * 0.45);
        scene.add(ring);
        waterRings.push({ mesh: ring, life: 0, maxLife: 0.8 + k * 0.22 });
      }
    };

    const spawnCelebrationBurst = (cx: number, cy: number, cz: number) => {
      for (let i = 0; i < 20; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * 2.2;
        const mesh = new THREE.Mesh(
          confettiGeo,
          confettiMats[i % confettiMats.length]
        );
        mesh.position.set(cx, cy + 1.7, cz);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        scene.add(mesh);
        confettiBits.push({
          mesh,
          vx: Math.cos(ang) * spd,
          vy: 3.4 + Math.random() * 3.0,
          vz: Math.sin(ang) * spd,
          vrx: (Math.random() - 0.5) * 10,
          vry: (Math.random() - 0.5) * 10,
          vrz: (Math.random() - 0.5) * 10,
          life: 0,
          maxLife: 1.5 + Math.random() * 0.6,
        });
      }

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        const mesh = new THREE.Mesh(starGeo, starMat);
        mesh.position.set(
          cx + Math.cos(ang) * 0.5,
          cy + 1.1 + Math.random() * 0.5,
          cz + Math.sin(ang) * 0.5
        );
        scene.add(mesh);
        sparkleStars.push({
          mesh,
          vx: Math.cos(ang) * 0.6,
          vy: 1.8 + Math.random() * 1.4,
          vz: Math.sin(ang) * 0.6,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.4,
        });
      }
    };

    let viewW = container.clientWidth || 800;
    let viewH = container.clientHeight || 460;
    let camZoomOut = 1;

    const handleResize = () => {
      viewW = Math.max(280, container.clientWidth);
      viewH = Math.max(280, container.clientHeight);
      const aspect = viewW / viewH;
      camera.aspect = aspect;
      camZoomOut = aspect < 1.5 ? 1.5 / aspect : 1;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
    };
    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let prevStatus: TrapdoorRoom["status"] = propsRef.current.status;
    let redAngle = 0;
    let blueAngle = 0;
    let curLookY = initPreset.lookY;
    let curLookZ = initPreset.lookZ;
    const projVec = new THREE.Vector3();

    const loop = (now: number) => {
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      elapsed += dt;

      const { players: curPlayers, status: curStatus, answerIndex: curAns } = propsRef.current;
      const isReveal = curStatus === "reveal";
      const redOpen = isReveal && curAns === 1;
      const blueOpen = isReveal && curAns === 0;

      if (prevStatus !== curStatus) {
        if (curStatus === "question" || curStatus === "waiting") {
          rigs.forEach((rig) => {
            rig.dropped = false;
            rig.splashed = false;
            rig.celebrated = false;
            rig.vy = 0;
            rig.rotX = 0;
            rig.rotZ = 0;
            rig.y = STAGE_TOP_Y + 0.45;
          });
        }
        prevStatus = curStatus;
      }

      waterTex.offset.x = elapsed * 0.04;
      waterTex.offset.y = Math.sin(elapsed * 0.35) * 0.06;
      for (const fr of floatRings) {
        fr.mesh.position.y = WATER_Y + 0.16 + Math.sin(elapsed * 1.8 + fr.base.phase) * 0.09;
        fr.mesh.rotation.z = Math.sin(elapsed * 0.9 + fr.base.phase) * 0.14;
      }

      const targetRed = redOpen ? Math.PI * 0.48 : 0;
      const targetBlue = blueOpen ? Math.PI * 0.48 : 0;
      redAngle += (targetRed - redAngle) * Math.min(1, dt * 6.5);
      blueAngle += (targetBlue - blueAngle) * Math.min(1, dt * 6.5);

      redDoor.leftPivot.rotation.z = -redAngle;
      redDoor.rightPivot.rotation.z = redAngle;
      blueDoor.leftPivot.rotation.z = -blueAngle;
      blueDoor.rightPivot.rotation.z = blueAngle;

      const redCorrect = isReveal && curAns === 0;
      const blueCorrect = isReveal && curAns === 1;
      redDoor.glowRing.visible = redCorrect;
      redDoor.glowBeam.visible = redCorrect;
      blueDoor.glowRing.visible = blueCorrect;
      blueDoor.glowBeam.visible = blueCorrect;

      if (redCorrect) {
        (redDoor.glowBeam.material as THREE.MeshBasicMaterial).opacity =
          0.14 + Math.sin(elapsed * 7) * 0.05;
      }
      if (blueCorrect) {
        (blueDoor.glowBeam.material as THREE.MeshBasicMaterial).opacity =
          0.14 + Math.sin(elapsed * 7) * 0.05;
      }

      const redList = curPlayers.filter((p) => p.choice === 0);
      const blueList = curPlayers.filter((p) => p.choice === 1);
      const waitList = curPlayers.filter((p) => p.choice === null || p.choice === undefined);

      const slotMap: SlotMap = new Map();
      redList.forEach((p, i) => slotMap.set(p.id, getWorldSlot("red", i, redList.length)));
      blueList.forEach((p, i) => slotMap.set(p.id, getWorldSlot("blue", i, blueList.length)));
      waitList.forEach((p, i) => slotMap.set(p.id, getWorldSlot("wait", i, waitList.length)));

      const maxCrowd = Math.max(
        redList.length,
        blueList.length,
        Math.ceil(curPlayers.length * 0.55)
      );
      const targetScale = getTargetAvatarScale(maxCrowd);

      const activeIds = new Set<string>();
      for (const p of curPlayers) {
        activeIds.add(p.id);
        const sig = getAvatarSignature(p);
        const slot = slotMap.get(p.id) || { x: 0, z: 2.6 };

        let rig = rigs.get(p.id);
        if (!rig || rig.signature !== sig) {
          if (rig) {
            rig.mixer?.stopAllAction();
            avatarsGroup.remove(rig.group);
          }
          rig = createGlbPlayerRig(p, slot.x, slot.z, STAGE_TOP_Y);
          rig.bodyGroup.scale.setScalar(targetScale);
          rigs.set(p.id, rig);
          avatarsGroup.add(rig.group);
        }

        const modelOpt =
          MODEL_OPTIONS.find((m) => m.id === (p.avatar?.model || "char1")) ||
          MODEL_OPTIONS[0];

        if (rig.glbState === "none") {
          rig.glbState = "loading";
          const currentRig = rig;
          const playerId = p.id;
          loadGlbTemplate(modelOpt.file).then((data) => {
            if (rigs.get(playerId) !== currentRig) return;
            if (!data) {
              currentRig.glbState = "failed";
              return;
            }
            const inst = instantiateGlbAvatar(data, 1.95);
            currentRig.bodyGroup.clear();
            currentRig.bodyGroup.add(inst.wrapper);
            currentRig.mixer = inst.mixer;
            currentRig.actions = inst.actions;
            currentRig.activeAnim = inst.actions.idle ? "idle" : null;
            currentRig.glbState = "ready";
          });
        }

        if (rig.mixer) rig.mixer.update(dt);

        const curScale =
          rig.bodyGroup.scale.x +
          (targetScale - rig.bodyGroup.scale.x) * Math.min(1, dt * 6);
        rig.bodyGroup.scale.setScalar(curScale);

        rig.targetX = slot.x;
        rig.targetZ = slot.z;

        const shouldDrop =
          isReveal && (p.lastResult === "drop" || (curAns !== null && p.choice !== curAns));
        const isSafe =
          isReveal && (p.lastResult === "safe" || (curAns !== null && p.choice === curAns));

        if (shouldDrop && !rig.dropped) {
          rig.dropped = true;
          rig.dropDelay = 0.28 + Math.random() * 0.12;
          rig.vy = 1.4;
        }

        if (isSafe && !rig.celebrated) {
          rig.celebrated = true;
          spawnCelebrationBurst(rig.x, rig.y, rig.z);
        }

        if (rig.dropped) {
          switchGlbAnim(rig, "fall");

          if (p.choice === null || p.choice === undefined) {
            const holeTargetX = curAns === 1 ? -HOLE_X : HOLE_X;
            rig.x += (holeTargetX - rig.x) * Math.min(1, dt * 5);
            rig.z += (HOLE_Z - rig.z) * Math.min(1, dt * 5);
          }

          if (rig.dropDelay > 0) {
            rig.dropDelay -= dt;
            rig.bodyGroup.position.y = Math.sin(elapsed * 22 + rig.phase) * 0.06;
          } else {
            rig.bodyGroup.position.y = 0;
            rig.vy -= 16 * dt;
            rig.y += rig.vy * dt;
            rig.rotX += 1.4 * dt;
            rig.rotZ += (rig.phase > 3 ? 1.2 : -1.2) * dt;

            if (!rig.splashed && rig.y <= WATER_Y + 0.15) {
              rig.splashed = true;
              spawnWaterSplash(rig.x, rig.z);
            }

            if (rig.y < WATER_Y - 1.45) {
              rig.y = WATER_Y - 1.45 + Math.sin(elapsed * 3 + rig.phase) * 0.05;
              rig.vy *= 0.2;
            }
          }
          rig.bodyGroup.rotation.set(rig.rotX * 0.4, 0, rig.rotZ * 0.4);
        } else {
          rig.bodyGroup.rotation.set(0, 0, 0);

          const dx = rig.targetX - rig.x;
          const dz = rig.targetZ - rig.z;
          const dist = Math.hypot(dx, dz);

          if (dist > 0.03) {
            const step = Math.min(dist, dt * 4.4);
            rig.x += (dx / dist) * step;
            rig.z += (dz / dist) * step;

            const walkWave = Math.sin(elapsed * 11 + rig.phase);
            switchGlbAnim(rig, "walk");
            rig.bodyGroup.position.y = rig.actions?.walk ? 0 : Math.abs(walkWave) * 0.2;

            const targetYaw = Math.atan2(dx, dz);
            rig.group.rotation.y += (targetYaw - rig.group.rotation.y) * Math.min(1, dt * 8);
          } else if (isSafe) {
            const jump = Math.abs(Math.sin(elapsed * 6.8 + rig.phase));
            rig.bodyGroup.position.y = jump * 0.55;
            rig.bodyGroup.rotation.z = Math.sin(elapsed * 6.8 + rig.phase) * 0.14;
            rig.group.rotation.y += (0 - rig.group.rotation.y) * Math.min(1, dt * 8);
            switchGlbAnim(rig, "happy");
          } else {
            rig.group.rotation.y += (0 - rig.group.rotation.y) * Math.min(1, dt * 7);
            switchGlbAnim(rig, "idle");
            rig.bodyGroup.position.y = rig.actions?.idle
              ? 0
              : Math.sin(elapsed * 2.6 + rig.phase) * 0.04;
          }

          rig.y += (STAGE_TOP_Y - rig.y) * Math.min(1, dt * 7);
        }

        rig.group.position.set(rig.x, rig.y, rig.z);

        const labelEl = labelElsRef.current?.get(p.id);
        if (labelEl) {
          if (rig.splashed) {
            labelEl.style.opacity = "0";
          } else {
            projVec.set(rig.x, rig.y + rig.bodyGroup.position.y + 2.2 * curScale, rig.z);
            projVec.project(camera);
            const sx = (projVec.x * 0.5 + 0.5) * viewW;
            const sy = (-projVec.y * 0.5 + 0.5) * viewH;
            labelEl.style.opacity = "1";
            labelEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
          }
        }
      }

      rigs.forEach((rig, id) => {
        if (!activeIds.has(id)) {
          rig.mixer?.stopAllAction();
          avatarsGroup.remove(rig.group);
          rigs.delete(id);
        }
      });

      for (let i = droplets.length - 1; i >= 0; i--) {
        const d = droplets[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          scene.remove(d.mesh);
          droplets.splice(i, 1);
          continue;
        }
        d.vy -= 17 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        const shrink = 1 - d.life / d.maxLife;
        d.mesh.scale.setScalar(Math.max(0.05, shrink * 1.2));
      }

      for (let i = waterRings.length - 1; i >= 0; i--) {
        const r = waterRings[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          scene.remove(r.mesh);
          (r.mesh.material as THREE.Material).dispose();
          waterRings.splice(i, 1);
          continue;
        }
        const t = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.6 + t * 5.2);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      }

      for (let i = confettiBits.length - 1; i >= 0; i--) {
        const c = confettiBits[i];
        c.life += dt;
        if (c.life >= c.maxLife) {
          scene.remove(c.mesh);
          confettiBits.splice(i, 1);
          continue;
        }
        c.vy -= 4.8 * dt;
        c.vx *= 0.985;
        c.vz *= 0.985;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.rotation.x += c.vrx * dt;
        c.mesh.rotation.y += c.vry * dt;
        c.mesh.rotation.z += c.vrz * dt;
        const remain = 1 - c.life / c.maxLife;
        if (remain < 0.25) c.mesh.scale.setScalar(remain * 4);
      }

      for (let i = sparkleStars.length - 1; i >= 0; i--) {
        const s = sparkleStars[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          scene.remove(s.mesh);
          sparkleStars.splice(i, 1);
          continue;
        }
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.y += 6 * dt;
        const t = s.life / s.maxLife;
        s.mesh.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
      }

      const preset = CAMERA_PRESETS[camModeRef.current];
      camShake = Math.max(0, camShake - dt * 1.4);
      const sx = camShake > 0 ? (Math.random() - 0.5) * camShake : 0;
      const sy = camShake > 0 ? (Math.random() - 0.5) * camShake : 0;
      const revealZoom = isReveal ? 0.93 : 1;

      const targetY = preset.y * camZoomOut * revealZoom;
      const targetZ = preset.z * camZoomOut * revealZoom;

      camera.position.x += (Math.sin(elapsed * 0.35) * 0.35 + sx - camera.position.x) * 0.08;
      camera.position.y += (targetY + sy - camera.position.y) * 0.08;
      camera.position.z += (targetZ - camera.position.z) * 0.08;
      curLookY += (preset.lookY - curLookY) * 0.08;
      curLookZ += (preset.lookZ - curLookZ) * 0.08;
      camera.lookAt(0, curLookY, curLookZ);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      rigs.forEach((rig) => rig.mixer?.stopAllAction());
      droplets.forEach((d) => scene.remove(d.mesh));
      waterRings.forEach((r) => {
        scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
      });
      confettiBits.forEach((c) => scene.remove(c.mesh));
      sparkleStars.forEach((s) => scene.remove(s.mesh));
      poolTileTex.dispose();
      waterTex.dispose();
      redTex.dispose();
      blueTex.dispose();
      dropletGeo.dispose();
      dropletMatWhite.dispose();
      dropletMatCyan.dispose();
      ringGeo.dispose();
      confettiGeo.dispose();
      confettiMats.forEach((m) => m.dispose());
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[380px] sm:min-h-[480px] rounded-3xl overflow-hidden shadow-2xl border-2 border-white/25 bg-sky-500"
    >
      <style>{`
        @keyframes gainPop {
          0% { transform: translateY(8px) scale(0.75); opacity: 0; }
          25% { transform: translateY(-4px) scale(1.12); opacity: 1; }
          100% { transform: translateY(-14px) scale(1); opacity: 1; }
        }
        .gain-pop {
          animation: gainPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* 우측 상단 카메라 앵글 전환 버튼 */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-slate-950/75 border border-white/15 backdrop-blur-md">
        {(
          [
            { key: "front", label: "🎥 Front" },
            { key: "mid", label: "Mid" },
            { key: "top", label: "Top" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setCamMode(item.key)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
              camMode === item.key
                ? "bg-cyan-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 3D 아바타 머리 위 이름표 + 누적 점수 + 리액션 말풍선 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {players.map((p) => {
          const isLeader = topScore > 0 && (p.score || 0) === topScore;
          const isSafe = status === "reveal" && p.lastResult === "safe";
          const isDrop = status === "reveal" && p.lastResult === "drop";
          return (
            <div
              key={p.id}
              ref={(el) => {
                if (!labelElsRef.current) labelElsRef.current = new Map();
                if (el) labelElsRef.current.set(p.id, el);
                else labelElsRef.current.delete(p.id);
              }}
              style={{ opacity: 0 }}
              className="absolute top-0 left-0 flex flex-col items-center will-change-transform transition-opacity duration-200"
            >
              {isDrop && (
                <span className="mb-1 px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-sm font-black shadow-lg animate-bounce">
                  😱💦
                </span>
              )}
              {isSafe && p.lastGained > 0 && (
                <span className="gain-pop mb-1 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 text-xs font-black shadow-lg border border-white">
                  🥳 +{p.lastGained}
                </span>
              )}

              <div
                className={`rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-1 whitespace-nowrap ${
                  players.length > 8 ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
                } ${
                  isSafe
                    ? "bg-emerald-950/90 border-amber-300 ring-2 ring-amber-300/60"
                    : "bg-slate-950/85 border-white/20"
                }`}
              >
                {isLeader && <span className="leading-none">👑</span>}
                <span className="text-white font-extrabold">{p.name}</span>
                <span className="px-1 py-0.5 rounded-md bg-amber-400/20 text-amber-300 text-[10px] font-black leading-none">
                  {p.score ?? 0}
                </span>
                {(p.streak || 0) >= 2 && (
                  <span className="text-[10px] font-black text-orange-300 leading-none">
                    🔥{p.streak}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {players.length === 0 && status === "waiting" && (
        <div className="pointer-events-none absolute bottom-5 inset-x-0 flex justify-center z-10">
          <span className="px-4 py-1.5 rounded-full bg-slate-950/80 border border-white/15 text-white text-xs font-bold backdrop-blur-sm">
            Waiting for players to join...
          </span>
        </div>
      )}
    </div>
  );
}