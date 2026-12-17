import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Card } from '../card/Card';
import { ReferenceShell, referenceIdOf } from '../templates/shared/ReferenceShell';
import type { GuestInfo } from '../card/ctx';
import { api } from '../lib/api';
import { normalize } from '../lib/defaults';
import { loadReferenceTemplate } from '../templates/store';
import type { Side, WeddingData } from '../lib/types';

const sideOf = (s: string | null): Side => (s === 'groom' || s === 'nha-trai' ? 'groom' : s === 'bride' || s === 'nha-gai' ? 'bride' : '');

/** Trang khách mở thiệp: /t/ten-thiep?g=MA_KHACH  hoặc  ?ten=Anh%20Nam&ben=nha-trai */
export default function GuestView() {
  const { slug = '' } = useParams();
  const [q] = useSearchParams();
  const [w, setW] = useState<WeddingData | null>(null);
  const [guest, setGuest] = useState<GuestInfo | null>(null);
  const [err, setErr] = useState('');
  const counted = useRef('');

  useEffect(() => {
    document.body.classList.add('guest-body');
    return () => document.body.classList.remove('guest-body');
  }, []);

  useEffect(() => {
    api
      .get(slug)
      .then(async (d) => {
        const n = normalize(d);
        await loadReferenceTemplate(referenceIdOf(n.template));
        setW(n);
        document.title = n.share.title || `Thiệp cưới ${n.groom.name} & ${n.bride.name}`;
      })
      .catch((e) => setErr(e.status === 404 ? 'Không tìm thấy thiệp này' : 'Không tải được thiệp, thử lại sau nhé'));

    const code = q.get('g') || '';
    const freeName = q.get('ten') || q.get('n') || '';
    const side = sideOf(q.get('ben') || q.get('side'));
    if (freeName || side) setGuest({ name: freeName, side });
    if (counted.current === slug) return;
    counted.current = slug;
    api
      .open(slug, code)
      .then((r) => r.guest && setGuest({ name: r.guest.name, side: (r.guest.side as Side) || side, code: r.guest.code }))
      .catch(() => {});
  }, [slug]);

  if (err) return <div className="page-loading">{err}</div>;
  if (!w) return <div className="page-loading heart-loading">♥</div>;
  return (
    <div className="guest-view">
      {referenceIdOf(w.template) ? (
        <ReferenceShell id={referenceIdOf(w.template)} w={w}><Card data={w} mode="live" autoplay guest={guest} /></ReferenceShell>
      ) : (
        <Card data={w} mode="live" guest={guest} />
      )}
    </div>
  );
}
