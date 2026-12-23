// The menu, the next Sunday, the newest message on the home page, and the sample forms.
// Every page works without this file.
(() => {
  const menu = document.querySelector('.menu');
  if (menu) {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
    });
    document.addEventListener('click', (event) => { if (!menu.contains(event.target)) menu.open = false; });
    menu.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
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

  // The home page names the same newest message as the Sermons page, from the same file.
  const latest = document.querySelector('[data-latest]');
  if (latest) {
    fetch('data/anchorfalls.json').then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status)))).then(({ messages }) => {
      const [m] = messages.toSorted((a, b) => b.date.localeCompare(a.date));
      if (!m || m.video === latest.dataset.latest || !/^[\w-]{11}$/.test(m.video)) return;
      const date = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${m.date}T00:00Z`));
      latest.querySelector('h2').textContent = m.title;
      latest.querySelector('.by').textContent = `${m.speaker ? `${m.speaker}, posted ` : 'Posted '}${date}`;
      latest.querySelector('.about').textContent = m.summary ?? '';
      const picture = latest.querySelector('img');
      picture.removeAttribute('srcset');
      picture.src = `https://i.ytimg.com/vi/${m.video}/maxresdefault.jpg`;
    }).catch(() => {}); // the message already on the page stays
  }

  for (const form of document.querySelectorAll('form[data-demo]')) {
    const answer = () => {
      form.querySelector('.demo').textContent = `Nothing was sent. On the church’s own website, ${form.dataset.demo}.`;
    };
    form.querySelector('button').addEventListener('click', answer);
    form.addEventListener('submit', (event) => { event.preventDefault(); answer(); });
  }
})();
