"use client";
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, ContactShadows, RoundedBox, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { Rotate3d, Layers, Cpu, Snowflake, DoorClosed, MonitorSmartphone } from "lucide-react";

export type PartKey = "compressor" | "pcb" | "gasket" | "display";
const PART_INFO: Record<PartKey, { title: string; body: string; icon: typeof Cpu }> = {
  compressor: { title: "Inverter compressor", icon: Snowflake, body: "Variable-speed compressor with 10-year cover. WarrantyOS tracks compressor claims separately from the 2-year product warranty." },
  pcb: { title: "Main control PCB", icon: Cpu, body: "The board behind every E5 error. Failure rate by PCB revision is visible in model analytics before it becomes a recall." },
  gasket: { title: "Door gasket", icon: DoorClosed, body: "Hardened gaskets cause silent cooling loss. Technicians log gasket replacement against the unit's service history." },
  display: { title: "Touch display", icon: MonitorSmartphone, body: "Customer-facing panel. Error codes shown here map directly to claim categories when the customer scans the QR." },
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return reduced;
}

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const steel = { color: "#d3dade", metalness: 0.55, roughness: 0.42 } as const;
const darkSteel = { color: "#8d979f", metalness: 0.6, roughness: 0.5 } as const;

function Fridge({ exploded, selected, onSelect }: {
  exploded: boolean; selected: PartKey | null; onSelect: (p: PartKey) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, delta) => {
    t.current = THREE.MathUtils.damp(t.current, exploded ? 1 : 0, 4, delta);
    const e = t.current;
    const g = group.current; if (!g) return;
    const set = (name: string, x: number, y: number, z: number) => {
      const o = g.getObjectByName(name); if (o) o.position.set(x * e, y * e, z * e);
    };
    set("freezerDoor", 0, 0.12, 0.85);
    set("fridgeDoor", 0, -0.05, 1.25);
    set("sidePanel", 0.95, 0, 0.15);
    set("compressorUnit", 0, -0.1, -0.95);
    set("pcbUnit", -0.9, 0.35, 0.3);
    set("shelves", 0, 0, 0.45);
  });
  const hl = (key: PartKey) => selected === key
    ? { emissive: "#0e7c72", emissiveIntensity: 0.55 } : { emissive: "#000000", emissiveIntensity: 0 };
  const hotspot = (key: PartKey, pos: [number, number, number]) => (
    <mesh key={key} position={pos} onClick={(e) => { e.stopPropagation(); onSelect(key); }}>
      <sphereGeometry args={[0.045, 24, 24]} />
      <meshStandardMaterial color={selected === key ? "#0e7c72" : "#f2b33d"} emissive={selected === key ? "#0e7c72" : "#8a5a00"} emissiveIntensity={0.7} roughness={0.3} />
    </mesh>
  );
  return (
    <group ref={group} position={[0, -1.55, 0]}>
      {/* Cabinet */}
      <RoundedBox args={[1.5, 3.1, 1.35]} radius={0.05} position={[0, 1.55, -0.1]} castShadow receiveShadow>
        <meshStandardMaterial {...darkSteel} />
      </RoundedBox>
      {/* Interior cavity */}
      <mesh position={[0, 1.5, 0.42]}>
        <boxGeometry args={[1.32, 2.9, 0.5]} />
        <meshStandardMaterial color="#eef1f2" roughness={0.55} metalness={0.05} />
      </mesh>
      <group name="shelves">
        {[0.75, 1.25, 1.75].map((y) => (
          <mesh key={y} position={[0, y, 0.45]}>
            <boxGeometry args={[1.24, 0.03, 0.46]} />
            <meshPhysicalMaterial color="#cfe4e2" roughness={0.12} metalness={0} transparent opacity={0.65} />
          </mesh>
        ))}
        {/* crisper drawers */}
        {[0.32, 0.58].map((y) => (
          <RoundedBox key={y} args={[1.2, 0.22, 0.44]} radius={0.03} position={[0, y, 0.45]}>
            <meshPhysicalMaterial color="#dcebe8" roughness={0.25} transparent opacity={0.8} />
          </RoundedBox>
        ))}
      </group>
      {/* Freezer door */}
      <group name="freezerDoor">
        <RoundedBox args={[1.5, 1.02, 0.14]} radius={0.045} position={[0, 2.6, 0.66]} castShadow>
          <meshStandardMaterial {...steel} />
        </RoundedBox>
        <mesh position={[-0.62, 2.6, 0.8]}>
          <cylinderGeometry args={[0.028, 0.028, 0.72, 20]} />
          <meshStandardMaterial color="#8b959d" metalness={0.95} roughness={0.25} />
        </mesh>
        {/* Display */}
        <mesh position={[0.42, 2.78, 0.735]} onClick={(e) => { e.stopPropagation(); onSelect("display"); }}>
          <boxGeometry args={[0.34, 0.2, 0.015]} />
          <meshStandardMaterial color="#0b1622" metalness={0.4} roughness={0.18} {...hl("display")} />
        </mesh>
        <mesh position={[0.42, 2.78, 0.745]}>
          <planeGeometry args={[0.26, 0.1]} />
          <meshBasicMaterial color="#37c8b8" transparent opacity={0.85} />
        </mesh>
        {hotspot("display", [0.42, 2.98, 0.78])}
      </group>
      {/* Fridge door */}
      <group name="fridgeDoor">
        <RoundedBox args={[1.5, 2.02, 0.14]} radius={0.045} position={[0, 1.06, 0.66]} castShadow>
          <meshStandardMaterial {...steel} />
        </RoundedBox>
        <mesh position={[-0.62, 1.55, 0.8]}>
          <cylinderGeometry args={[0.028, 0.028, 1.1, 20]} />
          <meshStandardMaterial color="#8b959d" metalness={0.95} roughness={0.25} />
        </mesh>
        {/* Gasket frame on door inner edge */}
        <mesh position={[0, 1.06, 0.575]} onClick={(e) => { e.stopPropagation(); onSelect("gasket"); }}>
          <boxGeometry args={[1.36, 1.88, 0.03]} />
          <meshStandardMaterial color="#3d454c" roughness={0.85} metalness={0.05} {...hl("gasket")} />
        </mesh>
        {hotspot("gasket", [0.72, 0.35, 0.78])}
        {/* QR sticker — the product's service pass */}
        <mesh position={[0.48, 0.42, 0.735]}>
          <planeGeometry args={[0.3, 0.3]} />
          <meshStandardMaterial color="#fffdf9" roughness={0.5} />
        </mesh>
        <mesh position={[0.48, 0.46, 0.74]}>
          <planeGeometry args={[0.2, 0.2]} />
          <meshStandardMaterial color="#12263c" roughness={0.6} />
        </mesh>
        <mesh position={[0.48, 0.315, 0.74]}>
          <planeGeometry args={[0.24, 0.035]} />
          <meshBasicMaterial color="#0e7c72" />
        </mesh>
      </group>
      {/* Side panel (explodes out) */}
      <group name="sidePanel">
        <RoundedBox args={[0.06, 3.0, 1.3]} radius={0.03} position={[0.78, 1.55, -0.1]} castShadow>
          <meshStandardMaterial {...steel} />
        </RoundedBox>
      </group>
      {/* Compressor unit */}
      <group name="compressorUnit">
        <mesh position={[0.25, 0.32, -0.55]} castShadow
          onClick={(e) => { e.stopPropagation(); onSelect("compressor"); }}>
          <cylinderGeometry args={[0.3, 0.34, 0.55, 32]} />
          <meshStandardMaterial color="#232a31" metalness={0.75} roughness={0.38} {...hl("compressor")} />
        </mesh>
        <mesh position={[-0.35, 0.3, -0.55]}>
          <cylinderGeometry args={[0.16, 0.16, 0.5, 24]} />
          <meshStandardMaterial color="#7d8891" metalness={0.9} roughness={0.3} />
        </mesh>
        {/* copper lines */}
        <mesh position={[0.02, 0.62, -0.55]} rotation={[0, 0, Math.PI / 2.4]}>
          <cylinderGeometry args={[0.025, 0.025, 0.55, 12]} />
          <meshStandardMaterial color="#b87333" metalness={0.95} roughness={0.28} />
        </mesh>
        {hotspot("compressor", [0.25, 0.72, -0.5])}
      </group>
      {/* PCB */}
      <group name="pcbUnit">
        <mesh position={[-0.55, 2.55, 0.1]} rotation={[0, 0.5, 0]} castShadow
          onClick={(e) => { e.stopPropagation(); onSelect("pcb"); }}>
          <boxGeometry args={[0.55, 0.4, 0.035]} />
          <meshStandardMaterial color="#14532d" roughness={0.55} metalness={0.2} {...hl("pcb")} />
        </mesh>
        {[-0.68, -0.55, -0.42].map((x) => (
          <mesh key={x} position={[x, 2.6, 0.16]} rotation={[0, 0.5, 0]}>
            <boxGeometry args={[0.09, 0.09, 0.05]} />
            <meshStandardMaterial color="#1f2937" roughness={0.4} metalness={0.4} />
          </mesh>
        ))}
        {hotspot("pcb", [-0.55, 2.9, 0.25])}
      </group>
      {/* Feet */}
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.03, 0.45]}>
          <cylinderGeometry args={[0.06, 0.07, 0.07, 16]} />
          <meshStandardMaterial color="#22282e" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function StaticFallback() {
  return (
    <div className="h-full flex flex-col justify-center gap-3 p-6 text-[#e8e2d4]">
      <p className="text-xs font-bold tracking-[0.18em] text-teal-300">AUREVIA FROSTFREE 340L</p>
      <p className="text-2xl font-bold leading-tight">Every unit carries one QR — its complete service life.</p>
      <ul className="text-sm space-y-1.5 text-stone-300">
        <li>Inverter compressor · 10-year cover</li>
        <li>2-year comprehensive warranty</li>
        <li>QR activation, claims &amp; AMC in 30 seconds</li>
      </ul>
    </div>
  );
}

