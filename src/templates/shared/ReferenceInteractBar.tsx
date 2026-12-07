import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useCard } from '../../card/ctx';
import { api } from '../../lib/api';
import { useReferenceInteractive } from './ReferenceSection';

type Heart = { key: number; x: number; d: number; s: number };
type Bubble = { key: number; name: string; message: string; lane: number };
// Demo wishes shown by the source preview when it has no submitted wishes.
const demoWishes = [
  { name: 'Tú & Nhi', message: 'Chúc hai bạn trăm năm hạnh phúc!' },
  { name: 'Lan Vũ', message: 'Mừng cho hai bạn quá! Hẹn gặp ở tiệc nha.' },
  { name: 'Minh Anh', message: 'Chúc hành trình chung của hai bạn luôn đầy ắp tiếng cười và yêu thương.' },
  { name: 'Hoàng Nam', message: 'Chúc mừng ngày vui! Mong hai bạn luôn nắm tay nhau qua mọi chặng đường.' },
  { name: 'Thu Hà', message: 'Cô dâu chú rể thật đẹp đôi. Chúc gia đình nhỏ luôn bình an và hạnh phúc nhé!' },
  { name: 'Phương Linh', message: 'Chúc tình yêu của hai bạn ngày càng dịu dàng, bền lâu và nhiều kỷ niệm đẹp.' },
];

