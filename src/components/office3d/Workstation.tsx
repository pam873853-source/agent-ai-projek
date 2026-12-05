"use client";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AgentId, AgentStatus } from "@/config/agents";

function B({ s, p, c, e, ei = 0.7, r }: { s: [number, number, number]; p: [number, number, number]; c: string; e?: string; ei?: number; r?: [number, number, number] }) {
  return (
    <mesh position={p} rotation={r} castShadow receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.8} emissive={e ?? "#000"} emissiveIntensity={e ? ei : 0} />
    </mesh>
  );
}

/** Animated monitor: emissive "content lines" grow/shrink only while the agent is actually busy. */
function Monitor({ position, rotation = [0, 0, 0], width = 0.62, active, variant = "code", big }: { position: [number, number, number]; rotation?: [number, number, number]; width?: number; active: boolean; variant?: "code" | "debug" | "design" | "server" | "chat" | "test"; big?: boolean }) {
  const lines = useRef<THREE.Group>(null);
  const cube = useRef<THREE.Mesh>(null);
  const h = big ? 0.44 : 0.38;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    lines.current?.children.forEach((c, i) => {
      const base = 0.25 + ((i * 37) % 60) / 100;
      const target = active ? base * (0.6 + 0.4 * Math.abs(Math.sin(t * 2 + i))) : base * 0.6;
      c.scale.x = THREE.MathUtils.lerp(c.scale.x, target, 0.1);
      c.position.x = -width / 2 + 0.05 + (c.scale.x * (width - 0.1)) / 2;
    });
    if (cube.current) { cube.current.rotation.y = t * (active ? 1.2 : 0.3); cube.current.rotation.x = t * 0.4; }
  });
  const n = variant === "chat" ? 4 : 7;
  return (
    <group position={position} rotation={rotation}>
      <B s={[0.06, 0.22, 0.06]} p={[0, -h / 2 - 0.08, 0.04]} c="#1a1a1a" />
      <B s={[0.24, 0.02, 0.16]} p={[0, -h / 2 - 0.19, 0.04]} c="#1a1a1a" />
      <B s={[width, h, 0.04]} p={[0, 0, 0]} c="#0e0e0e" />
      <mesh position={[0, 0, -0.021]}>
        <planeGeometry args={[width - 0.04, h - 0.04]} />
        <meshStandardMaterial color="#141414" emissive={active ? "#2a2a2a" : "#101010"} emissiveIntensity={1} side={THREE.DoubleSide} />
      </mesh>
      <group ref={lines} position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
        {Array.from({ length: n }).map((_, i) => (
          <mesh key={i} position={[0, h / 2 - 0.06 - i * ((h - 0.1) / n), 0]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[width - 0.1, variant === "chat" ? 0.05 : 0.022]} />
            <meshBasicMaterial color={variant === "debug" && i === 3 ? "#ff8a8a" : variant === "test" && i % 2 === 0 ? "#ffffff" : "#bdbdbd"} transparent opacity={active ? 0.9 : 0.35} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
      {variant === "design" && (
        <mesh ref={cube} position={[width / 4, 0, -0.09]}>
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          <meshStandardMaterial color="#ffffff" emissive="#888888" wireframe />
        </mesh>
      )}
    </group>
  );
}

function ServerRack({ position, active }: { position: [number, number, number]; active: boolean }) {
  const leds = useRef<THREE.Group>(null);
  useFrame((s) => {
    leds.current?.children.forEach((c, i) => {
      const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = active ? (Math.sin(s.clock.elapsedTime * (6 + i) + i) > 0 ? 1.4 : 0.2) : 0.3;
    });
  });
  return (
    <group position={position}>
      <B s={[0.5, 1.5, 0.5]} p={[0, 0.75, 0]} c="#101010" />
      {[0, 1, 2, 3, 4].map((i) => <B key={i} s={[0.44, 0.2, 0.02]} p={[0, 0.3 + i * 0.26, -0.26]} c="#1c1c1c" />)}
      <group ref={leds}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0.15, 0.3 + i * 0.26, -0.275]}>
            <boxGeometry args={[0.04, 0.04, 0.01]} />
            <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Chair() {
  return (
    <group>
      <B s={[0.56, 0.08, 0.52]} p={[0, 0.46, 0]} c="#1b1b1b" />
      <B s={[0.56, 0.62, 0.08]} p={[0, 0.8, 0.27]} c="#1b1b1b" />
      <B s={[0.06, 0.4, 0.06]} p={[0, 0.22, 0]} c="#2a2a2a" />
      <B s={[0.5, 0.04, 0.06]} p={[0, 0.03, 0]} c="#2a2a2a" />
      <B s={[0.06, 0.04, 0.5]} p={[0, 0.03, 0]} c="#2a2a2a" />
    </group>
  );
}

export function Workstation({ agentId, status }: { agentId: AgentId; status: AgentStatus }) {
  const active = ["TYPING", "WORKING", "TESTING", "READING", "THINKING"].includes(status);
  const round = agentId === "kelly";
  return (
    <group>
      {/* desk */}
      {round ? (
        <mesh position={[0, 0.76, -0.15]} castShadow receiveShadow>
          <cylinderGeometry args={[0.95, 0.95, 0.06, 8]} />
          <meshStandardMaterial color="#1e1e1e" roughness={0.7} />
        </mesh>
      ) : (
        <B s={[1.7, 0.06, 0.85]} p={[0, 0.76, -0.1]} c="#1e1e1e" />
      )}
      {round ? <B s={[0.2, 0.74, 0.2]} p={[0, 0.37, -0.15]} c="#141414" /> : (<>
        <B s={[0.06, 0.74, 0.75]} p={[-0.8, 0.37, -0.1]} c="#141414" />
        <B s={[0.06, 0.74, 0.75]} p={[0.8, 0.37, -0.1]} c="#141414" />
      </>)}
      {/* keyboard */}
      <B s={[0.5, 0.025, 0.16]} p={[0, 0.8, 0.12]} c="#2b2b2b" />
      <B s={[0.07, 0.025, 0.1]} p={[0.38, 0.8, 0.14]} c="#2b2b2b" />

      {agentId === "raka" && (<>
        <Monitor position={[0, 1.15, -0.35]} active={active} variant="code" />
        <group position={[-0.55, 0.79, 0]}>
          <B s={[0.42, 0.02, 0.28]} p={[0, 0, 0]} c="#2e2e2e" />
          <B s={[0.42, 0.28, 0.02]} p={[0, 0.14, -0.14]} c="#2e2e2e" r={[-0.25, 0, 0]} />
          <mesh position={[0, 0.14, -0.125]} rotation={[-0.25, 0, 0]}>
            <planeGeometry args={[0.38, 0.24]} />
            <meshStandardMaterial color="#111" emissive={active ? "#3a3a3a" : "#111"} emissiveIntensity={1} />
          </mesh>
        </group>
        <B s={[0.1, 0.12, 0.1]} p={[0.6, 0.85, 0.05]} c="#e8e8e8" />
      </>)}
      {agentId === "liana" && (<>
        <Monitor position={[-0.36, 1.15, -0.33]} rotation={[0, 0.2, 0]} active={active} variant="debug" />
        <Monitor position={[0.36, 1.15, -0.33]} rotation={[0, -0.2, 0]} active={active} variant="code" />
      </>)}
      {agentId === "misel" && (<>
        <Monitor position={[0.1, 1.18, -0.35]} active={active} variant="design" width={0.8} big />
        <B s={[0.36, 0.02, 0.26]} p={[-0.55, 0.8, 0.08]} c="#0c0c0c" r={[0, 0.3, 0]} />
        <B s={[0.3, 0.005, 0.2]} p={[-0.55, 0.815, 0.08]} c="#3a3a3a" e={active ? "#555" : undefined} r={[0, 0.3, 0]} />
        <B s={[0.015, 0.015, 0.2]} p={[-0.4, 0.83, 0.12]} c="#ffffff" r={[0, 0.6, 0]} />
      </>)}
      {agentId === "bima" && (<>
        <Monitor position={[-0.52, 1.12, -0.3]} rotation={[0, 0.3, 0]} width={0.5} active={active} variant="server" />
        <Monitor position={[0, 1.15, -0.36]} width={0.55} active={active} variant="code" />
        <Monitor position={[0.52, 1.12, -0.3]} rotation={[0, -0.3, 0]} width={0.5} active={active} variant="server" />
        <ServerRack position={[1.3, 0, -0.3]} active={active} />
        <ServerRack position={[1.85, 0, -0.3]} active={active} />
      </>)}
      {agentId === "kelly" && (<>
        <Monitor position={[0, 1.15, -0.55]} active={active} variant="chat" width={0.7} />
        <B s={[0.16, 0.2, 0.16]} p={[0.6, 0.89, -0.3]} c="#151515" />
        <mesh position={[0.6, 1.05, -0.3]}><sphereGeometry args={[0.08, 8, 8]} /><meshStandardMaterial color="#fff" emissive="#fff" emissiveIntensity={active ? 1.2 : 0.3} /></mesh>
      </>)}
      {agentId === "dimas" && (<>
        <Monitor position={[-0.3, 1.15, -0.33]} rotation={[0, 0.15, 0]} active={active} variant="test" />
        <Monitor position={[0.42, 1.12, -0.3]} rotation={[0, -0.25, 0]} width={0.45} active={active} variant="code" />
        <group position={[-0.62, 0.8, 0.1]} rotation={[0, 0.3, 0]}>
          <B s={[0.24, 0.015, 0.32]} p={[0, 0, 0]} c="#2a2a2a" />
          <B s={[0.2, 0.005, 0.28]} p={[0, 0.01, 0]} c="#eeeeee" />
          {[0, 1, 2, 3].map((i) => <B key={i} s={[0.03, 0.006, 0.03]} p={[-0.06, 0.016, -0.09 + i * 0.06]} c="#111" />)}
          {[0, 1, 2, 3].map((i) => <B key={`l${i}`} s={[0.09, 0.006, 0.012]} p={[0.03, 0.016, -0.09 + i * 0.06]} c="#777" />)}
        </group>
      </>)}

      <group position={[0, 0, 0.78]}><Chair /></group>
    </group>
  );
}
