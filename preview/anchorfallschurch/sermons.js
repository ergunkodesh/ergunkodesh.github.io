// Message list for Anchor Falls Church and Beth Messiah. README.md says how to use it.
//
//   <div id="sermons-anchorfalls"><a href="...">Watch our messages on YouTube</a></div>
//   <script src="sermons.js" defer></script>
//
// What is inside the div stays on the page until the list is ready, and for good
// if the list can't be loaded.
(() => {
  const base = new URL('.', document.currentScript.src);

  const churches = {
    anchorfalls: {
      kind: 'video',
      feed: 'data/anchorfalls.json',
      posted: 'Posted ', // the source dates a message when it goes online, not when it was given
      all: ['https://www.youtube.com/@anchorfallschurch/videos', 'All messages on YouTube'],
      stills: false, // true shows a frame of the video in place of the church's thumbnail
    },
    bethmessiah: {
      kind: 'audio',
      feed: '../bethmessiah/data/messages.json',
      // On its own website a new recording comes straight from Tithely's podcast feed.
      live: { host: /(^|\.)bethmessiah\.us$/, path: '/podcasts/messages.rss' },
      posted: '',
      all: ['https://bethmessiah.us/podcasts/messages', 'All messages on bethmessiah.us'],
      photo: {
        src: '../bethmessiah/img/scroll-carried-1200.webp', small: '../bethmessiah/img/scroll-carried-640.webp',
        alt: 'The Torah scroll, in its blue cover, carried through the congregation at Beth Messiah',
      },
    },
  };

  const FIRST = 9;
  const STEP = 12;
  const play = '<svg viewBox="0 0 8 9" aria-hidden="true"><path d="M0 0l8 4.5L0 9z"/></svg>';

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined) continue;
      if (name in node && name !== 'list') node[name] = value; else node.setAttribute(name, value);
    }
    node.append(...children.filter((c) => c !== undefined && c !== ''));
    return node;
  }
  const icon = () => document.createRange().createContextualFragment(play);
  const curly = (s) => s.replace(/(^|[\s([“])"/g, '$1“').replace(/"/g, '”')
    .replace(/(^|[\s([“])'/g, '$1‘').replace(/'/g, '’')
    .replace(/(\d) (?=\S)/g, '$1\u00a0');
  // The last two words stay together: always in running text, and in a title when the last is short.
  const text = (s) => curly(s).replace(/ (\S{1,12})$/, '\u00a0$1');
  const headline = (s) => curly(s).replace(/ (\S{1,4})$/, '\u00a0$1');
  const when = (date, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00Z`));
  const long = (date) => when(date, { month: 'long', day: 'numeric', year: 'numeric' }).replace(' ', '\u00a0');
  const https = (url) => (/^https:\/\//.test(url ?? '') ? url : undefined);

  async function get(url, options) {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000), ...options });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res;
  }

  async function fromPodcast(path) {
    const xml = new DOMParser().parseFromString(await (await get(path)).text(), 'text/xml');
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

  async function load(church, first) {
    let now = Date.now();
    const saved = async () => {
      const res = await get(new URL(church.feed, base), { cache: 'no-cache' });
      // The website's own clock, for a visitor whose clock is wrong. Another website can't read it and uses the visitor's.
      now = Date.parse(res.headers.get('date')) || now;
      return (await res.json()).messages;
    };
    const onSite = church.live?.host.test(location.hostname);
    // On that website the podcast alone is enough to begin with. After that, what is on the page stays until the list can be read.
    const [list] = await Promise.all([onSite && first ? saved().catch(() => []) : saved(),
      onSite && fromPodcast(church.live.path).then((items) => { church.heard = items; }, () => {})]);
    const all = [...list, ...(church.heard ?? []).filter((f) => !list.some((m) => m.link === f.link || m.audio === f.audio))]
      .filter((m) => m.title && /^\d{4}-\d\d-\d\d$/.test(m.date))
      .map((m) => ({ ...m, video: /^[\w-]{11}$/.test(m.video) ? m.video : undefined, audio: https(m.audio) }));
    return { list: all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), now };
  }

  // A video is not on the page before its start time. That is an exact moment, so the visitor's time
  // zone does not matter. A recording of the same message plays at once. A start time that can't be
  // read, such as a slip in editing by hand, keeps the video waiting.
  const starts = (m) => (!m.starts ? 0 : /^\S+T\S+Z$/.test(m.starts) ? Date.parse(m.starts) : NaN);
  const ready = (list, now) => list.map((m) => (starts(m) <= now ? m : { ...m, video: undefined }));
  // Reads the list now, when the next video begins, when someone comes back to the page, and every ten
  // minutes. So a page left open also learns of a Premiere that was added, moved or canceled, and no
  // video appears on the word of an old list. When the list can't be read, or show() says no, it looks
  // again a minute later.
  function follow(read, show, fail) {
    let seen; let timer;
    async function look() {
      let next = 60_000;
      try {
        const { list, now } = await read(seen === undefined);
        const messages = ready(list, now);
        const all = JSON.stringify(messages);
        if (all === seen || show(messages, now) !== false) {
          seen = all;
          next = Math.max(1000, Math.min(600_000, ...list.map((m) => starts(m) - now).filter((ms) => ms > 0)));
        }
      } catch (error) { if (seen === undefined) { fail(error); return; } }
      clearTimeout(timer);
      timer = setTimeout(look, next);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    look();
  }

  // YouTube keeps every picture in four sizes. Two have black bars, which the 16:9 crop removes.
  function picture(message, church, sizes, loading) {
    const names = church.stills ? ['mq2', 'hq2', 'sd2', 'maxres2'] : ['mqdefault', 'hqdefault', 'sddefault', 'maxresdefault'];
    const at = (name) => `https://i.ytimg.com/vi/${message.video}/${name}.jpg`;
    const img = el('img', { alt: '', loading, fetchPriority: loading === 'eager' ? 'high' : 'auto', sizes, srcset: names.map((n, i) => `${at(n)} ${[320, 480, 640, 1280][i]}w`).join(', '), src: at(names[2]) });
    let plain = false;
    img.addEventListener('error', () => {
      if (plain) { img.remove(); return; }
      plain = true; // a few videos have no largest size
      img.removeAttribute('srcset');
      img.src = at('hqdefault');
    });
    return img;
  }

  function player(message, failed) {
    const box = el('audio', { controls: true, preload: 'none', src: https(message.audio) });
    box.setAttribute('aria-label', `${message.title}, ${message.speaker}`);
    box.addEventListener('error', () => {
      const link = https(message.link);
      box.replaceWith(el('p', { className: 'trouble', role: 'status' }, 'This recording didn’t load. ',
        link ? el('a', { href: link }, 'Try it on the message’s own page') : 'Please try again later.'));
      failed?.();
    });
    return box;
  }

  function build(church, messages, now) {
    const video = church.kind === 'video';
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const [newest] = messages;
    const recent = now - new Date(newest.date) < 22 * 864e5;
    const by = (m, date, gap) => el('p', { className: 'by' }, m.speaker, m.speaker ? gap : '', date);

    const shell = el('div');
    const screen = el('div', { className: 'screen' });
    const words = el('div', { className: 'words' });
    const actions = el('div', { className: 'actions' });
    const stage = el('section', { className: 'stage' });
    stage.setAttribute('aria-labelledby', 'now');

    let playing;
    function show(message, from) {
      if (from) playing?.();
      shell.className = message.video ? 'video' : 'audio';
      stage.replaceChildren(message.video ? el('div', {}, screen, actions) : screen, words);
      const title = el('h2', { id: 'now', tabIndex: -1 }, headline(message.title));
      const label = el('p', { className: 'label' }, from ? 'Now playing' : recent ? 'Latest message' : 'From our messages');
      words.replaceChildren(label, title, by(message, church.posted + long(message.date), el('br')), message.summary ? el('p', {}, text(message.summary)) : '');
      if (message.audio) words.append(player(message));
      if (!message.video) {
        const { src, small, alt } = church.photo;
        screen.replaceChildren(el('img', { alt, sizes: '(min-width: 60rem) 50vw, 100vw', srcset: `${new URL(small, base)} 640w, ${new URL(src, base)} 1200w`, src: new URL(src, base).href }));
        return;
      }
      const watch = `https://www.youtube.com/watch?v=${message.video}`;
      const start = () => {
        // Nothing is loaded from the player until this tap.
        const frame = el('iframe', {
          title: `Video: ${message.title}`, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowFullscreen: true,
          referrerPolicy: 'strict-origin-when-cross-origin',
          src: `https://www.youtube-nocookie.com/embed/${message.video}?autoplay=1&rel=0&playsinline=1`,
        });
        screen.replaceChildren(frame);
        label.textContent = 'Now playing';
        actions.querySelector('button.button')?.remove();
      };
      actions.replaceChildren(el('a', { href: watch }, 'Watch on YouTube'));
      if (from) {
        actions.append(el('button', { type: 'button', className: 'plain', onclick: () => { from.focus({ preventScroll: true }); from.closest('li').scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } }, 'Back to the list'));
        start();
        stage.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
        title.focus({ preventScroll: true });
      } else {
        actions.prepend(el('button', { type: 'button', className: 'button', onclick: () => { start(); title.focus({ preventScroll: true }); } }, icon(), 'Play this message'));
        const pic = picture(message, church, '(min-width: 60rem) 60vw, 100vw', 'eager');
        pic.style.cursor = 'pointer';
        pic.addEventListener('click', () => actions.querySelector('button.button').click());
        screen.replaceChildren(pic);
      }
    }

    function tile(message) {
      const link = el('a', { href: `https://www.youtube.com/watch?v=${message.video}` }, headline(message.title));
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        show(message, link);
      });
      const sign = el('span', { className: 'sign' }, icon(), message.minutes ? `${message.minutes} min` : '');
      return el('li', { className: 'tile' },
        el('div', { className: 'pic' }, picture(message, church, '(min-width: 60rem) 22rem, (min-width: 36rem) 50vw, 45vw', 'lazy'), sign),
        el('div', {}, el('h3', {}, link),
          by(message, church.posted + when(message.date, { month: 'short', day: 'numeric', year: 'numeric' }), el('br'))));
    }

    function row(message) {
      const watch = message.video && el('button', { type: 'button', className: 'button listen', onclick: () => show(message, watch) }, icon(), 'Watch');
      watch?.setAttribute('aria-label', `Watch ${message.title}`);
      const button = el('button', { type: 'button', className: 'button listen' }, icon(), 'Listen');
      button.setAttribute('aria-label', `Listen to ${message.title}`);
      const item = el('li', {}, el('div', {}, el('h4', {}, headline(message.title)),
        by(message, when(message.date, { month: 'long', day: 'numeric' }), ', ')),
      watch ? el('div', { className: 'actions' }, watch, message.audio && button) : button);
      button.addEventListener('click', () => {
        playing?.();
        const box = player(message, () => { button.hidden = false; }); // Listen comes back, to try again
        item.append(box);
        button.hidden = true;
        playing = () => { item.querySelector('audio, .trouble')?.remove(); button.hidden = false; };
        words.querySelector('audio')?.pause();
        box.play().catch(() => {});
        box.focus();
      });
      return item;
    }

    const earlier = messages.slice(1);
    const list = el('div');
    const count = el('p', { className: 'count' }); // what is on the page now
    const spoken = el('p', { className: 'spoken', role: 'status' }); // the same, read aloud once typing stops
    let pause;
    const search = el('input', { id: 'find', name: 'q', type: 'search', autocomplete: 'off', enterKeyHint: 'search' });
    const speakers = [...new Set(earlier.map((m) => m.speaker).filter(Boolean))].sort();
    const who = el('select', { id: 'who', name: 'speaker' }, el('option', { value: '' }, 'Everyone'), ...speakers.map((s) => el('option', {}, s)));
    const more = el('button', { type: 'button', className: 'button more' });
    let shown = FIRST;

    const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase();
    function draw(focusFrom) {
      const terms = fold(search.value).split(/\s+/).filter(Boolean);
      const narrowed = Boolean(terms.length || who.value);
      const found = (narrowed ? messages : earlier).filter((m) => (!who.value || m.speaker === who.value)
        && terms.every((t) => fold(`${m.title} ${m.speaker} ${m.summary ?? ''} ${long(m.date).replace('\u00a0', ' ')}`).includes(t)));
      const visible = found.slice(0, shown);
      playing = undefined;
      if (video) list.replaceChildren(el('ul', { className: 'tiles' }, ...visible.map(tile)));
      else {
        const months = Map.groupBy ? Map.groupBy(visible, (m) => m.date.slice(0, 7))
          : visible.reduce((all, m) => all.set(m.date.slice(0, 7), [...(all.get(m.date.slice(0, 7)) ?? []), m]), new Map());
        list.replaceChildren(...[...months.values()].map((group) => el('section', { className: 'month' },
          el('h3', {}, when(group[0].date, { month: 'long', year: 'numeric' })), el('ul', {}, ...group.map(row)))));
      }
      count.textContent = !narrowed ? '' : found.length ? `${found.length} ${found.length === 1 ? 'message' : 'messages'} found` : 'No messages found. Try another word or speaker.';
      count.hidden = !narrowed;
      clearTimeout(pause);
      pause = setTimeout(() => { spoken.textContent = count.textContent; }, 700);
      const left = found.length - visible.length;
      more.hidden = !left;
      more.textContent = `Show ${Math.min(left, STEP)} more`;
      if (focusFrom !== undefined) list.querySelectorAll('li')[focusFrom]?.querySelector('a, button')?.focus();
    }
    more.addEventListener('click', () => { const from = shown; shown += STEP; draw(from); });
    for (const box of [search, who]) box.addEventListener('input', () => { shown = FIRST; draw(); });

    const find = el('search', { className: 'find' }, el('div', {}, el('label', { htmlFor: 'find' }, 'Search messages'), search),
      el('div', {}, el('label', { htmlFor: 'who' }, 'Speaker'), who));
    if (find instanceof HTMLUnknownElement) find.setAttribute('role', 'search'); // browsers from before 2023
    const rest = el('section', { className: 'earlier' }, el('div', { className: 'top' }, el('h2', { id: 'earlier' }, 'Earlier messages'), find),
      count, spoken, list, el('div', { className: 'actions' }, more, el('a', { href: church.all[0], className: 'more' }, church.all[1])));
    rest.setAttribute('aria-labelledby', 'earlier');
    show(newest);
    draw();
    shell.append(stage, rest);
    return shell;
  }

  function start(place, church) {
    let css; let root; let shell;
    const style = get(new URL('sermons.css', base)).then((r) => r.text()).then((text) => { css = text; });
    // Someone who is watching, listening, searching or far down the list is left alone.
    const busy = () => root.querySelector('iframe, select:focus, :focus-visible') || root.querySelectorAll('li').length > FIRST
      || [...root.querySelectorAll('input, select')].some((box) => box.value)
      || [...root.querySelectorAll('audio')].some((box) => !box.paused || (box.currentTime && !box.ended));
    follow(async (first) => (await Promise.all([load(church, first), style]))[0], (messages, now) => {
      if (shell && busy()) return false;
      const shown = messages.filter((m) => m.video || (church.kind === 'audio' && m.audio));
      if (!shown.length) throw new Error('no messages');
      const next = build(church, shown, now);
      if (shell) shell.replaceWith(next);
      else {
        for (const [family, weight, file] of [['Sermons Montserrat', '700', 'montserrat-bold'], ['Sermons Mulish', '400', 'mulish-regular'], ['Sermons Mulish', '700', 'mulish-bold']]) {
          document.fonts.add(new FontFace(family, `url("${new URL(`fonts/${file}.woff2`, base)}") format("woff2")`, { weight, display: 'swap' }));
        }
        root = place.attachShadow({ mode: 'open' });
        root.append(el('style', {}, css), next);
      }
      shell = next;
      return true;
    }, (error) => {
      console.warn('Message list not shown:', error.message); // the text already in the page stays
      place.style.minHeight = 'auto'; // no list is coming, so its space closes up
    });
  }

  for (const [name, church] of Object.entries(churches)) {
    const place = document.getElementById(`sermons-${name}`);
    if (place) start(place, church);
  }
})();
