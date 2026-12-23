// Checks for build-feed.mjs and for the pages that show its lists. Everything is made up and sits
// in a temporary folder. The real repo is only read, and nothing on the internet is touched.
//
//   node _tools/build-feed.check.mjs [part of a check's name]
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core node _tools/build-feed.check.mjs
//                              also opens the pages, in Chromium and WebKit
//   ... --live                 also reads Beth Messiah's real podcast, against a scratch copy
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LISTS, run } from './build-feed.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const scratch = mkdtempSync(join(tmpdir(), 'message-check-'));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Someone', '-c', 'user.email=someone@example.invalid', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const SUNDAY = Date.parse('2026-12-27T22:40:00Z'); // 4:40 PM, when EK 6 schedules the Premiere
const SIX = Date.parse('2026-12-28T00:00:00Z');
const MIN = 60_000;
const NEW = '-NEWvideo_1'; // some real IDs begin with a dash
const id = (n) => `video${String(n).padStart(6, '0')}`;
const weeks = (from, make) => Array.from({ length: 12 }, (_, n) => make(new Date(Date.parse(from) - n * 7 * 864e5).toISOString().slice(0, 10), n));
const base = weeks('2026-12-20', (date, n) => ({ title: `Message "${n}" & more`, speaker: 'Pastor Example', date, minutes: 30 + n, summary: `About ${n}.`, video: id(n) }));
const shabbat = weeks('2026-12-19', (date, n) => ({ title: `Portion ${n}`, speaker: 'Example', date, summary: '', audio: `https://cdn.example/${n}.mp3`, link: `https://bethmessiah.us/media/${date}-portion-${n}` }));
const xmlSafe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rss = (items) => `<rss><channel>${items.map((m) => `<item><title>${xmlSafe(m.title)}</title><itunes:author>${m.speaker}</itunes:author><pubDate>${m.date}T18:00:00Z</pubDate><description></description><link>${m.link}</link><enclosure url="${m.audio}" type="audio/mpeg"/></item>`).join('')}</channel></rss>\n`;

let count = 0;
function website(from) {
  const dir = join(scratch, String(count += 1)); const repo = join(dir, 'remote.git'); const work = join(dir, 'work');
  mkdirSync(dir);
  if (from) { git(dir, 'clone', '--quiet', '--no-hardlinks', from, work); git(work, 'checkout', '--quiet', '-B', 'main'); } else {
    git(dir, 'init', '--quiet', '-b', 'main', work);
    for (const [church, messages] of [['anchorfalls', base], ['bethmessiah', shabbat]]) {
      mkdirSync(dirname(join(work, LISTS[church])), { recursive: true });
      writeFileSync(join(work, LISTS[church]), `${JSON.stringify({ church, messages }, null, 1)}\n`);
    }
    writeFileSync(join(work, 'index.html'), 'home\n'); writeFileSync(join(work, 'run.sh'), 'x\n', { mode: 0o755 });
    git(work, 'add', '-A'); git(work, 'commit', '--quiet', '-m', 'Start');
  }
  git(dir, 'clone', '--quiet', '--bare', '--single-branch', '-b', 'main', work, repo);
  const words = (title, speaker = 'Pastor Frank Example', about = 'What to do while you wait.') => {
    const file = join(dir, `${count += 1} Title & Description.txt`);
    writeFileSync(file, `### Title\n${title} | ${speaker} | Anchor Falls Church\n\n---\n\n### Description\n${about}\n\n00:00 Start\n`); return file;
  };
  const s = {
    dir, repo, words, podcast: shabbat.map((m) => ({ ...m })), get: undefined,
    head: () => git(repo, 'rev-parse', 'main').trim(), commits: () => Number(git(repo, 'rev-list', '--count', 'main')),
    raw: (church) => git(repo, 'show', `main:${LISTS[church]}`), list: (church = 'anchorfalls') => JSON.parse(s.raw(church)).messages,
    others: () => git(repo, 'ls-tree', '-r', 'main').split('\n').filter((l) => !Object.values(LISTS).some((p) => l.endsWith(p))).join('\n'),
    edit: (path, text) => {
      git(work, 'fetch', '--quiet', repo, 'main'); git(work, 'reset', '--quiet', '--hard', 'FETCH_HEAD');
      if (text === null) rmSync(join(work, path)); else writeFileSync(join(work, path), text);
      git(work, 'add', '-A'); git(work, 'commit', '--quiet', '-m', 'By hand'); git(work, 'push', '--quiet', repo, 'HEAD:main');
    },
    run: async (args, more = {}) => {
      const said = [];
      const get = async (url) => { if (s.get) return s.get(url); return url.includes('rss') ? rss(s.podcast) : s.raw(url.includes('bethmessiah') ? 'bethmessiah' : 'anchorfalls'); };
      const code = await run(args, { get, now: SUNDAY, out: (l) => said.push(l), repo, site: 'https://site.invalid/', feed: 'https://x.invalid/rss', pause: 5, ssh: undefined, ...more });
      return { code, said: said.join('\n') };
    },
    // The call EK 6 makes.
    add: (more = {}, opts = {}) => {
      const o = { video: NEW, starts: '2026-12-27 6:00 PM', words: s.usual ??= words('Waiting "Well" & Don’t Quit'), minutes: '31', ...more };
      return s.run(['message', opts.church ?? 'anchorfalls', ...Object.entries(o).filter(([, v]) => v !== undefined).flatMap(([k, v]) => (v === true ? [`--${k}`] : [`--${k}`, v]))], opts);
    },
  };
  return s;
}
const bethVideo = { video: 'BETHvideo_1', words: undefined, minutes: '40', title: 'Portion 0', speaker: 'Rabbi Example', starts: '2026-12-27 6:00 PM', date: '2026-12-19' };

