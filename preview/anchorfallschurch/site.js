// The next Sunday, the newest message on the home page, and the sample forms.
// Every page works without this file.
(() => {
  // The browser runs the menu. This only closes it when a wider window brings the row of links back.
  const menu = document.querySelector('.menu');
  addEventListener('resize', () => {
    if (!menu.checkVisibility?.()) document.querySelector('.links:popover-open')?.hidePopover();
  });

  // Fetch a page of this site when someone is about to open it. Browsers that don't know the rule skip it.
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    const here = new URL('.', document.currentScript.src).pathname;
    rules.textContent = JSON.stringify({ prefetch: [{ where: { href_matches: `${here}*` }, eagerness: 'moderate' }] });
    document.head.append(rules);
  }

  // The coming Sunday in Wisconsin. After 10 AM on a Sunday it names the next one.
  const next = document.querySelector('[data-next-sunday]');
  if (next) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Chicago', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23',
    }).formatToParts(new Date()).map((p) => [p.type, Number(p.value)]));
    const day = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    let ahead = (7 - day.getUTCDay()) % 7;
    if (ahead === 0 && parts.hour >= 10) ahead = 7;
    day.setUTCDate(day.getUTCDate() + ahead);
    next.textContent = `Next service: Sunday, ${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }).format(day).replace(' ', '\u00a0')}`;
    next.hidden = false;
  }

  // The home page names the same newest message as the Sermons page, from the same file, and like
  // that page not before its start time. sermons.js explains the clock and when it looks again.
  const latest = document.querySelector('[data-latest]');
  if (latest) {
    let timer;
    const starts = (m) => (!m.starts ? 0 : /^\S+T\S+Z$/.test(m.starts) ? Date.parse(m.starts) : NaN);
    const show = (m) => {
      if (!m || m.video === latest.dataset.latest || !/^[\w-]{11}$/.test(m.video)) return;
      const date = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${m.date}T00:00Z`));
      latest.querySelector('h2').textContent = m.title;
      latest.querySelector('.by').textContent = `${m.speaker ? `${m.speaker}, posted ` : 'Posted '}${date}`;
      latest.querySelector('.about').textContent = (m.summary ?? '').replace(/ (\S{1,12})$/, '\u00a0$1');
      const picture = latest.querySelector('img');
      picture.removeAttribute('srcset');
      picture.src = `https://i.ytimg.com/vi/${m.video}/maxresdefault.jpg`;
      latest.dataset.latest = m.video;
    };
    const look = async () => {
      let next = 60_000;
      try {
        const res = await fetch('data/anchorfalls.json', { cache: 'no-cache', signal: AbortSignal.timeout(12_000) });
        if (!res.ok) throw new Error(res.status);
        const now = Date.parse(res.headers.get('date')) || Date.now();
        const { messages } = await res.json();
        show(messages.filter((m) => starts(m) <= now).sort((a, b) => b.date.localeCompare(a.date))[0]);
        next = Math.max(1000, Math.min(600_000, ...messages.map((m) => starts(m) - now).filter((ms) => ms > 0)));
      } catch { /* the message already on the page stays */ }
      clearTimeout(timer);
      timer = setTimeout(look, next);
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    look();
  }

  for (const form of document.querySelectorAll('form[data-demo]')) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      form.querySelector('.demo').textContent = `Nothing was sent. On the church’s own website, ${form.dataset.demo}.`;
    });
  }
})();
