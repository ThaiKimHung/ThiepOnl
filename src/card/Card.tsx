import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { CardCtx, type CardMode, type GuestInfo } from './ctx';
import { getTheme, type ThemeDef } from '../themes';
import type { SectionKey, Side, WeddingData } from '../lib/types';
import { placeholder } from '../lib/placeholder';
import { lunarText } from '../lib/lunar';
import { dotDate } from '../lib/date';
import { DEFAULT_ORDER, initials } from '../lib/defaults';
import { Hero } from './Hero';
import { Calendar, Couple, DressCode, Events, Invite, MapSection, Quote, Schedule, Story, Thanks } from './Sections';
import { Countdown, Gallery, Rsvp, Wishes } from './Interactive';
import { Opener } from './Openers';
import { Fx } from './Fx';
import { Gift } from './Gift';
import {orderReferenceLayout} from '../templates/order';
import { templates as referenceTemplates, hasGateOpen, hasHeroOpener, hasReferenceGate, hasReferenceHero, referenceLayout, referenceRevealPairs, referenceRoles, referenceRootClass, referenceRootStyle, referenceSectionClass, sectionHasMusicToggle, ReferenceHero } from '../templates/shared/ReferenceHero';
import { ReferenceProvider, ReferenceSection, ReferenceSheet } from '../templates/shared/ReferenceSection';
import { ReferenceInteractBar } from '../templates/shared/ReferenceInteractBar';
import { useReferenceFx } from '../templates/fx';
import { useCoverPetals } from '../templates/petals';
import { useLazyPhotos } from '../templates/lazyPhotos';
import { useReferenceTemplate } from '../templates/store';
import { useFitNames } from '../templates/fitNames';
import { applyHeroChanges, gateHeroChanges, gateLeaveMs } from '../templates/opener';
import { playGateTimeline, trackGateFrames } from '../templates/gate/timelines';
import { AutoScrollStatus, useAutoScroll } from '../templates/autoscroll';
import { isDemo } from '../templates/shared/album';
import './card.css';
import '../themes/themes.css';

/**
 * Mẫu có hook hiện dần riêng trong JS nguồn: chỉ lớp khớp `only` được gắn trạng thái, khi tỉ lệ giao ≥ threshold.
 * `by`: ngưỡng riêng theo lớp của phần tử. `lift`: phần tử khớp không nhận trạng thái mà chuyển lên tổ tiên `selector` gần nhất.
 * sen-hac (chunk 3121, component R): mỗi <section> tự quan sát với ngưỡng riêng, không rootMargin, thêm style_on; hoa sen chỉ theo section cha.
 */
type RevealHook = { only: RegExp; threshold: number; by?: [RegExp, number][]; lift?: [RegExp, string] };
const SOURCE_REVEAL_HOOK: Record<string, RevealHook> = {
  'moc-thu': { only: /^style_(cardWrap|rv)__/, threshold: 0.2 },
  'hoai-niem': { only: /^style_rv__/, threshold: 0.18 },
  'sen-hac': {
    only: /^style_(envSec|info|couple|save|tl|gentle|lotus)__/, threshold: 0.25, lift: [/^style_lotus__/, 'section'],
    by: [[/^style_envSec__/, 0.3], [/^style_info__/, 0.12], [/^style_couple__/, 0.2], [/^style_save__/, 0.2], [/^style_tl__/, 0.15], [/^style_gentle__/, 0.12]],
  },
};

const SECTIONS: Record<SectionKey, () => JSX.Element | null> = {
  quote: Quote,
  invite: Invite,
  couple: Couple,
  events: Events,
  countdown: Countdown,
  calendar: Calendar,
  story: Story,
  gallery: Gallery,
  schedule: Schedule,
  dresscode: DressCode,
  map: MapSection,
  rsvp: Rsvp,
  wishes: Wishes,
  thanks: Thanks,
  gift: Gift,
};

/** Mẫu tham chiếu không có ô "sảnh / tầng" riêng: ghi kèm sau tên địa điểm để khách vẫn biết đi đâu. */
const withHalls = (w: WeddingData): WeddingData => ({ ...w, events: w.events.map((e) => (e.hall?.trim() ? { ...e, venue: [e.venue, e.hall.trim()].filter(Boolean).join(' – ') } : e)) });

