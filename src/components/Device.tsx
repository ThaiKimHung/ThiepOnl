import { useEffect, useRef, useState, type ReactNode } from 'react';

export type DeviceKind = 'phone' | 'tablet' | 'laptop' | 'desktop';

export const DEVICES: Record<DeviceKind, { w: number; h: number; label: string }> = {
  phone: { w: 390, h: 844, label: 'Điện thoại' },
  tablet: { w: 820, h: 1180, label: 'Máy tính bảng' },
  laptop: { w: 1440, h: 900, label: 'Laptop' },
  desktop: { w: 1920, h: 1080, label: 'Màn hình lớn' },
};

/**
 * Khung thiết bị: nội dung luôn render ở kích thước thật (390×844…) rồi thu nhỏ
 * cho vừa chỗ trống — nên bản xem trước giống hệt trên máy khách.
 */
export function Device({
  kind = 'phone',
  children,
  fit = 'contain',
  maxScale = 1,
  rotated = false,
}: {
  kind?: DeviceKind;
  children: ReactNode;
  fit?: 'contain' | 'width';
  maxScale?: number;
  rotated?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const original = DEVICES[kind];
  const d = rotated ? { ...original, w: original.h, h: original.w } : original;
  const bezel = kind === 'phone' ? 14 : kind === 'tablet' ? 18 : 12;
  const outerW = d.w + bezel * 2;
  const outerH = d.h + bezel * 2 + (kind === 'laptop' || kind === 'desktop' ? 24 : 0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const calc = () => {
      const r = el.getBoundingClientRect();
      const s = fit === 'width' ? r.width / outerW : Math.min(r.width / outerW, r.height / outerH);
      setScale(Math.max(0.05, Math.min(maxScale, s)));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [outerW, outerH, fit, maxScale]);

  return (
    <div className={`device-box fit-${fit}`} ref={box} style={fit === 'width' ? { height: outerH * scale } : undefined}>
      <div
        className={`device device-${kind}`}
        style={{
          width: outerW,
          height: outerH,
          padding: bezel,
          transform: fit === 'width' ? `translateX(-50%) scale(${scale})` : `scale(${scale})`,
        }}
      >
        {kind === 'phone' && <span className="device-notch" />}
        <div className="device-screen" style={{ width: d.w, height: d.h }}>
          {children}
        </div>
        {(kind === 'laptop' || kind === 'desktop') && <div className="device-base" />}
      </div>
    </div>
  );
}

/** Chỉ render khi cuộn tới (cho trang có nhiều thiệp xem trước) */
export function Lazy({ children, height }: { children: ReactNode; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={!show && height ? { minHeight: height } : undefined}>
      {show ? children : null}
    </div>
  );
}
