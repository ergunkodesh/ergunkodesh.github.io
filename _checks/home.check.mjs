const WIDTHS = [320, 360, 390, 600, 768, 820, 1024, 1280, 1440, 1920];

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

  'home: days, both Plan a visit buttons, address and directions fit the first phone screen': async ({ open, base, assert }) => {
    // 664px is what Safari leaves on a 390x844 iPhone with its bars showing.
    const page = await open({ viewport: { width: 390, height: 664 } });
    await page.goto(base + '/');
    const seen = [page.getByText('Saturday', { exact: true }), page.getByText('Sunday', { exact: true }),
      page.locator('address'), page.getByRole('link', { name: 'Get directions' }), ...await page.locator('.button').all()];
    assert.equal(seen.length, 6);
    for (const item of seen) {
      const box = await item.boundingBox();
      assert.ok(box.y + box.height <= 664, `${await item.innerText()} ends at ${box.y + box.height}`);
    }
  },

  'home: both congregations get the same room at every width': async ({ open, base, assert }) => {
    const page = await open();
    await page.goto(base + '/');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const [a, b] = await page.locator('.door').evaluateAll((doors) => doors.map((door) => {
        const box = door.getBoundingClientRect();
        const day = door.querySelector('.when');
        return { top: box.top, width: box.width, height: box.height, dayTop: day.getBoundingClientRect().top, daySize: getComputedStyle(day).fontSize };
      }));
      for (const key of Object.keys(a)) {
        assert.ok(Math.abs(parseFloat(a[key]) - parseFloat(b[key])) < 1, `${width}px: ${key} ${a[key]} and ${b[key]}`);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px scrolls sideways`);
      const short = await page.locator('a:not(.skip)').evaluateAll((links) =>
        links.filter((link) => link.getBoundingClientRect().height < 43.9).map((link) => link.textContent));
      assert.deepEqual(short, [], `${width}px`);
    }
  },

  'home: enlarged text stacks the doors instead of cutting them off': async ({ open, base, assert }) => {
    const page = await open();
    await page.goto(base + '/');
    await page.addStyleTag({ content: 'html { font-size: 200% }' });
    const [a, b] = await page.locator('.door').evaluateAll((doors) => doors.map((door) => door.getBoundingClientRect().toJSON()));
    assert.ok(b.top >= a.bottom);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  },

  'home: the next dates follow the clock in Menomonee Falls': async ({ open, base, assert }) => {
    for (const [time, beth, anchor] of [
      ['2026-12-23T12:00:00-06:00', 'Next: December 26', 'Next: December 27'],
      ['2026-12-26T09:00:00-06:00', 'Today, December 26', 'Next: December 27'],
      ['2026-12-26T12:01:00-06:00', 'Next: January 2', 'Next: December 27'],
      ['2026-12-26T23:30:00-06:00', 'Next: January 2', 'Next: December 27'],
      ['2026-12-27T11:59:00-06:00', 'Next: January 2', 'Today, December 27'],
      ['2026-12-27T13:00:00-06:00', 'Next: January 2', 'Next: January 3'],
      ['2026-07-04T00:30:00-05:00', 'Today, July 4', 'Next: July 5'],
    ]) {
      for (const timezoneId of ['America/Chicago', 'Asia/Jerusalem', 'Pacific/Honolulu']) {
        const page = await open({ timezoneId });
        await page.clock.install({ time: new Date(time) });
        await page.goto(base + '/');
        assert.deepEqual(await page.locator('[data-weekday]').allInnerTexts(), [beth, anchor], `${time} seen from ${timezoneId}`);
        await page.context().close();
      }
    }
  },

  'home: a notice shows through its last day, and a day off is skipped': async ({ open, base, assert }) => {
    for (const [time, shown] of [['2027-01-02T08:00:00-06:00', true], ['2027-01-03T00:01:00-06:00', false]]) {
      const page = await open();
      await page.clock.install({ time: new Date(time) });
      await page.route(base + '/', async (route) => {
        const response = await route.fetch();
        const body = (await response.text())
          .replace(/data-until="[^"]*" hidden/, 'data-until="2027-01-02"')
          .replace('data-weekday="6"', 'data-weekday="6" data-except="2027-01-02"');
        return route.fulfill({ response, body });
      });
      await page.goto(base + '/');
      assert.equal(await page.locator('.notice').isVisible(), shown, time);
      if (shown) assert.equal((await page.locator('.notice').boundingBox()).y, 0);
      assert.equal(await page.locator('[data-weekday="6"]').innerText(), 'Next: January 9');
      await page.context().close();
    }
    const page = await open();
    await page.goto(base + '/');
    assert.ok(await page.locator('.notice').isHidden());
  },

  'home: nothing moves and no old notice shows while pictures load': async ({ open, base, assert }) => {
    for (const width of [320, 390, 1440]) {
      const page = await open({ viewport: { width, height: 844 } });
      await page.route('**/*.svg', async (route) => {
        await new Promise((done) => setTimeout(done, 1000));
        await route.continue();
      });
      await page.route(base + '/', async (route) => {
        const response = await route.fetch();
        const body = (await response.text()).replace(/data-until="[^"]*" hidden/, 'data-until="2026-01-01"');
        return route.fulfill({ response, body });
      });
      // Looks at every frame, from the first one to have a button in it.
      await page.addInitScript(() => {
        window.frames_ = [];
        const look = () => {
          const buttons = [...document.querySelectorAll('.button')];
          if (buttons.length === 2) {
            window.frames_.push({
              loaded: document.readyState === 'complete',
              tops: buttons.map((button) => button.getBoundingClientRect().top),
              notice: document.querySelector('.notice').getBoundingClientRect().height,
              dates: [...document.querySelectorAll('[data-weekday]')].every((line) => line.textContent),
            });
          }
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await page.goto(base + '/');
      await page.waitForTimeout(200);
      const frames = await page.evaluate(() => window.frames_);
      assert.ok(frames.filter((frame) => !frame.loaded).length > 10, 'frames were seen before the page finished loading');
      assert.ok(frames.every((frame) => frame.dates), `${width}px: a date was missing`);
      assert.ok(frames.every((frame) => frame.notice === 0), `${width}px: the old notice showed`);
      for (const i of [0, 1]) {
        const tops = frames.map((frame) => frame.tops[i]);
        const moved = Math.max(...tops) - Math.min(...tops);
        assert.ok(moved < 1, `${width}px: a button moved ${moved}px`);
      }
      await page.context().close();
    }
  },

  'home: the date has its room before the script runs': async ({ open, base, assert }) => {
    // On a 320px phone a date can take two lines. Only the check above covers that.
    for (const width of WIDTHS.filter((width) => width >= 360)) {
      const tops = [];
      for (const javaScriptEnabled of [true, false]) {
        const page = await open({ javaScriptEnabled, viewport: { width, height: 844 } });
        await page.clock.setFixedTime(new Date('2026-12-23T12:00:00-06:00'));
        await page.goto(base + '/');
        tops.push((await page.locator('.button').first().boundingBox()).y);
        await page.context().close();
      }
      assert.ok(Math.abs(tops[0] - tops[1]) < 1, `${width}px: ${tops.join(' and ')}`);
    }
  },

  'home: a tab left open is brought up to date on return': async ({ open, base, assert }) => {
    const page = await open();
    await page.clock.install({ time: new Date('2026-12-23T12:00:00-06:00') });
    await page.goto(base + '/');
    await page.clock.setSystemTime(new Date('2026-12-27T13:00:00-06:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.deepEqual(await page.locator('[data-weekday]').allInnerTexts(), ['Next: January 2', 'Next: January 3']);
  },

  'home: everything a visitor needs is there without scripts': async ({ open, base, assert }) => {
    const page = await open({ javaScriptEnabled: false });
    await page.goto(base + '/');
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    assert.match(text, /Beth Messiah Saturday 10 AM Shabbat service/);
    assert.match(text, /Anchor Falls Church Sunday 10 AM Worship service/);
    assert.match(text, /N84W16971 Menomonee Ave, Menomonee Falls, WI 53051/);
    const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    for (const href of ['https://bethmessiah.us/about/im-new', 'https://www.anchorfalls.org/about/im-new', 'tel:+14143953043', 'tel:+14144649220']) {
      assert.ok(hrefs.includes(href), href);
    }
    assert.ok(hrefs.every((href) => !href.startsWith('http:')));
  },

  'home: Beth Messiah is never described with Sunday': async ({ open, base, assert }) => {
    for (const path of ['/', '/nope']) {
      const page = await open();
      await page.goto(base + path);
      for (const block of await page.locator('section.door, article').filter({ has: page.getByRole('heading', { name: 'Beth Messiah' }) }).all()) {
        assert.doesNotMatch(await block.innerText(), /sunday/i);
      }
    }
  },

  'home: under 100 KB, with nothing from another host': async ({ open, base, assert }) => {
    const page = await open();
    const loads = [];
    page.on('request', (request) => loads.push(request.url()));
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(loads.filter((url) => !url.startsWith(base)), []);
    let bytes = 0;
    for (const url of new Set(loads)) bytes += (await (await page.request.get(url)).body()).length;
    assert.ok(bytes < 100_000, `${bytes} bytes`);
  },

  'home: the keyboard reaches every link in reading order': async ({ open, base, engine, assert }) => {
    const page = await open();
    await page.goto(base + '/');
    const links = await page.locator('a').evaluateAll((all) => all.map((link) => link.textContent));
    // Safari moves through links with Option+Tab unless a setting is changed.
    const key = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
    const reached = [];
    for (let i = 0; i < links.length; i++) {
      await page.keyboard.press(key);
      const [text, style, inView] = await page.evaluate(() => {
        const el = document.activeElement;
        const box = el.getBoundingClientRect();
        return [el.textContent, getComputedStyle(el).outlineStyle, box.top >= 0 && box.bottom <= innerHeight];
      });
      reached.push(text);
      assert.equal(style, 'solid', text);
      assert.ok(inView, text);
    }
    assert.deepEqual(reached, links);
  },
};
