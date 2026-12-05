"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { AGENTS, statusLabel, type AgentId, type AgentStatus } from "@/config/agents";
import { VoxelCharacter } from "./VoxelCharacter";
import { Workstation } from "./Workstation";

export interface OfficeAgentState { id: AgentId; name?: string; status: AgentStatus }

interface SceneProps {
  agents: OfficeAgentState[];
  selected: AgentId | null;
  onSelect: (id: AgentId | null) => void;
  calm: boolean;
  lowPower: boolean;
}

function useControlsTarget() {
  return useRef<any>(null);
}

/** Smoothly flies the camera to the selected character, then hands control back to the user. */
function CameraRig({ selected, controls }: { selected: AgentId | null; controls: React.RefObject<any> }) {
  const { camera } = useThree();
  const anim = useRef({ active: false, pos: new THREE.Vector3(), target: new THREE.Vector3() });
  useEffect(() => {
    const a = anim.current;
    if (selected) {
      const m = AGENTS.find((x) => x.id === selected)!;
      const seat = new THREE.Vector3(m.desk.x + 0.78 * Math.sin(m.desk.rot), 1.25, m.desk.z + 0.78 * Math.cos(m.desk.rot));
      const facing = new THREE.Vector3(-Math.sin(m.desk.rot), 0, -Math.cos(m.desk.rot));
      a.target.copy(seat);
      a.pos.copy(seat).addScaledVector(facing, 2.7).add(new THREE.Vector3(0.9, 1.1, 0));
    } else {
      a.target.set(0, 0.6, 0.2);
      a.pos.set(0, 9.5, 11.5);
    }
    a.active = true;
    const t = setTimeout(() => { a.active = false; }, 1800);
    return () => clearTimeout(t);
  }, [selected]);
  useFrame((_, delta) => {
    const a = anim.current;
    if (!a.active || !controls.current) return;
    camera.position.lerp(a.pos, 1 - Math.exp(-4 * delta));
    controls.current.target.lerp(a.target, 1 - Math.exp(-4 * delta));
    controls.current.update();
  });
  return null;
}

/** Room colours per theme (furniture & characters stay monochrome in both). */
const ROOM = {
  dark: { bg: "#080808", floor: "#0f0f0f", grid: "#1c1c1c", wall: "#121212", window: "#1a1a1a", windowGlow: "#2b2b2b", side: "#111111", logo: "#ffffff", logoGlow: "#ffffff", rug: "#141414", ground: "#0a0a0a", shadow: 0.5 },
  light: { bg: "#ececec", floor: "#d6d6d6", grid: "#c4c4c4", wall: "#e2e2e2", window: "#f7f7f7", windowGlow: "#d0d0d0", side: "#dadada", logo: "#111111", logoGlow: "#000000", rug: "#c2c2c2", ground: "#9a9a9a", shadow: 0.35 },
} as const;
type RoomPalette = (typeof ROOM)[keyof typeof ROOM];