export function themeStyle(t: ThemeDef, w?: WeddingData): CSSProperties {
  const v = t.vars;
  const s: Record<string, string> = {
    '--bg': v.bg,
    '--bg2': v.bg2,
    '--paper': v.paper,
    '--ink': v.ink,
    '--muted': v.muted,
    '--accent': w?.colors?.accent || v.accent,
    '--accent2': v.accent2,
    '--line': v.line,
    '--on-accent': v.onAccent,
    '--f-display': w?.fonts?.display || v.display,
    '--f-script': w?.fonts?.script || v.script,
    '--f-body': w?.fonts?.body || v.body,
    '--radius': v.radius,
  };
  if (w?.fonts?.customUrl && w.fonts.customName) s['--f-display'] = `'${w.fonts.customName}', ${s['--f-display']}`;
  return s as CSSProperties;
}

export interface CardProps {
  data: WeddingData;
  mode: CardMode;
  guest?: GuestInfo | null;
  /** đổi số này để phát lại hiệu ứng mở thiệp (trình soạn) */
  replay?: number;
  /** bỏ qua hiệu ứng mở trong chế độ xem trước */
  skipOpener?: boolean;
  /** Thử phát nhạc ngay khi mở như trang nguồn; trình duyệt chặn thì giữ trạng thái tắt. */
  autoplay?: boolean;
  className?: string;
}

export function Card(props: CardProps) {
  const referenceId = props.data.template.startsWith('invio:') ? props.data.template.slice(6) : '';
  const state = useReferenceTemplate(referenceId);
  if (referenceId && !hasReferenceHero(referenceId)) return <div className="page-loading">Mẫu này chưa có bản dựng thiệp. Hãy chọn mẫu khác trong trình soạn.</div>;
  if (state === 'error') return <div className="page-loading">Không tải được mẫu thiệp, tải lại trang nhé.</div>;
  if (state === 'loading') return <div className="page-loading heart-loading">♥</div>;
  return <CardContent {...props} />;
}

/** Như bộ chọn của nguồn (chunk 5742): dock, nút nhạc thư viện lx, nút đĩa than / nút mở phong bì có data-music-toggle tự xử lý nhạc. */
const MUSIC_CONTROLS = '.dk-music, .lx-music, [data-music-toggle]';

