#!/usr/bin/env node
// Puts a message on the website's lists. Node 22 or newer, and Git. website.sh runs it
// and holds every setting: the repo, the key, the site and Beth Messiah's podcast.
//
//   message <church> --video ID --starts "2026-12-27 6:00 PM" --words FILE [--minutes 31]
//   message <church> --video ID --starts "2026-12-28 7:00 PM"     the Premiere moved
//   message <church> --video NEW --replaces OLD                   uploaded again
//   message <church> --video ID --canceled                        it will not go out
//   refresh                                                       read the podcast, and test the key
//   check <church> --video ID                                     is it on the website?
//   undo                                                          take back the last update
//
// <church> is anchorfalls or bethmessiah. Times are Central. FILE is the "Title & Description"
// file; --title, --speaker and --date say it by hand. Every line it prints starts with OK, NOTE,
// TELL or PROBLEM. TELL is for a person to hear, though nothing failed. Any of these can run twice in a
// row. But after a move or a cancel, do not repeat the older line: it would put the old time back.
//
// The list carries the start time and the page hides the video until then, so nothing has to
// run at that hour. It has no working copy of the website and keeps no notes: it reads main,
// builds one commit that holds only the files in LISTS, and pushes it only if main has not moved.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';

// The only files this can write. If the pages move, change the paths here.
export const LISTS = {
  anchorfalls: 'preview/anchorfallschurch/data/anchorfalls.json',
  bethmessiah: 'preview/bethmessiah/data/messages.json',
};
const NAMES = { anchorfalls: 'Anchor Falls', bethmessiah: 'Beth Messiah' };
const FIELDS = ['title', 'speaker', 'date', 'minutes', 'summary', 'video', 'starts', 'audio', 'link'];
const SUBJECT = 'Update message lists';
const DAY = 864e5;

/* ---------- words, days and times ---------- */

async function download(url) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; message-list)' } });
      if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
      return await res.text();
    } catch (error) {
      if (attempt === 2) throw new Error(/answered/.test(error.message) ? error.message : `${new URL(url).hostname} did not answer`);
      await new Promise((done) => { setTimeout(done, 3000); });
    }
  }
}

const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e) => (e[0] !== '#' ? named[e] ?? all
  : String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))));
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const clean = (s) => flat(decode(String(s ?? '').replace(/^<!\[CDATA\[|\]\]>$/g, '')));