/** Interaction bar from the reference template, connected to the local invitation state. */
export function ReferenceInteractBar({ show }: { show: boolean }) {
  const { w, mode, guest } = useCard();
  const ref = useReferenceInteractive();
  const rsvp = w.rsvp.enabled && w.sections.rsvp !== false;
  const wishes = w.wishes.enabled && w.sections.wishes !== false;
  const gift = mode === 'preview' || (w.sections.gift && [w.gift?.groom, w.gift?.bride].some(a => a && (a.qrImage || a.accountNumber || a.bankCode || a.accountName)));
  const [name, setName] = useState(guest?.name || '');
  const [message, setMessage] = useState('');
  const [askName, setAskName] = useState(false);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [count, setCount] = useState(0);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const serial = useRef(0);
  const bubbleSerial = useRef(0);
  const bubbleIndex = useRef(0);
  const currentWishes = useRef<{ name: string; message: string }[]>([]);
  const nameInput = useRef<HTMLInputElement>(null);
  const key = `lua-hearts:${mode === 'preview' ? 'xem-thu' : w.slug || 'xem-thu'}`;
  useEffect(() => { try { setCount(Number(localStorage.getItem(key)) || 0); } catch { /* storage unavailable */ } }, [key]);
  useEffect(() => { if (askName) nameInput.current?.focus(); }, [askName]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2600); return () => clearTimeout(timer); }, [toast]);
  const items = wishes ? [...(ref?.added || []), ...(ref?.wishes || [])] : [];
  currentWishes.current = items.length || mode === 'live' || !wishes ? items : demoWishes;
  const pushBubble = (wish: { name: string; message: string }) => {
    const id = ++bubbleSerial.current;
    setBubbles(old => [...old.slice(-2), { ...wish, key: id, lane: id % 3 }]);
  };
  useEffect(() => {
    const list = currentWishes.current;
    if (!list.length) { setBubbles([]); return; }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setBubbles(list.slice(0, 2).map((wish, i) => ({ ...wish, key: i, lane: i })));
      return;
    }
    const tick = () => { const current = currentWishes.current; if (current.length) pushBubble(current[bubbleIndex.current++ % current.length]); };
    tick();
    const timer = setInterval(tick, 2600);
    return () => clearInterval(timer);
  }, [currentWishes.current.length]);
  if (!rsvp && !wishes && !gift) return null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    const text = message.trim(), sender = name.trim();
    if (text.length < 3) { setToast('Lời chúc quá ngắn.'); return; }
    if (!sender) { setAskName(true); return; }
    inFlight.current = true;
    setBusy(true);
    try {
      if (mode === 'live') {
        const wish = await api.wish(w.slug, { name: sender, message: text, side: guest?.side || undefined });
        if (wish.approved) ref?.addWish(wish);
        setToast(wish.approved ? 'Cảm ơn bạn! Lời chúc đã được gửi tới cô dâu chú rể.' : 'Đã gửi! Lời chúc sẽ hiện sau khi cô dâu chú rể duyệt.');
      } else {
        ref?.addWish({ id: `xem-thu-${Date.now()}`, wedding: w.slug, name: sender, message: text, side: guest?.side || '', createdAt: new Date().toISOString(), approved: true, hidden: false });
        setToast('Bản xem thử — lời chúc không được lưu.');
      }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) pushBubble({ name: sender, message: text });
      setMessage(''); setAskName(false);
    } catch (error) { setToast((error as Error).message); } finally { inFlight.current = false; setBusy(false); }
  };
  const heart = () => {
    setCount(old => { const next = old + 1; try { localStorage.setItem(key, String(next)); } catch { /* storage unavailable */ } return next; });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const next = Array.from({ length: 6 }, () => ({ key: ++serial.current, x: Math.round(60 * Math.random() - 30), d: Math.round(900 + 700 * Math.random()), s: +(0.7 + 0.7 * Math.random()).toFixed(2) }));
    setHearts(old => [...old.slice(-18), ...next]);
  };
  return <div className={`ib ${show ? 'is-on' : ''}`} {...(!show ? { inert: '' } : {})}>
    <div className="ib-in">
      {wishes && <ul className="ib-bubbles" aria-label="Lời chúc của khách">{bubbles.map(b => <li className={`ib-bub ib-l${b.lane}`} key={b.key} onAnimationEnd={() => setBubbles(old => old.filter(item => item.key !== b.key))}><b>{b.name}</b> {b.message}</li>)}</ul>}
      <div className="ib-burst" aria-hidden="true">{hearts.map(h => <i key={h.key} style={{ '--x': `${h.x}px`, '--d': `${h.d}ms`, '--s': h.s } as CSSProperties} onAnimationEnd={() => setHearts(old => old.filter(item => item.key !== h.key))}>♥</i>)}</div>
      <p className={`ib-toast ${toast ? 'on' : ''}`} role="status" aria-live="polite">{toast}</p>
      <form className="ib-bar" onSubmit={submit} noValidate>
        {askName && <label className="ib-name"><span>Tên của bạn</span><input ref={nameInput} type="text" maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="Ví dụ: Minh Phạm" autoComplete="name" /><button type="submit" className="ib-name-ok" disabled={busy}>Gửi</button></label>}
        {rsvp && <button type="button" className="ib-rsvp" onClick={() => ref?.openSheet('rsvp')} aria-haspopup="dialog">RSVP</button>}
        {wishes && <span className="ib-wish"><input type="text" value={message} onChange={e => setMessage(e.target.value)} maxLength={300} placeholder="Gửi lời chúc..." aria-label="Viết lời chúc gửi cô dâu chú rể" enterKeyHint="send" /><button type="submit" aria-label="Gửi lời chúc" disabled={busy || !message.trim()}><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4l17.4-7.5c.8-.4.8-1.5 0-1.8L3.4 3.6c-.7-.3-1.4.3-1.2 1L4 11l9 1-9 1-1.8 6.4c-.2.7.5 1.3 1.2 1z" /></svg></button></span>}
        <button type="button" className="ib-heart" onClick={heart} aria-label={`Bắn tim (đã bắn ${count})`}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.5 3.4 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z" fill="currentColor" /></svg><b>{count > 999 ? '999+' : count}</b><span className="ib-sr">Bắn tim</span></button>
        {gift && <button type="button" className="ib-gift" onClick={() => ref?.openSheet('gift')} aria-label="Mừng cưới qua mã QR" aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C10.5 4 7 3.6 6.6 5.6 6.3 7.2 9 7.5 12 7.5zm0 0c1.5-3.5 5-3.9 5.4-1.9.3 1.6-2.4 1.9-5.4 1.9z" /></svg></button>}
      </form>
    </div>
  </div>;
}
