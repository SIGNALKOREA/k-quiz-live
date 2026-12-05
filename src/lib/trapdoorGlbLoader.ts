import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

export type GlbAnimKey = "idle" | "walk" | "happy" | "fall";

export interface GlbAnimActions {
  idle?: THREE.AnimationAction;
  walk?: THREE.AnimationAction;
  happy?: THREE.AnimationAction;
  fall?: THREE.AnimationAction;
}

export interface LoadedGlbData {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

type LoadedGlbPromise = Promise<LoadedGlbData | null>;

const loader = new GLTFLoader();
const glbCache = new Map<string, LoadedGlbPromise>();

export function loadGlbTemplate(url: string): LoadedGlbPromise {
  const existing = glbCache.get(url);
  if (existing) return existing;

  const task: LoadedGlbPromise = new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => {
        resolve({
          scene: gltf.scene,
          animations: gltf.animations || [],
        });
      },
      undefined,
      () => resolve(null)
    );
  });

  glbCache.set(url, task);
  return task;
}

function findClip(
  clips: THREE.AnimationClip[],
  pattern: RegExp
): THREE.AnimationClip | undefined {
  return clips.find((c) => pattern.test(c.name));
}

export function instantiateGlbAvatar(
  data: LoadedGlbData,
  targetHeight = 1.95
) {
  const wrapper = new THREE.Group();
  const cloned = cloneSkinned(data.scene);

  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });

  // 발바닥 y=0, 키 targetHeight로 자동 정규화
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  cloned.scale.setScalar(scale);
  cloned.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale
  );

  // 모델이 뒤를 보고 있다면 아래 주석을 해제하세요.
  // wrapper.rotation.y = Math.PI;

  wrapper.add(cloned);

  let mixer: THREE.AnimationMixer | undefined;
  const actions: GlbAnimActions = {};

  if (data.animations.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);

    const idleClip =
      findClip(data.animations, /idle|stand|breath|static/i) || data.animations[0];
    const walkClip = findClip(data.animations, /walk|run|sprint|move|jog/i);
    const happyClip = findClip(
      data.animations,
      /jump|cheer|wave|dance|victory|yes|celebrate|emoter/i
    );
    const fallClip = findClip(data.animations, /fall|die|death|hit|no|panic|flop/i);

    if (idleClip) actions.idle = mixer.clipAction(idleClip);
    if (walkClip) actions.walk = mixer.clipAction(walkClip);
    if (happyClip) actions.happy = mixer.clipAction(happyClip);
    if (fallClip) actions.fall = mixer.clipAction(fallClip);

    if (actions.idle) actions.idle.play();
  }

  return { wrapper, mixer, actions };
}

export function switchGlbAnim(
  rig: { actions?: GlbAnimActions; activeAnim?: GlbAnimKey | null },
  next: GlbAnimKey
) {
  if (!rig.actions) return;
  const nextAction = rig.actions[next] || rig.actions.idle;
  if (!nextAction) return;

  const targetKey: GlbAnimKey = rig.actions[next] ? next : "idle";
  if (rig.activeAnim === targetKey) return;

  const prevAction = rig.activeAnim ? rig.actions[rig.activeAnim] : undefined;
  if (prevAction && prevAction !== nextAction) {
    prevAction.fadeOut(0.16);
  }
  nextAction.reset().fadeIn(0.16).play();
  rig.activeAnim = targetKey;
}