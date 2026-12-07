import openers from './generated/openers.json';

/*
 * Thay đổi trạng thái của bìa sau khi mở thiệp, quan sát từ trang nguồn lưu trữ
 * (scripts/extract-opener-states.mjs). Khoá phần tử: thẻ + lớp nguồn đầu tiên (có "__") + thứ tự
 * trong bìa theo thứ tự tài liệu — cùng thuật toán với script quan sát.
 */
/** early: nguồn áp ngay khi màn mở bắt đầu rời đi (vd style_go), còn lại áp lúc màn mở được gỡ. */
type Change = { key: string; add?: string[]; remove?: string[]; on?: string | null; removed?: boolean; early?: boolean };
type Entry = { kind: 'gate' | 'opener'; changes: Change[]; leaveMs?: number };
const data = openers as unknown as Record<string, Entry>;

/** Thời gian màn mở rời đi trước khi gỡ (đo trên trang nguồn); mặc định 1,2 giây. */
export const gateLeaveMs = (id: string) => (data[id]?.kind === 'gate' && data[id].leaveMs ? data[id].leaveMs! : 4000);
export const gateHeroChanges = (id: string) => (data[id]?.kind === 'gate' ? data[id].changes : []);

function keyed(hero: Element): Map<string, Element> {
  const counts: Record<string, number> = {};
  const map = new Map<string, Element>();
  for (const el of [hero, ...Array.from(hero.querySelectorAll('*'))]) {
    const cls = Array.from(el.classList).find(c => /__/.test(c)) || el.classList[0] || '';
    if (!cls) continue;
    const base = `${el.tagName.toLowerCase()}.${cls}`;
    counts[base] = (counts[base] || 0) + 1;
    map.set(`${base}#${counts[base]}`, el);
  }
  return map;
}

/** Áp (on=true) hoặc gỡ (on=false, khi xem lại hiệu ứng mở) thay đổi lên phần tử bìa. */
export function applyHeroChanges(hero: Element | null, changes: Change[], on: boolean) {
  if (!hero || !changes.length) return;
  const map = keyed(hero);
  for (const c of changes) {
    const el = map.get(c.key);
    if (!el) continue;
    for (const cls of c.add || []) if (cls !== 'undefined') el.classList.toggle(cls, on);
    for (const cls of c.remove || []) el.classList.toggle(cls, !on);
    if (c.on !== undefined && c.on !== null) el.setAttribute('data-on', on ? c.on : '0');
  }
}
