// Fetches chemistry jobs from the German employment agency and writes site/jobs.json.
// Exits with an error when nothing came back, so the last good list stays online.
import { writeFile } from 'node:fs/promises';
const BASE = process.env.JOBS_API || 'https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc/v6/jobs';
const QUERIES = ['Chemiker', 'Chemielaborant', 'Chemieingenieur', 'Qualitätskontrolle Chemie', 'Chemie Labor'];
const SKIP = /ausbildung|auszubild|azubi|student|praktik|professor|postdoc|doktorand|lehrer|vertrieb|sales|helfer|produktionsmitarbeiter|sichter|landesintern|medizinisch|\bmtl|\bmta|arzt|ärzt|hämatolog|klinische|administrator/i;
const kind = t => /chemiker/i.test(t) && !/ingenieur/i.test(t) ? 'كيميائي' : /ingenieur|engineer/i.test(t) ? 'هندسة كيميائية' : /qualit|\bqc\b|\bqa\b/i.test(t) ? 'مراقبة الجودة'
  : /labor|\bcta\b|assisten|analyst/i.test(t) ? 'مختبر' : /chemiker|chemist|scientist/i.test(t) ? 'كيميائي'
  : /produktion|chemikant/i.test(t) ? 'إنتاج' : null;
const jobs = new Map();
let failed = 0;
for (const was of QUERIES) {
  const q = new URLSearchParams({ was, angebotsart: 1, veroeffentlichtseit: 21, zeitarbeit: false, page: 1, size: 100 });
  try {
    const r = await fetch(`${BASE}?${q}`, { headers: { 'X-API-Key': 'jobboerse-jobsuche' }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    for (const x of (await r.json()).ergebnisliste ?? []) {
      const t = x.stellenangebotsTitel, ref = x.referenznummer, k = t && kind(t);
      if (!t || !ref || !k || SKIP.test(t)) continue;
      jobs.set(ref, { t, c: x.firma ?? '', o: x.stellenlokationen?.[0]?.adresse?.ort ?? '', d: (x.veroeffentlichungszeitraum?.von ?? '').slice(0, 10),
        k, p: '', n: [], u: `https://www.arbeitsagentur.de/jobsuche/jobdetail/${encodeURIComponent(ref)}` });
    }
  } catch (e) { failed++; console.error(was, e.message); }
}
const unique = new Map([...jobs.values()].map(j => [[j.t, j.c, j.o].join('|').toLowerCase(), j]));
const list = [...unique.values()].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 200);
if (!list.length) { console.error('No jobs fetched'); process.exit(1); }
await writeFile(process.env.OUT || 'site/jobs.json', JSON.stringify({ at: new Date().toISOString(), jobs: list }));
console.log(`${list.length} jobs, ${failed} failed queries`);
for (const j of list.slice(0, 200)) console.log(['JOB', j.d, j.k, j.t, j.c, j.o].join(' | '));
