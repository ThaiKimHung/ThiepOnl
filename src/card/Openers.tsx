import { useEffect, useState } from 'react';
import type { OpenerKind, ThemeDef } from '../themes';
import { Hy, sparkle } from './Ornaments';

export interface OpenerProps {
  kind: OpenerKind;
  theme: ThemeDef;
  names: [string, string];
  initials: [string, string];
  date: string; // đã định dạng
  guestName?: string;
  greeting: string;
  onOpen: () => void; // bấm mở (bắt đầu nhạc)
  onDone: () => void; // xong hiệu ứng → gỡ lớp phủ
}

const DURATION: Record<OpenerKind, number> = {
  envelope: 2300,
  doors: 1900,
  veil: 1700,
  curtain: 2000,
  flash: 1300,
  film: 3600,
  bloom: 1800,
  postcard: 1800,
  simple: 900,
  none: 0,
};

function Emblem({ theme, initials, big = false }: { theme: ThemeDef; initials: [string, string]; big?: boolean }) {
  if (theme.emblem === 'hy') return <Hy className={big ? 'emblem-hy big' : 'emblem-hy'} />;
  return (
    <span className={`emblem-mono ${big ? 'big' : ''}`}>
      {initials[0]}
      <i>&</i>
      {initials[1]}
    </span>
  );
}

function Invitee({ guestName, greeting }: { guestName?: string; greeting: string }) {
  if (!guestName) return null;
  return (
    <div className="op-guest">
      <small>{greeting}</small>
      <b>{guestName}</b>
    </div>
  );
}