function CardContent({ data: w, mode, guest = null, replay = 0, skipOpener = false, autoplay = false, className = '' }: CardProps) {
  const referenceId = w.template.startsWith('invio:') ? w.template.slice(6) : '';
  const pilotTheme: Record<string, string> = { 'moc-thu': 'thu-tay', 'huong-cang': 'song-hy', 'tinh-khoi': 'khan-voan' };
  const t = getTheme(pilotTheme[referenceId] || w.template);
  const scrollRef = useRef<HTMLDivElement>(null);
  const refRootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  // Mẫu tham chiếu: "Theo mẫu" nghĩa là dùng đúng màn mở của nguồn; mẫu nguồn không có màn mở thì hiện bìa ngay.
  const refGate = !!referenceId && hasReferenceGate(referenceId);
  const useRefGate = refGate && !w.effects?.opener;
  const persistentGate = useRefGate && hasGateOpen(referenceId);
  const opener = (w.effects?.opener || (referenceId ? 'none' : t.opener)) as ThemeDef['opener'];
  const fx = (w.effects?.fx || (referenceId ? 'none' : t.fx)) as ThemeDef['fx'];
  const showOpener = mode !== 'thumb' && !skipOpener && (useRefGate || opener !== 'none');
  const [opened, setOpened] = useState(!showOpener);
  const [playing, setPlaying] = useState(false);
  // Nút đĩa than của nguồn (data-music-toggle): không có nhạc thì chỉ đổi hiển thị (nguồn: state O khi dock không có .dk-music).
  const [vinylOn, setVinylOn] = useState(false);
  const [heroOpened, setHeroOpened] = useState(false);
  // Màn mở đang rời đi (is-leaving của nguồn) trước khi gỡ và mở khoá cuộn.
  const [leaving, setLeaving] = useState(false);
  const pressed = useRef<Element | null>(null);
  // Trình duyệt chặn tự phát nhạc: hiện gợi ý "Chạm để bật nhạc" như nguồn và bật ở lần chạm đầu.
  const [musicBlocked, setMusicBlocked] = useState(false);

  useEffect(() => {
    if (mode === 'thumb') return;
    setOpened(!showOpener);
    setHeroOpened(false);
    setVinylOn(false);
    setLeaving(false);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [replay, showOpener, mode]);

  // Font tự tải lên
  useEffect(() => {
    const { customUrl, customName } = w.fonts || ({} as WeddingData['fonts']);
    if (!customUrl || !customName) return;
    const f = new FontFace(customName, `url(${customUrl})`);
    f.load().then((ff) => document.fonts.add(ff)).catch(() => {});
  }, [w.fonts?.customUrl, w.fonts?.customName]);

  const ctx = useMemo(() => {
    const groomFirst = !w.brideFirst;
    const pair = (groomFirst ? [w.groom, w.bride] : [w.bride, w.groom]) as [typeof w.groom, typeof w.bride];
    const pairSide: [Side, Side] = groomFirst ? ['groom', 'bride'] : ['bride', 'groom'];
    const img = (src: string | undefined, seed: number, label?: string) => src || placeholder(seed, 800, 1000, label);
    const shown = referenceId && !isDemo(w) ? withHalls(w) : w;
    return { w: shown, t, mode, guest, pair, pairSide, img, lunar: w.showLunar ? lunarText(w.mainDate) : '' };
  }, [w, t, mode, guest, referenceId]);

  // Hiện dần khi cuộn tới
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const els = root.querySelectorAll('[data-reveal]');
    if (mode === 'thumb') {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    if (!opened) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }
      },
      { root: root.closest('.ref-shell') ? null : root, threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    els.forEach((el) => {
      if (!el.classList.contains('in')) io.observe(el);
    });
    // phần tử mới xuất hiện sau (vd: ô "cảm ơn" sau khi gửi, lời chúc mới)
    const mo = new MutationObserver((muts) => {
      for (const m of muts)
        m.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          const list = n.matches('[data-reveal]') ? [n] : [];
          list.push(...(Array.from(n.querySelectorAll('[data-reveal]')) as HTMLElement[]));
          list.forEach((el) => !el.classList.contains('in') && io.observe(el));
        });
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [mode, w, opened]);

  // Mẫu tham chiếu: runtime nguồn thêm lớp trạng thái (style_on…) khi phần tử cuộn tới; thiếu lớp này phần tử ẩn mãi.
  useEffect(() => {
    const root = scrollRef.current;
    // Mộc Thư chỉ quan sát cardWrap và rv bằng hook T của nguồn (threshold .2).
    // card và posy là phần tử con, không được tự thêm lớp on.
    // Hoài Niệm: nguồn chỉ gắn on lên khối rv (component D, threshold .18); paper đổi theo cha.
    const sourceHook = referenceId ? SOURCE_REVEAL_HOOK[referenceId] : undefined;
    const pairs = referenceId ? referenceRevealPairs(referenceId).filter(([cls]) => !sourceHook || sourceHook.only.test(cls)) : [];
    if (!root || !pairs.length) return;
    const find = (scope: ParentNode) => pairs.flatMap(([c, state]) => {
      const cls = CSS.escape(c);
      const found = Array.from(scope.querySelectorAll(`[data-ref-part] .${cls}, [data-ref-part].${cls}`));
      if (scope instanceof Element && scope.matches(`[data-ref-part] .${cls}, [data-ref-part].${cls}`)) found.push(scope);
      const lifted = sourceHook?.lift?.[0].test(c) ? sourceHook.lift[1] : '';
      return found.flatMap((el) => { const t = lifted ? el.closest(lifted) : el; return t ? [[t, state] as const] : []; });
    });
    const need = (el: Element) => sourceHook?.by?.find(([re]) => Array.from(el.classList).some((c) => re.test(c)))?.[1] ?? sourceHook?.threshold ?? 0;
    if (mode === 'thumb') {
      find(root).forEach(([el, state]) => el.classList.add(state));
      return;
    }
    const pending = new Map<Element, Set<string>>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const view = e.rootBounds?.height || root.clientHeight;
        if (!e.isIntersecting || (sourceHook ? e.intersectionRatio < need(e.target) : (e.intersectionRatio < 0.1 && e.intersectionRect.height < view * 0.2))) continue;
        pending.get(e.target)?.forEach((state) => e.target.classList.add(state));
        pending.delete(e.target);
        io.unobserve(e.target);
      }
    }, { root: root.closest('.ref-shell') ? null : root, threshold: [0, 0.1, 0.12, 0.15, 0.18, 0.2, 0.3, 0.5] });
    const observe = (scope: ParentNode) => find(scope).forEach(([el, state]) => {
      if (el.classList.contains(state)) return;
      if (!pending.has(el)) pending.set(el, new Set());
      pending.get(el)!.add(state);
      io.observe(el);
    });
    observe(root);
    const mo = new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n instanceof Element && observe(n))));
    mo.observe(root, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [mode, w, referenceId]);

  useEffect(() => trackGateFrames(referenceId), [referenceId]); // vintage-1: mốc bắt đầu timeline như GSAP

  // Màn mở rời đi: chạy timeline của nguồn rồi gỡ màn mở; mẫu không có timeline thì chờ theo thời gian đo được.
  useLayoutEffect(() => {
    if (!leaving) return;
    const done = () => {
      setLeaving(false); setOpened(true);
      // Màn mở nằm trong luồng nội dung (vintage-1) không bị gỡ nên giữ vị trí cuộn như nguồn.
      if (persistentGate) return;
      scrollRef.current?.scrollTo({ top: 0 }); (scrollRef.current?.closest('.ref-shell') as HTMLElement | null)?.scrollTo({ top: 0 });
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = window.setTimeout(done, 0); return () => clearTimeout(t); }
    const gate = refRootRef.current?.querySelector<HTMLElement>(':scope > [data-reference-gate]') || null;
    let finished = false;
    const finish = () => { if (!finished) { finished = true; done(); } };
    const cancel = gate ? playGateTimeline(referenceId, gate, pressed.current || gate.querySelector('.lx-art, .lx-open'), finish) : null;
    // Như nguồn: nút mở bị vô hiệu trong lúc rời đi.
    gate?.querySelectorAll<HTMLButtonElement>('button.lx-art, button.lx-open').forEach((b) => { b.disabled = true; });
    // Dự phòng khi trình duyệt ngưng rAF (tab ẩn).
    const timer = window.setTimeout(finish, cancel ? gateLeaveMs(referenceId) + 1500 : gateLeaveMs(referenceId));
    return () => { cancel?.(); clearTimeout(timer); };
  }, [leaving, referenceId, persistentGate]);

  // Bìa sau khi mở màn mở: lớp trạng thái nguồn thêm vào (vd ảnh polaroid "rửa" từ mờ sang nét).
  // Không có màn mở (người dùng tắt) cũng phải áp, nếu không bìa hong-phan trống trơn.
  useLayoutEffect(() => {
    if (!referenceId) return;
    const heroCls = (referenceTemplates[referenceId]?.hero.a.class || '').split(/\s+/)[0];
    if (!heroCls) return;
    // Màn mở có thể dùng chung lớp nền với bìa (nhung-do): bỏ qua màn mở khi tìm bìa.
    const hero = refRootRef.current?.querySelector(`:scope > .${CSS.escape(heroCls)}:not([data-reference-gate])`) || null;
    const changes = gateHeroChanges(referenceId);
    applyHeroChanges(hero, changes.filter((c) => c.early), opened || leaving);
    applyHeroChanges(hero, changes.filter((c) => !c.early), opened);
  }, [referenceId, mode, opened, leaving]);

  // Hiệu ứng hiện dần khi cuộn của mẫu nguồn (data-fx, tpl-rv…).
  // Như nguồn: tạo một lần khi tải (bìa chạy hiệu ứng ngay dưới màn mở), gỡ màn mở không phát lại.
  useReferenceFx(refRootRef, scrollRef, !!referenceId && mode !== 'thumb', [referenceId, mode, replay]);
  useFitNames(refRootRef, referenceId, [w.groom.name, w.bride.name, w.brideFirst, mode, replay, opened]);
  useLazyPhotos(refRootRef, !!referenceId && mode !== 'thumb', [referenceId]);
  useCoverPetals(refRootRef, referenceId === 'vintage-1' && mode !== 'thumb', [mode, replay]);

  const play = useCallback(() => {
    const a = audioRef.current;
    if (!a || !w.music.enabled || !w.music.src) return;
    a.volume = 0.7;
    a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [w.music.enabled, w.music.src]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) play();
    else {
      a.pause();
      setPlaying(false);
    }
  };

  useEffect(() => {
    const a = audioRef.current;
    if (!autoplay || mode === 'thumb' || !a) return;
    let started = false;
    const onPlay = () => { started = true; setMusicBlocked(false); };
    a.addEventListener('playing', onPlay);
    a.play().then(onPlay).catch(() => setMusicBlocked(true));
    // Như nguồn: sau 400ms chưa chạy thì coi là bị chặn.
    const timer = setTimeout(() => { if (!started && a.paused) setMusicBlocked(true); }, 400);
    return () => { clearTimeout(timer); a.removeEventListener('playing', onPlay); };
  }, [autoplay, mode, w.music.src]);

  useEffect(() => {
    if (!musicBlocked || playing) return;
    // Lần tương tác đầu (trừ chính nút nhạc/nút mở có bật nhạc) phát nhạc.
    // Như nguồn: lần tương tác chạm vào nút nhạc không tính (nút tự bật/tắt), listener giữ đến khi có lần tương tác khác.
    const h = (e: Event) => { if ((e.target as Element | null)?.closest?.(MUSIC_CONTROLS)) { clearInterval(poll); return; } off(); play(); }; // dừng bộ dò: nếu nó bật nhạc giữa pointerdown và click thì click lại tắt
    const events = ['pointerdown', 'touchend', 'keydown', 'click']; // như nguồn
    const off = () => events.forEach((ev) => window.removeEventListener(ev, h, { capture: true }));
    events.forEach((ev) => window.addEventListener(ev, h, { capture: true, passive: true }));
    // Như nguồn: trình phát nguồn tạo sau khi trang đã có kích hoạt người dùng thì chạy ngay → trang đã từng kích hoạt
    // (vd khách đã chạm trước khi nhạc tải xong) mà nhạc còn bị chặn thì thử phát lại.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    const poll = ua ? window.setInterval(() => { if (ua.hasBeenActive) { clearInterval(poll); play(); } }, 250) : 0;
    return () => { clearInterval(poll); off(); };
  }, [musicBlocked, playing, play]);

  useEffect(() => {
    // Không có hiệu ứng mở → phát nhạc ở lần chạm đầu tiên
    if (mode !== 'live' || showOpener) return;
    // Chạm vào chính nút nhạc không tính là "lần chạm đầu": nếu phát ngay ở pointerdown thì click sau đó sẽ tắt nhạc ngay.
    const h = (e: Event) => { if ((e.target as Element | null)?.closest?.(MUSIC_CONTROLS)) return; window.removeEventListener('pointerdown', h); play(); };
    window.addEventListener('pointerdown', h);
    return () => window.removeEventListener('pointerdown', h);
  }, [mode, showOpener, play]);

  useEffect(() => {
    if (mode === 'live' || autoplay) return;
    audioRef.current?.pause();
    setPlaying(false);
  }, [w.music.src, mode, replay]);

  const hasMusic = mode !== 'thumb' && w.music.enabled && !!w.music.src;
  const openGate = (target: Element) => {
    if (leaving || opened) return;
    pressed.current = target.closest('button');
    play();
    setLeaving(true);
  };
  // Màn mở phủ trang khoá cuộn; phong bì nằm trong luồng nội dung (vintage-1) vẫn cho cuộn như nguồn.
  const scrollLocked = (!!referenceId && useRefGate && !persistentGate && !opened) || (!!referenceId && hasHeroOpener(referenceId) && !heroOpened);
  const getShellScroller = useCallback(() => (scrollRef.current?.closest('.ref-shell') as HTMLElement | null) || null, []);
  const auto = useAutoScroll(getShellScroller, scrollLocked, !!referenceId && autoplay && mode !== 'thumb');
  // Mẫu tham chiếu giữ DOM nguồn: bấm màn mở để mở thiệp, nút nhạc ở dock bật/tắt nhạc.
  const onReferenceClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest('.dk-music, .lx-music')) { e.stopPropagation(); toggle(); return; }
    // Nút đĩa than (data-music-toggle, trừ nút mở thiệp data-opener): là <button> thật nên Enter/Space đã sinh click, không xử lý thêm ở onKeyDown.
    // Nguồn bấm .dk-music của dock; thiệp không bật nhạc (không có dock) thì chỉ đổi trạng thái hiển thị.
    if (el.closest('[data-music-toggle]:not([data-opener])')) { e.stopPropagation(); if (hasMusic) toggle(); else setVinylOn((v) => !v); return; }
    // Nút mở nằm trong bìa (phong bì vang-do, nhung-hy, o-liu): chuyển sang bìa đã mở và bật nhạc như nguồn.
    if (!heroOpened && el.closest('[data-opener]') && hasHeroOpener(referenceId)) { setHeroOpened(true); if (!playing) play(); return; }
    const gate = el.closest('[data-reference-gate]');
    if (!opened && gate && (!persistentGate || gate.querySelector('button')?.contains(el))) openGate(el);
  };
  const onReferenceKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target as HTMLElement;
    if (el.matches('.dk-music')) { e.preventDefault(); toggle(); }
    else if (!heroOpened && el.matches('[data-opener]') && hasHeroOpener(referenceId)) { e.preventDefault(); setHeroOpened(true); if (!playing) play(); }
    else if (!opened && el.matches('[data-reference-gate]')) { e.preventDefault(); openGate(el); }
  };
  const order = (w.order?.length ? w.order : DEFAULT_ORDER).filter((k) => w.sections[k] !== false);
  // Mẫu tham chiếu không có phần RSVP/lời chúc/quà mà người dùng bật → thêm phần cũ trước phần kết của nguồn.
  const legacyExtra: SectionKey[] = [];
  let legacyAt = -1;
  // Bản xem mẫu giữ đúng nguồn; chỉ thiệp thật mới thêm phần cũ để tính năng người dùng đã bật không biến mất.
  if (referenceId && mode === 'live') {
    const roles = referenceRoles(referenceId);
    const giftData = [w.gift?.groom, w.gift?.bride].some((a) => a && (a.qrImage || a.accountNumber || a.bankCode || a.accountName));
    if (w.rsvp.enabled && w.sections.rsvp !== false && !roles.has('rsvp')) legacyExtra.push('rsvp');
    if (w.wishes.enabled && w.sections.wishes !== false && !roles.has('wishes')) legacyExtra.push('wishes');
    if (w.sections.gift && giftData && !roles.has('gift')) legacyExtra.push('gift');
    const layout = referenceLayout(referenceId);
    const sections = layout.filter((l) => l.k === 'section');
    const last = sections[sections.length - 1];
    // Chèn trước phần kết (footer / lời cảm ơn) nếu có, nếu không thì ngay sau phần nội dung cuối.
    if (last) legacyAt = last.node?.t === 'footer' || last.node?.a['data-ref-role'] === 'thanks' ? last.index : layout.find((l) => l.index > last.index)?.index ?? -1;
  }
  const ini = initials(w) as [string, string];
  const names = [ctx.pair[0].name, ctx.pair[1].name] as [string, string];

  return (
    <CardCtx.Provider value={ctx}>
      <div
        className={`card-shell theme-${t.id} ${t.dark ? 'is-dark' : ''} is-${mode} ${opened ? 'opened' : 'closed'} ${scrollLocked ? 'scroll-locked' : ''} ${className}`}
        data-theme={t.id}
        data-reference-template={referenceId || undefined}
        data-reference-persistent-gate={persistentGate || undefined}
        style={themeStyle(t, w)}
      >
        <div className="card-scroll" ref={scrollRef}>
          <div className="card-page">
            <div ref={refRootRef} data-gate-stage={refGate ? (!useRefGate || mode === 'thumb' || opened ? 'open' : leaving ? 'leaving' : 'closed') : undefined} className={referenceId ? referenceRootClass(referenceId) : undefined} style={referenceId ? referenceRootStyle(referenceId) : undefined} onClick={referenceId ? onReferenceClick : undefined} onKeyDown={referenceId ? onReferenceKey : undefined}>
            {!referenceId && <Hero />}
            {!referenceId && order.map((k) => {
              const C = SECTIONS[k];
              if (k === 'rsvp' && !w.rsvp.enabled) return null;
              if (k === 'wishes' && !w.wishes.enabled) return null;
              return <C key={k} />;
            })}
            {referenceId && (
              <ReferenceProvider>
                {orderReferenceLayout(referenceLayout(referenceId),w.order).map((l) => {
                  if (l.k === 'gate') return useRefGate && mode !== 'thumb' && (!opened || hasGateOpen(referenceId)) ? <ReferenceHero key={`gate-${replay}`} id={referenceId} part="gate" playing={playing} leaving={leaving} gateOpened={opened} /> : null;
                  if (l.k === 'hero') return <ReferenceHero key="hero" id={referenceId} part="hero" playing={playing} heroOpened={heroOpened} vinylOn={vinylOn} />;
                  const legacy = l.index === legacyAt ? legacyExtra.map((k) => {
                    const C = SECTIONS[k];
                    return <div className={referenceSectionClass(referenceId, k)} key={`legacy-${k}`}><C /></div>;
                  }) : null;
                  if (l.k === 'extra') {
                    if ((l.node?.a.class || '').split(/\s+/).includes('ib')) return mode === 'thumb' ? null : <ReferenceInteractBar key={l.index} show={opened} />;
                    return <Fragment key={l.index}>{legacy}{l.dock && !hasMusic ? null : <ReferenceHero id={referenceId} part={l.index} playing={playing} musicHint={musicBlocked && !playing} />}</Fragment>;
                  }
                  return <Fragment key={l.index}>{legacy}<ReferenceSection id={referenceId} index={l.index} {...(sectionHasMusicToggle(referenceId, l.index) ? { playing, vinylOn } : {})} /></Fragment>;
                })}
                {legacyAt < 0 && legacyExtra.map((k) => {
                  const C = SECTIONS[k];
                  return <div className={referenceSectionClass(referenceId, k)} key={`legacy-${k}`}><C /></div>;
                })}
                {mode !== 'thumb' && <ReferenceSheet />}
              </ReferenceProvider>
            )}
            </div>
            {/* Mẫu tham chiếu đã có phần kết riêng; nguồn không có dòng này. */}
            {!referenceId && <footer className="card-foot">
              Thiệp cưới {names[0]} & {names[1]} · {dotDate(w.mainDate, '.')}
            </footer>}
          </div>
        </div>

        {mode !== 'thumb' && opened && <Fx kind={fx} colors={t.fxColors} />}

        {hasMusic && <audio ref={audioRef} src={w.music.src} loop preload={autoplay ? 'auto' : 'none'} onPlay={() => { setPlaying(true); setMusicBlocked(false); }} onPause={() => setPlaying(false)} />}
        {hasMusic && !referenceId && (
          <>
            <button className={`music-btn ${playing ? 'on' : ''}`} onClick={toggle} aria-label={playing ? 'Tắt nhạc' : 'Bật nhạc'}>
              <span className="disc" />
              {!playing && <span className="music-x" />}
            </button>
          </>
        )}

        {mode !== 'thumb' && !referenceId && opened && (w.rsvp.enabled || w.wishes.enabled) && (
          <div className="quick-bar">
            {w.rsvp.enabled && (
              <button onClick={() => scrollRef.current?.querySelector('#rsvp')?.scrollIntoView({ behavior: 'smooth' })}>✓ Xác nhận</button>
            )}
            {w.wishes.enabled && (
              <button onClick={() => scrollRef.current?.querySelector('#wishes')?.scrollIntoView({ behavior: 'smooth' })}>♥ Gửi lời chúc</button>
            )}
          </div>
        )}

        {!opened && !useRefGate && opener !== 'none' && (
          <Opener
            key={replay}
            kind={opener}
            theme={t}
            names={names}
            initials={ini}
            date={dotDate(w.mainDate)}
            guestName={guest?.name}
            greeting={w.guestGreeting || 'Trân trọng kính mời'}
            onOpen={play}
            onDone={() => setOpened(true)}
          />
        )}
        {referenceId && autoplay && <AutoScrollStatus status={auto.status} />}
      </div>
    </CardCtx.Provider>
  );
}
