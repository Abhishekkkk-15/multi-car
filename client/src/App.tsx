import { Canvas } from '@react-three/fiber';

/**
 * Phase 1 boot target: an R3F Canvas that renders and holds 60 FPS with
 * nothing but lighting in it. Camera rig, PBR/HDR pipeline, LOD, and
 * post-processing are built in Phase 2 (see MILESTONES.md).
 */
export default function App() {
  return (
    <Canvas camera={{ position: [0, 2, 6], fov: 50 }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 10, 5]} intensity={1.2} />
    </Canvas>
  );
}
