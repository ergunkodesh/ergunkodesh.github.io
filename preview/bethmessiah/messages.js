// Messages, from data/messages.json here. On bethmessiah.us itself the list comes from that
// site's own podcast feed, so a new message shows up when staff upload it.
//
//   <div data-messages="latest">…</div>   the newest message
//   <div data-messages="all">…</div>      the newest message, search, and the list by month
//   <a class="listen" data-audio="…">     a link that plays its recording on the page
//
// What is already inside the div stays if the list can't be loaded.
(() => {
  const base = new URL('.', document.currentScript.src);
  const onSite = /(^|\.)bethmessiah\.us$/.test(location.hostname);
  const titles = { 'Jim Susler': 'Rabbi Jim Susler', 'Frank Susler': 'Rabbi Frank Susler' };
  const FIRST = 10;
  const STEP = 12;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (name in node) node[name] = value; else node.setAttribute(name, value);
    }
    node.append(...children);
    return node;
  }
  const icon = () => document.createRange().createContextualFragment('<svg viewBox="0 0 8 9" aria-hidden="true"><path d="M0 0l8 4.5L0 9z"/></svg>');
  const curly = (s) => s.replace(/(^|[\s([“])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([“])'/g, '$1‘').replace(/'/g, '’');
  const when = (date, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00Z`));
  const day = (date) => when(date, { month: 'long', day: 'numeric' }).replace(' ', '\u00a0');
  // Keeps a title from breaking after a short word ("Women of / Impact") or inside short parentheses.
  const tidy = (title) => title.replace(/\b(an?|and|as|at|by|for|from|in|is|my|of|on|or|our|the|to|with|your) (?=\S)/gi, '$1\u00a0')
    .replace(/\([^)]{1,18}\)/g, (part) => part.replace(/ /g, '\u00a0'));
  const https = (url) => /^https:\/\//.test(url ?? '');

  async function get(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res;
  }
  async function fromPodcast() {
    const xml = new DOMParser().parseFromString(await (await get('/podcasts/messages.rss')).text(), 'text/xml');
    return [...xml.querySelectorAll('item')].map((item) => {
      const read = (tag) => item.getElementsByTagName(tag)[0]?.textContent.replace(/\s+/g, ' ').trim() ?? '';
      const date = new Date(read('pubDate'));
      return {
        title: read('title'), speaker: read('itunes:author'), link: read('link'),
        date: Number.isNaN(+date) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(date),
        audio: item.querySelector('enclosure')?.getAttribute('url'),
      };
    });
  }
  async function load() {
    let list = onSite ? await fromPodcast().catch(() => []) : [];
    if (!list.length) list = (await (await get(new URL('data/messages.json', base))).json()).messages;
    list = list.filter((m) => m.title && /^\d{4}-\d\d-\d\d$/.test(m.date) && https(m.audio))
      .map((m) => ({ ...m, title: curly(m.title), speaker: titles[m.speaker] ?? m.speaker }));
    if (!list.length) throw new Error('no messages');
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  // One recording at a time. Nothing downloads until someone asks for it.
  document.addEventListener('play', (event) => {
    for (const other of document.querySelectorAll('audio')) if (other !== event.target) other.pause();
  }, true);
  function player({ title, audio, link }, onFail) {
    const box = el('audio', { controls: true, preload: 'none', src: audio, 'aria-label': title });
    box.addEventListener('error', () => {
      const note = el('p', { className: 'trouble', role: 'status' }, 'This recording didn’t load. ');
      if (https(link)) note.append(el('a', { href: link }, 'Try it on the message’s own page'));
      box.replaceWith(note);
      onFail?.();
    });
    return box;
  }
  function start(control, message) {
    control.parentElement.querySelector('.trouble')?.remove();
    const box = player(message, () => { control.hidden = false; });
    control.after(box);
    control.hidden = true;
    box.focus();
    box.play().catch(() => {});
  }

  for (const link of document.querySelectorAll('a.listen[data-audio]')) {
    link.setAttribute('role', 'button');
    link.addEventListener('keydown', (event) => { if (event.key === ' ') event.preventDefault(); });
    link.addEventListener('keyup', (event) => { if (event.key === ' ') link.click(); });
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      start(link, { title: link.dataset.title, audio: link.dataset.audio, link: link.href });
    });
  }

  // Rabbis whose portrait stands beside their newest message on the Messages page.
  const faces = { 'Rabbi Jim Susler': 'team-jim.webp', 'Rabbi Frank Susler': 'team-frank.webp' };

  function newest(message, heading, link) {
    const recent = Date.now() - new Date(message.date) < 22 * 864e5;
    const sound = el('div', { className: 'sound' });
    const disc = el('button', { type: 'button', className: 'disc' });
    disc.append(document.createRange().createContextualFragment('<svg class="go" viewBox="0 0 8 9" aria-hidden="true"><path d="M0 0l8 4.5L0 9z"/></svg><svg class="hold" viewBox="0 0 8 9" aria-hidden="true"><path d="M0 0h2.7v9H0zM5.3 0H8v9H5.3z"/></svg>'));
    let box = null;
    const show = () => {
      const playing = Boolean(box && !box.paused);
      disc.classList.toggle('playing', playing);
      disc.setAttribute('aria-label', `${playing ? 'Pause' : 'Listen to'} ${message.title}`);
    };
    disc.addEventListener('click', () => {
      if (box && !box.paused) { box.pause(); return; }
      if (!box) {
        box = player(message, () => { box = null; show(); });
        for (const type of ['play', 'pause', 'ended']) box.addEventListener(type, show);
        sound.replaceChildren(box);
      }
      box.play().catch(() => {});
    });
    show();
    return el('div', { className: 'now' }, disc,
      el('div', {}, el('p', { className: 'label' }, recent ? 'Latest message' : 'From our messages'),
        el(heading, { className: 'said' }, tidy(message.title)),
        el('p', { className: 'by' }, message.speaker, message.speaker ? ', ' : '', day(message.date))), link ?? '', sound);
  }

  function all(root, messages) {
    const now = newest(messages[0], 'h2');
    const face = faces[messages[0].speaker];
    if (face) {
      now.classList.add('withface');
      now.querySelector('.sound').before(el('img', { className: 'face', src: new URL(`img/${face}`, base).href, width: 375, height: 468, alt: '' }));
    }
    const stage = el('section', { className: 'velvet', 'aria-label': 'Newest message' }, now);

    const search = el('input', { type: 'search', id: 'search', name: 'search', autocomplete: 'off', enterkeyhint: 'search', autocorrect: 'off', spellcheck: false });
    const who = el('select', { id: 'speaker', name: 'speaker' }, el('option', { value: '' }, 'Everyone'),
      ...[...new Set(messages.map((m) => m.speaker).filter(Boolean))].sort().map((s) => el('option', {}, s)));
    const finder = el('search', { className: 'finder' },
      el('div', {}, el('label', { for: 'search' }, 'Search messages'), search), el('div', {}, el('label', { for: 'speaker' }, 'Speaker'), who));
    const count = el('p', { className: 'count', role: 'status' });
    let counting;
    const list = el('div');
    const more = el('button', { type: 'button', className: 'button' });
    let shown = FIRST;

    const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();
    function draw(focusFrom) {
      const terms = fold(search.value).split(/\s+/).filter(Boolean);
      const narrowed = Boolean(terms.length || who.value);
      const found = (narrowed ? messages : messages.slice(1)).filter((m) => (!who.value || m.speaker === who.value)
        && terms.every((t) => fold(`${m.title} ${m.speaker} ${when(m.date, { month: 'long', day: 'numeric', year: 'numeric' })}`).includes(t)));
      const months = new Map();
      for (const m of found.slice(0, shown)) months.set(m.date.slice(0, 7), [...(months.get(m.date.slice(0, 7)) ?? []), m]);
      list.replaceChildren(...[...months.values()].map((group) => el('section', { className: 'month' },
        el('h2', {}, when(group[0].date, { month: 'long', year: 'numeric' })),
        el('ul', { role: 'list' }, ...group.map((m) => {
          const button = el('button', { type: 'button', className: 'listen' }, icon(), 'Listen');
          button.setAttribute('aria-label', `Listen to ${m.title}`);
          button.addEventListener('click', () => start(button, m));
          return el('li', {}, el('h3', {}, tidy(m.title)), el('p', {}, m.speaker, m.speaker ? ', ' : '', day(m.date)), button);
        })))));
      // The list changes at once. The count waits for a pause in typing, so a screen reader says it once.
      clearTimeout(counting);
      const tally = !narrowed ? '' : found.length ? `${found.length} ${found.length === 1 ? 'message' : 'messages'} found` : 'No messages found. Try another word or speaker.';
      if (narrowed) counting = setTimeout(() => { count.textContent = tally; }, 400); else count.textContent = '';
      const left = found.length - Math.min(found.length, shown);
      more.hidden = !left;
      more.textContent = `Show ${Math.min(left, STEP)} more`;
      if (focusFrom !== undefined) list.querySelectorAll('.listen')[focusFrom]?.focus();
    }
    more.addEventListener('click', () => { const from = shown; shown += STEP; draw(from); });
    for (const box of [search, who]) box.addEventListener('input', () => { shown = FIRST; draw(); });
    draw();
    root.replaceChildren(stage,
      el('section', { className: 'block', 'aria-label': 'Earlier messages' }, finder, count, list,
        el('p', { className: 'inset note actions' }, more, el('a', { href: 'https://bethmessiah.us/podcasts/messages' }, 'All messages on bethmessiah.us'))));
  }

  const places = document.querySelectorAll('[data-messages]');
  if (places.length) {
    load().then((messages) => {
      for (const place of places) {
        if (place.dataset.messages === 'all') all(place, messages);
        else {
          const now = newest(messages[0], 'h3', el('p', { className: 'everything' }, el('a', { href: 'messages.html' }, 'More messages')));
          now.classList.add('home');
          place.replaceChildren(now);
        }
      }
    }).catch((error) => console.warn('Message list not shown:', error.message)); // the link already in the page stays
  }
})();