// The opening paragraph of a description, cut only at the end of a sentence.
function summary(text) {
  const first = flat(text.split(/\r?\n/).find((l) => l.trim()));
  if (first.length <= 330) return first;
  return first.slice(0, 330).match(/^.*[.?!](?=["”’]?\s)["”’]?/)?.[0] ?? '';
}

const central = (options, locale = 'en-US') => new Intl.DateTimeFormat(locale, { timeZone: 'America/Chicago', ...options });
const day = (at) => central({}, 'en-CA').format(at);
const clock = (at) => central({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(at).replace(/\u202f/g, ' ');
const apart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;

// "2026-12-27 6:00 PM" in Wisconsin, as an exact moment. Undefined when there is no such time.
function moment(text) {
  const [, date, hour, minute, half] = text.match(/^(20\d\d-\d\d-\d\d) (1[0-2]|[1-9]):([0-5]\d) ?([AP]M)$/i) ?? [];
  if (!date) return undefined;
  const wall = `${date} ${String((hour % 12) + (/p/i.test(half) ? 12 : 0)).padStart(2, '0')}:${minute}`;
  const says = central({ dateStyle: 'short', timeStyle: 'short' }, 'sv-SE');
  return [5, 6].map((h) => Date.parse(`${wall.replace(' ', 'T')}Z`) + h * 36e5).find((at) => says.format(at) === wall);
}

const key = (title) => flat(title).toLowerCase().replace(/[’']/g, '').replace(/\bthe\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const person = (name) => key(name).replace(/^(pastor|rabbi|elder|dr) /, '');
// The same message: one title, one speaker, less than a week apart. When several fit, the nearest day.
const same = (a, b) => key(a.title) === key(b.title) && apart(a.date, b.date) < 7
  && (!a.speaker || !b.speaker || person(a.speaker) === person(b.speaker));
const twin = (list, m, fits) => list.indexOf(list.filter((n) => fits(n) && same(n, m)).sort((a, b) => apart(a.date, m.date) - apart(b.date, m.date))[0]);
const id = (m) => m.link ?? m.video;
const tidy = (m) => Object.fromEntries(FIELDS.filter((f) => m[f] !== undefined).map((f) => [f, m[f]]));

/* ---------- what the caller asks for ---------- */

class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };
export function videoId(text) {
  return /^[\w-]{11}$/.test(text) ? text : text.match(/^https:\/\/(?:www\.|m\.|studio\.)?(?:youtube\.com|youtu\.be)\/(?:watch\?(?:.*&)?v=|(?:live|embed|video)\/)?([\w-]{11})(?![\w-])/)?.[1];
}

// "### Title", then "Title | Speaker | Church". "### Description", then the description.
function wordsFrom(text) {
  const part = (name) => text.split(new RegExp(`^### ${name}[ \\t]*\\r?$`, 'm'))[1]?.split(/^(?:###? .*|---+)\s*$/m)[0].trim() ?? '';
  const line = part('Title').split(' | ').map(flat);
  if (line.length < 3) refuse('the title is not in the form "Title | Speaker | Church"');
  return { title: line.slice(0, -2).join(' | '), speaker: line.at(-2), summary: summary(part('Description')) };
}

async function read(values, now) {
  const given = values.words ? wordsFrom(await readFile(values.words, 'utf8').catch(() => refuse('the file with the title could not be read'))) : {};
  for (const name of ['title', 'speaker', 'date']) if (values[name] !== undefined) given[name] = flat(values[name]);
  if (values.minutes !== undefined) given.minutes = Number(values.minutes);
  for (const [name, most] of [['title', 150], ['speaker', 80]]) {
    const text = given[name];
    if (text === undefined) continue;
    if (!text || /[[\]]/.test(text)) refuse(`the ${name} is not filled in`);
    if (text.length > most || /[<>\p{Cc}]/u.test(text)) refuse(`the ${name} looks wrong: ${JSON.stringify(text.slice(0, 80))}`);
  }
  if (given.minutes !== undefined && !(Number.isInteger(given.minutes) && given.minutes > 0 && given.minutes < 300)) refuse('--minutes needs a whole number');
  if (values.starts !== undefined) {
    const at = moment(flat(values.starts));
    if (!at) refuse('--starts needs a real Central time, such as "2026-12-27 6:00 PM"');
    if (Math.abs(at - now) > 31 * DAY) refuse(`${flat(values.starts)} is more than a month away`);
    given.starts = new Date(at).toISOString().replace('.000', '');
  }
  if (given.date !== undefined && (Number.isNaN(Date.parse(given.date)) || !/^20\d\d-\d\d-\d\d$/.test(given.date))) refuse('--date needs a day, such as 2026-12-26');
  return given;
}

/* ---------- changing a list ---------- */

function put(list, video, given, { replaces, canceled, now }) {
  const at = list.findIndex((m) => m.video === video);
  if (canceled) {
    if (at < 0) return list;
    const { video: gone, starts, minutes, ...rest } = list[at];
    return rest.audio ? list.with(at, rest) : list.toSpliced(at, 1); // a recording outlives its video
  }
  const old = replaces ? list.findIndex((m) => m.video === replaces) : -1;
  if (replaces && old < 0 && at < 0) refuse(`video ${replaces} is not on the list, so nothing can take its place`);
  if (at >= 0) {
    const was = list[at];
    // A video that is out does not start again days later under another title. Most likely this is another week's ID.
    if (given.starts && given.title && key(given.title) !== key(was.title) && !(Date.parse(was.starts) > now) && apart(was.date, day(Date.parse(given.starts))) > 2) {
      refuse(`video ${video} is already on the list as "${was.title}", ${was.date}. Is it the right ID? If it moved, give only --video and --starts. To correct its words, leave out --starts`);
    }
    const follows = given.starts && !was.audio && !(was.starts && was.date !== day(Date.parse(was.starts)));
    const next = { ...was, ...(follows ? { date: day(Date.parse(given.starts)) } : {}), ...given };
    if (old < 0) return list.with(at, next);
    const { audio, link, date } = list[old];
    if (audio && was.audio && audio !== was.audio) refuse(`${replaces} and ${video} each have a recording of their own, so they are two messages`);
    // The recording stays, with its day, and joins the new video.
    return list.with(at, audio ? { ...next, audio, link, date } : next).toSpliced(old, 1);
  }
  const base = old >= 0 ? list[old] : {};
  const next = { ...base, ...(given.starts ? { date: day(Date.parse(given.starts)) } : {}), ...given, video };
  for (const name of ['title', 'speaker', 'starts']) if (!next[name]) refuse(`a new message needs its ${name}`);
  if (apart(next.date, day(Date.parse(next.starts))) > 31) refuse(`${next.date} and the start time are more than a month apart`);
  if (old >= 0) return list.with(old, next);
  const again = list.find((m) => m.video && m.date === next.date && same(m, next));
  if (again) refuse(`"${next.title}", ${next.date}, is already on the list with video ${again.video}. If this is the same message uploaded again, add --replaces ${again.video}`);
  // The recording was there first: the video joins it.
  const recording = twin(list, next, (m) => !m.video);
  if (recording >= 0) return list.with(recording, { ...list[recording], ...next, date: list[recording].date });
  return [next, ...list];
}

// Tithely's own podcast feed. It holds about the last twelve months, so nothing leaves the list
// when it leaves the feed. One broken entry is left out and never spoils the rest.
function podcast(text, now) {
  if (!text.trimEnd().endsWith('</rss>')) throw new Error('it is not a whole feed');
  const items = text.split('<item>').slice(1).flatMap((block) => {
    try {
      const tag = (name) => block.match(new RegExp(`<${name}(?: [^>]*)?>([\\s\\S]*?)</${name}>`))?.[1] ?? '';
      const m = {
        title: clean(tag('title')), speaker: clean(tag('itunes:author')), date: day(new Date(tag('pubDate'))),
        summary: summary(clean(tag('description')).replace(/<[^>]+>/g, ' ')),
        audio: decode(block.match(/<enclosure[^>]+url="([^"]+)"/)?.[1] ?? ''), link: clean(tag('link')),
      };
      return m.title && !/[[\]]/.test(m.title) && m.date <= day(now) && /^https:\/\//.test(m.audio) && /^https:\/\/(www\.)?bethmessiah\.us\//.test(m.link) ? [m] : [];
    } catch { return []; }
  });
  if (!items.length) throw new Error('it has no recordings in it');
  return [...new Map(items.map((m) => [m.link, m])).values()];
}
function merge(list, feed, allowBig) {
  let next = [...list]; let fresh = 0;
  for (const f of feed.toReversed()) {
    let at = next.findIndex((m) => m.link === f.link);
    // Renaming a message gives it a new address, and the recording stays the same.
    if (at < 0) at = next.findIndex((m) => m.audio === f.audio && !feed.some((o) => o.link === m.link));
    if (at < 0) at = twin(next, f, (m) => m.video && !m.audio);
    if (at < 0) { next = [f, ...next]; fresh += 1; continue; }
    const was = next[at];
    // A message with a video keeps the words it was published with.
    next[at] = was.video ? { ...was, audio: f.audio, link: f.link } : { ...was, ...f, speaker: f.speaker || was.speaker, summary: f.summary || was.summary };
  }
  const before = new Set(list.map((m) => JSON.stringify(tidy(m))));
  const changed = next.filter((m) => !before.has(JSON.stringify(tidy(m)))).length - fresh;
  if (!allowBig && (fresh > 8 || changed > Math.max(3, list.length / 4))) throw new Error(`${fresh} new and ${changed} changed at once looks wrong. If it is right, run: refresh --allow-big`);
  return { next, fresh, changed };
}

function open(text, church) {
  let list;
  try { list = JSON.parse(text).messages; } catch { /* below */ }
  if (!Array.isArray(list) || !list.length || !list.every((m) => m.title && m.date && (m.video || m.audio))) refuse(`${NAMES[church]}’s list on the website is empty or damaged. Look at it first`);
  // The page keeps a video hidden when it can't read its start time.
  for (const m of list) {
    for (const [what, value, form] of [['date', m.date, /^20\d\d-\d\d-\d\d$/], ['start time', m.starts, /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\dZ$/]]) {
      if (value !== undefined && !(form.test(value) && Date.parse(value))) refuse(`on ${NAMES[church]}’s list, "${m.title}" has a ${what} that can’t be read: ${JSON.stringify(value)}. Correct it on github.com`);
    }
  }
  return list;
}
// Whatever happened above, no message may be missing except the video that was named, and no recording at all.
function close(church, before, after, named) {
  const messages = after.map(tidy).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const lost = before.filter((m) => (m.audio && !messages.some((n) => n.audio === m.audio || (m.link && n.link === m.link)))
    || (m.video && !named.includes(m.video) && !messages.some((n) => n.video === m.video)));
  if (lost.length || !messages.length) refuse(`${lost.map(id).join(', ') || 'everything'} would drop off ${NAMES[church]}’s list. Nothing changed`);
  return `${JSON.stringify({ church, messages }, null, 1)}\n`;
}

/* ---------- Git, without a working copy ---------- */

function git(dir, ssh, args, { input, env = {} } = {}) {
  return new Promise((done, fail) => {
    const child = execFile('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'gc.auto=0', ...args], {
      cwd: dir, timeout: 30_000, maxBuffer: 64e6,
      env: {
        ...process.env, GIT_TERMINAL_PROMPT: '0',
        GIT_SSH_COMMAND: `ssh -o BatchMode=yes -o ConnectTimeout=20${ssh ? ` -o IdentitiesOnly=yes -i "${ssh}"` : ''}`,
        ...Object.fromEntries(['AUTHOR', 'COMMITTER'].flatMap((who) => [[`GIT_${who}_NAME`, 'Message lists'], [`GIT_${who}_EMAIL`, 'message-lists@ergunkodesh.invalid']])),
        ...env,
      },
    }, (error, stdout, stderr) => {
      const said = stderr.trim().split('\n').map((l) => l.trim());
      if (error) fail(new Error(`git ${args[0]}: ${said.find((l) => /^error|rejected|denied|verification failed|^fatal/i.test(l)) ?? (said.at(-1) || error.message)}`));
      else done(stdout);
    });
    child.stdin.on('error', () => {}).end(input ?? '');
  });
}

// One commit on top of `base` that changes the given files and nothing else.
async function commit(run, dir, base, files, message) {
  const env = { GIT_INDEX_FILE: join(dir, 'lists-index') };
  await run(['read-tree', base], { env });
  for (const [path, text] of Object.entries(files)) {
    if (!Object.values(LISTS).includes(path)) throw new Error(`refused to write ${path}`);
    const blob = (await run(['hash-object', '-w', '--stdin'], { input: text })).trim();
    await run(['update-index', '--cacheinfo', `100644,${blob},${path}`], { env });
  }
  const tree = (await run(['write-tree'], { env })).trim();
  const made = (await run(['commit-tree', tree, '-p', base, '-m', message])).trim();
  const touched = (await run(['diff-tree', '-r', '--name-status', '--no-commit-id', base, made])).trim().split('\n');
  if (!touched.every((line) => Object.keys(files).some((path) => line === `M\t${path}`))) throw new Error(`refused: the commit would touch ${touched.join(', ')}`);
  return made;
}

// Someone else may publish at the same moment, or an answer may get lost on the way. Then it starts
// again from what is on the website now, so nothing of theirs is lost and nothing is done twice.
async function publish({ repo, ssh, pause, onCommit, history, test }, prepare) {
  for (let attempt = 1; ; attempt += 1) {
    const dir = await mkdtemp(join(tmpdir(), 'message-lists-'));
    const run = (...args) => git(dir, ssh, ...args);
    try {
      await run(['init', '--bare', '--quiet']);
      await run(['fetch', '--quiet', '--no-tags', ...(history ? [] : ['--depth=1']), repo, '+refs/heads/main:refs/lists/main']);
      const base = (await run(['rev-parse', 'refs/lists/main'])).trim();
      const { files, message } = await prepare((path, at = base) => run(['show', `${at}:${path}`]), run, base);
      if (!Object.keys(files).length) {
        // GitHub refuses a key that can't publish as soon as a push begins. This one sends nothing.
        if (test) await run(['push', '--quiet', '--dry-run', repo, `${base}:refs/heads/main`]);
        return undefined;
      }
      const made = await commit(run, dir, base, files, message);
      await onCommit?.(attempt);
      // This only moves main forward. If main is no longer `base`, Git refuses.
      await run(['push', '--quiet', `--force-with-lease=refs/heads/main:${base}`, repo, `${made}:refs/heads/main`]);
      return made.slice(0, 7);
    } catch (error) {
      if (attempt === 3 || error instanceof Refused) throw error;
      await new Promise((done) => { setTimeout(done, attempt * pause); });
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
}

/* ---------- the commands ---------- */

const TEXT = ['video', 'starts', 'words', 'title', 'speaker', 'date', 'minutes', 'replaces'];
const OPTIONS = {
  ...Object.fromEntries(TEXT.map((o) => [o, { type: 'string' }])),
  canceled: { type: 'boolean' }, 'allow-big': { type: 'boolean' },
};

// Some video IDs begin with a dash. "--video -abc" becomes "--video=-abc", so they are read as an ID.
const joined = (args) => args.reduce((all, arg) => (TEXT.includes(all.at(-1)?.slice(2)) && !OPTIONS[arg.slice(2)]
  ? [...all.slice(0, -1), `${all.at(-1)}=${arg}`] : [...all, arg]), []);

export async function run(args, {
  get = download, now = Date.now(), out = console.log, pause = 3000, onCommit,
  repo = process.env.EK_REPO, ssh = process.env.EK_KEY, site = process.env.EK_SITE, feed = process.env.EK_PODCAST,
} = {}) {
  let bad = 0;
  const problem = (text) => { bad = 1; out(`PROBLEM: ${text.replace(/\.$/, '')}.`); };
  try {
    let parsed;
    try { parsed = parseArgs({ args: joined(args), options: OPTIONS, allowPositionals: true }); } catch (error) { refuse(error.message.split('. ')[0]); }
    const { values, positionals: [command, church, ...more] } = parsed;
    if (!repo || !site) refuse('there are no settings. Run it through website.sh');
    if (!['message', 'refresh', 'check', 'undo'].includes(command) || more.length) refuse('use message, refresh, check or undo');
    const aboutOne = command === 'message' || command === 'check';
    if (aboutOne ? !Object.hasOwn(LISTS, church ?? '') : church) refuse(aboutOne ? 'name the church: anchorfalls or bethmessiah' : `${command} takes no church`);
    const video = videoId(values.video ?? '');
    const replaces = values.replaces === undefined ? undefined : videoId(values.replaces);
    if (aboutOne && !video) refuse('--video needs a YouTube video ID or link');
    if (values.replaces !== undefined && (!replaces || replaces === video)) refuse('--replaces needs the ID of the other video');
    if (command === 'check') await check(church, video);
    else if (command === 'undo') await undo();
    else await update(command === 'message' ? { church, video, replaces, canceled: values.canceled, given: await read(values, now) } : undefined, values['allow-big']);
  } catch (error) { problem(error.message); }
  return bad;

  async function update(one, allowBig) {
    // Beth Messiah's podcast is read on the way. If that fails, the message still goes out.
    const pod = !feed ? {} : await get(feed).then((text) => ({ items: podcast(text, now) })).catch((error) => ({ error }));
    let said; let stale; let item; let first;
    const made = await publish({ repo, ssh, pause, onCommit, test: !one }, async (show) => {
      const files = {}; const lists = {}; const texts = {}; said = []; stale = pod.error; item = undefined;
      for (const [church, path] of Object.entries(LISTS)) {
        try { texts[church] = await show(path); lists[church] = open(texts[church], church); } catch (error) { if (one?.church === church || (!one && church === 'bethmessiah')) throw error; said.push(error.message); }
      }
      const next = { ...lists };
      if (one) {
        const other = Object.keys(LISTS).find((c) => c !== one.church && lists[c]?.some((m) => m.video === one.video));
        if (other) refuse(`video ${one.video} is on ${NAMES[other]}’s list`);
        // On a second try, someone else's cancel or move from a moment ago stands.
        const was = lists[one.church].find((m) => m.video === one.video);
        first ??= { was };
        if (first.was && !one.canceled && (!was || (one.given.starts && ![first.was.starts, one.given.starts].includes(was.starts)))) refuse(`someone else ${was ? 'moved' : 'took off'} video ${one.video} just now. Nothing changed. Run this again only if it is still right`);
        next[one.church] = put(lists[one.church], one.video, one.given, { ...one, now });
        item = next[one.church].find((m) => m.video === one.video);
      }
      if (pod.items && next.bethmessiah) {
        try {
          const { next: merged, fresh, changed } = merge(next.bethmessiah, pod.items, allowBig);
          next.bethmessiah = merged;
          if (fresh || changed) said.push(`${NAMES.bethmessiah}’s podcast: ${fresh} new, ${changed} changed`);
        } catch (error) { stale = error; }
      }
      for (const [church, list] of Object.entries(next)) {
        const text = close(church, lists[church], list, one ? [one.replaces, one.canceled && one.video] : []);
        if (text !== texts[church]) files[LISTS[church]] = text;
      }
      const about = one ? `${NAMES[one.church]}: ${one.video}${one.canceled ? ' canceled' : item.starts ? `, from ${clock(Date.parse(item.starts))}` : ''}${one.replaces ? `, in place of ${one.replaces}` : ''}\n` : '';
      if (stale) stale = Object.assign(new Error(stale.message), { newest: lists.bethmessiah?.reduce((a, m) => (m.date > a ? m.date : a), '') });
      return { files, message: `${SUBJECT}\n\n${about}${said.map((l) => `${l}\n`).join('')}` };
    });
    const saved = made ? ` Saved as ${made}; the website has it in a few minutes.` : ' Nothing needed to change.';
    if (!one) out(`OK: this Mac can publish.${!feed ? ' No podcast is set.' : stale ? '' : ` ${NAMES.bethmessiah}’s list is current.`}${saved}`);
    else if (one.canceled) out(`OK: video ${one.video} is off ${NAMES[one.church]}’s list.${saved}`);
    else {
      const at = Date.parse(item.starts);
      out(`OK: "${item.title}" is on ${NAMES[one.church]}’s list${at > now ? `. The page shows ${item.audio ? 'the video' : 'it'} from ${clock(at)}` : ' and shows now'}.${saved}`);
    }
    for (const line of said) out(`NOTE: ${line}.`);
    if (stale) {
      const text = `${NAMES.bethmessiah}’s podcast could not be used: ${stale.message.replace(/\.$/, '')}.${stale.newest ? ` The newest message on their list is from ${stale.newest}` : ''}`;
      if (!one) problem(text);
      // One missed look is nothing. Three weeks without a new message is.
      else if (stale.newest && apart(stale.newest, day(now)) > 21) out(`TELL: ${text}. If that podcast has ended, empty EK_PODCAST in website.sh.`);
      else out(`NOTE: ${text}.`);
    }
  }

  async function check(church, video) {
    const list = open(await get(`${site}${LISTS[church]}?${now}`).catch((error) => refuse(`the website’s list could not be read: ${error.message}`)), church);
    const m = list.find((one) => one.video === video);
    if (!m) refuse(`video ${video} is not on ${NAMES[church]}’s list on the website`);
    out(`OK: "${m.title}" is on the website’s list${m.starts ? `. The page shows it from ${clock(Date.parse(m.starts))}` : ''}.`);
  }

  async function undo() {
    let last; let off; let back;
    const made = await publish({ repo, ssh, pause, onCommit, history: true }, async (show, git_, base) => {
      last ??= (await git_(['log', '-1', '--format=%H', `--grep=^${SUBJECT}$`, '--author=message-lists@', base])).trim(); // chosen once, however often it tries
      if (!last) refuse('there is no update to take back');
      const files = {}; off = []; back = [];
      for (const path of Object.values(LISTS)) {
        const [before, after, current] = await Promise.all([show(path, `${last}~1`), show(path, last), show(path)]);
        if (before === after || current === before) continue;
        if (current !== after) refuse(`${path} was changed again after that update. Nothing was taken back`);
        files[path] = before;
        const [was, is] = [before, after].map((text) => JSON.parse(text).messages);
        const titles = (from, other) => from.filter((m) => !other.some((n) => isDeepStrictEqual(m, n))).map((m) => `"${m.title}"`);
        off.push(...titles(is, was)); back.push(...titles(was, is));
      }
      return { files, message: `Undo: message lists as they were before ${last.slice(0, 7)}\n` };
    });
    const what = [off.length && `Taken off: ${off.join(', ')}.`, back.length && `Put back: ${back.join(', ')}.`].filter(Boolean).join(' ');
    out(made ? `OK: took back ${last.slice(0, 7)}. ${what} Saved as ${made}; the website has it in a few minutes.` : `OK: ${last.slice(0, 7)} was already taken back. Nothing needed to change.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await run(process.argv.slice(2));