export function Opener(p: OpenerProps) {
  const [state, setState] = useState<'idle' | 'opening'>('idle');
  const [count, setCount] = useState(3);
  const { kind, theme, names, initials, date, guestName, greeting } = p;

  const open = () => {
    if (state !== 'idle') return;
    setState('opening');
    p.onOpen();
    setTimeout(p.onDone, DURATION[kind]);
  };

  useEffect(() => {
    if (kind !== 'film' || state !== 'opening') return;
    const t1 = setTimeout(() => setCount(2), 800);
    const t2 = setTimeout(() => setCount(1), 1600);
    const t3 = setTimeout(() => setCount(0), 2400);
    return () => [t1, t2, t3].forEach(clearTimeout);
  }, [kind, state]);

  if (kind === 'none') return null;
  const cls = `opener op-${kind} ${state}`;
  const hint = <div className="op-hint">Chạm để mở thiệp</div>;

  switch (kind) {
    case 'envelope':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="op-top">
            <small>Bạn có một lời mời</small>
            <div className="op-names">
              {names[0]} <i>&</i> {names[1]}
            </div>
          </div>
          <div className="env">
            <div className="env-back" />
            <div className="env-letter">
              <div className="env-letter-in">
                <small>Save the date</small>
                <b>
                  {names[0]} & {names[1]}
                </b>
                <span>{date}</span>
              </div>
            </div>
            <div className="env-front" />
            <div className="env-flap">
              <div className="env-flap-in" />
            </div>
            <div className="env-seal">
              <Emblem theme={theme} initials={initials} />
            </div>
          </div>
          <Invitee guestName={guestName} greeting={greeting} />
          {hint}
        </div>
      );

    case 'doors':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="doors">
            <div className="door left">
              <div className="door-panel" />
              <div className="door-panel" />
              <span className="door-ring" />
              <div className="door-emblem">
                <Emblem theme={theme} initials={initials} big />
              </div>
            </div>
            <div className="door right">
              <div className="door-panel" />
              <div className="door-panel" />
              <span className="door-ring" />
              <div className="door-emblem">
                <Emblem theme={theme} initials={initials} big />
              </div>
            </div>
          </div>
          <div className="op-float">
            <div className="op-names">
              {names[0]} <i>&</i> {names[1]}
            </div>
            <div className="op-date">{date}</div>
            <Invitee guestName={guestName} greeting={greeting} />
            {hint}
          </div>
        </div>
      );

    case 'veil':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="veil">
            <div className="veil-lace" />
            <div className="op-center">
              <small>Together with their families</small>
              <div className="op-names script">
                {names[0]}
                <i>&</i>
                {names[1]}
              </div>
              <div className="op-date">{date}</div>
              <Invitee guestName={guestName} greeting={greeting} />
              {hint}
            </div>
          </div>
        </div>
      );

    case 'curtain':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="curtain left" />
          <div className="curtain right" />
          <div className="valance" />
          <div className="op-center">
            <Emblem theme={theme} initials={initials} big />
            <div className="op-names">
              {names[0]} <i>&</i> {names[1]}
            </div>
            <div className="op-date">{date}</div>
            <Invitee guestName={guestName} greeting={greeting} />
            {hint}
          </div>
        </div>
      );

    case 'flash':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="vf">
            <span className="vf-c tl" />
            <span className="vf-c tr" />
            <span className="vf-c bl" />
            <span className="vf-c br" />
            <span className="vf-rec">● REC</span>
            <span className="vf-meta">ISO 400 · f/2.8 · 1/125</span>
            <div className="vf-focus" />
            <div className="op-center">
              <small>Say cheese!</small>
              <div className="op-names">
                {names[0]} <i>&</i> {names[1]}
              </div>
              <div className="op-date">{date}</div>
              <Invitee guestName={guestName} greeting={greeting} />
            </div>
          </div>
          <div className="shutter-btn" aria-hidden>
            <span />
          </div>
          <div className="op-hint">Bấm máy để mở thiệp</div>
          <div className="flash-white" />
        </div>
      );

    case 'film':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          {state === 'idle' ? (
            <div className="op-center">
              <small>Một bộ phim tình yêu</small>
              <div className="op-names">
                {names[0]} <i>&</i> {names[1]}
              </div>
              <div className="op-date">Công chiếu · {date}</div>
              <Invitee guestName={guestName} greeting={greeting} />
              <div className="play-btn">▶</div>
              <div className="op-hint">Chạm để bắt đầu</div>
            </div>
          ) : (
            <div className="leader">
              <div className="leader-cross" />
              <div className="leader-sweep" key={count} />
              <div className="leader-ring" />
              <div className="leader-num">{count > 0 ? count : ''}</div>
            </div>
          )}
          <div className="grain" />
        </div>
      );

    case 'bloom':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="rays" />
          <svg className="bloom" viewBox="-100 -100 200 200" aria-hidden>
            {Array.from({ length: 22 }, (_, i) => (
              <ellipse key={i} cx="0" cy="-58" rx="13" ry="40" transform={`rotate(${(i * 360) / 22})`} className="bp" />
            ))}
            {Array.from({ length: 16 }, (_, i) => (
              <ellipse key={'b' + i} cx="0" cy="-48" rx="10" ry="28" transform={`rotate(${(i * 360) / 16 + 11})`} className="bp2" />
            ))}
            <circle r="36" className="bc" />
            <circle r="36" className="bc-dots" />
          </svg>
          <div className="op-center bloom-text">
            <Emblem theme={theme} initials={initials} />
          </div>
          <div className="op-bottom">
            <div className="op-names">
              {names[0]} <i>&</i> {names[1]}
            </div>
            <div className="op-date">{date}</div>
            <Invitee guestName={guestName} greeting={greeting} />
            {hint}
          </div>
        </div>
      );

    case 'postcard':
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <div className="pc">
            <div className="pc-front">
              <div className="pc-left">
                <small>Greetings from</small>
                <b>Our Wedding</b>
                <p>
                  {names[0]} & {names[1]}
                </p>
                <span>{date}</span>
              </div>
              <div className="pc-right">
                <div className="pc-stamp">
                  <Emblem theme={theme} initials={initials} />
                </div>
                <div className="pc-postmark">
                  <span>{date}</span>
                </div>
                <div className="pc-lines">
                  <i>{guestName || 'Gửi bạn thân mến'}</i>
                  <i />
                  <i />
                </div>
              </div>
            </div>
          </div>
          {hint}
        </div>
      );

    default:
      return (
        <div className={cls} onClick={open} role="button" aria-label="Mở thiệp">
          <svg className="simple-spark" viewBox="-50 -50 100 100" aria-hidden>
            <path d={sparkle(0, 0, 40)} />
          </svg>
          <div className="op-center">
            <Emblem theme={theme} initials={initials} big />
            <small>Save the date</small>
            <div className="op-names">
              {names[0]} <i>&</i> {names[1]}
            </div>
            <div className="op-date">{date}</div>
            <Invitee guestName={guestName} greeting={greeting} />
            <div className="op-btn">Mở thiệp</div>
          </div>
        </div>
      );
  }
}
