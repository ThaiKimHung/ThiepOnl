import { test, expect, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

// Giả danh sách thiệp để trạng thái trang không phụ thuộc dữ liệu do test khác tạo.
const mockList = (page: Page, body: unknown, status = 200) =>
  page.route('**/api/weddings', (route) => (route.request().method() === 'GET' ? route.fulfill({ status, json: body }) : route.continue()));

const summary = { slug: 'ten-rat-dai', template: 'invio:moc-thu', groom: 'Nguyễn Hoàng Minh Quân', bride: 'Trần Ngọc Phương Quỳnh', mainDate: '2027-01-02', cover: '', updatedAt: '', views: 1234, rsvps: 567, wishes: 89 };

async function expectDialog(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Tạo thiệp mới' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Huỷ' }).click();
  await expect(dialog).toBeHidden();
}

test('trang chủ có đủ các mục theo thứ tự', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await mockList(page, []);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Thiệp cưới online');
  await expect(page.locator('main h2')).toHaveText([
    'Thiệp của tôi',
    'Chọn một tấm thiệp hợp ý',
    /Mỗi tấm thiệp\s*kể một câu chuyện riêng/,
    /Một tấm thiệp,\s*đủ mọi thứ cho ngày cưới/,
    /Tạo thiệp chỉ với\s*5\s*bước/,
    'Câu hỏi thường gặp',
    /Ngày vui đã hẹn/,
  ]);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(nav.getByRole('link')).toHaveText(['Trang chủ', 'Mẫu thiệp', 'Hướng dẫn']);
  await expect(page.locator('.home-highlights > li')).toHaveCount(4);
  await expect(page.locator('.home-features > li')).toHaveCount(12);
  await expect(page.locator('.home-features svg')).toHaveCount(12);
  await expect(page.getByRole('link', { name: 'Xem tất cả 41 mẫu' })).toHaveAttribute('href', '/mau');
  await expect(page.locator('.home-strip a[href^="/mau/invio/"]')).toHaveCount(12);
  await expect(page.getByRole('contentinfo')).toContainText('ThiệpCưới');
  // mọi ảnh đều là file cục bộ và tải được
  const broken = await page.evaluate(async () => {
    const images = Array.from(document.images);
    const results = await Promise.all(images.map(async (img) => {
      img.loading = 'eager';
      try { await img.decode(); return ''; } catch { return img.getAttribute('src') || '(trống)'; }
    }));
    return results.filter(Boolean);
  });
  expect(broken).toEqual([]);
  expect(errors).toEqual([]);
});

test('mọi nút tạo thiệp đều mở hộp thoại', async ({ page }) => {
  await mockList(page, []);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Tạo thiệp đầu tiên' })).toBeVisible();
  const buttons = page.getByRole('button', { name: /tạo thiệp/i });
  // đầu trang, hero, danh sách trống, mục 5 bước, cuối trang
  await expect(buttons).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    await buttons.nth(i).click();
    await expectDialog(page);
  }
});

test('thư viện mẫu: nút đầu trang và nút Dùng mẫu mở hộp thoại đúng mẫu', async ({ page }) => {
  await page.goto('/mau');
  await page.getByRole('button', { name: 'Tạo thiệp' }).click();
  await expectDialog(page);
  await page.getByRole('button', { name: 'Dùng mẫu Hồng Phấn' }).click();
  await expect(page.getByRole('dialog').getByLabel('Mẫu thiệp')).toHaveValue('invio:hong-phan');
  await expectDialog(page);
  await page.getByRole('button', { name: 'Dùng mẫu Mộc Thư' }).click();
  await expect(page.getByRole('dialog').getByLabel('Mẫu thiệp')).toHaveValue('invio:moc-thu');
});

test('thư viện mẫu: bấm vào ảnh bìa mở bản xem; lọc không ra gì thì xoá lọc được', async ({ page }) => {
  await page.goto('/mau');
  await page.getByLabel('Tìm mẫu').fill('khong co mau nay');
  await expect(page.getByText('Chưa có mẫu nào khớp')).toBeVisible();
  await page.getByRole('button', { name: 'Xoá bộ lọc' }).click();
  await expect(page.locator('a[href^="/mau/invio/"]')).toHaveCount(41);
  await page.getByLabel('Sắp xếp').selectOption('name');
  await expect(page.locator('.tplg-card h3').first()).toHaveText('Anh Đào');
  const cover = page.getByRole('img', { name: 'Bìa Anh Đào' });
  await cover.scrollIntoViewIfNeeded();
  const box = (await cover.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/mau\/invio\/anh-dao$/);
});

