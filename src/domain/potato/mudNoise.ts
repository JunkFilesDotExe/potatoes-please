/**
 * Seeded, tileable value noise for organic mud patches. Domain-warped fractal noise gives soft,
 * irregular blotches instead of the regular bands that summed sine waves produce.
 */

const LATTICE_SIZE = 16;
const OCTAVES = 4;
const BASE_FREQUENCY = 3.2;
const WARP_STRENGTH = 0.22;

type Lattice = Float32Array;

function createLattice(rng: () => number): Lattice {
  const lattice = new Float32Array(LATTICE_SIZE * LATTICE_SIZE);
  for (let i = 0; i < lattice.length; i += 1) {
    lattice[i] = rng();
  }
  return lattice;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function wrap(i: number): number {
  return ((i % LATTICE_SIZE) + LATTICE_SIZE) % LATTICE_SIZE;
}

function latticeAt(lattice: Lattice, x: number, y: number): number {
  return lattice[wrap(y) * LATTICE_SIZE + wrap(x)] ?? 0;
}

function valueNoise(lattice: Lattice, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);
  const top = latticeAt(lattice, x0, y0) * (1 - tx) + latticeAt(lattice, x0 + 1, y0) * tx;
  const bottom = latticeAt(lattice, x0, y0 + 1) * (1 - tx) + latticeAt(lattice, x0 + 1, y0 + 1) * tx;
  return top * (1 - ty) + bottom * ty;
}

function fractalNoise(lattice: Lattice, x: number, y: number): number {
  let sum = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let octave = 0; octave < OCTAVES; octave += 1) {
    // Offset each octave so their lattice points don't line up.
    sum += amplitude * valueNoise(lattice, x * frequency + octave * 5.3, y * frequency + octave * 3.7);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / norm;
}

/** Samples mud density in [0, 1] at normalized tuber coordinates in [-0.5, 0.5]. */
export type MudField = (nx: number, ny: number) => number;

export function createMudField(rng: () => number): MudField {
  const density = createLattice(rng);
  const warpX = createLattice(rng);
  const warpY = createLattice(rng);
  return (nx, ny) => {
    const x = (nx + 0.5) * BASE_FREQUENCY;
    const y = (ny + 0.5) * BASE_FREQUENCY;
    const wx = x + WARP_STRENGTH * BASE_FREQUENCY * (fractalNoise(warpX, x, y) - 0.5);
    const wy = y + WARP_STRENGTH * BASE_FREQUENCY * (fractalNoise(warpY, x, y) - 0.5);
    return fractalNoise(density, wx, wy);
  };
}
