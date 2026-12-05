"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AgentMeta, AgentStatus } from "@/config/agents";

/**
 * Voxel character built entirely from Three.js box geometry (no static sprite).
 * Animations: idle, typing, walking, talking, thinking, working, testing, success, error.
 */

export type CharacterMode = "seated" | "standing";

interface Props {
  meta: AgentMeta;
  status: AgentStatus;
  talking?: boolean;
  mode?: CharacterMode;
  /** when true the character performs periodic walking loops while idle (office only) */
  wander?: boolean;
  seatPosition?: [number, number, number];
  calm?: boolean;
  index?: number;
}

function Box({ size, position, color, emissive, castShadow = true }: { size: [number, number, number]; position: [number, number, number]; color: string; emissive?: string; castShadow?: boolean }) {
  return (
    <mesh position={position} castShadow={castShadow} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.85} metalness={0.05} emissive={emissive ?? "#000000"} emissiveIntensity={emissive ? 0.6 : 0} />
    </mesh>
  );
}

export function VoxelCharacter({ meta, status, talking, mode = "seated", wander, seatPosition = [0, 0, 0], calm, index = 0 }: Props) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Mesh>(null);
  const dots = useRef<THREE.Group>(null);
  const walkState = useRef({ blend: 0, angle: 0 });
  const p = meta.palette;
  const female = meta.gender === "female";
  const phase = useMemo(() => index * 1.7, [index]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + phase;
    const speed = calm ? 0.25 : 1;
    const busy = ["TYPING", "WORKING", "TESTING", "READING", "THINKING"].includes(status);
    const ws = walkState.current;

    // ---- walking loop (only when idle in the office) ----
    const cycle = (t % 26) / 26;
    const wantWalk = !!wander && !calm && !talking && status === "IDLE" && cycle > 0.55 && cycle < 0.85;
    ws.blend = THREE.MathUtils.damp(ws.blend, wantWalk ? 1 : 0, 3, delta);
    if (wantWalk) ws.angle += delta * 0.9;

    const seated = mode === "seated" && ws.blend < 0.5 && status !== "SUCCESS";
    const walking = ws.blend > 0.05;

    if (root.current) {
      const [sx, sy, sz] = seatPosition;
      const r = 0.9;
      const wx = sx + Math.sin(ws.angle) * r * ws.blend;
      const wz = sz + 0.9 * ws.blend + (1 - Math.cos(ws.angle)) * 0.5 * ws.blend;
      root.current.position.set(wx, THREE.MathUtils.damp(root.current.position.y, seated ? sy - 0.1 : sy, 6, delta), wz);
      const dx = Math.cos(ws.angle) * r, dz = Math.sin(ws.angle) * 0.5;
      const targetRot = Math.atan2(-dx, -dz);
      root.current.rotation.y = THREE.MathUtils.damp(root.current.rotation.y, walking && ws.blend > 0.5 ? targetRot : 0, 5, delta);
    }

    // ---- legs ----
    const legSwing = walking ? Math.sin(t * 8) * 0.6 * ws.blend : 0;
    const legBase = seated ? Math.PI / 2 : 0;
    if (legL.current) legL.current.rotation.x = THREE.MathUtils.damp(legL.current.rotation.x, legBase + legSwing, 10, delta);
    if (legR.current) legR.current.rotation.x = THREE.MathUtils.damp(legR.current.rotation.x, legBase - legSwing, 10, delta);

    // ---- body breathing / bounce ----
    if (body.current) {
      let y = Math.sin(t * 2 * speed) * 0.012;
      if (status === "SUCCESS") y += Math.abs(Math.sin(t * 6)) * 0.12 * speed;
      if (walking) y += Math.abs(Math.sin(t * 8)) * 0.03;
      body.current.position.y = y;
      body.current.rotation.x = THREE.MathUtils.damp(body.current.rotation.x, busy && seated ? 0.08 : 0, 4, delta);
    }

    // ---- arms ----
    let la = 0, ra = 0, laz = 0.05, raz = -0.05;
    if (walking) { la = -legSwing * 0.8; ra = legSwing * 0.8; }
    else if (status === "TYPING" || status === "WORKING" || status === "TESTING") {
      la = 1.25 + Math.sin(t * 18 * speed) * 0.1; ra = 1.25 + Math.sin(t * 18 * speed + 1.4) * 0.1; laz = 0.2; raz = -0.2;
    } else if (status === "READING") { la = 1.0; ra = 1.0 + Math.sin(t * 1.5) * 0.05; laz = 0.25; raz = -0.25; }
    else if (status === "THINKING") { la = 1.0; ra = 2.3; raz = 0.5; }
    else if (status === "SUCCESS") { la = Math.PI - 0.3 + Math.sin(t * 6) * 0.2; ra = Math.PI - 0.3 - Math.sin(t * 6) * 0.2; laz = 0.3; raz = -0.3; }
    else if (status === "ERROR") { la = 0.4; ra = 0.4; laz = 0.5; raz = -0.5; }
    else if (seated) { la = 0.9; ra = 0.9; laz = 0.15; raz = -0.15; }
    if (talking && !walking) { ra = 1.4 + Math.sin(t * 5) * 0.35; raz = -0.3; }
    if (armL.current) { armL.current.rotation.x = THREE.MathUtils.damp(armL.current.rotation.x, -la, 10, delta); armL.current.rotation.z = THREE.MathUtils.damp(armL.current.rotation.z, laz, 10, delta); }
    if (armR.current) { armR.current.rotation.x = THREE.MathUtils.damp(armR.current.rotation.x, -ra, 10, delta); armR.current.rotation.z = THREE.MathUtils.damp(armR.current.rotation.z, raz, 10, delta); }

    // ---- head ----
    if (head.current) {
      let ry = Math.sin(t * 0.6) * 0.15 * speed, rx = 0, rz = 0;
      if (status === "TESTING") ry = Math.sin(t * 1.2) * 0.45;
      if (status === "READING") rx = 0.25;
      if (status === "THINKING") { rz = 0.18; rx = -0.15; }
      if (status === "ERROR") ry = Math.sin(t * 10) * 0.35;
      if (talking) { rx = Math.sin(t * 7) * 0.06; ry = 0; }
      head.current.rotation.set(THREE.MathUtils.damp(head.current.rotation.x, rx, 8, delta), THREE.MathUtils.damp(head.current.rotation.y, ry, 8, delta), THREE.MathUtils.damp(head.current.rotation.z, rz, 8, delta));
    }
    if (mouth.current) mouth.current.scale.y = talking ? 0.6 + Math.abs(Math.sin(t * 14)) * 2.2 : 1;
    if (dots.current) {
      dots.current.visible = status === "THINKING";
      dots.current.children.forEach((c, i) => { c.position.y = 0.05 + Math.abs(Math.sin(t * 3 + i * 0.7)) * 0.08; });
    }
  });

  const face = -0.211; // front face of the head (characters face -z)

  return (
    <group ref={root} position={seatPosition}>
      <group ref={body}>
        {/* legs (pivot at hip) */}
        <group ref={legL} position={[female ? -0.1 : -0.12, 0.6, 0]}>
          <Box size={female ? [0.14, 0.5, 0.16] : [0.18, 0.5, 0.2]} position={[0, -0.25, 0]} color={female ? "#1b1b1b" : p.bottom} />
          <Box size={female ? [0.15, 0.08, 0.22] : [0.19, 0.1, 0.26]} position={[0, -0.55, -0.03]} color="#0a0a0a" />
        </group>
        <group ref={legR} position={[female ? 0.1 : 0.12, 0.6, 0]}>
          <Box size={female ? [0.14, 0.5, 0.16] : [0.18, 0.5, 0.2]} position={[0, -0.25, 0]} color={female ? "#1b1b1b" : p.bottom} />
          <Box size={female ? [0.15, 0.08, 0.22] : [0.19, 0.1, 0.26]} position={[0, -0.55, -0.03]} color="#0a0a0a" />
        </group>

        {/* torso */}
        <Box size={female ? [0.46, 0.6, 0.28] : [0.52, 0.6, 0.3]} position={[0, 0.9, 0]} color={p.top} />
        {female && (<>
          {/* skirt */}
          <Box size={[0.54, 0.26, 0.36]} position={[0, 0.56, 0]} color={p.bottom} />
          <Box size={[0.58, 0.04, 0.4]} position={[0, 0.44, 0]} color={p.bottom} />
          {/* waist belt */}
          <Box size={[0.47, 0.04, 0.29]} position={[0, 0.7, 0]} color="#0c0c0c" />
        </>)}
        {meta.outfit === "hoodie" && (<>
          <Box size={[0.46, 0.28, 0.12]} position={[0, 1.22, 0.17]} color={p.top} />
          <Box size={[0.03, 0.2, 0.02]} position={[-0.07, 1.05, -0.16]} color={p.accent} />
          <Box size={[0.03, 0.2, 0.02]} position={[0.07, 1.05, -0.16]} color={p.accent} />
          <Box size={[0.3, 0.14, 0.02]} position={[0, 0.75, -0.16]} color="#222222" />
        </>)}
        {meta.outfit === "blazer" && (<>
          <Box size={[0.16, 0.5, 0.02]} position={[0, 0.93, -0.155]} color={p.accent} />
          <Box size={[0.08, 0.32, 0.03]} position={[-0.1, 1.02, -0.16]} color="#1f1f1f" />
          <Box size={[0.08, 0.32, 0.03]} position={[0.1, 1.02, -0.16]} color="#1f1f1f" />
        </>)}
        {meta.outfit === "shirt" && (<>
          <Box size={[0.07, 0.42, 0.02]} position={[0, 0.95, -0.16]} color={p.accent} />
          <Box size={[0.12, 0.05, 0.03]} position={[0, 1.17, -0.16]} color={p.accent} />
          <Box size={[0.5, 0.04, 0.31]} position={[0, 0.62, 0]} color="#111111" />
        </>)}
        {meta.outfit === "vest" && (<>
          <Box size={[0.54, 0.05, 0.32]} position={[0, 0.82, 0]} color="#e8e8e8" emissive="#555555" />
          <Box size={[0.54, 0.05, 0.32]} position={[0, 1.0, 0]} color="#e8e8e8" emissive="#555555" />
          <Box size={[0.12, 0.14, 0.02]} position={[0.14, 1.08, -0.16]} color="#101010" />
        </>)}
        {meta.outfit === "casual" && <Box size={[0.2, 0.2, 0.02]} position={[0, 0.95, -0.16]} color={p.accent} />}
        {meta.outfit === "headset" && <Box size={[0.4, 0.06, 0.02]} position={[0, 1.08, -0.16]} color={p.accent} />}

        {/* arms (pivot at shoulder) */}
        <group ref={armL} position={[female ? -0.31 : -0.34, 1.15, 0]}>
          <Box size={female ? [0.13, 0.5, 0.15] : [0.15, 0.5, 0.17]} position={[0, -0.24, 0]} color={p.top} />
          <Box size={[0.14, 0.1, 0.15]} position={[0, -0.53, 0]} color={p.skin} />
        </group>
        <group ref={armR} position={[female ? 0.31 : 0.34, 1.15, 0]}>
          <Box size={female ? [0.13, 0.5, 0.15] : [0.15, 0.5, 0.17]} position={[0, -0.24, 0]} color={p.top} />
          <Box size={[0.14, 0.1, 0.15]} position={[0, -0.53, 0]} color={p.skin} />
          {meta.id === "dimas" && <Box size={[0.18, 0.24, 0.02]} position={[0, -0.6, -0.1]} color="#f0f0f0" />}
        </group>

        {/* head */}
        <group ref={head} position={[0, 1.2, 0]}>
          <Box size={[0.42, 0.42, 0.42]} position={[0, 0.21, 0]} color={p.skin} />
          {/* hair */}
          <Box size={[0.44, 0.12, 0.44]} position={[0, 0.44, 0]} color={p.hair} />
          {female ? (<>
            {/* long hair: back panel down to the shoulders + side strands + fringe */}
            <Box size={[0.48, 0.66, 0.1]} position={[0, 0.12, 0.2]} color={p.hair} />
            <Box size={[0.06, 0.52, 0.34]} position={[-0.235, 0.17, 0.05]} color={p.hair} />
            <Box size={[0.06, 0.52, 0.34]} position={[0.235, 0.17, 0.05]} color={p.hair} />
            <Box size={[0.44, 0.08, 0.04]} position={[0, 0.37, face - 0.005]} color={p.hair} castShadow={false} />
            <Box size={[0.1, 0.14, 0.04]} position={[-0.17, 0.3, face - 0.005]} color={p.hair} castShadow={false} />
            <Box size={[0.1, 0.14, 0.04]} position={[0.17, 0.3, face - 0.005]} color={p.hair} castShadow={false} />
          </>) : (<>
            {/* short hair */}
            <Box size={[0.44, 0.22, 0.08]} position={[0, 0.34, 0.19]} color={p.hair} />
            <Box size={[0.04, 0.16, 0.2]} position={[-0.22, 0.34, 0.06]} color={p.hair} />
            <Box size={[0.04, 0.16, 0.2]} position={[0.22, 0.34, 0.06]} color={p.hair} />
            <Box size={[0.44, 0.05, 0.05]} position={[0, 0.405, face - 0.01]} color={p.hair} castShadow={false} />
          </>)}
          {meta.id === "liana" && <Box size={[0.16, 0.06, 0.04]} position={[0.1, 0.43, face - 0.01]} color="#f0f0f0" castShadow={false} />}
          {meta.id === "misel" && <Box size={[0.16, 0.16, 0.16]} position={[0, 0.52, 0.16]} color={p.hair} />}
          {meta.id === "kelly" && (<>
            <Box size={[0.16, 0.16, 0.14]} position={[0, 0.4, 0.3]} color={p.hair} />
            <Box size={[0.12, 0.34, 0.12]} position={[0, 0.16, 0.34]} color={p.hair} />
          </>)}
          {meta.id === "bima" && <Box size={[0.3, 0.06, 0.2]} position={[0.04, 0.5, -0.04]} color={p.hair} />}
          {/* eyes */}
          <Box size={[0.06, 0.07, 0.02]} position={[-0.09, 0.24, face]} color="#050505" castShadow={false} />
          <Box size={[0.06, 0.07, 0.02]} position={[0.09, 0.24, face]} color="#050505" castShadow={false} />
          {female && (<>
            <Box size={[0.09, 0.02, 0.02]} position={[-0.1, 0.29, face - 0.002]} color="#050505" castShadow={false} />
            <Box size={[0.09, 0.02, 0.02]} position={[0.1, 0.29, face - 0.002]} color="#050505" castShadow={false} />
            <Box size={[0.06, 0.03, 0.01]} position={[-0.14, 0.15, face - 0.002]} color="#b9b9b9" castShadow={false} />
            <Box size={[0.06, 0.03, 0.01]} position={[0.14, 0.15, face - 0.002]} color="#b9b9b9" castShadow={false} />
          </>)}
          <mesh ref={mouth} position={[0, 0.11, face]}>
            <boxGeometry args={female ? [0.08, 0.025, 0.02] : [0.1, 0.025, 0.02]} />
            <meshStandardMaterial color={female ? "#4a4a4a" : "#2a2a2a"} />
          </mesh>
          {meta.id === "raka" && (<>
            <Box size={[0.13, 0.1, 0.02]} position={[-0.09, 0.24, face - 0.012]} color="#0a0a0a" castShadow={false} />
            <Box size={[0.13, 0.1, 0.02]} position={[0.09, 0.24, face - 0.012]} color="#0a0a0a" castShadow={false} />
            <Box size={[0.06, 0.02, 0.02]} position={[0, 0.26, face - 0.012]} color="#0a0a0a" castShadow={false} />
            <Box size={[0.1, 0.08, 0.016]} position={[-0.09, 0.24, face - 0.024]} color="#dddddd" emissive="#666666" castShadow={false} />
            <Box size={[0.1, 0.08, 0.016]} position={[0.09, 0.24, face - 0.024]} color="#dddddd" emissive="#666666" castShadow={false} />
          </>)}
          {(meta.id === "misel" || meta.id === "kelly") && (<>
            <Box size={[0.6, 0.05, 0.08]} position={[0, 0.52, 0]} color="#0d0d0d" />
            <Box size={[0.06, 0.16, 0.14]} position={[female ? -0.285 : -0.24, 0.24, 0]} color="#0d0d0d" />
            <Box size={[0.06, 0.16, 0.14]} position={[female ? 0.285 : 0.24, 0.24, 0]} color="#0d0d0d" />
          </>)}
          {meta.id === "kelly" && <Box size={[0.03, 0.03, 0.2]} position={[-0.25, 0.14, -0.1]} color="#0d0d0d" />}
          {meta.id === "kelly" && <Box size={[0.05, 0.05, 0.05]} position={[-0.17, 0.13, -0.22]} color="#ffffff" emissive="#ffffff" />}
          {/* thinking dots */}
          <group ref={dots} position={[0.3, 0.6, 0]} visible={false}>
            {[0, 1, 2].map((i) => (
              <mesh key={i} position={[i * 0.1, 0.05, 0]}>
                <boxGeometry args={[0.06, 0.06, 0.06]} />
                <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.8} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
}