const checks = {
  'the call EK 6 makes: one commit, the start time in it, and twice is once': async () => {
    const s = website(); const others = s.others(); const old = s.list();
    const r = await s.add();
    assert.equal(r.code, 0, r.said); assert.match(r.said, /^OK: "Waiting "Well" & Don’t Quit" is on Anchor Falls’s list\. The page shows it from Sun, Dec 27, 6:00 PM\. Saved as/);
    assert.deepEqual(s.list(), [{ title: 'Waiting "Well" & Don’t Quit', speaker: 'Pastor Frank Example', date: '2026-12-27', minutes: 31, summary: 'What to do while you wait.', video: NEW, starts: '2026-12-28T00:00:00Z' }, ...old]);
    assert.equal(s.commits(), 2); assert.equal(s.others(), others); assert.match(others, /100755 .*run\.sh/);
    const head = s.head(); const again = await s.add();
    assert.equal(again.code, 0); assert.match(again.said, /^OK: .*Nothing needed to change/); assert.equal(s.head(), head);
  },
  'two runs at the same moment: on the list once': async () => {
    const s = website(); const both = await Promise.all([s.add(), s.add()]);
    assert.deepEqual(both.map((r) => r.code), [0, 0]); assert.equal(s.commits(), 2); assert.equal(s.list().length, 13);
  },
  'someone else pushes meanwhile, or takes a commit away': async () => {
    const s = website();
    assert.equal((await s.add({}, { onCommit: (n) => { if (n === 1) s.edit('index.html', 'edited meanwhile\n'); } })).code, 0);
    assert.equal(git(s.repo, 'show', 'main:index.html'), 'edited meanwhile\n'); assert.equal(s.list()[0].video, NEW); assert.equal(s.commits(), 3);
    const t = website(); t.edit('index.html', 'a bad page\n');
    assert.equal((await t.add({}, { onCommit: (n) => { if (n === 1) git(t.repo, 'update-ref', 'refs/heads/main', 'main~1'); } })).code, 0);
    assert.equal(git(t.repo, 'show', 'main:index.html'), 'home\n'); assert.equal(t.list()[0].video, NEW);
  },
  'GitHub took it but its answer got lost: not done twice': async () => {
    const s = website(); const hook = join(s.repo, 'hooks', 'post-receive'); mkdirSync(dirname(hook), { recursive: true });
    let failed = false;
    const r = await s.add({}, { onCommit: (n) => { if (n === 1) { failed = true; writeFileSync(join(s.repo, 'hooks/update'), '#!/bin/sh\ngit update-ref "$1" "$3"\nexit 1\n', { mode: 0o755 }); } else rmSync(join(s.repo, 'hooks/update'), { force: true }); } });
    assert.ok(failed); assert.equal(r.code, 0, r.said); assert.equal(s.commits(), 2); assert.equal(s.list().length, 13);
  },
  'no permission, or no network: PROBLEM, and nothing changes': async () => {
    const s = website(); const head = s.head(); const hook = join(s.repo, 'hooks', 'pre-receive'); mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(hook, '#!/bin/sh\necho read only >&2\nexit 1\n'); chmodSync(hook, 0o755);
    let r = await s.add(); assert.equal(r.code, 1); assert.match(r.said, /^PROBLEM: git push/); assert.equal(s.head(), head);
    r = await s.add({}, { repo: join(s.dir, 'nowhere') }); assert.equal(r.code, 1); assert.match(r.said, /^PROBLEM: git fetch/);
    r = await s.add({}, { repo: '' }); assert.match(r.said, /^PROBLEM: there are no settings/);
  },
  'refresh finds a key that can read but not publish': async () => {
    // GitHub refuses such a key when a push begins, before anything is sent. This ssh does the same.
    const s = website(); const bin = join(s.dir, 'bin'); mkdirSync(bin); const path = process.env.PATH;
    writeFileSync(join(bin, 'ssh'), '#!/bin/sh\nfor last; do :; done\ncase "$last" in git-upload-pack*) eval "$last";; *) echo "ERROR: The key you are authenticating with has been marked as read only." >&2; exit 1;; esac\n', { mode: 0o755 });
    process.env.PATH = `${bin}:${path}`; // only addresses with a colon use ssh, and no other check has one
    const r = await s.run(['refresh'], { repo: `git@github.invalid:${s.repo}` }); assert.equal(r.code, 1); assert.match(r.said, /^PROBLEM: git push: ERROR: The key .* read only\.$/);
  },
  'the Premiere moved: the same line with the new time': async () => {
    const s = website(); await s.add();
    for (const [starts, iso, date] of [['2026-12-27 6:30 PM', '2026-12-28T00:30:00Z', '2026-12-27'], ['2026-12-28 7:00 PM', '2026-12-29T01:00:00Z', '2026-12-28']]) {
      assert.equal((await s.add({ starts, words: undefined, minutes: undefined })).code, 0);
      assert.equal(s.list()[0].starts, iso); assert.equal(s.list()[0].date, date); assert.equal(s.list()[0].minutes, 31); assert.equal(s.list().length, 13);
    }
    // Also once its first time has passed.
    const late = await s.add({ starts: '2027-01-03 7:00 PM', words: undefined, minutes: undefined }, { now: Date.parse('2026-12-29T01:05:00Z') }); assert.equal(late.code, 0, late.said); assert.match(late.said, /shows it from Sun, Jan 3/); assert.equal(s.list()[0].date, '2027-01-03');
  },
  'someone else cancels or moves it meanwhile: their change stands': async () => {
    const fix = { title: 'Better', words: undefined };
    for (const [theirs, says] of [[{ canceled: true, words: undefined, starts: undefined, minutes: undefined }, /took off/], [{ starts: '2026-12-27 7:00 PM', words: undefined }, /moved/]]) {
      const s = website(); await s.add(); let after;
      const r = await s.add(fix, { onCommit: async (n) => { if (n === 1) { await s.add(theirs); after = s.head(); } } }); assert.equal(r.code, 1); assert.match(r.said, says); assert.equal(s.head(), after);
    }
    const s = website(); await s.add(); const r = await s.add({ ...fix, starts: undefined }, { onCommit: async (n) => { if (n === 1) await s.add({ starts: '2026-12-27 7:00 PM', words: undefined }); } }); // words only: both changes are kept
    assert.equal(r.code, 0, r.said); assert.deepEqual([s.list()[0].title, s.list()[0].starts], ['Better', '2026-12-28T01:00:00Z']);
  },
  'the same title on two days is two messages': async () => {
    const s = website(); await s.add(); let r = await s.add({ video: 'NEWvideo_02', starts: '2027-01-03 6:00 PM' }); assert.equal(r.code, 0, r.said); assert.deepEqual(s.list().slice(0, 2).map((m) => m.date), ['2027-01-03', '2026-12-27']);
    r = await s.add({ video: 'NEWvideo_03', starts: '2026-12-31 6:00 PM' }); assert.equal(r.code, 0, r.said); assert.equal(s.list().length, 15);
    const t = website(); r = await t.add({ ...bethVideo, date: '2026-12-26' }, { church: 'bethmessiah' }); assert.equal(r.code, 0, r.said); assert.equal(t.list('bethmessiah').length, 13); assert.deepEqual(t.list('bethmessiah')[1], shabbat[0]);
    // Two recordings that fit: the nearest day.
    const u = website(); u.edit(LISTS.bethmessiah, JSON.stringify({ messages: [{ ...shabbat[0], date: '2026-12-22', audio: 'https://cdn.example/t.mp3', link: 'https://bethmessiah.us/media/t' }, ...shabbat] })); await u.add(bethVideo, { church: 'bethmessiah', feed: '' });
    assert.equal(u.list('bethmessiah').find((m) => m.video).audio, shabbat[0].audio);
  },
  'uploaded again: --replaces, and without it a clear refusal': async () => {
    const s = website(); await s.add();
    let r = await s.add({ video: 'NEWvideo_02' }); assert.equal(r.code, 1); assert.match(r.said, /add --replaces -NEWvideo_1/); assert.equal(s.list().length, 13);
    r = await s.add({ video: 'NEWvideo_02', replaces: NEW }); assert.equal(r.code, 0, r.said); assert.equal(s.list().length, 13); assert.equal(s.list()[0].video, 'NEWvideo_02');
    const head = s.head(); r = await s.add({ video: 'NEWvideo_02', replaces: NEW }); assert.equal(r.code, 0); assert.equal(s.head(), head);
    r = await s.add({ video: 'NEWvideo_03', replaces: 'NOTonTHElis' }); assert.equal(r.code, 1); assert.match(r.said, /nothing can take its place/); assert.equal(s.head(), head);
  },
  'canceled: off the list, and twice is fine': async () => {
    const s = website(); const before = s.raw('anchorfalls'); await s.add();
    for (let i = 0; i < 2; i += 1) { const r = await s.add({ words: undefined, starts: undefined, minutes: undefined, canceled: true }); assert.equal(r.code, 0); assert.match(r.said, /^OK: video -NEWvideo_1 is off/); }
    assert.equal(s.raw('anchorfalls'), before);
  },
  'strange input is refused and changes nothing': async () => {
    const s = website(); const head = s.head(); await s.words('x');
    const bad = {
      'the wrong week’s video ID': [{ video: id(0) }, /already on the list as "Message "0" & more"/],
      'no title yet': [{ words: s.words('[TITLE]') }, /title is not filled in/], 'no speaker yet': [{ words: s.words('Good', '[SPEAKER]') }, /speaker is not filled in/],
      'a bare title': [{ words: (() => { const f = join(s.dir, 'bare.txt'); writeFileSync(f, '### Title\nWaiting Well\n'); return f; })() }, /not in the form/],
      'no file': [{ words: join(s.dir, 'none.txt') }, /could not be read/], 'markup in a title': [{ words: s.words('A <b>bold</b> one') }, /title looks wrong/],
      'a very long title': [{ words: s.words('x'.repeat(151)) }, /title looks wrong/], 'an empty title': [{ title: ' ' }, /not filled in/],
      'no ID': [{ video: undefined }, /--video needs/], 'half an ID': [{ video: 'abc' }, /--video needs/], 'another site': [{ video: 'https://example.com/watch?v=abcdefghijk' }, /--video needs/],
      'no time': [{ starts: undefined }, /needs its starts/], '6 PM': [{ starts: '6:00 PM' }, /real Central time/], '24 hours': [{ starts: '2026-12-27 18:00' }, /real Central time/],
      'no such day': [{ starts: '2026-02-30 6:00 PM' }, /real Central time/], 'the wrong year': [{ starts: '2025-12-27 6:00 PM' }, /more than a month/], 'a bad day': [{ date: '2026-13-01' }, /--date needs/],
      'bad minutes': [{ minutes: '31:20' }, /--minutes/], 'an unknown option': [{ wrong: 'x' }, /Unknown option/], 'an unknown church': [{}, /name the church/, { church: '__proto__' }],
    };
    for (const [name, [more, says, opts]] of Object.entries(bad)) { const r = await s.add(more, opts); assert.equal(r.code, 1, name); assert.match(r.said, says, name); assert.ok(!r.said.includes('\n'), name); }
    for (const args of [[], ['wipe'], ['undo', 'anchorfalls']]) assert.equal((await s.run(args)).code, 1);
    assert.equal(s.head(), head);
  },
  'Central time in summer and winter, and the two clock changes': async () => {
    for (const [starts, iso] of [['2026-07-05 6:00 PM', '2026-07-05T23:00:00Z'], ['2026-12-24 12:00 AM', '2026-12-24T06:00:00Z'], ['2027-03-14 1:30 AM', '2027-03-14T07:30:00Z'], ['2027-03-14 2:30 AM', null], ['2026-11-01 1:30 AM', '2026-11-01T06:30:00Z']]) {
      const s = website(); const r = await s.add({ starts }, { now: Date.parse(iso ?? '2027-03-14T08:00:00Z') - 36e5 });
      if (iso) assert.equal(s.list().find((m) => m.video === NEW).starts, iso, r.said); else assert.match(r.said, /real Central time/);
    }
  },
  'pasted links work': async () => {
    for (const link of ['https://youtu.be/', 'https://www.youtube.com/watch?v=', 'https://studio.youtube.com/video/', 'https://www.youtube.com/live/']) {
      const s = website(); const r = await s.add({ video: `${link}${NEW}` }); assert.equal(r.code, 0, r.said); assert.equal(s.list()[0].video, NEW);
    }
  },
  'a later correction changes only the words': async () => {
    const s = website(); const r = await s.add({ video: id(3), words: undefined, starts: undefined, minutes: undefined, title: 'Better title' });
    assert.equal(r.code, 0, r.said); assert.deepEqual(s.list()[3], { ...base[3], title: 'Better title' }); assert.equal(s.list().length, 12);
  },
  'an empty, damaged or missing list is never written over': async () => {
    await Promise.all(['', '{"messages":[]}', '{"mess', '{"messages":[{}]}', null].map(async (text) => {
      const s = website(); s.edit(LISTS.anchorfalls, text); const head = s.head(); const r = await s.add(); assert.equal(r.code, 1); assert.equal(s.head(), head);
    }));
    const s = website(); s.edit(LISTS.bethmessiah, '{"mess'); const r = await s.add(); assert.equal(r.code, 0); assert.match(r.said, /\nNOTE: Beth Messiah’s list .* damaged/); assert.equal(s.list()[0].video, NEW); // the other church's trouble
    // A slip in editing by hand, named.
    const t = website(); t.edit(LISTS.anchorfalls, JSON.stringify({ messages: [{ ...base[0], starts: '2026-12-27 6:00 PM Central' }, ...base.slice(1)] })); const slip = /"Message "0" & more" has a start time that can’t be read/;
    for (const args of [['message', 'anchorfalls', '--video', id(1), '--title', 'x'], ['check', 'anchorfalls', '--video', id(1)]]) { const got = await t.run(args); assert.equal(got.code, 1); assert.match(got.said, slip); }
    const other = await t.run(['refresh']); assert.equal(other.code, 0); assert.match(other.said, slip);
  },
  'the podcast down, empty, cut off or an error page: the message still goes on': async () => {
    for (const bad of [new Error('x.invalid did not answer'), '', '<html>Error</html>', rss(shabbat).slice(0, 900), rss([])]) {
      const s = website(); const before = s.raw('bethmessiah'); s.get = (url) => { if (bad instanceof Error) throw bad; return bad; };
      const r = await s.add(); assert.equal(r.code, 0, r.said); assert.match(r.said, /^OK.*\nNOTE: Beth Messiah’s podcast could not be used/); assert.equal(s.list()[0].video, NEW); assert.equal(s.raw('bethmessiah'), before);
      assert.equal((await s.run(['refresh'])).code, 1);
      const late = await s.add({}, { now: SUNDAY + 20 * 864e5 }); assert.equal(late.code, 0); assert.match(late.said, /^OK.*\nTELL: .*from 2026-12-19\. If that podcast has ended/); // the message is on, so this is no PROBLEM
    }
    const s = website(); assert.equal((await s.add({}, { feed: '' })).said.split('\n').length, 1); // the podcast has ended
    const r = await s.run(['refresh'], { feed: '' }); assert.equal(r.code, 0); assert.match(r.said, /^OK: this Mac can publish\. No podcast is set/);
  },
  'Beth Messiah’s podcast: new, renamed, gone, garbled, and too much at once': async () => {
    const s = website(); const [first] = s.podcast;
    s.podcast[0] = { ...first, title: 'Better name', link: `${first.link}-better` };
    s.podcast.unshift({ ...first, title: 'New & good', date: '2026-12-26', audio: 'https://cdn.example/n.mp3', link: 'https://bethmessiah.us/media/new' }, { ...first, date: 'soon', link: 'https://bethmessiah.us/media/x' },
      { ...first, audio: 'javascript:alert(1)', link: 'https://bethmessiah.us/media/y' }, { ...first, date: '2027-01-30', audio: 'https://cdn.example/z.mp3', link: 'https://bethmessiah.us/media/z' });
    s.podcast.splice(8); // older ones left the feed
    const r = await s.add(); assert.equal(r.code, 0); assert.match(r.said, /NOTE: Beth Messiah’s podcast: 1 new, 1 changed/); assert.equal(s.commits(), 2);
    assert.deepEqual(s.list('bethmessiah').slice(0, 2).map((m) => m.title), ['New & good', 'Better name']); assert.equal(s.list('bethmessiah').length, 13); assert.deepEqual(s.list('bethmessiah').slice(2), shabbat.slice(1));
    const head = s.head(); await s.run(['refresh']); assert.equal(s.head(), head);
    s.podcast = shabbat.map((m) => ({ ...m, speaker: 'Unknown' })); const big = await s.run(['refresh']); assert.equal(big.code, 1); assert.match(big.said, /looks wrong/); assert.equal(s.head(), head);
  },
  'Beth Messiah: a video joins its recording, in either order, and outlives neither': async () => {
    const beth = { church: 'bethmessiah' };
    const s = website(); let r = await s.add(bethVideo, beth); assert.equal(r.code, 0, r.said); assert.match(r.said, /shows the video from/);
    const both = s.list('bethmessiah')[0]; assert.equal(s.list('bethmessiah').length, 12); assert.deepEqual([both.video, both.audio, both.date], ['BETHvideo_1', shabbat[0].audio, '2026-12-19']);
    const head = s.head(); await s.run(['refresh']); await s.add(bethVideo, beth); assert.equal(s.head(), head);
    await s.add({ ...bethVideo, starts: '2026-12-28 6:00 PM' }, beth); assert.equal(s.list('bethmessiah')[0].date, '2026-12-19');
    await s.add({ video: 'BETHvideo_1', words: undefined, starts: undefined, minutes: undefined, canceled: true }, beth); assert.deepEqual(s.list('bethmessiah')[0], shabbat[0]);
    const t = website(); r = await t.add({ ...bethVideo, title: 'Brand new', date: '2026-12-26' }, beth); assert.equal(r.code, 0, r.said); assert.equal(t.list('bethmessiah').length, 13); assert.equal(t.list('bethmessiah')[0].audio, undefined);
    t.podcast.unshift({ ...shabbat[0], title: 'Brand New', date: '2026-12-26', audio: 'https://cdn.example/b.mp3', link: 'https://bethmessiah.us/media/b' });
    await t.run(['refresh']); const [m] = t.list('bethmessiah'); assert.equal(t.list('bethmessiah').length, 13); assert.deepEqual([m.video, m.audio, m.title], ['BETHvideo_1', 'https://cdn.example/b.mp3', 'Brand new']);
    // One video takes another's place, and both are on the list: the recording stays.
    await t.add({ ...bethVideo, video: 'BETHvideo_2', title: 'Other', date: '2026-12-25' }, beth); assert.equal(t.list('bethmessiah').length, 14);
    r = await t.add({ video: 'BETHvideo_2', replaces: 'BETHvideo_1', words: undefined, starts: undefined, minutes: undefined }, { ...beth, feed: '' }); assert.equal(r.code, 0, r.said);
    assert.equal(t.list('bethmessiah').length, 13); const [kept] = t.list('bethmessiah'); assert.deepEqual([kept.video, kept.audio, kept.link, kept.date], ['BETHvideo_2', m.audio, m.link, m.date]);
    await t.add(bethVideo, beth); r = await t.add({ video: 'BETHvideo_1', replaces: 'BETHvideo_2', words: undefined, starts: undefined, minutes: undefined }, beth); assert.equal(r.code, 1); assert.match(r.said, /two messages/);
    r = await t.add({ video: 'BETHvideo_1' }); assert.equal(r.code, 1); assert.match(r.said, /is on Beth Messiah’s list/); // the wrong church
  },
  'undo brings back the exact files, and never someone’s later edit': async () => {
    const s = website(); const before = s.raw('anchorfalls'); assert.match((await s.run(['undo'])).said, /no update to take back/);
    await s.add(); s.edit('index.html', 'changed by someone\n'); let r = await s.run(['undo']); assert.equal(r.code, 0, r.said); assert.match(r.said, /Taken off: "Waiting "Well" & Don’t Quit"\. Saved/); assert.equal(s.raw('anchorfalls'), before); assert.equal(git(s.repo, 'show', 'main:index.html'), 'changed by someone\n');
    const head = s.head(); r = await s.run(['undo']); assert.equal(r.code, 0); assert.match(r.said, /already taken back/); assert.equal(s.head(), head);
    await s.add(); s.edit(LISTS.anchorfalls, s.raw('anchorfalls').replace('Waiting', 'Wading')); const edited = s.head(); assert.equal((await s.run(['undo'])).code, 1); assert.equal(s.head(), edited);
    // Another message goes on while undo is at work: undo takes back neither.
    const t = website(); await t.add(); let two; r = await t.run(['undo'], { onCommit: async (n) => { if (n === 1) { await t.add({ video: 'NEWvideo_02', title: 'Second', starts: '2026-12-31 6:00 PM' }); two = t.head(); } } }); assert.equal(r.code, 1); assert.match(r.said, /changed again/); assert.equal(t.head(), two);
    const u = website(); await u.add({ video: id(3), words: undefined, starts: undefined, minutes: undefined, title: 'Worse' }); assert.match((await u.run(['undo'])).said, /Taken off: "Worse"\. Put back: "Message "3" & more"/);
  },
  'check: what EK 7 reads': async () => {
    const s = website(); assert.match((await s.run(['check', 'anchorfalls', '--video', NEW])).said, /^PROBLEM: video -NEWvideo_1 is not on/);
    await s.add(); const r = await s.run(['check', 'anchorfalls', '--video', NEW]); assert.equal(r.code, 0); assert.match(r.said, /^OK: .*shows it from Sun, Dec 27, 6:00 PM/);
    s.get = async () => '<html>'; assert.match((await s.run(['check', 'anchorfalls', '--video', NEW])).said, /^PROBLEM: .*empty or damaged/);
    s.get = async () => { throw new Error('site.invalid did not answer'); }; assert.match((await s.run(['check', 'anchorfalls', '--video', NEW])).said, /^PROBLEM: the website’s list could not be read: site/);
  },
  'the lists in this repo pass through unchanged': async () => {
    const s = website(root); const before = [s.raw('anchorfalls'), s.raw('bethmessiah')]; s.podcast = s.list('bethmessiah');
    const r = await s.add({ video: NEW }); assert.equal(r.code, 0, r.said); await s.add({ canceled: true }); assert.deepEqual([s.raw('anchorfalls'), s.raw('bethmessiah')], before);
  },
};