test('Thiệp của tôi hiện thiệp đã tạo với đủ liên kết', async ({ page, request }) => {
  const slug = `home-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const data = demoWedding('invio:moc-thu');
  data.slug = slug;
  data.groom.name = `Rể ${slug}`;
  expect((await request.post('/api/weddings', { data })).ok()).toBeTruthy();
  await page.goto('/');
  const card = page.getByRole('article').filter({ hasText: `Rể ${slug}` });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Mẫu Mộc Thư');
  await expect(card.getByRole('link', { name: 'Sửa thiệp' })).toHaveAttribute('href', `/soan/${slug}`);
  await expect(card.getByRole('link', { name: 'Khách & lời chúc' })).toHaveAttribute('href', `/quan-ly/${slug}`);
  await expect(card.getByRole('link', { name: 'Trình chiếu' })).toHaveAttribute('href', `/trinh-chieu/${slug}`);
  await expect(card.getByRole('link', { name: 'Màn LED' })).toHaveAttribute('href', `/led/${slug}`);
  const view = card.getByRole('link', { name: 'Xem' });
  await expect(view).toHaveAttribute('href', `/t/${slug}`);
  await expect(view).toHaveAttribute('target', '_blank');
});

test('Thiệp của tôi: đang tải rồi trống', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/weddings', async (route) => { await gate; await route.fulfill({ json: [] }); });
  await page.goto('/');
  await expect(page.getByText('Đang tải thiệp của bạn…')).toBeVisible();
  release();
  await expect(page.getByText('Chưa có thiệp nào.')).toBeVisible();
  await expect(page.getByText('Đang tải thiệp của bạn…')).toBeHidden();
});

test('Thiệp của tôi: lỗi API có thông báo và thử lại được', async ({ page }) => {
  let fail = true;
  await page.route('**/api/weddings', (route) => (fail ? route.fulfill({ status: 500, json: { error: 'x' } }) : route.fulfill({ json: [summary] })));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('Không kết nối được server');
  await expect(page.getByText('Chưa có thiệp nào.')).toHaveCount(0);
  fail = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('heading', { name: `${summary.groom} & ${summary.bride}` })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('5 bước đổi bằng chuột và bàn phím', async ({ page }) => {
  await page.goto('/');
  const steps = page.locator('#huong-dan ol button');
  await expect(steps).toHaveCount(5);
  const preview = page.locator('.home-demo-phone');
  const expectStep = async (n: number) => {
    for (let i = 0; i < 5; i++) await expect(steps.nth(i)).toHaveAttribute('aria-expanded', String(i === n - 1));
    await expect(preview).toHaveAttribute('data-step', String(n));
    await expect(page.locator(`#home-step-panel-${n - 1}`)).toBeVisible();
    await expect(page.locator('.home-step-panel:visible')).toHaveCount(1);
  };
  await expectStep(1);
  await steps.nth(1).click();
  await expectStep(2);
  await steps.nth(2).focus();
  await page.keyboard.press('Enter');
  await expectStep(3);
  await steps.nth(4).focus();
  await page.keyboard.press('Space');
  await expectStep(5);
});

test('dải mẫu cuộn tới và lui', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockList(page, []);
  await page.goto('/');
  const strip = page.locator('.home-strip');
  const left = () => strip.evaluate((el) => el.scrollLeft);
  const prev = page.getByRole('button', { name: 'Mẫu phía trước' });
  const next = page.getByRole('button', { name: 'Mẫu tiếp theo' });
  await expect(prev).toBeDisabled();
  await next.click();
  await expect.poll(left).toBeGreaterThan(50);
  await expect(prev).toBeEnabled();
  await prev.click();
  await expect.poll(left).toBeLessThan(10);
  await expect(prev).toBeDisabled();
});

test('hỏi đáp mở bằng chuột và bàn phím', async ({ page }) => {
  await page.goto('/');
  const items = page.locator('.home-faq details');
  await expect(items).toHaveCount(7);
  await expect(items.nth(1).locator('p')).toBeHidden();
  await items.nth(1).locator('summary').click();
  await expect(items.nth(1).locator('p')).toBeVisible();
  await items.nth(4).locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(items.nth(4).locator('p')).toContainText('web không thu hộ');
});

test('liên kết Hướng dẫn đưa tới mục 5 bước, cả từ thư viện mẫu', async ({ page }) => {
  await page.goto('/mau');
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Hướng dẫn' }).click();
  await expect(page).toHaveURL(/\/#huong-dan$/);
  await expect(page.getByRole('heading', { name: /Tạo thiệp chỉ với/ })).toBeInViewport();
});

test('ảnh polaroid không đè lên chữ và đứng yên khi giảm chuyển động', async ({ page }) => {
  await mockList(page, []);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1100, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.home-hero .home-polaroids span').first()).toBeVisible();
    const overlaps = await page.evaluate(() => {
      const hits: string[] = [];
      for (const section of ['.home-hero', '.home-end']) {
        const photos = Array.from(document.querySelectorAll(`${section} .home-polaroids span`), (e) => e.getBoundingClientRect());
        // đo đúng vùng chữ, không đo cả khối rộng hết hàng
        const texts = Array.from(document.querySelectorAll(`${section} h1, ${section} h2, ${section} p, ${section} li, ${section} .ui-btn`)).flatMap((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Array.from(range.getClientRects());
        });
        photos.forEach((p, i) => {
          if (texts.some((t) => p.left < t.right && p.right > t.left && p.top < t.bottom && p.bottom > t.top)) hits.push(`${section} ảnh ${i + 1}`);
        });
      }
      return hits;
    });
    expect(overlaps, `rộng ${width}`).toEqual([]);
  }
  expect(await page.locator('.home-polaroids span').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await page.locator('.home-polaroids span').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('home-float');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.home-polaroids').first()).toBeHidden();
});

for (const width of [360, 390, 768, 1440]) {
  test(`không tràn ngang ở bề rộng ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockList(page, [summary]);
    for (const path of ['/', '/mau']) {
      await page.goto(path);
      await expect(path === '/' ? page.getByRole('article').first() : page.locator('.tplg-card').first()).toBeVisible();
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide, path).toBeLessThanOrEqual(0);
      // nút trên đầu trang và liên kết điều hướng phải nằm trọn trong màn hình
      for (const el of await page.locator('header a, header button').all()) {
        const box = (await el.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    }
  });
}

test('không còn tên thương hiệu nguồn và không gọi ra ngoài', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== new URL(baseURL!).origin) external.push(r.url()); });
  await mockList(page, []);
  for (const path of ['/', '/mau']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
    expect(await page.locator('body').innerText(), path).not.toMatch(/invio/i);
  }
  expect(external).toEqual([]);
});
