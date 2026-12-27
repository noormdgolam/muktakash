// Compares our planet positions with NASA JPL Horizons (needs the internet, so it is not part of `npm test`).
// Run: npx vite-node tests/nasa.check.ts
import { SearchRiseSet, Body, Observer, Horizon, Rotation_ECT_EQD, RotateVector, Spherical, VectorFromSphere, EquatorFromVector } from 'astronomy-engine';
import { angles, longitude } from '../src/core/astro';
import type { Body as Name } from '../src/core/types';
void SearchRiseSet; void Body;
const ID: Record<Name, string> = { Sun: '10', Moon: '301', Mercury: '199', Venus: '299', Mars: '499', Jupiter: '599', Saturn: '699', Uranus: '799', Neptune: '899', Pluto: '999' };
const DATES = ['1931-03-04 05:10', '1952-02-21 09:00', '1971-12-16 10:31', '1990-05-15 02:20', '2008-08-08 12:08', '2026-12-27 04:15', '2049-10-30 23:59'];
let worst = 0, n = 0;
await Promise.all((Object.keys(ID) as Name[]).map(async (b, k) => {
  await new Promise((r) => setTimeout(r, k * 700)); // politely one after the other
  const q = new URLSearchParams({ format: 'text', COMMAND: `'${ID[b]}'`, OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'OBSERVER', CENTER: "'500@399'", QUANTITIES: "'31'", CSV_FORMAT: 'YES', TIME_TYPE: 'UT', TLIST: DATES.map((d) => `'${d}'`).join(' ') });
  const t = await (await fetch('https://ssd.jpl.nasa.gov/api/horizons.api?' + q)).text();
  const rows = t.split('$$SOE')[1]?.split('$$EOE')[0].trim().split('\n');
  if (!rows || rows.length !== DATES.length) { console.log(b, 'no answer', t.slice(0, 300)); process.exitCode = 1; return; }
  const diffs = rows.map((r, i) => { const theirs = +r.split(',')[3], ours = longitude(b, new Date(DATES[i].replace(' ', 'T') + 'Z')); return Math.abs(((ours - theirs + 540) % 360) - 180) * 3600; });
  n += diffs.length; worst = Math.max(worst, ...diffs);
  console.log(b.padEnd(8), 'largest difference', Math.max(...diffs).toFixed(1), 'arc seconds');
}));
// The rising point must lie on the horizon, in the east: checked with the library's own horizon routine, not with our formula.
let tilt = 0;
for (const d of DATES) for (const [lat, lon] of [[23.8, 90.4], [51.5, -0.1], [-33.9, 151.2], [40.7, -74], [-54.8, -68.3], [0, 0]]) {
  const when = new Date(d.replace(' ', 'T') + 'Z');
  const eq = EquatorFromVector(RotateVector(Rotation_ECT_EQD(when), VectorFromSphere(new Spherical(0, angles(when, lat, lon).asc, 1), when)));
  const h = Horizon(when, new Observer(lat, lon, 0), eq.ra, eq.dec);
  tilt = Math.max(tilt, Math.abs(h.altitude)); if (!(h.azimuth > 0 && h.azimuth < 180)) { console.log('not in the east', d, lat, lon, h.azimuth); process.exitCode = 1; }
}
console.log(`${n} positions, worst ${worst.toFixed(1)} arc seconds; rising point off the horizon by at most ${(tilt * 3600).toFixed(1)} arc seconds`);
if (worst > 90 || tilt > 0.02) process.exitCode = 1;
