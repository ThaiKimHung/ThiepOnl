// Xuất CSV mở được bằng Excel: UTF-8 có BOM, mọi ô đặt trong ngoặc kép.

export type Cell = string | number | null | undefined;
/** Số điện thoại cần giữ nguyên dạng chữ (bảng tính tự bỏ số 0 đầu và dấu +). */
export const phoneCell = (phone: string) => ({ phone });

/** Ô bắt đầu bằng = + - @ (hoặc tab/xuống dòng) bị bảng tính chạy như công thức. */
const FORMULA = /^[=+\-@\t\r]/;
function cellText(c: Cell | { phone: string }): string {
  if (c && typeof c === 'object') return /^(0\d+|\+[\d ().-]+)$/.test(c.phone) ? `="${c.phone}"` : cellText(c.phone);
  const s = String(c ?? '');
  // Thêm ' phía trước: nội dung do khách gõ vẫn là chữ thường.
  return typeof c === 'string' && FORMULA.test(s) ? `'${s}` : s;
}
export const toCsv = (rows: (Cell | { phone: string })[][]) =>
  '﻿' + rows.map((r) => r.map((c) => `"${cellText(c).replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';

/** Đọc lại ô đã xuất: bỏ ' chống công thức và dạng ="0901…". */
export const fromCsvCell = (s: string) => s.replace(/^="(.*)"$/, '$1').replace(/^'(?=[=+\-@])/, '');

export function downloadCsv(name: string, rows: (Cell | { phone: string })[][]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  a.download = name.endsWith('.csv') ? name : `${name}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
