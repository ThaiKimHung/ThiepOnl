import { test, expect } from '@playwright/test';
import { releaseStatusMessage } from '../../scripts/lib/release-status-message.mjs';

test('module report separates technical evidence, pending review and rejection without double counting technical rows', () => {
  const rows = [
    { visual: 'chưa chạy', e2e: 'chờ kiểm chứng', review: 'chờ duyệt' },
    { visual: 'không đạt', e2e: 'đạt', review: 'chờ duyệt' },
    { visual: 'đạt', e2e: 'chờ kiểm chứng', review: 'từ chối' },
    { visual: 'đạt', e2e: 'đạt', review: 'chờ duyệt' },
    { visual: 'đạt', e2e: 'đạt', review: 'đã duyệt' },
  ];
  expect(releaseStatusMessage(rows, 'LED')).toBe('LED: 2 dòng chưa đủ kỹ thuật (2 chưa đạt so sánh ảnh, 1 chưa có E2E được kiểm chứng); 1 dòng đủ kỹ thuật, chờ duyệt bằng mắt; 1 dòng bị từ chối');
});

test('timer report accepts a current image even when pixel comparison does not pass', () => {
  const rows = [
    { visual: 'không đạt', e2e: 'đạt', review: 'đã duyệt' },
    { visual: 'chưa chạy', e2e: 'đạt', review: 'chờ duyệt' },
    { visual: 'đạt', e2e: 'chờ kiểm chứng', review: 'từ chối' },
  ];
  expect(releaseStatusMessage(rows, 'Timer', { timer: true })).toBe('Timer: 1 dòng chưa đủ kỹ thuật (1 thiếu ảnh đối chiếu, 0 chưa có E2E được kiểm chứng); 0 dòng đủ kỹ thuật, chờ duyệt bằng mắt; 1 dòng bị từ chối');
});

test('technical success does not imply human approval', () => {
  const rows = [
    { visual: 'đạt', e2e: 'đạt', review: 'chờ duyệt' },
    { visual: 'đạt', e2e: 'đạt', review: 'từ chối' },
  ];
  expect(releaseStatusMessage(rows, 'Slideshow')).toContain('0 dòng chưa đủ kỹ thuật');
  expect(releaseStatusMessage(rows, 'Slideshow')).toContain('1 dòng đủ kỹ thuật, chờ duyệt bằng mắt; 1 dòng bị từ chối');
});
