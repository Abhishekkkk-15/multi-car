import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import type { ReactElement } from 'react';

export interface PostProcessingStackProps {
  bloomEnabled?: boolean;
  toneMappingEnabled?: boolean;
}

/**
 * Composited post-processing stack (TDD §3). Bloom and filmic tone
 * mapping (the color-grading pass) are wired here with independent
 * toggles.
 *
 * Motion blur is intentionally NOT implemented in Phase 2: TDD §10 calls
 * for velocity-buffer motion blur that scales with vehicle speed, but no
 * speed data exists yet (Vehicle/Physics land in Phase 3/4) — faking a
 * speed input would violate the project's no-fake-gameplay-logic rule.
 * `postprocessing@6.39.2` also ships no MotionBlurEffect to build on.
 * Revisit in Phase 12 (Visual Effects) once real vehicle velocity exists.
 */
export function PostProcessingStack({
  bloomEnabled = true,
  toneMappingEnabled = true,
}: PostProcessingStackProps) {
  const effects: ReactElement[] = [];
  if (bloomEnabled) {
    effects.push(
      <Bloom
        key="bloom"
        intensity={0.6}
        luminanceThreshold={0.85}
        luminanceSmoothing={0.2}
        mipmapBlur
      />,
    );
  }
  if (toneMappingEnabled) {
    effects.push(<ToneMapping key="tonemapping" mode={ToneMappingMode.ACES_FILMIC} />);
  }

  if (effects.length === 0) return null;

  return <EffectComposer multisampling={4}>{effects}</EffectComposer>;
}
