// Builds public/cities.json from GeoNames (cities15000, CC BY 4.0). Usage: node tools/cities.mjs <folder with the unzipped files>
import fs from 'node:fs';
const dir = process.argv[2];
const read = (f) => fs.readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));
const country = new Map(read('countryInfo.txt').map((c) => [c[0], c[4]]));
const admin = new Map(read('admin1CodesASCII.txt').map((a) => [a[0], a[1]]));
const zones = [], regions = [], zi = new Map(), ri = new Map();
const idx = (list, map, v) => { if (!map.has(v)) { map.set(v, list.length); list.push(v); } return map.get(v); };
const rows = read('cities15000.txt').filter((c) => !['PPLX', 'PPLH', 'PPLQ', 'PPLW'].includes(c[7])).sort((a, b) => b[14] - a[14]).map((c) => {
  const a1 = admin.get(`${c[8]}.${c[10]}`), land = country.get(c[8]) ?? c[8];
  return [c[1], idx(regions, ri, a1 && a1 !== c[1] ? `${a1}, ${land}` : land), +(+c[4]).toFixed(3), +(+c[5]).toFixed(3), idx(zones, zi, c[17])];
});
fs.writeFileSync('public/cities.json', JSON.stringify({ source: 'GeoNames, CC BY 4.0', zones, regions, rows }));
console.log(rows.length, 'cities', zones.length, 'zones', fs.statSync('public/cities.json').size, 'bytes');
