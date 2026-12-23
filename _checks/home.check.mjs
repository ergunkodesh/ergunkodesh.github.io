export default {
  'home: search engines and shared links get the facts': async ({ open, base, assert }) => {
    const page = await open();
    await page.goto(base + '/');
    const content = (selector, name = 'content') => page.locator(selector).getAttribute(name);
    assert.match(await page.title(), /Beth Messiah and Anchor Falls Church, Menomonee Falls/);
    for (const text of [await content('meta[name=description]'), await content('meta[property="og:description"]')]) {
      assert.match(text, /Shabbat, Saturdays at 10 AM/);
      assert.match(text, /Sundays at 10 AM/);
    }
    assert.equal(await content('link[rel=canonical]', 'href'), 'https://ergunkodesh.org/');
    assert.equal(await page.locator('main').count(), 1);
    assert.equal(await page.locator('h1').count(), 1);

    const image = new URL(await content('meta[property="og:image"]'));
    assert.equal(image.origin, 'https://ergunkodesh.org');
    const local = [image.pathname, '/favicon.ico',
      await content('link[type="image/svg+xml"]', 'href'), await content('link[rel=apple-touch-icon]', 'href')];
    for (const path of local) assert.equal((await page.request.get(base + path)).status(), 200, path);
    const png = await (await page.request.get(base + image.pathname)).body();
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    assert.ok(png.length < 300_000);
  },

  'home: both service times and tappable phone numbers are on the page': async ({ open, base, assert }) => {
    const page = await open();
    await page.goto(base + '/');
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    assert.match(text, /Shabbat service: Saturdays at 10 AM/);
    assert.match(text, /Worship service: Sundays at 10 AM/);
    for (const [href, shown] of [['tel:+14143953043', '(414) 395-3043'], ['tel:+14144649220', '(414) 464-9220']]) {
      assert.equal(await page.locator(`a[href="${href}"]`).innerText(), shown);
    }
    assert.equal(await page.locator('a[href^="http:"]').count(), 0);
  },
};
