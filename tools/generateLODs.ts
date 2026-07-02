/**
 * Generates LOD1/LOD2 GLBs from a source (LOD0) GLB via mesh
 * simplification (TDD §10 asset pipeline — "LOD variants authored or
 * generated per asset"). Uses meshoptimizer's simplifier via
 * @gltf-transform, the standard tool for this in the glTF ecosystem.
 *
 * Usage:
 *   tsx generateLODs.ts <input.glb> <outputDir> [--lod1-ratio=0.5] [--lod2-ratio=0.15]
 *
 * Writes lod0.glb (source, copied through unchanged), lod1.glb, lod2.glb
 * into <outputDir>.
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, getGLPrimitiveCount, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

interface CliArgs {
  input: string;
  outputDir: string;
  lod1Ratio: number;
  lod2Ratio: number;
}

function parseArgs(argv: string[]): CliArgs {
  const [input, outputDir, ...rest] = argv;
  if (!input || !outputDir) {
    throw new Error(
      'Usage: generateLODs <input.glb> <outputDir> [--lod1-ratio=0.5] [--lod2-ratio=0.15]',
    );
  }
  let lod1Ratio = 0.5;
  let lod2Ratio = 0.15;
  for (const arg of rest) {
    const [key, value] = arg.split('=');
    if (key === '--lod1-ratio' && value) lod1Ratio = Number(value);
    if (key === '--lod2-ratio' && value) lod2Ratio = Number(value);
  }
  return { input, outputDir, lod1Ratio, lod2Ratio };
}

function countTriangles(doc: Document): number {
  let total = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      total += getGLPrimitiveCount(prim);
    }
  }
  return total;
}

async function simplifyToRatio(
  io: NodeIO,
  sourceBytes: Uint8Array,
  ratio: number,
  error: number,
): Promise<{ bytes: Uint8Array; triangles: number }> {
  const doc = await io.readBinary(sourceBytes);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error }), dedup(), prune());
  const bytes = await io.writeBinary(doc);
  const verifyDoc = await io.readBinary(bytes);
  return { bytes, triangles: countTriangles(verifyDoc) };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  await MeshoptSimplifier.ready;

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const sourceBytes = fs.readFileSync(args.input);

  fs.mkdirSync(args.outputDir, { recursive: true });

  const lod0Doc = await io.readBinary(sourceBytes);
  const lod0Triangles = countTriangles(lod0Doc);
  fs.writeFileSync(path.join(args.outputDir, 'lod0.glb'), sourceBytes);
  console.log(`LOD0 (source, unmodified): ${lod0Triangles} triangles`);

  const lod1 = await simplifyToRatio(io, sourceBytes, args.lod1Ratio, 0.001);
  fs.writeFileSync(path.join(args.outputDir, 'lod1.glb'), lod1.bytes);
  console.log(
    `LOD1 (ratio=${args.lod1Ratio}): ${lod1.triangles} triangles (${((lod1.triangles / lod0Triangles) * 100).toFixed(1)}% of LOD0)`,
  );

  const lod2 = await simplifyToRatio(io, sourceBytes, args.lod2Ratio, 0.01);
  fs.writeFileSync(path.join(args.outputDir, 'lod2.glb'), lod2.bytes);
  console.log(
    `LOD2 (ratio=${args.lod2Ratio}): ${lod2.triangles} triangles (${((lod2.triangles / lod0Triangles) * 100).toFixed(1)}% of LOD0)`,
  );
}

main().catch((error: unknown) => {
  console.error('[generateLODs] failed:', error);
  process.exit(1);
});
