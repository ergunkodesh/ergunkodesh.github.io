// Writes the date of the next Shabbat service, by the clock in Menomonee Falls, so nobody has to
// update it. Without this the page still says Saturday at 10 AM.
// If a Saturday has no service, add its date to that line: data-except="2027-01-02".
document.querySelectorAll('[data-next-shabbat]').forEach((line) => {
  const now = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric',
  }).formatToParts().map((part) => [part.type, Number(part.value)]));
  const day = new Date(Date.UTC(now.year, now.month - 1, now.day));
  const ahead = (6 - day.getUTCDay() + 7) % 7;
  day.setUTCDate(day.getUTCDate() + (ahead === 0 && now.hour >= 12 ? 7 : ahead));
  while ((line.dataset.except ?? '').includes(day.toISOString().slice(0, 10))) day.setUTCDate(day.getUTCDate() + 7);
  const date = day.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
  line.textContent = line.dataset.nextShabbat.replace('{date}', date.replace(/ (\d+)$/, '\u00a0$1'));
  line.hidden = false;
});
