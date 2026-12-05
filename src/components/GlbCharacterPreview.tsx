"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { MODEL_OPTIONS } from "@/components/TrapdoorAvatar";
import {
  instantiateGlbAvatar,
  loadGlbTemplate,
  switchGlbAnim,
} from "@/lib/trapdoorGlbLoader";

interface Props {
  modelId: string;
  className?: string;
  transparent?: boolean;
  celebrate?: boolean;
}

export default function GlbCharacterPreview({
  modelId,
  className = "w-full h-52 rounded-2xl bg-gradient-to-b from-sky-900/60 to-slate-900 border border-white/10",
  transparent = false,
  celebrate = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0, 1.35, 3.7);
    camera.lookAt(0, 0.95, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight("#ffffff", "#94a3b8", 1.35);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight("#fffbeb", 1.55);
    keyLight.position.set(3, 6, 5);
    scene.add(keyLight);

    // 일반 미리보기 모드에서만 바닥 받침대 표시
    if (!transparent) {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.0, 0.12, 32),
        new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.3 })
      );
      ped.position.y = -0.06;
      scene.add(ped);
    }

    const root = new THREE.Group();
    scene.add(root);

    let mixer: THREE.AnimationMixer | undefined;
    let disposed = false;

    const resize = () => {
      const w = Math.max(96, container.clientWidth);
      const h = Math.max(96, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const modelOpt =
      MODEL_OPTIONS.find((m) => m.id === modelId) || MODEL_OPTIONS[0];
    setStatus("loading");

    loadGlbTemplate(modelOpt.file).then((data) => {
      if (disposed) return;
      if (!data) {
        setStatus("missing");
        return;
      }
      const inst = instantiateGlbAvatar(data, 1.85);
      root.clear();
      root.add(inst.wrapper);
      mixer = inst.mixer;
      if (celebrate && inst.actions) {
        switchGlbAnim({ actions: inst.actions, activeAnim: null }, "happy");
      }
      setStatus("ready");
    });

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      if (mixer) mixer.update(dt);

      if (celebrate) {
        // 시상대에서는 정면을 보며 살짝 좌우 흔들림 + 기쁨 점프
        root.rotation.y = Math.sin(elapsed * 2.2) * 0.35;
        root.position.y = Math.abs(Math.sin(elapsed * 5.2)) * 0.22;
      } else {
        root.rotation.y += dt * 0.75;
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      mixer?.stopAllAction();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [modelId, transparent, celebrate]);

  return (
    <div ref={containerRef} className={`relative overflow-hidden ${className}`}>
      {status === "loading" && !transparent && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-cyan-300">
          3D 캐릭터 불러오는 중...
        </div>
      )}
      {status === "missing" && !transparent && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-xs font-bold text-amber-300">
            모델 파일이 없습니다
          </span>
          <span className="text-[11px] text-slate-400 mt-1">
            public/models/{modelId}.glb 파일을 넣어주세요
          </span>
        </div>
      )}
    </div>
  );
}