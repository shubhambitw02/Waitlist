import { expect, test } from '@playwright/test';

const playStore = 'https://play.google.com/store/apps/details?id=com.barrtar.app';
const firebase = 'https://www.gstatic.com/firebasejs/**';

test('homepage routes visitors to the product, support, and the requested workflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Explore Barrtar', exact: true })).toHaveAttribute('href', '/how-it-works/');
  await expect(page.getByRole('link', { name: 'Contact us', exact: true })).toHaveAttribute('href', '/contact/');

  await page.getByRole('link', { name: 'How earning works' }).click();
  await expect(page).toHaveURL(/\/how-it-works\/#doer$/);
  const doer = page.getByRole('tab', { name: 'For doers' });
  const creator = page.getByRole('tab', { name: 'For task creators' });
  await expect(doer).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'For doers' })).toBeVisible();
  await expect.poll(() => page.locator('#doer').evaluate((panel) => {
    const top = panel.getBoundingClientRect().top;
    const headerBottom = document.querySelector('.site-header')!.getBoundingClientRect().bottom;
    return top >= headerBottom && top < window.innerHeight;
  })).toBe(true);
  await doer.focus();
  await doer.press('ArrowLeft');
  await expect(creator).toBeFocused();
  await expect(creator).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'For task creators' })).toBeVisible();
  await expect(page.locator('#doer')).toBeHidden();

  await page.goto('/');
  await page.getByRole('link', { name: 'How task creation works' }).click();
  await expect(page).toHaveURL(/\/how-it-works\/#creator$/);
  await expect(creator).toHaveAttribute('aria-selected', 'true');
});

test('download explains the pause before the Play Store link and retains the iOS anchor', async ({ page }) => {
  await page.route(firebase, (route) => route.abort());
  await page.goto('/download/');
  await expect(page.locator('.download-status')).toContainText('Public task posting and acceptance are temporarily paused');
  await expect(page.locator('.download-status + .hero-ctas').getByRole('link', { name: 'Get Barrtar on Google Play' }))
    .toHaveAttribute('href', playStore);
  await page.getByRole('link', { name: 'Join iOS waitlist' }).click();
  await expect(page).toHaveURL(/\/download\/#ios-waitlist$/);
  await expect(page.locator('#ios-waitlist')).toBeInViewport();
});

test('promotional copy focuses on the product while both FAQs disclose the current fee policy', async ({ page }) => {
  await page.route(firebase, (route) => route.abort());
  const question = 'Does Barrtar charge a platform fee?';
  const disclosure = 'Barrtar currently does not charge a platform fee. Any future applicable charges will be communicated transparently before users commit to a transaction.';

  for (const path of ['/', '/download/', '/how-it-works/', '/faq/']) {
    await page.goto(path);
    if (path === '/' || path === '/faq/') {
      await page.getByRole('button', { name: question, exact: true }).click();
      await expect(page.getByText(disclosure, { exact: true })).toBeVisible();
    }
    const main = await page.locator('main').textContent();
    const promotionalCopy = (main ?? '').replace(question, '').replace(disclosure, '');
    expect(promotionalCopy).not.toMatch(/₹\s*0|\b0\s*%|platform fees?|zero fees?|no commission/i);
  }

  for (const path of ['/', '/download/']) {
    await page.goto(path);
    const imageAlt = /Public tasks temporarily paused\. Your task\. Your budget\.$/;
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', imageAlt);
    await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute('content', imageAlt);
  }
});

test('status, support and both workflows are readable with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 720 } });
  try {
    const page = await context.newPage();
    await page.goto('/how-it-works/#doer');
    await expect(page.locator('.service-notice')).toContainText('Public task availability is temporarily paused');
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#creator')).toBeVisible();
    await expect(page.locator('#doer')).toBeVisible();
    await page.goto('/account-deletion/');
    await expect(page.locator('.service-notice')).toBeVisible();
    await expect(page.locator('main').getByRole('link', { name: 'support@barrtar.com' }).first())
      .toHaveAttribute('href', /mailto:support@barrtar\.com/);
  } finally {
    await context.close();
  }
});

for (const path of ['/', '/download/']) {
  test(`${path} iOS waitlist validates, recovers from a failed save and confirms iOS access only`, async ({ page }) => {
    await page.route(firebase, (route) => {
      const scripts = {
        'firebase-app.js': 'export const initializeApp = () => ({});',
        'firebase-firestore.js': `
          export const getFirestore = () => ({});
          export const doc = (_, collection, id) => ({ collection, id });
          export const serverTimestamp = () => 'mock-timestamp';
          const writes = (window.waitlistWrites = []);
          export const setDoc = async (path, data, options) => {
            writes.push({ path, data, options });
            if (writes.length === 1) throw new Error('Simulated Firestore failure');
          };
        `,
      };
      const name = new URL(route.request().url()).pathname.split('/').pop();
      if (name !== 'firebase-app.js' && name !== 'firebase-firestore.js') return route.abort();
      return route.fulfill({
        contentType: 'text/javascript',
        headers: { 'access-control-allow-origin': '*' },
        body: scripts[name],
      });
    });
    await page.goto(path);
    const form = page.locator('#ios-waitlist form');
    const email = form.getByRole('textbox', { name: 'Email address' });
    const submit = form.getByRole('button', { name: 'Notify me' });
    const message = form.locator('.notify-status');
    await expect(submit).toBeEnabled();
    await email.fill('invalid');
    await submit.click();
    await expect(message).toHaveText('Enter a valid email address.');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();

    await email.fill('IOS@example.invalid');
    await submit.click();
    await expect(message).toHaveText('Could not submit right now. Please try again.');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(message).toHaveText('Thanks! We’ll notify you when iOS access opens.');
    await expect(email).toBeDisabled();
    const writes = await page.evaluate(() => (window as Window & { waitlistWrites: unknown[] }).waitlistWrites);
    expect(writes).toHaveLength(2);
    expect(writes[1]).toMatchObject({
      path: { collection: 'waitlist_emails', id: 'ios@example.invalid' },
      data: { email: 'ios@example.invalid', source: 'ios_waitlist', page: path },
      options: { merge: true },
    });
    expect(new URL(page.url()).search).toBe('');
  });

  test(`${path} iOS form stays safe when Firebase cannot load`, async ({ page }) => {
    await page.route(firebase, (route) => route.abort());
    await page.goto(path);
    const form = page.locator('#ios-waitlist form');
    await expect(form.getByRole('textbox', { name: 'Email address' })).toBeDisabled();
    await expect(form.getByRole('button', { name: 'Notify me' })).toBeDisabled();
    await expect(form.locator('input[name]')).toHaveCount(0);
    await expect(form.locator('.notify-status')).toContainText('reload the page to try again');
  });
}
