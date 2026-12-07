import { assessEvidence } from './parity-evidence.mjs';

export function assessModuleEvidence(source, result, previous, fingerprint, hashes, imageValid) {
  const valid = Boolean(imageValid && result && result.buildFingerprintAfter === fingerprint &&
    Object.entries(hashes).every(([key, value]) => value && result[key] === value));
  return assessEvidence(source, valid ? result : null, previous, fingerprint);
}
