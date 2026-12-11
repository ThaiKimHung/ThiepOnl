/** Sao chép chữ. Mở bằng địa chỉ http trong mạng nhà thì không có navigator.clipboard → dùng cách cũ. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* bị chặn quyền: thử cách cũ */
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  // Trong hộp thoại thì phải nằm trong hộp thoại mới chọn được chữ.
  (document.querySelector('dialog[open]') || document.body).appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  area.remove();
  return ok;
}
