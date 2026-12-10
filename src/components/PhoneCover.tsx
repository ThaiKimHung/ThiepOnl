/** Ảnh bìa mẫu đặt trong khung điện thoại vẽ bằng CSS. Ảnh bìa gốc 600×1298 (tỉ lệ màn hình điện thoại). */
export function PhoneCover({ src, name }: { src: string; name: string }) {
  return (
    <div className="phone-cover">
      <div className="phone-cover-screen">{src && <img src={src} alt={`Bìa ${name}`} width={600} height={1298} loading="lazy" decoding="async" />}</div>
    </div>
  );
}
