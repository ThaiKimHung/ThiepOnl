import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { adminKey, api } from '../lib/api';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Trang chủ">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
        <rect x="3" y="7" width="26" height="18" rx="4" fill="#FBF1EC" stroke="#9B3A4A" strokeWidth="1.8" />
        <path d="M4.5 9l11.5 8.5L27.5 9" fill="none" stroke="#9B3A4A" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M16 22.5c-.3 0-3.8-2.2-3.8-4.6 0-1.2.9-2.1 2-2.1.8 0 1.4.4 1.8 1 .4-.6 1-1 1.8-1 1.1 0 2 .9 2 2.1 0 2.4-3.5 4.6-3.8 4.6z" fill="#D9667A" />
      </svg>
      <span>
        Thiệp<em>Cưới</em>
      </span>
    </Link>
  );
}

export function Header({ right }: { right?: ReactNode }) {
  const { pathname, hash } = useLocation();
  const guide = pathname === '/' && hash === '#huong-dan';
  const link = (to: string, label: string, active: boolean) => (
    <Link to={to} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
      {label}
    </Link>
  );
  return (
    <header className="app-header">
      <div className="wrap app-header-in">
        <Logo />
        <nav className="app-nav" aria-label="Điều hướng chính">
          {link('/', 'Trang chủ', pathname === '/' && !guide)}
          {link('/mau', 'Mẫu thiệp', pathname.startsWith('/mau'))}
          {link('/#huong-dan', 'Hướng dẫn', guide)}
        </nav>
        <div className="app-header-right">{right}</div>
      </div>
    </header>
  );
}

/** Chân trang gọn cho trang chủ và thư viện mẫu */
export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="wrap site-foot-in">
        <div>
          <Logo />
          <p>Công cụ làm thiệp cưới dùng riêng: thiệp, khách mời và ảnh cưới đều nằm trên máy của bạn.</p>
        </div>
        <nav aria-label="Liên kết cuối trang">
          <Link to="/#thiep-cua-toi">Thiệp của tôi</Link>
          <Link to="/mau">Mẫu thiệp</Link>
          <Link to="/#huong-dan">Hướng dẫn</Link>
          <Link to="/#hoi-dap">Hỏi đáp</Link>
        </nav>
      </div>
    </footer>
  );
}

/** Hỏi mã quản lý nếu server có đặt ADMIN_KEY */
export function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'ok' | 'need'>('checking');
  const [key, setKey] = useState('');
  const [err, setErr] = useState('');

  const check = async () => {
    try {
      const r = await api.auth();
      setState(r.ok ? 'ok' : 'need');
    } catch {
      setState('ok'); // server chưa chạy — để trang tự báo lỗi
    }
  };
  useEffect(() => {
    check();
  }, []);

  if (state === 'checking') return <div className="page-loading">Đang tải…</div>;
  if (state === 'ok') return <>{children}</>;
  return (
    <div className="gate">
      <form
        className="gate-card"
        onSubmit={async (e) => {
          e.preventDefault();
          adminKey.set(key.trim());
          const r = await api.auth();
          if (r.ok) setState('ok');
          else setErr('Mã chưa đúng');
        }}
      >
        <Logo />
        <h2>Nhập mã quản lý</h2>
        <p>Mã này bạn đặt trong biến ADMIN_KEY khi chạy server. Chỉ cần nhập một lần trên máy này.</p>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoFocus />
        {err && <div className="err">{err}</div>}
        <button className="ui-btn primary">Vào</button>
      </form>
    </div>
  );
}

export function Toast({ msg }: { msg: string }) {
  if (!msg) return null;
  return <div className="toast">{msg}</div>;
}

export function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return [msg, setMsg] as const;
}