function Room({ lowPower, c }: { lowPower: boolean; c: RoomPalette }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 14]} />
        <meshStandardMaterial color={c.floor} roughness={0.95} />
      </mesh>
      {/* voxel floor tiles */}
      {!lowPower && Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-8 + i * 2, 0.002, 0]}>
          <planeGeometry args={[0.02, 14]} />
          <meshBasicMaterial color={c.grid} />
        </mesh>
      ))}
      {!lowPower && Array.from({ length: 7 }).map((_, i) => (
        <mesh key={`z${i}`} rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[0, 0.002, -6 + i * 2]}>
          <planeGeometry args={[0.02, 18]} />
          <meshBasicMaterial color={c.grid} />
        </mesh>
      ))}
      {/* back wall with windows */}
      <mesh position={[0, 2, -6]} receiveShadow>
        <boxGeometry args={[18, 4, 0.2]} />
        <meshStandardMaterial color={c.wall} />
      </mesh>
      {[-6, -2, 2, 6].map((x) => (
        <mesh key={x} position={[x, 2.3, -5.88]}>
          <planeGeometry args={[2.6, 1.6]} />
          <meshStandardMaterial color={c.window} emissive={c.windowGlow} emissiveIntensity={0.8} />
        </mesh>
      ))}
      <mesh position={[-9, 2, 0]} receiveShadow>
        <boxGeometry args={[0.2, 4, 14]} />
        <meshStandardMaterial color={c.side} />
      </mesh>
      {/* logo panel */}
      <mesh position={[0, 3.45, -5.88]}>
        <planeGeometry args={[3.4, 0.4]} />
        <meshStandardMaterial color={c.logo} emissive={c.logoGlow} emissiveIntensity={0.25} />
      </mesh>
      {/* plants */}
      {[[-7.8, -4.8], [7.8, -4.8], [-7.8, 4.8]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.25, 0]} castShadow><boxGeometry args={[0.5, 0.5, 0.5]} /><meshStandardMaterial color="#1d1d1d" /></mesh>
          <mesh position={[0, 0.8, 0]} castShadow><boxGeometry args={[0.6, 0.6, 0.6]} /><meshStandardMaterial color="#3d3d3d" /></mesh>
          <mesh position={[0.1, 1.25, -0.05]} castShadow><boxGeometry args={[0.4, 0.4, 0.4]} /><meshStandardMaterial color="#4a4a4a" /></mesh>
        </group>
      ))}
      {/* center rug + coffee table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0.2]} receiveShadow>
        <planeGeometry args={[9.5, 1.2]} />
        <meshStandardMaterial color={c.rug} />
      </mesh>
    </group>
  );
}

function Station({ meta, state, selected, onSelect, calm, index, showLabel }: { meta: (typeof AGENTS)[number]; state?: OfficeAgentState; selected: boolean; onSelect: (id: AgentId) => void; calm: boolean; index: number; showLabel: boolean }) {
  const status = state?.status ?? "IDLE";
  const [hover, setHover] = useState(false);
  useEffect(() => { document.body.style.cursor = hover ? "pointer" : ""; return () => { document.body.style.cursor = ""; }; }, [hover]);
  const busy = ["TYPING", "WORKING", "TESTING", "READING", "THINKING"].includes(status);
  return (
    <group position={[meta.desk.x, 0, meta.desk.z]} rotation={[0, meta.desk.rot, 0]}
      onClick={(e) => { e.stopPropagation(); onSelect(meta.id); }}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      <Workstation agentId={meta.id} status={status} />
      <VoxelCharacter meta={meta} status={status} talking={selected} mode="seated" wander seatPosition={[0, 0, 0.78]} calm={calm} index={index} />
      {(hover || selected) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0.5]}>
          <ringGeometry args={[1.05, 1.12, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} />
        </mesh>
      )}
      {showLabel && <Html position={[0, 2.35, 0.78]} center distanceFactor={9} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className={`whitespace-nowrap rounded-md border px-2 py-1 font-mono text-[11px] font-semibold tracking-wider shadow-lg transition-colors ${
          status === "ERROR" ? "border-danger-line bg-danger-bg text-danger" : busy ? "border-fg bg-fg text-bg" : "border-line-2 bg-input/90 text-fg"}`}>
          {busy && <span className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-bg align-middle" />}
          {statusLabel(meta, status, state?.name)}
        </div>
      </Html>}
    </group>
  );
}

function SceneContent({ agents, selected, onSelect, calm, lowPower, theme }: SceneProps & { theme: "dark" | "light" }) {
  const c = ROOM[theme];
  const controls = useControlsTarget();
  const map = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  // mount DOM labels after the first rendered frames so drei <Html> always finds the canvas container
  const [showLabels, setShowLabels] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShowLabels(true), 120); return () => clearTimeout(t); }, []);
  return (
    <>
      <color attach="background" args={[c.bg]} />
      <fog attach="fog" args={[c.bg, 14, 30]} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#ffffff", c.ground, theme === "light" ? 0.6 : 0.35]} />
      <directionalLight position={[6, 10, 6]} intensity={1.6} castShadow={!lowPower} shadow-mapSize={[1024, 1024]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={10} shadow-camera-bottom={-10} shadow-bias={-0.0005} />
      <pointLight position={[0, 3.5, 0]} intensity={8} distance={12} color="#ffffff" />
      <Room lowPower={lowPower} c={c} />
      {AGENTS.map((m, i) => (
        <Station key={m.id} meta={m} state={map.get(m.id)} selected={selected === m.id} onSelect={onSelect} calm={calm} index={i} showLabel={showLabels} />
      ))}
      {!lowPower && <ContactShadows position={[0, 0.005, 0]} opacity={c.shadow} scale={20} blur={2.2} far={4} resolution={512} />}
      <OrbitControls ref={controls} makeDefault enablePan={false} enableZoom={false} minDistance={3} maxDistance={18} maxPolarAngle={Math.PI / 2.15} minPolarAngle={0.35} target={[0, 0.6, 0.2]} />
      <CameraRig selected={selected} controls={controls} />
    </>
  );
}

/** Caps rendering at ~30fps on low-power devices (frameloop="demand" + manual invalidation). */
function FrameLimiter({ fps }: { fps: number }) {
  const { invalidate } = useThree();
  useEffect(() => {
    const id = setInterval(() => invalidate(), 1000 / fps);
    return () => clearInterval(id);
  }, [fps, invalidate]);
  return null;
}

export default function OfficeScene(props: Omit<SceneProps, "lowPower" | "calm"> & { className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const { resolved } = useTheme();
  const [visible, setVisible] = useState(true);
  const [env, setEnv] = useState({ lowPower: false, calm: false });
  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 768px)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setEnv({ lowPower: mobile, calm });
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.01 });
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={wrap} className={props.className ?? "h-full w-full"}>
      <Canvas
        shadows={!env.lowPower}
        dpr={env.lowPower ? [1, 1.25] : [1, 1.75]}
        frameloop={!visible ? "never" : env.lowPower ? "demand" : "always"}
        camera={{ position: [0, 9.5, 11.5], fov: 42, near: 0.1, far: 60 }}
        gl={{ antialias: !env.lowPower, powerPreference: "high-performance" }}
        onPointerMissed={() => props.onSelect(null)}
      >
        {env.lowPower && visible && <FrameLimiter fps={30} />}
        <Suspense fallback={null}>
          <SceneContent {...props} lowPower={env.lowPower} calm={env.calm} theme={resolved} />
        </Suspense>
      </Canvas>
    </div>
  );
}
