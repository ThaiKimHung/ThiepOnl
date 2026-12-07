/*
 * Timeline rời đi của màn mở từng mẫu: tween (phần tử, thuộc tính, từ/tới, thời điểm, thời lượng, easing)
 * chép lại từ trang nguồn lưu trữ (research/invio-assets, hook màn mở dùng GSAP). `.$tên` là lớp module nguồn
 * (style_tên__hash). Các hiệu ứng phụ (mống mắt, rèm sóng, rèm đôi, văng mảnh, pháo giấy) ở cuối tệp.
 */
import { Timeline, trackFrames, type Position } from './tween';

export type GateContext = {
  tl: Timeline;
  el: HTMLElement;
  q: (selector: string) => HTMLElement[];
  /** Phần tử ngoài màn mở (bìa), vd ảnh bìa được tween cùng timeline. */
  outside: (selector: string) => HTMLElement | null;
  /** Tâm nút vừa bấm, tính theo màn mở. */
  origin: { x: number; y: number };
};

export const moduleSelector = (selector: string) => selector.replace(/\.\$(\w+)/g, '[class*="style_$1__"]');

export const gateTimelines: Record<string, (c: GateContext) => void> = {
  // Màn mở không bị gỡ: phong bì mở, ảnh chui ra và lật; xong mới sang trạng thái đã mở.
  'vintage-1': ({ tl, q }) => {
    const env = q('.$env')[0];
    const photo = q('.$photoPeek');
    const card = q('.$flipCard');
    // Nguồn bỏ dòng gợi ý và hiện ảnh ngay khi bấm.
    q('.$hint').forEach((n) => { n.style.display = 'none'; });
    photo.forEach((n) => { n.style.visibility = 'visible'; });
    tl.to(env, { scale: 0.96, duration: 0.12, ease: 'power2.out' })
      .to(env, { scale: 1, duration: 0.5, ease: 'elastic.out(1, .5)' })
      .to(q('.$seal'), { scale: 1.25, rotate: 18, duration: 0.18, ease: 'power2.out' }, '<')
      .to(q('.$seal'), { scale: 0, rotate: -70, autoAlpha: 0, duration: 0.35, ease: 'back.in(2.2)' })
      .to(q('.$flap'), { rotateX: 180, duration: 0.95, ease: 'power2.inOut', transformPerspective: 800 }, '<0.1')
      .fromTo(photo, { y: 0, yPercent: 105, rotation: -10, scale: 0.86 }, { y: 0, yPercent: -12, rotation: -7, scale: 1, duration: 1.15, ease: 'power3.out' }, '<0.45')
      .fromTo(card, { rotateY: 0 }, { rotateY: 180, duration: 0.65, ease: 'power2.inOut', transformPerspective: 900 }, '<0.12')
      .to(card, { rotateY: 360, duration: 0.75, ease: 'power2.inOut' }, '+=0.12')
      .to(env, { y: 6, duration: 0.25, yoyo: true, repeat: 1, ease: 'sine.inOut' }, '<0.3');
  },
  'hoai-niem': ({ tl, q, el }) => {
    const box = el.getBoundingClientRect();
    const print = q('.$print')[0]?.getBoundingClientRect();
    const x = print ? box.left + box.width / 2 - (print.left + print.width / 2) : 0;
    const y = print ? box.top + box.height / 2 - (print.top + print.height / 2) : 260;
    tl.addLabel('p').to(q('.$redBtn'), { scale: 0.85, duration: 0.08, yoyo: true, repeat: 1 }, 'p')
      .to(q('.$cam'), { scale: 0.97, duration: 0.08, yoyo: true, repeat: 1 }, 'p')
      .to(q('.$hint, .$pulse'), { autoAlpha: 0, duration: 0.15 }, 'p')
      .addLabel('f', 'p+=.15')
      .to(q('.$flashGlow'), { autoAlpha: 1, scale: 1, duration: 0.08 }, 'f')
      .to(q('.$flashGlow'), { autoAlpha: 0, duration: 0.5 }, 'f+=.16')
      .to(q('.$white'), { opacity: 1, duration: 0.08 }, 'f')
      .to(q('.$white'), { opacity: 0, duration: 0.6, ease: 'power1.out' }, 'f+=.16')
      .set(q('.$gateTop, .$gateBottom, .$counter'), { autoAlpha: 0 }, 'f+=.08')
      .addLabel('pr', 'p+=.5')
      .to(q('.$print'), { y: 300, duration: 1.5, ease: 'power1.inOut' }, 'pr')
      .to(q('.$print'), { rotation: 1, duration: 0.25, ease: 'sine.inOut', yoyo: true, repeat: 5 }, 'pr')
      .to(q('.$printImg img, .$printImg .lx-ph-label'), { filter: 'brightness(1) grayscale(0) sepia(.2)', duration: 1.8, ease: 'power1.inOut' }, 'p+=.8')
      .addLabel('lv', 'p+=2')
      .to(q('.$cam'), { y: -140, autoAlpha: 0, duration: 0.6, ease: 'power2.in' }, 'lv')
      .fromTo(q('.$print'), { rotation: -6 }, { x, y, rotation: 0, duration: 0.6, ease: 'power2.inOut', immediateRender: false }, 'lv')
      .addLabel('z', 'p+=2.6')
      .fromTo(q('.$print'), { filter: 'blur(0px) brightness(1)' }, { scale: 5.6, filter: 'blur(16px) brightness(0.75)', duration: 0.9, ease: 'power2.in', immediateRender: false }, 'z')
      .to(el, { autoAlpha: 0, duration: 0.35, ease: 'power1.in' }, 'z+=.6');
  },
  'thien-ha': ({ tl, q, el, outside }) => {
    const photo = outside('.$heroPhoto');
    if (photo) tl.fromTo(photo, { scale: 0.08, borderRadius: '50%' }, { scale: 1, borderRadius: '0px', duration: 1.35, ease: 'power3.inOut' }, 0);
    tl.to(q('.$gateSpark'), { y: (i: number) => -24 - (i % 4) * 16, x: (i: number) => (i % 2 ? 1 : -1) * (22 + (i % 3) * 12), scale: 0.2, autoAlpha: 0, stagger: 0.025, duration: 0.55, ease: 'power2.in' }, 0);
    tl.to(el, { yPercent: -105, duration: 1.15, ease: 'power3.inOut' }, 0.18);
  },
  'bien-hen': (c) => {
    const { tl, q } = c;
    tl.set(q('.$card'), { animation: 'none' })
      .to(q('.$card'), { rotateX: 35, rotateZ: 10, y: '-140%', scale: 0.8, duration: 1.1, ease: 'back.in(1.4)', transformPerspective: 900 })
      .to(q('.$gateK, .$gateNames, .$gateDate, .lx-hint'), { autoAlpha: 0, y: 20, stagger: 0.06, duration: 0.5 }, '<0.2');
    wave(c, '>-0.3', 1.4, 6);
  },
  'huong-cang': ({ tl, q, el, outside }) => {
    const cover = outside('.$cover');
    tl.addLabel('p').to(q('.$sealBreath'), { scale: 0.92, duration: 0.15, ease: 'power2.in' }, 'p')
      .to(q('.$sealGlow'), { scale: 1.6, autoAlpha: 0, duration: 0.45 }, 'p')
      .to(q('.$gateHint, .$gateGuest'), { autoAlpha: 0, duration: 0.25 }, 'p')
      .to(q('.$sealHalf'), { x: (i: number) => (i ? 2 : -2), duration: 0.2 }, 'p+=.3')
      .to(q('.$slit'), { autoAlpha: 1, duration: 0.15 }, 'p+=.4')
      .to(q('.$slit'), { boxShadow: '0 0 40px 14px rgba(255,214,120,.85)', duration: 0.4 }, 'p+=.5')
      .addLabel('o', 'p+=.5')
      .to(q('.$doorL'), { rotationY: -108, duration: 1.8, ease: 'power3.inOut' }, 'o')
      .to(q('.$doorR'), { rotationY: 108, duration: 1.8, ease: 'power3.inOut' }, 'o')
      .to(q('.$shade'), { opacity: 0.55, duration: 1.6, ease: 'power1.in' }, 'o')
      .to(q('.$slit'), { autoAlpha: 0, duration: 0.4 }, 'o+=.5')
      .to(q('.$bloomLight'), { autoAlpha: 0.8, scale: 1, duration: 0.25 }, 'o+=.4')
      .to(q('.$bloomLight'), { autoAlpha: 0, scale: 1.5, duration: 0.6 }, 'o+=.65')
      .addLabel('g', 'o+=1.8')
      .to(q('.$door'), { autoAlpha: 0, duration: 0.45 }, 'g')
      .set(el, { autoAlpha: 0 }, 'g+=.5');
    // Nguồn chạy tween bìa ngoài timeline (gsap.fromTo, trễ 0,5s).
    if (cover) tl.fromTo(cover, { scale: 1.12, filter: 'blur(6px)' }, { scale: 1, filter: 'blur(0px)', duration: 1.8, ease: 'power2.out', delay: 0.5, clearProps: 'transform,filter' }, 0);
  },
  'ngoc-trai': (c) => {
    const { tl, q } = c;
    tl.to(q('.$gRing'), { rotate: 120, duration: 1.2, ease: 'power2.inOut' })
      .to(q('.$gTo, .$gNames, .lx-hint'), { autoAlpha: 0, y: 16, stagger: 0.05, duration: 0.45 }, '<');
    scatter(c, q('.$gRing circle'), '<0.25', 1.1, 230);
    tl.to(q('.$gMono'), { scale: 1.35, autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, '-=0.8');
    iris(c, '>-0.45', 1);
  },
  'keo-ngot': (c) => {
    const { tl, q } = c;
    tl.to(q('.$gBig'), { scale: 1.3, duration: 0.16, yoyo: true, repeat: 3, ease: 'power1.inOut' })
      .to(q('.$bubble'), { scale: 1.15, duration: 0.15, ease: 'power2.out' }, '<0.2')
      .to(q('.$bubble'), { scale: 0, rotate: 20, autoAlpha: 0, duration: 0.3, ease: 'back.in(2.5)' });
    confetti(c, ['#FFB8C9', '#FFE89A', '#BDEBD9', '#A9D8FF', '#fff'], '<', 50);
    tl.to(q('.$gStar'), { x: -160, y: -200, rotate: -180, autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, '<')
      .to(q('.$gHeart'), { x: 160, y: -200, rotate: 180, autoAlpha: 0, duration: 0.8, ease: 'power2.in' }, '<')
      .to(q('.$gTo, .lx-hint, .$gBtn'), { scale: 0.6, autoAlpha: 0, duration: 0.4, ease: 'back.in(2)' }, '<0.1');
    iris(c, '>-0.1', 0.9, 30);
  },
  'sao-bang': (c) => {
    const { tl, q } = c;
    tl.to(q('.$radarIn b'), { scale: 2.2, rotate: 180, duration: 0.6, ease: 'power2.inOut' })
      .to(q('.$radarIn i'), { scale: 3, autoAlpha: 0, stagger: 0.08, duration: 0.7, ease: 'power2.out' }, '<')
      .to(q('.$gK, .$gTo, .$radarT, .$gCode'), { autoAlpha: 0, y: 18, stagger: 0.05, duration: 0.4 }, '<')
      .to(q('.$galaxy'), { scale: 1.8, filter: 'blur(3px) brightness(1.6)', duration: 1.3, ease: 'power3.in' }, '<0.2');
    iris(c, '>-0.6', 0.9, 70);
  },
  'do-son': ({ tl, q, el }) => {
    tl.to(q('.$gateHy'), { scale: 1.18, boxShadow: '0 0 0 6px rgba(241,220,176,.5),0 0 0 7px #D9B26F,0 0 60px 20px rgba(241,220,176,.7)', duration: 0.35, ease: 'power2.out' })
      .to(q('.$tassel'), { rotate: 25, y: 20, autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, '<')
      .to(q('.$gateIn'), { scale: 0.86, autoAlpha: 0, filter: 'blur(6px)', duration: 0.5, ease: 'power2.in' }, '>-0.05')
      .to(q('.$doorL'), { rotateY: -108, duration: 1.4, ease: 'power3.inOut' }, '<0.15')
      .to(q('.$doorR'), { rotateY: 108, duration: 1.4, ease: 'power3.inOut' }, '<')
      .to(el, { autoAlpha: 0, duration: 0.35 }, '>-0.3');
  },
  'moc-thu': ({ tl, q, el }) => {
    const [left, right] = q('.$half');
    tl.addLabel('press').to(q('.$gateHint'), { autoAlpha: 0, duration: 0.25 }, 'press')
      .to(q('.$sealPress'), { scale: 0.92, duration: 0.12, ease: 'power2.in' }, 'press')
      .to(q('.$sealPress'), { scale: 1.15, duration: 0.16, ease: 'back.out(3)' })
      .addLabel('crack')
      .to(left, { rotate: -18, x: -14, y: 60, autoAlpha: 0, duration: 0.6, ease: 'power2.in' }, 'crack')
      .to(right, { rotate: 18, x: 14, y: 60, autoAlpha: 0, duration: 0.6, ease: 'power2.in' }, 'crack')
      .to(q('.$letterText'), { autoAlpha: 0, y: -6, duration: 0.3 }, 'crack-=.05')
      .to(q('.$flap'), { rotateX: -160, duration: 0.9, ease: 'power2.inOut' }, 'crack')
      .addLabel('lift', 'crack+=.6')
      .to(q('.$letter'), { y: -120, autoAlpha: 0, duration: 0.9, ease: 'power2.in' }, 'lift')
      .to(q('.$lavL'), { x: -150, rotate: '-=18', autoAlpha: 0, duration: 0.9, ease: 'power2.in' }, 'lift')
      .to(q('.$lavR'), { x: 150, rotate: '+=18', autoAlpha: 0, duration: 0.9, ease: 'power2.in' }, 'lift')
      .to(el, { autoAlpha: 0, duration: 0.7, ease: 'power1.inOut' }, 'lift+=.45');
  },
  'hy-su-vintage': ({ tl, q, el }) => {
    tl.to(q('.$gatePhoto'), { x: 5, y: -20, rotate: 5, duration: 0.75, ease: 'sine.out' })
      .to(q('.$invitePaper'), { x: -8, y: -3, rotate: -9, duration: 0.6, ease: 'sine.out' }, '<.08')
      .to(q('.$gatePhoto'), { scale: 1.12, x: 12, y: -27, rotate: 8, zIndex: 4, duration: 0.85, ease: 'power1.inOut' }, '>.08')
      .to(q('.$gateWords'), { y: -10, autoAlpha: 0, duration: 0.35 }, '<')
      .to(el, { autoAlpha: 0, duration: 0.4 }, '>-.1');
  },
  'kem-sua': ({ tl, q, el }) => {
    tl.to(q('.$seal'), { scale: 1.2, duration: 0.18, ease: 'power2.out' })
      .to(q('.$seal'), { scale: 0, rotate: -40, autoAlpha: 0, duration: 0.4, ease: 'back.in(2)' })
      .to(q('.lx-hint, .$to, .$gateNames, .$gateDate'), { autoAlpha: 0, y: 14, stagger: 0.04, duration: 0.4 }, '<')
      .to(q('.$flap'), { rotateX: 180, duration: 0.8, ease: 'power2.inOut', transformPerspective: 900 }, '>-0.1')
      .set(q('.$flap'), { zIndex: 0 }, '>-0.4')
      .to(q('.$letter'), { y: '-78%', duration: 0.9, ease: 'power3.out' }, '>-0.15')
      .to(q('.$env'), { y: 26, duration: 0.9, ease: 'power2.out' }, '<')
      .to(q('.$letter'), { scale: 2.6, y: '-30%', duration: 0.8, ease: 'power3.in' }, '>0.15')
      .to(q('.$pocket, .$flap'), { y: 220, autoAlpha: 0, duration: 0.7, ease: 'power2.in' }, '<')
      .to(el, { autoAlpha: 0, duration: 0.45 }, '>-0.35');
  },
  'tap-chi-2': (c) => curtain(c, 0.04, 1.15),
  'tap-chi': (c) => {
    const photo = c.outside('.$coverPhoto');
    if (photo) c.tl.fromTo(photo, { scale: 1.08 }, { scale: 1, duration: 1.25, ease: 'power2.out' }, 0);
    curtain(c, 0.05, 1.2);
  },
  'thuoc-phim': (c) => {
    const { tl, q, el } = c;
    tl.to(q('.$gateIn, .lx-hint'), { autoAlpha: 0, y: 20, duration: 0.4 })
      .to(q('.$leader'), { y: 110, scale: 1.5, duration: 0.7, ease: 'power3.out' }, '<0.1')
      .to(null, { duration: 2.4 })
      .to(q('.$leader'), { scale: 9, autoAlpha: 0, duration: 0.6, ease: 'power3.in' })
      .to(el, { backgroundColor: '#EFE6D6', duration: 0.12, yoyo: true, repeat: 1 }, '<0.35');
    iris(c, '>-0.1', 0.8, 60);
  },
  'song-hy-kim': (c) => {
    const { tl, q } = c;
    tl.to(q('.$rings i'), { rotate: 24, duration: 0.14, yoyo: true, repeat: 3, ease: 'sine.inOut' })
      .to(q('.$rings, .$plaque'), { autoAlpha: 0, y: 26, duration: 0.45, ease: 'power2.in', stagger: 0.06 })
      .to(q('.$doorL'), { rotateY: -112, duration: 1.6, ease: 'power3.inOut', transformOrigin: '0% 50%' }, '>-0.1')
      .to(q('.$doorR'), { rotateY: 112, duration: 1.6, ease: 'power3.inOut', transformOrigin: '100% 50%' }, '<')
      .from(q('.$behind > *'), { autoAlpha: 0, y: 24, stagger: 0.12, duration: 0.6, ease: 'power2.out' }, '<0.6')
      .to(null, { duration: 0.9 });
    wave(c, '>', 1.2, 5);
  },
  'hoang-gia': (c) => {
    const { tl, q } = c;
    tl.to(q('.$crest svg'), { scale: 1.12, filter: 'drop-shadow(0 0 28px rgba(244,227,181,.95))', duration: 0.5, ease: 'power2.out' })
      .to(q('.$frameIn > :not(.lx-art)'), { autoAlpha: 0, y: -14, stagger: 0.04, duration: 0.4 }, '<0.15')
      .to(q('.$frame'), { scale: 0.88, autoAlpha: 0, duration: 0.6, ease: 'power2.in' }, '>-0.1');
    curtain(c, '>-0.2', 1.5);
  },
  'tinh-khoi': (c) => {
    const { tl, q, el } = c;
    tl.to(q('.$front'), { autoAlpha: 0, y: 30, duration: 0.5, ease: 'power2.in' });
    wave(c, '<0.15', 1.7, 9, q('.$mist')[0]);
    tl.fromTo(q('.$reveal > *'), { scale: 0.94, filter: 'blur(6px)' }, { scale: 1, filter: 'blur(0px)', stagger: 0.12, duration: 0.9, ease: 'power2.out' }, '<0.6')
      .to(null, { duration: 0.6 })
      .to(el, { autoAlpha: 0, y: -30, filter: 'blur(8px)', duration: 1, ease: 'power2.inOut' });
  },
  'nhung-do': ({ tl, q, el }) => {
    tl.to(q('.$gCard'), { y: -40, scale: 0.92, autoAlpha: 0, duration: 0.75, ease: 'power2.in' })
      .to(q('.$fall'), { autoAlpha: 0, duration: 0.5 }, '<0.1')
      .to(el, { autoAlpha: 0, duration: 0.6, ease: 'power1.inOut' }, '>-0.25');
  },
  'luc-bao': (c) => {
    const { tl, q } = c;
    tl.to(q('.$medal'), { rotateY: 360, scale: 1.12, duration: 1, ease: 'power2.inOut', transformPerspective: 600 })
      .to(q('.$gateIn > :not(.$medal):not(.lx-art)'), { y: -24, autoAlpha: 0, stagger: 0.05, duration: 0.5, ease: 'power2.in' }, '<0.2')
      .to(q('.$gc'), { scale: 1.6, autoAlpha: 0, duration: 0.7, ease: 'power2.in' }, '<');
    iris(c, '>-0.25', 1.1);
  },
  'hong-phan': ({ tl, q, el }) => {
    tl.to(q('.$heart'), { scale: 1.08, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1 }, 0)
      .to(q('.$spark'), { scale: 2.6, autoAlpha: 0, duration: 0.9, ease: 'power2.out', stagger: 0.015 }, 0.05)
      .to(q('.$btnLayer'), { autoAlpha: 0, scale: 0.92, duration: 0.35 }, 0)
      .to(q('.$doorL'), { rotateY: -96, duration: 1.9, ease: 'power2.inOut' }, 0.4)
      .to(q('.$doorR'), { rotateY: 96, duration: 1.9, ease: 'power2.inOut' }, 0.4)
      .to(q('.$doorShade'), { opacity: 0.55, duration: 1.9, ease: 'power1.in' }, 0.4)
      .to(el, { autoAlpha: 0, duration: 0.45, ease: 'power1.out' }, '>-0.45');
  },
};

/** Mống mắt: lỗ tròn lan ra từ nút bấm. */
function iris({ tl, el, origin }: GateContext, position: Position, duration = 1.1, soft = 40) {
  const max = Math.hypot(Math.max(origin.x, el.clientWidth - origin.x), Math.max(origin.y, el.clientHeight - origin.y)) + soft;
  tl.progress((p) => {
    const mask = `radial-gradient(circle at ${origin.x}px ${origin.y}px, transparent ${p * max}px, #000 ${p * max + soft}px)`;
    el.style.maskImage = mask;
    el.style.webkitMaskImage = mask;
  }, { duration, ease: 'power3.in' }, position);
}

/** Rèm sóng kéo lên. */
function wave({ tl, el }: GateContext, position: Position, duration = 1.3, amplitude = 7, target: HTMLElement = el) {
  tl.progress((p) => {
    const base = 100 - p * (100 + 2.2 * amplitude);
    const swell = Math.sin(p * Math.PI);
    const points: string[] = [];
    for (let n = 24; n >= 0; n--) {
      const t = n / 24;
      const y = base + amplitude * swell * Math.sin(t * Math.PI * 2.4 + 7 * p) + 0.6 * amplitude * swell * Math.sin(t * Math.PI);
      points.push(`${(100 * t).toFixed(2)}% ${y.toFixed(2)}%`);
    }
    target.style.clipPath = `polygon(0% 0%, 100% 0%, ${points.join(', ')})`;
  }, { duration, ease: 'power2.inOut' }, position);
}

/** Rèm đôi tách từ giữa. */
function curtain({ tl, el }: GateContext, position: Position, duration = 1.4) {
  tl.progress((p) => {
    const side = (dir: number) => Array.from({ length: 15 }, (_, n) => {
      const t = n / 14;
      const open = 50 * Math.min(1, p * (0.75 + 0.45 * t)) * 1.12;
      const bulge = 6 * Math.sin(t * Math.PI) * Math.sin(p * Math.PI);
      return `${(50 + dir * (open + bulge)).toFixed(2)}% ${(100 * t).toFixed(2)}%`;
    });
    const left = side(-1), right = side(1);
    el.style.clipPath = `polygon(0% 100%, 0% 0%, 100% 0%, 100% 100%, ${right.reverse().join(', ')}, ${left.join(', ')})`;
  }, { duration, ease: 'power3.inOut' }, position);
}

/** Các mảnh văng ra xa khỏi nút bấm. */
function scatter({ tl, el, origin }: GateContext, targets: HTMLElement[], position: Position, duration = 1.1, radius = 260) {
  const box = el.getBoundingClientRect();
  const label = `scatter${targets.length}`;
  tl.addLabel(label, position);
  targets.forEach((target, i) => {
    const r = target.getBoundingClientRect();
    const dx = r.left + r.width / 2 - box.left - origin.x;
    const dy = r.top + r.height / 2 - box.top - origin.y;
    const length = Math.hypot(dx, dy) || 1;
    const distance = radius * (0.7 + ((37 * i) % 10) / 16);
    tl.to(target, { x: (dx / length) * distance, y: (dy / length) * distance, rotate: ((i % 2) * 2 - 1) * (90 + (i % 5) * 40), scale: 0.4, autoAlpha: 0, duration, ease: 'power3.out', delay: (i % 6) * 0.02 }, label);
  });
}

/** Pháo giấy bắn ra từ nút bấm. */
function confetti({ tl, el, origin }: GateContext, colors: string[], position: Position, count = 46) {
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '9', overflow: 'hidden' });
  el.appendChild(layer);
  // Mọi mảnh cùng bắt đầu tại một mốc (nguồn thêm lần lượt với vị trí "<").
  tl.addLabel('confetti', position);
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i');
    const size = 6 + (i % 4) * 2;
    Object.assign(piece.style, { position: 'absolute', left: `${origin.x}px`, top: `${origin.y}px`, width: `${size}px`, height: `${i % 3 ? 1.8 * size : size}px`, background: colors[i % colors.length], borderRadius: i % 3 ? '2px' : '50%', border: '1.5px solid rgba(0,0,0,.55)' });
    layer.appendChild(piece);
    const angle = (i / count) * Math.PI * 2 + (i % 7) * 0.13;
    const speed = 140 + ((53 * i) % 160);
    tl.to(piece, { keyframes: [
      { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed - 80, rotate: 200, duration: 0.55, ease: 'power2.out' },
      { y: `+=${260 + (i % 5) * 40}`, rotate: 520, autoAlpha: 0, duration: 0.9, ease: 'power1.in' },
    ] }, 'confetti');
  }
}