if (process.argv.includes('--live')) checks['live: Beth Messiah’s real podcast against a scratch copy'] = async () => {
  const s = website(root); const full = JSON.parse(s.raw('bethmessiah')); const live = { get: undefined, now: Date.now(), feed: 'https://bethmessiah.us/podcasts/messages.rss' };
  const first = await s.run(['refresh'], live); console.log(`      as it is: ${first.said}`); assert.equal(first.code, 0);
  const whole = s.raw('bethmessiah'); const cut = JSON.parse(whole); cut.messages.splice(0, 3); s.edit(LISTS.bethmessiah, `${JSON.stringify(cut, null, 1)}\n`);
  const second = await s.run(['refresh'], live); console.log(`      three taken off: ${second.said}`); assert.equal(s.raw('bethmessiah'), whole); assert.ok(full.messages.length <= cut.messages.length + 3);
};

/* ---------- the pages ---------- */

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
// This repo's pages with other lists, on a server whose clock can be set.
async function serve({ anchorfalls, bethmessiah }) {
  const s = { lists: { anchorfalls, bethmessiah }, clocks: [], dated: true, down: false };
  const server = createServer((req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1); if (!path || path.endsWith('/')) path += 'index.html';
    const church = Object.keys(LISTS).find((c) => LISTS[c] === path); 
    res.sendDate = false; if (s.dated) res.setHeader('date', new Date(s.clocks[req.headers['x-page']]()).toUTCString());
    if (church && s.down) { res.writeHead(503).end(); return; }
    try { const body = church && s.lists[church] ? JSON.stringify({ church, messages: s.lists[church] }) : readFileSync(join(root, path)); res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  s.base = `http://127.0.0.1:${server.address().port}/preview`; s.close = () => { server.closeAllConnections(); server.close(); };
  return s;
}
const NEXT = { title: 'Waiting Well', speaker: 'Pastor Frank Example', date: '2026-12-27', minutes: 31, summary: 'What to do.', video: 'NEWvideo_01', starts: '2026-12-28T00:00:00Z' };
const BETH = { title: 'Seen and heard', speaker: 'Example', date: '2026-12-26', video: 'BETHvideo_1', starts: '2026-12-28T00:00:00Z' };
const AFC = { home: ['anchorfallschurch/', '[data-latest] h2'], sermons: ['anchorfallschurch/sermons/', '#sermons-anchorfalls .stage h2'] };
const BM = { home: ['bethmessiah/', '[data-messages] .said'], messages: ['bethmessiah/messages.html', '[data-messages] .said'] };
const ALL = [[...AFC.home, 'AFC'], [...AFC.sermons, 'AFC'], [...BM.home, 'BM'], [...BM.messages, 'BM']];
const OLD = { AFC: /^Message “0”|^Message "0"/, BM: /^Portion.0/ };

const pages = {
  'hidden before the start, there after it, and the file never changes': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] };
    for (const [set, old, title] of [[AFC, OLD.AFC, 'Waiting Well'], [BM, OLD.BM, 'Seen and heard']]) for (const [path, spot] of Object.values(set)) {
      const p = await open(path, SIX - MIN); await p.expect(spot, old);
      if (path.endsWith('sermons/') || path.endsWith('messages.html')) assert.equal(await p.page.getByText(title).count(), 0, path);
      await (await open(path, SIX + 1000)).expect(spot, title);
    }
  },
  'a page left open shows it at the start, without a reload': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] };
    await Promise.all([[...AFC.home, OLD.AFC, NEXT.title], [...AFC.sermons, OLD.AFC, NEXT.title], [...BM.home, OLD.BM, BETH.title], [...BM.messages, OLD.BM, BETH.title]].map(async ([path, spot, old, title]) => {
      const p = await open(path, SIX - 5 * MIN); await p.expect(spot, old); await p.wait(4 * MIN); await p.expect(spot, old); await p.wait(MIN + 1000); await p.expect(spot, title);
    }));
  },
  'a page left open learns of a Premiere that was moved, canceled or added': async ({ open, site }) => {
    const waiting = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] }; const none = { anchorfalls: base, bethmessiah: shabbat };
    const at = (starts) => ({ anchorfalls: [{ ...NEXT, starts }, ...base], bethmessiah: [{ ...BETH, starts }, ...shabbat] });
    const all = async (from, act) => { const ps = await Promise.all(ALL.map(async ([path, spot, who]) => { const p = await open(path, from); const old = () => p.expect(spot, OLD[who]); await old(); return { ...p, old, new: () => p.expect(spot, who === 'AFC' ? NEXT.title : BETH.title) }; })); await act((step) => Promise.all(ps.map(step))); };
    site.lists = waiting; await all(SIX - 5 * MIN, async (each) => { site.lists = none; await each((p) => p.wait(6 * MIN)); await each((p) => p.old()); });
    site.lists = waiting; await all(SIX - 5 * MIN, async (each) => { site.lists = at('2026-12-28T00:30:00Z'); await each((p) => p.wait(6 * MIN)); await each((p) => p.old()); await each((p) => p.wait(30 * MIN)); await each((p) => p.new()); });
    site.lists = none; await all(SIX - 180 * MIN, async (each) => { site.lists = waiting; await each((p) => p.wait(179 * MIN)); await each((p) => p.old()); await each((p) => p.wait(MIN + 1000)); await each((p) => p.new()); });
    // The list can't be read at six: the video waits, and comes a minute after it can.
    site.lists = waiting; await all(SIX - 5 * MIN, async (each) => { site.down = true; await each((p) => p.wait(7 * MIN)); await each((p) => p.old()); site.down = false; await each((p) => p.wait(MIN + 1000)); await each((p) => p.new()); });
    // Asleep from three to eight, then someone comes back to the page. And taken down after it was out.
    await all(SIX - 180 * MIN, async (each) => { await each((p) => p.sleep(300 * MIN)); await each((p) => p.new()); site.lists = none; await each((p) => p.wait(11 * MIN)); await each((p) => p.old()); });
  },
  'a start time that can’t be read keeps the video waiting': async ({ open, site }) => {
    for (const starts of ['2026-12-27 6:00 PM Central', '2026-12-27 6:00 PM', 'soon']) {
      site.lists = { anchorfalls: [{ ...NEXT, starts }, ...base], bethmessiah: [{ ...BETH, starts }, ...shabbat] };
      await Promise.all(ALL.map(async ([path, spot, who]) => (await open(path, SIX + 30 * 60 * MIN)).expect(spot, OLD[who])));
    }
  },
  'a clock set right during the visit, and a recording that has ended': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] };
    await Promise.all(ALL.map(async ([path, spot, who]) => { const p = await open(path, SIX - 10 * MIN, { off: -60 * MIN }); await p.expect(spot, OLD[who]); await p.page.clock.setSystemTime(SIX - 10 * MIN); await p.wait(7 * MIN); await p.expect(spot, OLD[who]); await p.wait(3 * MIN + 1000); await p.expect(spot, who === 'AFC' ? NEXT.title : BETH.title); }));
    for (const [path, options, spot] of [[BM.messages[0], {}, BM.messages[1]], ['anchorfallschurch/sermons/', { place: 'sermons-bethmessiah' }, '#sermons-bethmessiah .stage h2']]) {
      const p = await open(path, SIX - 2 * MIN, options); await p.expect(spot, OLD.BM); await p.page.getByRole('button', { name: 'Listen to Portion 3', exact: true }).click(); const audio = p.page.locator('li audio');
      await audio.evaluate(async (a) => { while (!a.currentTime) await new Promise((done) => { a.addEventListener('timeupdate', done, { once: true }); }); a.pause(); const there = new Promise((done) => { a.addEventListener('seeked', done, { once: true }); }); a.currentTime = 5; await there; }); await p.wait(3 * MIN); await p.expect(spot, OLD.BM); assert.equal(await audio.count(), 1); // paused partway
      await audio.evaluate(async (a) => { const over = new Promise((done) => { a.addEventListener('ended', done); }); a.currentTime = a.duration - 0.2; await a.play(); await over; }); await p.wait(2 * MIN); await p.expect(spot, BETH.title);
    }
  },
  'a page left open does not disturb someone who is searching or watching': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] };
    const p = await open(AFC.sermons[0], SIX - MIN); await p.expect(AFC.sermons[1], OLD.AFC); await p.page.locator('#find').fill('more');
    await p.wait(3 * MIN); await p.expect(AFC.sermons[1], OLD.AFC); assert.equal(await p.page.locator('#find').inputValue(), 'more');
    await p.page.locator('#find').fill(''); await p.page.locator('#find').blur(); await p.wait(MIN + 1000); await p.expect(AFC.sermons[1], NEXT.title);
    const q = await open(AFC.sermons[0], SIX - MIN); await q.page.getByRole('button', { name: 'Play this message' }).click(); await q.wait(3 * MIN); assert.equal(await q.page.locator('#sermons-anchorfalls iframe').count(), 1);
    const r = await open(BM.messages[0], SIX - MIN); await r.expect(BM.messages[1], OLD.BM); await r.page.locator('#search').fill('Portion 11'); assert.equal(await r.page.locator('.month li').count(), 1); await r.wait(3 * MIN); await r.expect(BM.messages[1], OLD.BM); assert.equal(await r.page.locator('.month li').count(), 1);
  },
  'a wrong clock or another time zone changes nothing': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: [BETH, ...shabbat] };
    await Promise.all([[AFC, OLD.AFC, NEXT.title], [BM, OLD.BM, BETH.title]].flatMap(([set, old, title]) => Object.values(set).flatMap(([path, spot]) => [
      [864e5, 'America/Chicago'], [-864e5, 'America/Chicago'], [0, 'Asia/Tokyo'], [0, 'Pacific/Honolulu']].map(async ([off, timezoneId]) => {
      const p = await open(path, SIX - 2 * MIN, { off, timezoneId, at: 'fixed' }); await p.expect(spot, old);
    }).concat([[-864e5, 'Asia/Tokyo']].map(async ([off, timezoneId]) => { const p = await open(path, SIX - 2 * MIN, { off, timezoneId, at: 'fixed' }); await p.expect(spot, old); await p.wait(3 * MIN); await p.expect(spot, title); })))));
  },
  'when the website’s clock can’t be read, the visitor’s is used': async ({ open, site }) => {
    site.lists = { anchorfalls: [NEXT, ...base], bethmessiah: shabbat }; site.dated = false;
    await (await open(AFC.sermons[0], SIX - MIN)).expect(AFC.sermons[1], OLD.AFC); await (await open(AFC.sermons[0], SIX + MIN)).expect(AFC.sermons[1], NEXT.title); await (await open(AFC.home[0], SIX + MIN)).expect(AFC.home[1], NEXT.title);
  },
  'a Premiere moved, then canceled, with the real command': async ({ open, site }) => {
    const s = website(); await s.add(); site.lists = { anchorfalls: s.list(), bethmessiah: shabbat }; await (await open(AFC.sermons[0], SIX + MIN)).expect(AFC.sermons[1], /Waiting/);
    await s.add({ starts: '2026-12-28 7:00 PM' }); site.lists.anchorfalls = s.list(); for (const [path, spot] of Object.values(AFC)) { await (await open(path, SIX + MIN)).expect(spot, OLD.AFC); await (await open(path, SIX + 25 * 60 * MIN + 1)).expect(spot, /Waiting/); }
    await s.add({ canceled: true, words: undefined, starts: undefined }); site.lists.anchorfalls = s.list(); for (const [path, spot] of Object.values(AFC)) await (await open(path, SIX + 48 * 60 * MIN)).expect(spot, OLD.AFC);
  },
  'today’s real lists, without start times, show every message': async ({ open, site }) => {
    site.lists = {}; const real = Object.fromEntries(Object.entries(LISTS).map(([c, path]) => [c, JSON.parse(readFileSync(join(root, path))).messages]));
    const p = await open(AFC.sermons[0], SIX); await p.expect(AFC.sermons[1], /Big Moments/); assert.equal(await p.page.locator('.tile').count(), 9); for (let i = 0; i < 9 && await p.page.locator('button.more').isVisible(); i += 1) await p.page.locator('button.more').click(); assert.equal(await p.page.locator('.tile').count(), real.anchorfalls.length - 1);
    await (await open(AFC.home[0], SIX)).expect(AFC.home[1], /Big Moments/);
    const q = await open(BM.messages[0], SIX); await q.expect(BM.messages[1], /^Time$/); const more = q.page.getByRole('button', { name: /^Show/ }); for (let i = 0; i < 9 && await more.isVisible(); i += 1) await more.click(); assert.equal(await q.page.locator('.month li').count(), real.bethmessiah.length - 1); assert.ok(!await more.isVisible());
  },
  'Beth Messiah: video, recording, or both': async ({ open, site }) => {
    const both = { ...shabbat[0], ...BETH, title: 'Both', date: '2026-12-19' }; const only = { ...BETH, title: 'Only video', date: '2026-12-12', video: 'BETHvideo_2', starts: undefined };
    site.lists = { anchorfalls: base, bethmessiah: [both, only, { ...both, title: 'Both, lower', date: '2026-12-05', video: 'BETHvideo_3', audio: 'https://cdn.example/l.mp3', link: undefined }, ...shabbat.slice(3)] };
    let p = await open(BM.messages[0], SIX - MIN); await p.expect(BM.messages[1], 'Both'); await p.page.getByRole('button', { name: 'Listen to Both', exact: true }).waitFor(); assert.equal(await p.page.getByRole('button', { name: 'Watch Both', exact: true }).count(), 0); // the recording is out before the video
    p = await open(BM.messages[0], SIX + MIN); const { page } = p; await page.getByRole('button', { name: 'Watch Both', exact: true }).click(); assert.match(await page.locator('.sound iframe').getAttribute('src'), /nocookie\.com\/embed\/BETHvideo_1/);
    await page.getByRole('button', { name: 'Close Both', exact: true }).click(); assert.equal(await page.locator('iframe').count(), 0);
    await page.getByRole('button', { name: 'Watch Only video' }).click(); assert.equal(await page.getByRole('button', { name: 'Listen to Only video' }).count(), 0); assert.ok(!await page.getByRole('button', { name: 'Watch Only video' }).isVisible()); await page.getByRole('button', { name: 'Watch Both, lower' }).click(); assert.equal(await page.locator('iframe').count(), 1); assert.ok(await page.getByRole('button', { name: 'Watch Only video' }).isVisible()); // one at a time
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `bethmessiah-video-${p.engine}.png`) });
    await page.getByRole('button', { name: 'Listen to Both, lower' }).click(); assert.equal(await page.locator('.month audio, .month .trouble').count(), 1);
    // and in the block for a Tithely page
    p = await open('anchorfallschurch/sermons/', SIX + MIN, { place: 'sermons-bethmessiah' }); await p.expect('#sermons-bethmessiah .stage h2', 'Both'); assert.equal(await p.page.locator('#sermons-bethmessiah audio').count(), 1); await p.page.getByRole('button', { name: 'Watch Only video' }).click(); assert.match(await p.page.locator('#sermons-bethmessiah iframe').getAttribute('src'), /BETHvideo_2/);
    await p.page.getByRole('button', { name: 'Back to the list' }).click();
  },
};

