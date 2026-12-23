export default {
  '404: a missing address loads once and shows a way back': async ({ open, base, requests, assert }) => {
    for (const path of ['/nope', '/nope/deeper?x=1', '/sedx/route', '/speaker/nope']) {
      const page = await open();
      requests.length = 0;
      const response = await page.goto(base + path);
      await page.waitForTimeout(500);
      assert.equal(response.status(), 404);
      assert.equal(page.url(), base + path);
      assert.equal(requests.filter((r) => r === path).length, 1);
      assert.ok(await page.getByRole('heading', { name: /We can.t find that.page/ }).isVisible());
      assert.equal(await page.getByRole('link', { name: 'Ergun Kodesh home' }).getAttribute('href'), '/');
      await page.context().close();
    }
  },

  '404: SED Dashboard addresses still reach the app': async ({ open, base, requests, assert }) => {
    // The app's own scripts are blocked so that only the address handling is measured.
    const cases = [
      ['/sed/history/abc123', '/sed/?p=/history/abc123', '/sed/history/abc123'],
      ['/sed/history/abc123?tab=notes&x=2', '/sed/?p=/history/abc123&q=tab=notes~and~x=2', '/sed/history/abc123?tab=notes&x=2'],
      ['/sed/history#top', '/sed/?p=/history', '/sed/history#top'],
    ];
    for (const [path, sent, shown] of cases) {
      const page = await open({ serviceWorkers: 'block' });
      await page.route('**/sed/assets/**', (route) => route.abort());
      requests.length = 0;
      await page.goto(base + path, { waitUntil: 'commit' }).catch(() => {});
      await page.waitForFunction((want) => location.href.endsWith(want), shown);
      await page.waitForTimeout(300);
      assert.deepEqual(requests.filter((r) => r.startsWith('/sed/?')), [sent]);
      assert.equal(page.url(), base + shown);
      await page.context().close();
    }
  },
};
