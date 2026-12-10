import type { CSSProperties, ReactNode } from 'react';
import { FullscreenCtx } from '../../card/ctx';
import { dotDate } from '../../lib/date';
import type { WeddingData } from '../../lib/types';
import generated from '../generated/heroes.json';
import './shell.css';

const shells = generated as unknown as Record<string, { shellBg?: string; shellNames?: string }>;
/** Tên ở khung ngoài của bản demo nguồn (có mẫu dùng tên ngắn khác tên trong thẻ). Chỉ dùng cho xem mẫu. */
export const referenceShellNames = (id: string) => shells[id]?.shellNames || '';

/**
 * Khung ngoài dùng chung của mọi mẫu tham chiếu (InvitationShell của nguồn):
 * mobile là nền phẳng theo màu mẫu; ≥640px có nền ảnh bìa mờ và thẻ 480px bo góc;
 * ≥1100px thêm khối tên/ngày bên trái. Chỉ dùng khi thiệp chiếm toàn bộ cửa sổ.
 */
export function ReferenceShell({ id, w, names: namesOverride, children }: { id: string; w: WeddingData; names?: string; children: ReactNode }) {
  // Như nguồn: khung ngoài hiện tên gọi (từ cuối của tên ngắn), vd "Văn Hoàng" → "Hoàng".
  const given = (v: string) => v.trim().split(/\s+/).pop() || '';
  const names = namesOverride || (w.brideFirst ? `${given(w.bride.name)} & ${given(w.groom.name)}` : `${given(w.groom.name)} & ${given(w.bride.name)}`);
  const style = { '--tbg': shells[id]?.shellBg || '#F3ECE3' } as CSSProperties;
  return (
    <div className="ref-shell" style={style}>
      <div className="ref-shell-backdrop" aria-hidden="true">{w.cover && <img src={w.cover} alt="" />}</div>
      <aside className="ref-shell-aside" aria-hidden="true">
        <span className="ref-shell-kicker">Thiệp mời cưới</span>
        <span className="ref-shell-names">{names}</span>
        {w.mainDate && <span className="ref-shell-date">{dotDate(w.mainDate, '.')}</span>}
        <span className="ref-shell-scroll">Cuộn để xem thiệp</span>
      </aside>
      <div className="ref-shell-card"><FullscreenCtx.Provider value>{children}</FullscreenCtx.Provider></div>
    </div>
  );
}

export const referenceIdOf = (template: string) => (template.startsWith('invio:') ? template.slice(6) : '');
