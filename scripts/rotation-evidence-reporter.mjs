import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildFingerprint, isLocalRotationRun } from './lib/parity-evidence.mjs';
import { hasCurrentBuildProvenance } from './lib/build-provenance.mjs';

const output = path.resolve('test-results/reference-rotation/results.json');
const spec = path.resolve('tests/e2e/reference-rotation.spec.ts');
const specHash = () => crypto.createHash('sha256').update(fs.readFileSync(spec)).digest('hex');

/** Record actual Chromium results, bound to the local production build used by test-server. */
export default class RotationEvidenceReporter {
  onBegin(config, suite) {
    this.tests = suite.allTests().filter(t => path.resolve(t.location.file) === spec && t.parent.project()?.name === 'chromium');
    if (!this.tests.length) return;
    fs.rmSync(output, { force: true });
    this.fingerprint = buildFingerprint(path.resolve('dist'));
    this.specSha256 = specHash();
    this.localBuild = !process.env.TEST_BASE_URL && isLocalRotationRun(config) && hasCurrentBuildProvenance();
  }

  onEnd(result) {
    if (!this.tests?.length) return;
    const unchanged = this.fingerprint === buildFingerprint(path.resolve('dist')) && this.specSha256 === specHash() && hasCurrentBuildProvenance();
    const tests = this.tests.map(t => ({
      title: t.title, project: t.parent.project()?.name,
      status: t.expectedStatus === 'passed' && t.results.length === 1 && t.results[0].status === 'passed' ? 'passed' : 'unverified',
    }));
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify({
      buildFingerprint: unchanged ? this.fingerprint : null, specSha256: this.specSha256,
      localBuild: this.localBuild, status: result.status, tests, checkedAt: new Date().toISOString(),
    }, null, 2) + '\n');
  }
}
