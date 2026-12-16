export type ProfileId = 'Axioma_16_32' | 'Axioma_32_64' | 'Axioma_64_128' | 'Axioma_128_256';
export type Dimension = '1D' | '2D' | '3D';

export interface ProfileConfig {
  id: ProfileId;
  storageBits: number;
  computeBits: number;
  minVal: bigint;
  maxVal: bigint;
  computeMin: bigint;
  computeMax: bigint;
}

function createProfile(id: ProfileId, sBits: number, cBits: number): ProfileConfig {
  const sShift = BigInt(sBits - 1);
  const cShift = BigInt(cBits - 1);
  return {
    id,
    storageBits: sBits,
    computeBits: cBits,
    minVal: -(1n << sShift),
    maxVal: (1n << sShift) - 1n,
    computeMin: -(1n << cShift),
    computeMax: (1n << cShift) - 1n,
  };
}

export const PROFILES: Record<ProfileId, ProfileConfig> = {
  Axioma_16_32: createProfile('Axioma_16_32', 16, 32),
  Axioma_32_64: createProfile('Axioma_32_64', 32, 64),
  Axioma_64_128: createProfile('Axioma_64_128', 64, 128),
  Axioma_128_256: createProfile('Axioma_128_256', 128, 256),
};