export default function FridgeViewer({ compact = false, autoRotate = true }: { compact?: boolean; autoRotate?: boolean }) {
  const [exploded, setExploded] = useState(false);
  const [selected, setSelected] = useState<PartKey | null>("compressor");
  const reduced = useReducedMotion();
  const info = selected ? PART_INFO[selected] : null;
  const keys = useMemo(() => Object.keys(PART_INFO) as PartKey[], []);
  return (
    <div className="rounded-2xl overflow-hidden border border-[#22374f] bg-gradient-to-b from-[#16283d] to-[#0c1a2b]">
      <div className={compact ? "h-[340px]" : "h-[420px] sm:h-[500px]"} role="img"
        aria-label="Interactive 3D view of an Aurevia FrostFree refrigerator. Drag to rotate, scroll to zoom.">
        {reduced ? <StaticFallback /> : (
          <GLBoundary fallback={<StaticFallback />}>
            <Canvas shadows dpr={[1, 1.75]} camera={{ position: [2.3, 0.85, 6.1], fov: 38 }} gl={{ antialias: true }}>
              <Suspense fallback={null}>
                <ambientLight intensity={0.75} />
                <directionalLight position={[0, 2.5, 7]} intensity={1.15} />
                <directionalLight position={[4, 6, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
                <directionalLight position={[-5, 3, -2]} intensity={0.5} color="#bfe3de" />
                <Fridge exploded={exploded} selected={selected} onSelect={setSelected} />
                <ContactShadows position={[0, -1.58, 0]} opacity={0.55} scale={9} blur={2.4} far={2.5} />
                <Environment resolution={256}>
                  <group rotation={[-Math.PI / 3, 0, 0]}>
                    <Lightformer form="rect" intensity={4} position={[0, 5, -9]} scale={[10, 10, 1]} />
                    <Lightformer form="rect" intensity={2} position={[-5, 1, -1]} scale={[8, 2, 1]} />
                    <Lightformer form="rect" intensity={2} position={[5, 0, 1]} scale={[8, 2, 1]} />
                  </group>
                </Environment>
                <OrbitControls enablePan={false} minDistance={3.4} maxDistance={8.5}
                  minPolarAngle={0.55} maxPolarAngle={1.65} enableDamping dampingFactor={0.08}
                  autoRotate={autoRotate && !exploded} autoRotateSpeed={0.55} />
              </Suspense>
            </Canvas>
          </GLBoundary>
        )}
      </div>
      <div className="px-4 pb-4 -mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-300 mr-1"><Rotate3d size={14} /> Drag to rotate · scroll to zoom · tap a hotspot</span>
          <button onClick={() => setExploded(!exploded)} aria-pressed={exploded}
            className={`btn !py-1.5 !px-3 !text-xs ${exploded ? "btn-primary" : "bg-white/10 text-stone-100 border border-white/20"}`}>
            <Layers size={14} /> {exploded ? "Assemble" : "Exploded view"}
          </button>
          {keys.map((k) => {
            const Icon = PART_INFO[k].icon;
            return (
              <button key={k} onClick={() => setSelected(k)} aria-pressed={selected === k}
                className={`btn !py-1.5 !px-3 !text-xs ${selected === k ? "bg-amber-400 text-ink" : "bg-white/10 text-stone-100 border border-white/20"}`}>
                <Icon size={14} /> {PART_INFO[k].title}
              </button>
            );
          })}
        </div>
        {info && (
          <div className="mt-3 rounded-xl bg-white/[0.06] border border-white/10 p-3.5">
            <p className="font-semibold text-sm text-amber-200">{info.title}</p>
            <p className="text-sm text-stone-300 mt-0.5 leading-relaxed">{info.body}</p>
          </div>
        )}
      </div>
    </div>
  );
}
