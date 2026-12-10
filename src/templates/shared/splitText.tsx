import { createElement, isValidElement, type ReactNode } from 'react';

/*
 * Tách chữ như SplitText của nguồn (chunk 4151, gọi từ chunk 8978 cho [data-fx-split]), nhưng dựng bằng React để không phá DOM của React.
 * Dùng thẻ riêng fx-char/fx-word/fx-mask để CSS của mẫu (".names span"…) không áp nhầm.
 *  - chars: mỗi từ là một khối không ngắt dòng, trong đó mỗi ký tự là một khối.
 *  - words/lines: mỗi từ nằm trong một khung che; lines gom từ theo dòng lúc chạy hiệu ứng (src/templates/fx.ts).
 */
export type SplitKind = 'chars' | 'words' | 'lines';
const piece = (tag: string, key: string, ...children: ReactNode[]) => createElement(tag, { key, 'aria-hidden': true }, ...children); // kiểu dáng: reference.css

export function splitText(value: string, kind: SplitKind, key: string): ReactNode {
  return value.normalize('NFC').split(/(\s+)/).filter(Boolean).map((part, i) => {
    const k = `${key}-s${i}`;
    if (!part.trim()) return ' ';
    if (kind === 'chars') return piece('fx-word', k, ...Array.from(part).map((ch, j) => piece('fx-char', `${k}-${j}`, ch)));
    return piece('fx-mask', k, piece('fx-word', `${k}-w`, part));
  });
}

/** Chữ thuần của cây đã dựng, làm aria-label (các mảnh chữ bị ẩn với trình đọc màn hình). */
export function plainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (isValidElement(node)) return node.type === 'br' ? ' ' : plainText((node.props as { children?: ReactNode }).children);
  return '';
}
