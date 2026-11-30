import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { geoAzimuthalEquidistant, geoCentroid, geoDistance, geoEqualEarth, geoPath } from 'd3-geo';
import { feature, merge } from 'topojson-client';

const require = createRequire(import.meta.url);
const output = new URL('../../map-data/', import.meta.url);
const write = (name, data) => writeFileSync(new URL(name, output), JSON.stringify(data) + '\n');
mkdirSync(output, { recursive: true });

const numbers = ([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
function atlas(name, layer) {
  const topology = require(name);
  return feature(topology, topology.objects[layer]).features;
}
const world = atlas('world-atlas/countries-50m.json', 'countries');
const tuvalu = atlas('world-atlas/countries-10m.json', 'countries').find(shape => shape.id === '798');
world.push(tuvalu);

const scope = new Set(['PS', 'VA']);
const countries = require('world-countries/countries.json')
  .filter(country => country.unMember || scope.has(country.cca2))
  .sort((a, b) => a.name.common.localeCompare(b.name.common));

const aliases = {
  AE: ['UAE', 'Emirates'], BA: ['Bosnia'], BN: ['Brunei Darussalam'], BO: ['Plurinational State of Bolivia'],
  CD: ['DR Congo', 'DRC', 'Congo Kinshasa', 'Democratic Republic of Congo'], CG: ['Republic of the Congo', 'Congo Brazzaville'],
  CI: ['Ivory Coast'], CV: ['Cape Verde'], CZ: ['Czech Republic'], GB: ['UK', 'Britain', 'Great Britain', 'United Kingdom of Great Britain and Northern Ireland'],
  KP: ['DPRK', 'North Korea'], KR: ['Republic of Korea', 'South Korea'], LA: ['Lao PDR'], MM: ['Burma'],
  MK: ['North Macedonia', 'Macedonia'], PS: ['State of Palestine'], SZ: ['Swaziland'], TL: ['East Timor'],
  TR: ['Turkey', 'Türkiye'], US: ['USA', 'US', 'United States of America', 'America'],
  VA: ['Holy See', 'Vatican City State', 'The Vatican'], VN: ['Viet Nam'],
};
const alternateCapitals = {
  BO: ['La Paz'], CI: ['Yamoussoukro'], CZ: ['Praha'], CN: ['Peking'], EG: ['Al Qahirah'],
  IN: ['New Delhi'], MY: ['Kuala Lumpur', 'Putrajaya'], NL: ['Amsterdam', 'The Hague'],
  LK: ['Sri Jayawardenepura Kotte', 'Sri Jayewardenepura Kotte', 'Colombo'], ZA: ['Pretoria', 'Cape Town', 'Bloemfontein'],
  UA: ['Kiev', 'Kyiv'],
};
const capitalOverride = { CH: ['Bern'], ID: ['Jakarta'], PS: ['East Jerusalem', 'Ramallah'] };

const earth = geoEqualEarth().fitExtent([[9, 8], [991, 490]], { type: 'Sphere' });
earth.translate([500, 248]);
const worldPath = geoPath(earth).digits(1);
const lookup = new Map(countries.map(country => [country.ccn3, country]));
const paths = world.filter(shape => shape.id !== '010').map(shape => {
  const country = shape.properties.name === 'Ashmore and Cartier Is.' ? undefined : lookup.get(shape.id);
  const center = country ? numbers(earth([...country.latlng].reverse())) : null;
  return [country?.cca2 ?? null, worldPath(shape), country && worldPath.area(shape) < 27 ? center : null];
});
if (countries.length !== 195 || paths.filter(([id]) => id).length !== countries.length) throw new Error('Country map coverage changed.');
write('world.json', {
  paths, places: countries.map(country => ({
    id: country.cca2,
    name: country.name.common,
    answers: [...new Set([country.name.official, ...(aliases[country.cca2] || [])])],
    capitals: capitalOverride[country.cca2] || country.capital,
    capitalAliases: alternateCapitals[country.cca2] || [],
    center: numbers(earth([...country.latlng].reverse())),
    region: country.region,
  })),
});

const statePaths = atlas('us-atlas/states-albers-10m.json', 'states');
const excluded = new Set(['11', '60', '66', '69', '72', '78']);
const abbreviations = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const states = statePaths.filter(shape => !excluded.has(shape.id)).sort((a, b) => a.id.localeCompare(b.id));
if (states.length !== 50) throw new Error('US state map coverage changed.');
const statePath = geoPath().digits(1);
write('states.json', {
  paths: states.map((shape, i) => [abbreviations[i], statePath(shape), statePath.area(shape) < 90 ? numbers(statePath.centroid(shape)) : null]),
  places: states.map((shape, i) => ({ id: abbreviations[i], name: shape.properties.name, answers: [abbreviations[i]] })),
});

const major = {
  AR: 'Buenos Aires|Córdoba|Rosario|Mendoza|Salta',
  AU: 'Sydney|Melbourne|Perth|Brisbane|Adelaide|Darwin|Canberra',
  BR: 'São Paulo|Rio de Janeiro|Brasília|Salvador|Recife|Manaus|Fortaleza|Curitiba',
  CA: 'Toronto|Montréal|Vancouver|Calgary|Ottawa|Winnipeg|Halifax|Québec',
  CN: 'Beijing|Shanghai|Shenzhen|Guangzhou|Chengdu|Wuhan|Nanjing',
  DE: 'Berlin|Hamburg|Munich|Frankfurt am Main|Köln|Stuttgart|Dresden',
  EG: 'Cairo|Alexandria|Luxor|Aswan|Giza',
  ES: 'Madrid|Barcelona|Valencia|Sevilla|Bilbao|Zaragoza|Málaga',
  FR: 'Paris|Marseille|Lyon|Toulouse|Nice|Nantes|Bordeaux|Strasbourg',
  GB: 'London|Birmingham|Manchester|Glasgow|Edinburgh|Bristol|Liverpool|Cardiff|Belfast',
  ID: 'Jakarta|Surabaya|Bandung|Medan|Makassar|Denpasar',
  IN: 'New Delhi|Mumbai|Bengaluru|Hyderabad|Kolkata|Chennai|Jaipur|Pune',
  IT: 'Rome|Milan|Naples|Turin|Palermo|Florence|Bologna|Venice',
  JP: 'Tokyo|Osaka|Kyoto|Nagoya|Sapporo|Hiroshima|Fukuoka|Sendai',
  KE: 'Nairobi|Mombasa|Kisumu|Nakuru|Eldoret',
  MX: 'Mexico City|Guadalajara|Monterrey|Tijuana|Puebla|Mérida',
  NG: 'Lagos|Abuja|Kano|Ibadan|Port Harcourt|Benin City',
  NZ: 'Auckland|Wellington|Christchurch|Dunedin|Napier',
  PH: 'Manila|Cebu City|Davao|Baguio|Iloilo',
  PL: 'Warsaw|Kraków|Wrocław|Gdańsk|Poznań|Łódź',
  TR: 'Istanbul|Ankara|İzmir|Bursa|Antalya|Konya',
  US: 'New York City|Los Angeles|Chicago|Houston|Seattle|Miami|Boston|San Francisco|Denver|Las Vegas|Anchorage|Honolulu|Washington',
  VN: 'Hanoi|Ho Chi Minh City|Da Nang|Huế|Haiphong',
  ZA: 'Johannesburg|Cape Town|Durban|Pretoria|Bloemfontein|Gqeberha',
};
// U.S. prompts should be recognizable enough to place in a particular state.
const familiarUS = (
  'New York City|Los Angeles|Chicago|San Jose|Fort Worth|Indianapolis|San Francisco|Seattle|Oklahoma City|' +
  'Detroit|Milwaukee|Albuquerque|Tucson|Sacramento|Colorado Springs|Omaha|Virginia Beach|Tulsa|Tampa|' +
  'New Orleans|Anaheim|Orlando|Pittsburgh|Cincinnati|Salt Lake City|Boise|Spokane|Baton Rouge|Fort Lauderdale|' +
  'Wichita|Scottsdale|Santa Monica|Corpus Christi|Sioux Falls|Green Bay|Ann Arbor|Chattanooga|St. Louis|' +
  'San Bernardino|Atlantic City|Fargo|Fort Wayne|Cedar Rapids|Fort Collins|Santa Barbara|Daytona Beach|' +
  'Key West|Pensacola|Tallahassee|Honolulu|Hilo|Pearl City|Kahului|Fairbanks|Sitka|Ketchikan|Wasilla|Nome|Kodiak'
).split('|');
const preferredAdmin = {
  US: { Houston: 'TX', Boston: 'MA', Denver: 'CO', 'Las Vegas': 'NV', Anchorage: 'AK', Washington: 'DC' },
  MX: { Monterrey: '19' },
};
const cityKey = name => name.normalize('NFKD').toLowerCase()
  .replace(/[łđøı]/g, letter => ({ ł: 'l', đ: 'd', ø: 'o', ı: 'i' })[letter])
  .replaceAll('ß', 'ss').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '');
const names = new Map();
const placementsByName = new Map();
const ambiguousNames = new Set();
// The two GeoNames snapshots can round or slightly reposition the same city.
const sameLocation = 1 / 6371;
function placementName(country, name) {
  return country + ':' + cityKey(name);
}
function recordLocation(country, name, lng, lat, source) {
  const key = placementName(country, name);
  if (ambiguousNames.has(key)) return;
  if (!placementsByName.has(key)) placementsByName.set(key, new Map());
  const sources = placementsByName.get(key);
  const coordinates = [lng, lat];
  for (const [otherSource, other] of sources) {
    const distinct = source === otherSource
      ? lng !== other[0] || lat !== other[1]
      : geoDistance(coordinates, other) > sameLocation;
    if (distinct) {
      ambiguousNames.add(key);
      placementsByName.delete(key);
      return;
    }
  }
  sources.set(source, coordinates);
}
for (const row of require('cities.json/cities.json')) {
  recordLocation(row.country, row.name, Number(row.lng), Number(row.lat), 'gazetteer');
  if (!names.has(row.country)) names.set(row.country, new Map());
  const list = names.get(row.country);
  const key = cityKey(row.name);
  if (!list.has(key) || preferredAdmin[row.country]?.[row.name] === row.admin1) list.set(key, [row.name, Number(row.lng), Number(row.lat)]);
}
const sourceRows = JSON.parse(execFileSync('python3', ['-c', `
import geonamescache, json
cities = geonamescache.GeonamesCache(min_city_population=15000).get_cities()
print(json.dumps([[city[key] for key in ('countrycode', 'name', 'longitude', 'latitude', 'population')]
                  for city in cities.values()], separators=(',', ':')))
`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
sourceRows.sort((first, second) => second[4] - first[4]);
const ranked = new Map();
for (const [country, name, lng, lat, population] of sourceRows) {
  recordLocation(country, name, lng, lat, 'ranked');
  if (!ranked.has(country)) ranked.set(country, []);
  ranked.get(country).push([name, lng, lat, population]);
}

const metroFrance = world.find(shape => shape.id === '250');
const france = { ...metroFrance, geometry: { ...metroFrance.geometry, coordinates: metroFrance.geometry.coordinates.filter(polygon => polygon[0].some(([lon]) => lon > -10 && lon < 10)) } };
const precision = coordinate => Math.round(coordinate * 10000) / 10000;
function placementProjection(shape) {
  const center = geoCentroid(shape).map(precision);
  const [longitude, latitude] = center;
  const projection = geoAzimuthalEquidistant().rotate([-longitude, -latitude]).fitExtent([[24, 21], [616, 339]], shape);
  if (projection.scale() > 100000) projection.scale(100000).translate([320, 180]);
  return { center, projection, path: geoPath(projection).digits(1) };
}
const regions = {};
const placement = {};
let placementTotal = 0;
for (const country of countries) {
  const id = country.cca2;
  const atlasShape = world.find(shape => shape.id === country.ccn3);
  const shape = id === 'FR' ? france : atlasShape;
  const { center, projection, path: map } = placementProjection(shape);
  const list = names.get(id) || new Map();
  const highlights = (major[id] || '').split('|').filter(Boolean).map(name => {
    const key = cityKey(name);
    return list.get(key);
  }).filter(Boolean);
  if (major[id] && highlights.length !== major[id].split('|').length) throw new Error(`Missing city locations for ${id}: ${highlights.map(([name]) => name)}`);
  const region = country.region.toLowerCase();
  regions[region] ??= {};
  regions[region][id] = {
    outline: map(shape),
    center,
    translate: projection.translate().map(precision),
    scale: precision(projection.scale()),
    count: list.size,
    cities: [...list.values()].map(([name, lng, lat]) => [name, ...numbers(projection([lng, lat]))]),
    targets: highlights.map(([name, lng, lat]) => [name, ...numbers(projection([lng, lat])), lng, lat]),
  };
  const targets = new Map();
  function addTarget([name, lng, lat]) {
    if (ambiguousNames.has(placementName(id, name))) return;
    const key = cityKey(name);
    const [x, y] = numbers(projection([lng, lat]));
    if (!targets.has(key) && Number.isFinite(x) && Number.isFinite(y) && x >= 2 && x <= 638 && y >= 2 && y <= 358) {
      targets.set(key, [name, x, y, lng, lat]);
    }
  }
  const rankedCities = ranked.get(id) ?? [];
  if (id === 'US') {
    const rankedNames = new Map(rankedCities.map(city => [cityKey(city[0]), city]));
    for (const name of familiarUS) {
      const key = cityKey(name);
      const city = list.get(key) ?? rankedNames.get(key);
      if (city) addTarget(city);
    }
  } else {
    for (const name of capitalOverride[id] || country.capital) {
      const capital = list.get(cityKey(name)) ?? rankedCities.find(city => cityKey(city[0]) === cityKey(name));
      if (capital) addTarget(capital);
    }
    for (const city of highlights) addTarget(city);
    for (const city of rankedCities) {
      if (targets.size >= 10 || city[3] < 100000) break;
      addTarget(city);
    }
    // Small countries may have no city that meets the general population threshold.
    for (const city of [...rankedCities, ...list.values()]) {
      if (targets.size) break;
      addTarget(city);
    }
  }
  if (!targets.size) throw new Error(`No on-map placement targets for ${id}`);
  placement[region] ??= {};
  placement[region][id] = {
    outline: map(shape), center, translate: projection.translate().map(precision),
    scale: precision(projection.scale()), targets: [...targets.values()],
  };
  placementTotal += targets.size;
}
for (const [region, data] of Object.entries(regions)) write(`cities-${region}.json`, data);

for (const [region, data] of Object.entries(placement)) write(`placement-${region}.json`, data);
// Keep all existing U.S. targets. The three state groups are geographically disjoint.
const stateTopology = require('us-atlas/states-10m.json');
const stateShapes = stateTopology.objects.states.geometries;
const territories = new Set(['60', '66', '69', '72', '78']);
const alaska = ([, , , , latitude]) => latitude > 50;
const hawaii = ([, , , longitude, latitude]) => longitude < -145 && latitude < 29;
const usViews = {
  continental: [stateShapes.filter(state => !territories.has(state.id) && state.id !== '02' && state.id !== '15'),
    point => !alaska(point) && !hawaii(point)],
  alaska: [stateShapes.filter(state => state.id === '02'), alaska],
  hawaii: [stateShapes.filter(state => state.id === '15'), hawaii],
};
const usTargets = placement.americas.US.targets;
write('placement-us.json', Object.fromEntries(Object.entries(usViews).map(([id, [shapes, matches]]) => {
  const shape = merge(stateTopology, shapes);
  const { center, projection, path } = placementProjection(shape);
  const targets = usTargets.filter(matches).map(([name, , , longitude, latitude]) =>
    [name, ...numbers(projection([longitude, latitude])), longitude, latitude]);
  if (!targets.length || targets.some(([, x, y]) => !(x >= 2 && x <= 638 && y >= 2 && y <= 358))) {
    throw new Error(`Missing or off-map targets in the U.S. view: ${id}`);
  }
  return [id, {
    outline: path(shape), center, translate: projection.translate().map(precision),
    scale: precision(projection.scale()), targets,
  }];
})));
console.log(`${placementTotal.toLocaleString('en-US')} placement targets across ${countries.length} countries`);
