import * as THREE from "three";
import { GlbAnimActions, GlbAnimKey } from "@/lib/trapdoorGlbLoader";
import { DEFAULT_AVATAR, TrapdoorPlayer } from "@/components/TrapdoorAvatar";

export interface GlbAvatarRig {
  id: string;
  signature: string;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  x: number;
  y: number;
  z: number;
  vy: number;
  targetX: number;
  targetZ: number;
  phase: number;
  dropDelay: number;
  dropped: boolean;
  splashed: boolean;
  celebrated: boolean;
  rotX: number;
  rotZ: number;
  glbState: "none" | "loading" | "ready" | "failed";
  mixer?: THREE.AnimationMixer;
  actions?: GlbAnimActions;
  activeAnim?: GlbAnimKey | null;
}

export function getAvatarSignature(player: TrapdoorPlayer): string {
  const av = player.avatar || DEFAULT_AVATAR;
  return av.model || "char1";
}

export function createGlbPlayerRig(
  player: TrapdoorPlayer,
  startX: number,
  startZ: number,
  stageTopY: number
): GlbAvatarRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  // .glb 로딩 전 0.2초 동안만 보이는 심플한 로딩 구체
  const placeholder = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 16, 16),
    new THREE.MeshStandardMaterial({
      color: "#bae6fd",
      transparent: true,
      opacity: 0.65,
    })
  );
  placeholder.position.y = 0.6;
  bodyGroup.add(placeholder);

  group.position.set(startX, stageTopY, startZ);

  return {
    id: player.id,
    signature: getAvatarSignature(player),
    group,
    bodyGroup,
    x: startX,
    y: stageTopY,
    z: startZ,
    vy: 0,
    targetX: startX,
    targetZ: startZ,
    phase: Math.random() * Math.PI * 2,
    dropDelay: 0,
    dropped: false,
    splashed: false,
    celebrated: false,
    rotX: 0,
    rotZ: 0,
    glbState: "none",
  };
}