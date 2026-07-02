import { Environment } from '@react-three/drei';

/**
 * HDR studio lighting rig for isolated vehicle inspection (GDD §6
 * "Interactive Showroom"). Distinct from EnvironmentLighting (tuned for
 * outdoor track scenes) — a pedestal-centered subject needs deliberate
 * key/fill/rim lights on top of the HDRI, not just a preset swap, or it
 * reads as near-black (confirmed by direct comparison during Phase 3
 * verification). Reused as-is by the real Garage UI in Phase 8.
 */
export function GarageStudioLighting() {
  return (
    <>
      <Environment preset="studio" environmentIntensity={0.6} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[6, 9, 6]} intensity={5} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 4, -3]} intensity={1.8} />
      <directionalLight position={[0, 3, -6]} intensity={2.4} />
    </>
  );
}
