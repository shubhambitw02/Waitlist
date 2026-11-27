import { readFile, writeFile } from 'node:fs/promises';

// Refresh the committed HTML with npm run sync:status before publishing copy changes.
const release = 'Android released · Mumbai pilot in preparation';
const copy = {
  notice: 'Public task availability is temporarily paused as we prepare for our next phase in Mumbai.',
  areas: 'Barrtar was initially released in Borivali, Dahisar and Mira Road. Public task availability is temporarily paused while we prepare for a focused Mumbai pilot.',
  release,
  pause: 'Public tasks temporarily paused',
  footer: 'Barrtar karo! A hyperlocal task marketplace connecting people, businesses and local talent.',
  'footer-status': `${release}.`,
};

const questions = {
  areas: ['Where is Barrtar available?', copy.areas],
  posting: ['Can I post or accept tasks right now?', 'Public task posting and acceptance are temporarily unavailable. Updates will be shared through our official channels.'],
  android: ['Is Barrtar still available on Android?', 'Yes, Barrtar is available to download on Google Play. Public task availability is temporarily paused.'],
  resumption: ['When will Barrtar resume services?', 'We are preparing for our next phase in Mumbai. A reopening date has not yet been announced.'],
  hours: ["What are Barrtar's operating hours?", 'Public task services are temporarily paused. Operating hours will be confirmed before services resume.'],
  scheduling: ['Can I schedule a task?', 'When services are available, Barrtar supports immediate and scheduled tasks for later today, tomorrow or the day after.'],
  earning: ['How do I earn on Barrtar?', 'When services are available, identity-verified Doers can turn on availability, accept eligible nearby tasks and receive payment directly from Creators.'],
  alerts: ['Can I receive alerts when the app is closed?', 'When task services are available, Doers can receive nearby task alerts while the app is closed if background alerts are enabled.'],
  fees: ['Does Barrtar charge a platform fee?', 'Barrtar currently does not charge a platform fee. Any future applicable charges will be communicated transparently before users commit to a transaction.'],
};

const availability = ['areas', 'posting', 'android', 'resumption', 'hours'];
const faqGroups = {
  overview: [...availability, 'scheduling', 'earning', 'alerts', 'fees'],
  availability,
  scheduling: ['scheduling'],
  earning: ['earning', 'fees'],
  alerts: ['alerts'],
};

const escapeHtml = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const check = process.argv.includes('--check');
const root = new URL('../', import.meta.url);
const sitemap = await readFile(new URL('sitemap.xml', root), 'utf8');
const routes = [...sitemap.matchAll(/<loc>https:\/\/barrtar\.com(\/[\w/-]*)<\/loc>/g)];
if (routes.length === 0) throw new Error('No website routes found in sitemap.xml.');

for (const [, route] of routes) {
  const file = new URL(`${route.slice(1)}index.html`, root);
  const source = await readFile(file, 'utf8');
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const updated = source
    .replace(/(<(p|span)\b[^>]*\bdata-service-copy="([\w-]+)"[^>]*>)[^<]*(<\/\2>)/g, (_, start, tag, key, end) => {
      if (!Object.hasOwn(copy, key)) throw new Error(`Unknown service copy key: ${key}`);
      return start + escapeHtml(copy[key]) + end;
    })
    .replace(/^( +)(<!-- service-faq:([\w-]+) -->)\r?\n[\s\S]*?^\1(<!-- \/service-faq:\3 -->)/gm, (_, indent, start, group, end) => {
      if (!Object.hasOwn(faqGroups, group)) throw new Error(`Unknown FAQ group: ${group}`);
      const items = faqGroups[group].flatMap((key) => {
        const [question, answer] = questions[key];
        return [
          '<div class="faq-item" data-exclusive="true">',
          ' <button class="faq-question" aria-expanded="false">',
          `  ${escapeHtml(question)}`,
          '  <span class="faq-icon" aria-hidden="true">+</span>',
          ' </button>',
          ` <div class="faq-answer"><div class="faq-answer-inner"><p>${escapeHtml(answer)}</p></div></div>`,
          '</div>',
        ];
      });
      return [start, ...items, end].map((line) => indent + line).join(newline);
    });

  if (source === updated) continue;
  if (check) {
    console.error(`${route} has outdated service copy. Run npm run sync:status.`);
    process.exitCode = 1;
  } else {
    await writeFile(file, updated);
  }
}
