import { test, expect } from '@playwright/test';
import { REFERENCE_TEMPLATES, getReferenceTemplate, templateKey } from '../../src/templates/registry';
import { THEMES } from '../../src/themes';

test('reference identifiers are unique and do not collide with legacy keys', () => {
  expect(REFERENCE_TEMPLATES).toHaveLength(41);
  expect(new Set(REFERENCE_TEMPLATES.map(t => t.id)).size).toBe(41);
  expect(getReferenceTemplate('sen-hong')?.id).toBe('sen-hong');
  expect(templateKey('sen-hong')).toBe('invio:sen-hong');
  expect(THEMES).toHaveLength(19);
  expect(REFERENCE_TEMPLATES.every(t => t.coverAssetId && t.sections.length && t.render)).toBe(true);
});
