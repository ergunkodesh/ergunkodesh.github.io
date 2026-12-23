// The portal's real config.js is replaced here, so these never reach the live script.
const SCRIPT = 'https://script.invalid/exec';
const CONFIG = `window.SPEAKER_PORTAL_CONFIG = ${JSON.stringify({
  googleScriptUrl: SCRIPT, scriptPassword: 'made-up', fallbackEmail: 'media@example.org',
})};`;

async function openPortal(open, base, { replies = [], time } = {}) {
  const page = await open();
  await page.clock.install(time && { time });
  await page.route('**/speaker/config.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: CONFIG }));
  const uploads = [];
  await page.route(SCRIPT, (route) => {
    const sent = route.request().postDataJSON();
    if (sent.action) return route.fulfill({ json: { status: 'success' } });
    uploads.push(sent.submissionId);
    const reply = replies[Math.min(uploads.length, replies.length) - 1];
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...reply });
  });
  await page.goto(base + '/speaker/');
  return { page, uploads };
}

async function send({ page }) {
  await page.fill('#speakerName', 'Test Speaker');
  await page.fill('#sermonTitle', 'Test title');
  await page.setInputFiles('#presentationFile', {
    name: 'deck.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from('made up'),
  });
  await page.click('#submit-button');
  const status = page.locator('#status-message');
  for (let i = 0; i < 40 && !(await status.isVisible()); i++) {
    await page.clock.runFor(1000);
    await page.waitForTimeout(20);
  }
  return status.innerText();
}

const saved = { json: { status: 'success', message: 'Saved.' } };
const notFound = { status: 404, contentType: 'text/html', body: '<h1>Sorry, unable to open the file</h1>' };
const htmlError = { status: 200, contentType: 'text/html', body: '<h1>Error</h1>' };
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
