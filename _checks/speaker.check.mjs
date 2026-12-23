// The portal's real config.js is replaced here, so these never reach the live script.
const SCRIPT = 'https://script.invalid/exec';
const CONFIG = `window.SPEAKER_PORTAL_CONFIG = ${JSON.stringify({
  googleScriptUrl: SCRIPT, scriptPassword: 'made-up', fallbackEmail: 'media@example.org',
})};`;
// The portal's styles come from another host, which is blocked here. These checks need
// one rule from it: without that, a message the page has hidden still counts as visible.
const TAILWIND = `document.head.insertAdjacentHTML('beforeend', '<style>.hidden { display: none !important }</style>');`;

async function openPortal(open, base, { replies = [], time } = {}) {
  const page = await open();
  await page.clock.install(time && { time });
  await page.route('**/speaker/config.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: CONFIG }));
  await page.route('https://cdn.tailwindcss.com/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: TAILWIND }));
  const uploads = [];
  await page.route(SCRIPT, (route) => {
    const sent = route.request().postDataJSON();
    if (sent.action) return route.fulfill({ json: { status: 'success' } });
    uploads.push(sent.submissionId);
    const reply = replies[Math.min(uploads.length, replies.length) - 1];
    if (reply.abort) return route.abort();
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...reply });
  });
  await page.goto(base + '/speaker/');
  return { page, uploads };
}

async function choose(page, contents) {
  await page.setInputFiles('#presentationFile', {
    name: 'deck.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from(contents),
  });
}

async function send(portal) {
  await portal.page.fill('#speakerName', 'Test Speaker');
  await portal.page.fill('#sermonTitle', 'Test title');
  await choose(portal.page, 'made up');
  return submit(portal);
}

async function submit({ page }) {
  const status = page.locator('#status-message');
  await page.click('#submit-button');
  for (let i = 0; i < 40 && !(await status.isVisible()); i++) {
    await page.clock.runFor(1000);
    await page.waitForTimeout(20);
  }
  return status.innerText();
}

const saved = { json: { status: 'success', message: 'Saved.' } };
const notFound = { status: 404, contentType: 'text/html', body: '<h1>Sorry, unable to open the file</h1>' };
const htmlError = { status: 200, contentType: 'text/html', body: '<h1>Error</h1>' };
const refused = { json: { status: 'error', message: 'Server error while saving.' } };
const dropped = { abort: true };
const liveness = { json: { status: 'ok' } };

export default {
  'speaker: a saved upload says so after one send': async ({ open, base, assert }) => {
    const portal = await openPortal(open, base, { replies: [saved] });
    assert.match(await send(portal), /Success: Upload complete/);
    assert.equal(portal.uploads.length, 1);
    assert.equal(await portal.page.inputValue('#sermonTitle'), '');
  },

  'speaker: an unclear reply is never called complete': async ({ open, base, assert }) => {
    for (const reply of [notFound, htmlError, liveness]) {
      const portal = await openPortal(open, base, { replies: [reply] });
      const text = await send(portal);
      assert.match(text, /could not confirm your upload/);
      assert.match(text, /media@example\.org/);
      assert.doesNotMatch(text, /Success/);
      assert.equal(portal.uploads.length, 3);
      assert.equal(await portal.page.inputValue('#sermonTitle'), 'Test title');
      await portal.page.context().close();
    }
  },

  'speaker: an unclear reply is settled by sending the same submission again': async ({ open, base, assert }) => {
    const portal = await openPortal(open, base, { replies: [notFound, saved] });
    assert.match(await send(portal), /Success: Upload complete/);
    assert.equal(portal.uploads.length, 2);
    assert.equal(new Set(portal.uploads).size, 1);
  },

  'speaker: pressing Submit again resends the same submission': async ({ open, base, assert }) => {
    for (const [reply, sends] of [[notFound, 3], [dropped, 1], [refused, 1]]) {
      const portal = await openPortal(open, base, { replies: [...Array(sends).fill(reply), saved] });
      assert.doesNotMatch(await send(portal), /Success/);
      assert.equal(portal.uploads.length, sends);
      await choose(portal.page, 'made up'); // picking the same file again changes nothing
      assert.match(await submit(portal), /Success: Upload complete/);
      assert.equal(portal.uploads.length, sends + 1);
      assert.equal(new Set(portal.uploads).size, 1);

      // Saved, so the next one is new even if it is filled in the same way.
      assert.match(await send(portal), /Success: Upload complete/);
      assert.equal(new Set(portal.uploads).size, 2);
      await portal.page.context().close();
    }
  },

  'speaker: a changed file or field after an unclear reply is a new submission': async ({ open, base, assert }) => {
    const portal = await openPortal(open, base, { replies: [dropped] });
    await send(portal);
    const changes = [
      () => choose(portal.page, 'made up, corrected'),
      () => portal.page.fill('#notes', 'Start on slide 2'),
      () => portal.page.fill('#sermonTitle', 'New title'),
    ];
    for (const change of changes) {
      await change();
      await submit(portal);
    }
    assert.equal(portal.uploads.length, 4);
    assert.equal(new Set(portal.uploads).size, 4);
  },

  'speaker: a refusal is shown at once': async ({ open, base, assert }) => {
    const portal = await openPortal(open, base, { replies: [{ json: { status: 'error', message: 'Files exceed the limit' } }] });
    assert.match(await send(portal), /Failed: Submission failed[\s\S]*Files exceed the limit/);
    assert.equal(portal.uploads.length, 1);
  },

  'speaker: the date filled in is the coming Sunday, evenings included': async ({ open, base, assert }) => {
    for (const [time, sunday] of [
      ['2026-12-26T17:30:00-06:00', '2026-12-27'],
      ['2026-12-26T18:30:00-06:00', '2026-12-27'],
      ['2026-12-23T19:00:00-06:00', '2026-12-27'],
      ['2026-12-27T09:00:00-06:00', '2026-12-27'],
      ['2026-12-27T19:00:00-06:00', '2027-01-03'],
      ['2026-07-03T18:30:00-05:00', '2026-07-05'],
      ['2026-07-03T20:00:00-05:00', '2026-07-05'],
    ]) {
      const { page } = await openPortal(open, base, { time: new Date(time) });
      assert.equal(await page.inputValue('#serviceDate'), sunday, time);
      await page.context().close();
    }
  },
};
