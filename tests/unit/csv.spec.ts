import { test, expect } from '@playwright/test';
import { fromCsvCell, phoneCell, toCsv } from '../../src/lib/csv';
import { slugDraft, slugify } from '../../src/lib/defaults';

test('csv_cells_typed_by_guests_never_run_as_formulas', () => {
  const evil = ['=HYPERLINK("http://x","y")', '+cmd', '-2+3', '@SUM(1+1)', '\tx'];
  const csv = toCsv([evil]);
  for (const cell of evil) expect(csv).toContain(`"'${cell.replace(/"/g, '""')}"`);
  // Số do ứng dụng sinh ra và chữ thường giữ nguyên.
  expect(toCsv([[-1, 'Anh Nam, chị "Hoa"']])).toBe('﻿"-1","Anh Nam, chị ""Hoa"""\r\n');
});

test('csv_phone_numbers_keep_leading_zero_and_plus_and_read_back', () => {
  expect(toCsv([[phoneCell('0901234567'), phoneCell('+84 905 111 222'), phoneCell('0912 345 678'), phoneCell('=1+1')]])).toBe('﻿"=""0901234567""","=""+84 905 111 222""","0912 345 678","\'=1+1"\r\n');
  expect(fromCsvCell('="0901234567"')).toBe('0901234567');
  expect(fromCsvCell("'=1+1")).toBe('=1+1');
  // Dấu ' người dùng tự gõ trước chữ thường không bị bỏ.
  expect(fromCsvCell("'Tí")).toBe("'Tí");
});

test('slug_keeps_trailing_hyphen_while_typing', () => {
  let typed = '';
  for (const ch of 'Bảo-Ánh 2027') typed = slugDraft(typed + ch);
  expect(typed).toBe('bao-anh-2027');
  expect(slugDraft('bao-')).toBe('bao-');
  expect(slugify('bao-')).toBe('bao');
});
