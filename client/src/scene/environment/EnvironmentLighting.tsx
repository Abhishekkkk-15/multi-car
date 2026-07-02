import { Environment } from '@react-three/drei';

/**
 * Matches drei's built-in HDRI preset set (pmndrs-hosted, real IBL maps —
 * not procedural). Per-track HDRIs (TrackDefinition.hdriPath, TDD §5)
 * replace this preset lookup once real track art lands in Phase 5.
 */
export type EnvironmentPreset =
  | 'apartment'
  | 'city'
  | 'dawn'
  | 'forest'
  | 'lobby'
  | 'night'
  | 'park'
  | 'studio'
  | 'sunset'
  | 'warehouse';

export interface EnvironmentLightingProps {
  preset?: EnvironmentPreset;
  sunIntensity?: number;
  sunPosition?: [number, number, number];
}

/**
 * HDR image-based lighting (drives PBR specular/reflections on
 * metalness/roughness materials) plus a shadow-casting "sun" directional
 * light. TDD §3 PBR/HDR pipeline.
 */
export function EnvironmentLighting({
  preset = 'sunset',
  sunIntensity = 3,
  sunPosition = [50, 80, 30],
}: EnvironmentLightingProps) {
  return (
    <>
      <Environment preset={preset} />
      <ambientLight intensity={0.15} />
      <directionalLight
        position={sunPosition}
        intensity={sunIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={1}
        shadow-camera-far={200}
        shadow-bias={-0.0005}
      />
    </>
  );
}
