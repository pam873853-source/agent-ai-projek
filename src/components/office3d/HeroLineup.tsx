"use client";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { AGENTS, type AgentStatus } from "@/config/agents";
import { VoxelCharacter } from "./VoxelCharacter";

function Rig({ calm, light }: { calm: boolean; light: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    g.current.rotation.y = calm ? 0 : Math.sin(t * 0.25) * 0.25;
    s.camera.position.x = THREE.MathUtils.lerp(s.camera.position.x, s.pointer.x * 0.8, 0.05);
    s.camera.position.y = THREE.MathUtils.lerp(s.camera.position.y, 1.6 + s.pointer.y * 0.3, 0.05);
    // fit the 6-wide lineup to the viewport width on any aspect ratio
    const cam = s.camera as THREE.PerspectiveCamera;
    const fitZ = 3.6 / (Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect) + 0.6;
    s.camera.position.z = THREE.MathUtils.lerp(s.camera.position.z, Math.max(6.2, fitZ), 0.1);
    s.camera.lookAt(0, 0.9, 0);
  });
  const poses: AgentStatus[] = ["TYPING", "THINKING", "IDLE", "WORKING", "SUCCESS", "TESTING"];
  return (
    <group ref={g}>
      {AGENTS.map((a, i) => {
        const x = (i - 2.5) * 1.05;
        return (
          <group key={a.id} position={[x, 0, Math.abs(i - 2.5) * 0.25]} rotation={[0, Math.PI - x * 0.08, 0]}>
            <VoxelCharacter meta={a} status={poses[i]} mode="standing" calm={calm} index={i} />
            <mesh position={[0, -0.03, 0]} receiveShadow>
              <boxGeometry args={[0.8, 0.06, 0.8]} />
              <meshStandardMaterial color={light ? "#cfcfcf" : "#161616"} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Hero visual: the six voxel workers standing on pedestals (decorative poses; live status lives in the office). */
export default function HeroLineup() {
  const ref = useRef<HTMLDivElement>(null);
  const { resolved } = useTheme();
  const [visible, setVisible] = useState(true);
  const [env, setEnv] = useState({ low: false, calm: false });
  useEffect(() => {
    setEnv({ low: window.matchMedia("(max-width: 768px)").matches, calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="h-full w-full" aria-label="Enam karakter AI 3D" role="img">
      <Canvas shadows={!env.low} dpr={env.low ? [1, 1.25] : [1, 1.75]} frameloop={visible ? "always" : "never"} camera={{ position: [0, 1.6, 6.2], fov: 38 }}>
        <ambientLight intensity={resolved === "light" ? 0.8 : 0.5} />
        <directionalLight position={[3, 6, 5]} intensity={1.8} castShadow={!env.low} shadow-mapSize={[1024, 1024]} />
        <pointLight position={[-4, 3, 2]} intensity={6} distance={10} />
        <Rig calm={env.calm} light={resolved === "light"} />
      </Canvas>
    </div>
  );
}