// Twenty seconds of silence, for any recording on cdn.example.
const wav = Buffer.alloc(160_044, 128); wav.write('RIFF', 0); wav.writeUInt32LE(160_036, 4); wav.write('WAVEfmt ', 8); [[16, 4], [1, 2], [1, 2], [8000, 4], [8000, 4], [1, 2], [8, 2]].reduce((at, [n, size]) => wav.writeUIntLE(n, at, size), 16); wav.write('data', 36); wav.writeUInt32LE(160_000, 40);

const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
let failed = 0; let done = 0;
async function report(name, test) {
  if (only && !name.includes(only)) return;
  try { await test(); done += 1; console.log(`ok    ${name}`); } catch (error) { failed += 1; console.log(`FAIL  ${name}\n      ${String(error.stack).split('\n').slice(0, 9).join('\n      ')}`); }
}
const mine = () => readdirSync(tmpdir()).filter((f) => f.startsWith('message-lists-'));
const leftBefore = mine();
const jobs = Object.entries(checks).map(([name, test]) => report(name, test));
if (process.env.PLAYWRIGHT_CORE) {
  const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  jobs.push(...['chromium', 'webkit'].map(async (engine) => {
    const browser = await playwright[engine].launch();
    await Promise.all(Object.entries(pages).map(([name, test]) => report(`${engine}  ${name}`, async () => {
      const site = await serve({}); const contexts = [];
      // Opens a page at a moment. `off`: how wrong the visitor's clock is.
      const open = async (path, at, { off = 0, timezoneId = 'America/Chicago', place } = {}) => {
        let now = at; const number = site.clocks.push(() => now) - 1;
        const context = await browser.newContext({ timezoneId, viewport: { width: 1200, height: 900 }, extraHTTPHeaders: { 'x-page': String(number) } }); contexts.push(context);
        await context.route((url) => !url.href.startsWith(site.base), (route) => route.abort());
        await context.route('https://cdn.example/**', (route) => {
          const [, from, to] = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/) ?? []; const body = from ? wav.subarray(Number(from), to ? Number(to) + 1 : undefined) : wav;
          return route.fulfill({ status: from ? 206 : 200, body, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(from ? { 'content-range': `bytes ${from}-${Number(from) + body.length - 1}/${wav.length}` } : {}) } });
        });
        if (place) await context.route((url) => url.pathname.endsWith('/sermons/'), async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, body: (await res.text()).replace('sermons-anchorfalls', place) }); });
        const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
        let reading = 0; const list = (request) => (/\.json(\?|$)/.test(request.url()) ? 1 : 0);
        page.on('request', (r) => { reading += list(r); }); page.on('requestfinished', (r) => { reading -= list(r); }); page.on('requestfailed', (r) => { reading -= list(r); });
        // Until the page has its answer and has set its next look.
        const settle = async () => { do await new Promise((done) => { setTimeout(done, 20); }); while (reading); await page.evaluate(() => 0); };
        await page.clock.install({ time: at + off }); await page.goto(`${site.base}/${path}`);
        return {
          page, site, engine, 
          wait: async (ms) => { await settle(); for (let left = ms; left > 0;) { const step = left > 20 * MIN ? 7 * MIN : Math.min(left, MIN); left -= step; now += step; await page.clock.runFor(step); await settle(); } },
          sleep: async (ms) => { await settle(); now += ms; await page.clock.setSystemTime(now); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await settle(); },
          expect: async (spot, text) => { const found = page.locator(spot).first().filter({ hasText: text }); await found.waitFor({ timeout: 20_000 }).catch(async () => assert.fail(`${path}: wanted ${text}, page says "${await page.locator(spot).first().textContent({ timeout: 500 }).catch(() => 'nothing')}"`)); assert.deepEqual(errors, []); },
        };
      };
      try { await test({ open, site }); } finally { await Promise.all(contexts.map((c) => c.close())); site.close(); }
    })));
    await browser.close();
  }));
} else console.log('The pages were not opened: PLAYWRIGHT_CORE is not set.');
await Promise.all(jobs);
await report('no temporary folder stays behind', () => assert.deepEqual(mine().filter((f) => !leftBefore.includes(f)), []));
rmSync(scratch, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : `all ${done} passed`);
process.exitCode = failed ? 1 : 0;
