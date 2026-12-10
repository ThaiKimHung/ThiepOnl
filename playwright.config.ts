import { defineConfig, devices } from '@playwright/test';
import { browserPath } from './server/exports/browser.mjs';
const contracts = process.argv.some(a=>a.includes('contracts'));
const port = process.env.TEST_PORT || '43981';
const launchOptions = { executablePath: browserPath() };
const chromium = { ...devices['Desktop Chrome'], launchOptions };
// Ảnh visual: cùng cờ tự phát nhạc với scripts/capture-reference-baselines.mjs và capture-template-motion-baselines.mjs (nhạc luôn ở trạng thái đang phát).
const visualChromium = { ...devices['Desktop Chrome'], launchOptions: { ...launchOptions, args: ['--autoplay-policy=no-user-gesture-required'] } };
export default defineConfig({
  testDir: './tests', updateSnapshots: 'none', // baseline chỉ đến từ nguồn độc lập, không tự ghi đè bằng bản local
  timeout: 45_000, fullyParallel: true, workers: 3,
  webServer: contracts || process.env.TEST_BASE_URL ? undefined : {command:'node scripts/test-server.mjs',url:`http://127.0.0.1:${port}/api/auth`,reuseExistingServer:false,timeout:30000},
  reporter: [['list'], ['./scripts/rotation-evidence-reporter.mjs'], ['./scripts/release-evidence-reporter.mjs']], outputDir: `test-results/${process.pid}`,
  use: { baseURL: process.env.TEST_BASE_URL || `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'contracts', testMatch: /(?:unit|api)\/.*\.spec\.ts/ },
    { name: 'chromium', testMatch: /e2e\/.*\.spec\.ts/, use: chromium },
    { name: 'webkit', testMatch: /e2e\/.*\.spec\.ts/, use: { ...devices['Desktop Safari'] } },
    { name: 'mobile-chromium', testMatch: /e2e\/.*\.spec\.ts/, use: { ...devices['Pixel 7'], launchOptions } },
    // retries 1: ảnh trong lớp có hoạt ảnh vô hạn đôi khi chưa được vẽ ở lần tải đầu (bộ đệm trống); lần chạy lại được báo là flaky.
    { name: 'visual', testMatch: /visual\/.*\.spec\.ts/, testIgnore: /visual\/(?:slideshow|slideshow-motion|led-reference|template-motion)\.spec\.ts/, retries: 1, use: visualChromium, snapshotPathTemplate: '{testDir}/visual/baselines/{arg}{ext}' },
    { name: 'visual-slideshow', testMatch: /visual\/slideshow\.spec\.ts/, use: chromium, snapshotPathTemplate: '{testDir}/visual/slideshow-baselines/{arg}{ext}' },
    { name: 'visual-slideshow-motion', testMatch: /visual\/slideshow-motion\.spec\.ts/, use: chromium, snapshotPathTemplate: '{testDir}/visual/slideshow-motion-baselines/{arg}{ext}' },
    { name: 'visual-template-motion', testMatch: /visual\/template-motion\.spec\.ts/, use: visualChromium, snapshotPathTemplate: '{testDir}/visual/template-motion-baselines/{arg}{ext}' },
    { name: 'visual-led', testMatch: /visual\/led-reference\.spec\.ts/, use: chromium, snapshotPathTemplate: '{testDir}/visual/led-baselines/{arg}{ext}' },
  ],
});
