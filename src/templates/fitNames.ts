import { useLayoutEffect, type RefObject } from 'react';

/*
 * Mẫu nguồn thiết kế cho tên một chữ ("Hoàng", "Lan"). Tên hai chữ trở lên ("Quốc Khánh") làm vỡ vài chỗ:
 *  - chữ ký SVG cuối thiệp tràn khung nên bị cắt hai đầu;
 *  - bìa xuống thêm dòng, tên bị ảnh/phong bì che (vom-dat, o-liu) hoặc chạm nút nhạc (bien-hen).
 * Ở các chỗ đó thu nhỏ chữ cho vừa. Tên vừa sẵn thì không đụng tới (bản demo giữ nguyên như nguồn).
 */
const COVER: Record<string, { el: string; margin: number }> = {
  'vom-dat': { el: 'h1[class*="style_names__"]', margin: 40 },
  'o-liu': { el: 'h1[class*="style_cover1__"]', margin: 90 },
  'bien-hen': { el: 'h1[class*="style_coverNames__"]', margin: 130 },
};

function fit(root: HTMLElement, id: string) {
  root.querySelectorAll<SVGTextElement>('.tx-sign-text').forEach((text) => {
    text.style.fontSize = '';
    const max = (text.ownerSVGElement?.viewBox.baseVal.width || 360) - 16;
    let len = 0;
    try { len = text.getComputedTextLength(); } catch { /* chưa dựng hình */ }
    if (len > max) text.style.fontSize = `${(parseFloat(getComputedStyle(text).fontSize) * max / len).toFixed(2)}px`;
  });
  const rule = COVER[id];
  if (!rule) return;
  root.querySelectorAll<HTMLElement>(rule.el).forEach((h1) => {
    const names = Array.from(h1.querySelectorAll<HTMLElement>('[data-edit$=".shortName"]'));
    const sized = [h1, ...Array.from(h1.querySelectorAll<HTMLElement>('em'))];
    sized.forEach((el) => { el.style.fontSize = ''; });
    h1.style.whiteSpace = '';
    if (!names.some((n) => /\s/.test((n.textContent || '').trim()))) return;
    h1.style.whiteSpace = 'nowrap';
    h1.style.width = 'max-content';
    const avail = (h1.parentElement?.clientWidth || 0) - rule.margin, width = h1.offsetWidth;
    h1.style.width = '';
    if (avail <= 0 || width <= avail) return;
    const k = Math.max(0.35, avail / width), sizes = sized.map((el) => parseFloat(getComputedStyle(el).fontSize));
    sized.forEach((el, i) => { el.style.fontSize = `${(sizes[i] * k).toFixed(2)}px`; });
  });
}

export function useFitNames(rootRef: RefObject<HTMLElement>, id: string, deps: unknown[]) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!id || !root) return;
    let alive = true;
    const run = () => { if (alive) fit(root, id); };
    run();
    const fonts = document.fonts;
    void fonts?.ready.then(run);
    fonts?.addEventListener?.('loadingdone', run);
    window.addEventListener('resize', run);
    return () => { alive = false; fonts?.removeEventListener?.('loadingdone', run); window.removeEventListener('resize', run); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ...deps]);
}
