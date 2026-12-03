import { useState } from 'react';
import { useCard } from './ctx';

export function Gift() {
  const { w } = useCard();
  const [side, setSide] = useState<'groom' | 'bride'>('groom');
  const account = w.gift?.[side];
  if (!w.gift || !Object.values(w.gift).some(a => a.bankCode || a.accountNumber || a.accountName || a.qrImage)) return null;
  return <section className="sec sec-gift" id="gift">
    <h2>Mừng cưới</h2>
    <div className="chips"><button type="button" aria-pressed={side === 'groom'} onClick={() => setSide('groom')}>Nhà trai</button><button type="button" aria-pressed={side === 'bride'} onClick={() => setSide('bride')}>Nhà gái</button></div>
    {account && <div className="paper gift-account">
      {account.qrImage && <img src={account.qrImage} alt={`QR mừng cưới ${side === 'groom' ? 'nhà trai' : 'nhà gái'}`} />}
      {account.bankCode && <p>{account.bankCode}</p>}
      {account.accountName && <p>{account.accountName}</p>}
      {account.accountNumber && <><p>{account.accountNumber}</p><button type="button" onClick={() => void navigator.clipboard.writeText(account.accountNumber)}>Sao chép số tài khoản</button></>}
      {!account.qrImage && !account.bankCode && !account.accountName && !account.accountNumber && <p>Chưa có thông tin mừng cưới.</p>}
    </div>}
  </section>;
}