/** Mẫu có timeline bắt đầu từ khung hình trước cú bấm như GSAP của nguồn (vintage-1: lệch 1 khung ở giữa hoạt ảnh); mẫu khác giữ mốc lúc bấm. */
const frameAligned = new Set(['vintage-1']);
/** Gọi khi mẫu hiện bìa (trước cú bấm); trả hàm dừng theo dõi. */
export const trackGateFrames = (id: string) => (frameAligned.has(id) ? trackFrames() : undefined);

/** Dựng và chạy timeline màn mở của mẫu; trả hàm huỷ, hoặc null nếu mẫu không có timeline. */
export function playGateTimeline(id: string, gate: HTMLElement, pressed: Element | null, onComplete: () => void): (() => void) | null {
  const build = gateTimelines[id];
  if (!build) return null;
  const box = gate.getBoundingClientRect();
  const button = pressed?.getBoundingClientRect();
  const tl = new Timeline();
  build({
    tl, el: gate,
    q: (selector) => Array.from(gate.querySelectorAll<HTMLElement>(moduleSelector(selector))),
    outside: (selector) => Array.from(gate.parentElement?.querySelectorAll<HTMLElement>(moduleSelector(selector)) || []).find((n) => !gate.contains(n)) || null,
    origin: button ? { x: button.left + button.width / 2 - box.left, y: button.top + button.height / 2 - box.top } : { x: box.width / 2, y: box.height / 2 },
  });
  return tl.play(onComplete, frameAligned.has(id));
}
