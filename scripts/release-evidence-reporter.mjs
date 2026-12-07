import fs from 'node:fs';
import path from 'node:path';
import { buildFingerprint, isLocalRotationRun } from './lib/parity-evidence.mjs';
import { behaviorSpecFingerprint } from './lib/behavior-evidence.mjs';
import { hasCurrentBuildProvenance } from './lib/build-provenance.mjs';

const output = path.resolve('test-results/release-e2e/results.json');
export default class ReleaseEvidenceReporter {
  onBegin(config, suite) {
    this.tests = suite.allTests().filter(t => t.parent.project()?.name === 'chromium' && t.location.file.includes(`${path.sep}e2e${path.sep}`));
    if (!this.tests.length) return;
    fs.rmSync(output, { force: true });
    this.fingerprint = buildFingerprint(path.resolve('dist'));
    this.specFingerprint = behaviorSpecFingerprint();
    this.localBuild = !process.env.TEST_BASE_URL && isLocalRotationRun(config) && hasCurrentBuildProvenance();
  }
  onEnd(result) {
    if (!this.tests?.length) return;
    const unchanged = this.fingerprint === buildFingerprint(path.resolve('dist')) && this.specFingerprint === behaviorSpecFingerprint() && hasCurrentBuildProvenance();
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify({
      buildFingerprint: unchanged ? this.fingerprint : null, specFingerprint: this.specFingerprint, localBuild: this.localBuild,
      status: result.status, checkedAt: new Date().toISOString(), tests: this.tests.map(t => ({
        file: path.relative(process.cwd(), t.location.file).split(path.sep).join('/'), title: t.title,
        project: t.parent.project()?.name,
        status: t.expectedStatus === 'passed' && t.results.length === 1 && t.results[0].status === 'passed' ? 'passed' : 'unverified',
      })),
    }, null, 2) + '\n');
  }
}
