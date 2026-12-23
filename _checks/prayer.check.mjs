// Sending is always answered here, so no entry reaches the real inbox.
async function openForm(open, base) {
  const page = await open({ hasTouch: true });
  const sent = [];
  await page.route('https://api.web3forms.com/**', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { success: true } });
  });
  await page.goto(base + '/prayer-video/');
  return { page, sent, button: page.locator('#submit-button') };
}

export default {
  'prayer: one tap sends after an email error is fixed': async ({ open, base, assert }) => {
    for (const how of ['tap', 'mouse']) {
      const { page, sent, button } = await openForm(open, base);
      await button.click();
      assert.equal(await page.locator('#emails-error').innerText(), 'Please enter at least one email address.');
      await page.fill('#names', 'Made Up');
      await page.locator('#emails').pressSequentially('person@example');
      assert.ok(await page.locator('#emails-error').isVisible(), 'the message stays until the address is right');
      await page.locator('#emails').pressSequentially('.org');
      assert.ok(await page.locator('#emails-error').isHidden());

      // A finger lands where the button was when the person aimed at it.
      const box = await button.boundingBox();
      const spot = [box.x + box.width / 2, box.y + 4];
      if (how === 'tap') await page.touchscreen.tap(...spot);
      else await page.mouse.click(...spot);
      await page.locator('#thanks').waitFor({ timeout: 2000 });
      assert.equal(sent.length, 1, how);
      await page.context().close();
    }
  },

  'prayer: focus rings are navy on the light page': async ({ open, base, assert }) => {
    const { page } = await openForm(open, base);
    // A key press first, so the browser treats the focus that follows as keyboard focus.
    await page.keyboard.press('Tab');
    for (const id of ['#names', '#emails', '#submit-button']) {
      await page.locator(id).focus();
      const color = await page.locator(id).evaluate((el) => getComputedStyle(el).outlineColor);
      assert.equal(color, 'rgb(44, 62, 80)', id);
    }
  },
};
