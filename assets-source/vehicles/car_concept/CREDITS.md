# Car Concept — Attribution

**Source:** [KhronosGroup/glTF-Sample-Assets — CarConcept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept)
**License:** [CC BY 4.0 International](https://creativecommons.org/licenses/by/4.0/legalcode) (SPDX: `CC-BY-4.0`)
**Artist:** Eric Chadwick
**Owner:** Darmstadt Graphics Group GmbH
**Year:** 2024

Model and textures used as-is, unmodified, under the terms of CC BY 4.0. This asset is a temporary stand-in for licensed/authored vehicle art (GDD "Vehicle System" — Blender/Sketchfab/CGTrader-quality assets) — see ROADMAP.md content scaling plan and MILESTONES.md Phase 3/15. It is used for two `VehicleDefinition` content records (`sports_concept_01`, `muscle_concept_01`) that currently **share this one mesh** with different stats/paint pending dedicated Muscle-class art — this is disclosed, not hidden.

Per the source README, this model itself derives from a public-domain (CC0) concept car model by "Unity Fan" on Sketchfab, subsequently optimized and converted to glTF by Khronos/Darmstadt Graphics Group.

Also includes the Khronos Group and 3D Commerce logos as small in-model decal textures (non-copyrightable trademark/logo assets per the source LICENSE.md) — these should be swapped out via the game's own license-plate/badge customization system (GDD §6) before any public build.

LOD1/LOD2 variants are generated from this source via `tools/generateVehicleLODs.ts` (mesh simplification, not separately authored) — see that script and TDD §10.
