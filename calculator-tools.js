import { element } from './ui.js';
import { field, numberInput, outputBox, select, toolForm } from './tool-ui.js';

const quantities = {
  Length: { Meter: 1, Kilometer: 1000, Centimeter: .01, Millimeter: .001, Inch: .0254, Foot: .3048, Yard: .9144, Mile: 1609.344 },
  Mass: { Gram: 1, Kilogram: 1000, Milligram: .001, Ounce: 28.349523125, Pound: 453.59237, Stone: 6350.29318 },
  Volume: { Liter: 1, Milliliter: .001, 'US gallon': 3.785411784, 'US cup': .2365882365, 'US fluid ounce': .0295735295625, 'US tablespoon': .01478676478125, 'US teaspoon': .00492892159375 },
  Speed: { 'Meters per second': 1, 'Kilometers per hour': 1 / 3.6, 'Miles per hour': .44704, Knot: 1852 / 3600 },
  Temperature: { Celsius: 1, Fahrenheit: 1, Kelvin: 1 },
  'Digital storage': { Byte: 1, Kilobyte: 1000, Megabyte: 1e6, Gigabyte: 1e9, Terabyte: 1e12, Kibibyte: 1024, Mebibyte: 2 ** 20, Gibibyte: 2 ** 30, Tebibyte: 2 ** 40 },
};

function units(content) {
  const category = select(Object.fromEntries(Object.keys(quantities).map(key => [key, key])));
  const amount = numberInput(1);
  const from = select({});
  const to = select({});
  function setUnits() {
    const names = Object.keys(quantities[category.value]);
    for (const input of [from, to]) {
      input.replaceChildren(...names.map(name => {
        const option = element('option', name);
        option.value = name;
        return option;
      }));
    }
    to.selectedIndex = 1;
  }
  category.addEventListener('change', setUnits);
  setUnits();
  const row = element('div', '', 'tool-fields');
  row.append(field('From', from), field('To', to));
  toolForm(content, [field('Measurement', category), field('Value', amount), row], 'Convert units', () => {
    const value = amount.valueAsNumber;
    const scale = quantities[category.value];
    let result;
    if (category.value === 'Temperature') {
      const celsius = from.value === 'Fahrenheit' ? (value - 32) * (5 / 9) : from.value === 'Kelvin' ? value - 273.15 : value;
      if (celsius < -273.15) return show('', 'Temperature is below absolute zero.');
      result = to.value === 'Fahrenheit' ? celsius * (9 / 5) + 32 : to.value === 'Kelvin' ? celsius + 273.15 : celsius;
    } else {
      result = value * (scale[from.value] / scale[to.value]);
    }
    show(Number.isFinite(result) ? `${Number(result.toPrecision(12))}` : '', Number.isFinite(result) ? to.value : 'The result is outside the supported number range.');
  });
  const show = outputBox(content, 'Converted value', 2);
}

function dateInput(value = '') {
  const input = element('input');
  input.type = 'date';
  input.value = value;
  input.required = true;
  return input;
}

function localDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

const dayMilliseconds = 86400000;

function daysBetween(content) {
  const today = localDate(new Date());
  const first = dateInput(today);
  const last = dateInput(today);
  toolForm(content, [field('Start date', first), field('End date', last)], 'Count days', () => {
    const distance = (last.valueAsNumber - first.valueAsNumber) / dayMilliseconds;
    if (distance < 0) return show('', 'End date must be on or after the start date.');
    show(`${distance} elapsed ${distance === 1 ? 'day' : 'days'}\n${distance + 1} days counting both dates`);
  });
  const show = outputBox(content, 'Date difference', 2);
}

function shiftDate(content) {
  const start = dateInput(localDate(new Date()));
  const delta = numberInput(30, { step: 1 });
  toolForm(content, [field('Start date', start), field('Days to add (negative to subtract)', delta)], 'Calculate date', () => {
    const shifted = new Date(start.valueAsNumber + delta.valueAsNumber * dayMilliseconds);
    if (!Number.isFinite(shifted.getTime()) || shifted.getUTCFullYear() < 1) return show('', 'The resulting date is outside the supported range.');
    show(shifted.toISOString().split('T')[0], new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' }).format(shifted));
  });
  const show = outputBox(content, 'New date', 2);
}

function splitBill(content) {
  const total = numberInput(0, { min: 0, max: '9999999999.99', step: '.01' });
  const tip = numberInput(0, { min: 0, max: 1000, step: '.01' });
  const people = numberInput(2, { min: 1, max: Number.MAX_SAFE_INTEGER, step: 1 });
  const row = element('div', '', 'tool-fields');
  row.append(field('Bill total', total), field('Tip percentage', tip), field('People', people));
  toolForm(content, [row], 'Split bill', () => {
    const subtotal = BigInt(Math.round(total.valueAsNumber * 100));
    const rate = BigInt(Math.round(tip.valueAsNumber * 100));
    const gratuity = (subtotal * rate + 5000n) / 10000n;
    const grand = subtotal + gratuity;
    const count = BigInt(people.valueAsNumber);
    const share = grand / count;
    const remainder = grand % count;
    const amount = cents => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
    const split = remainder === 0n
      ? `Each person pays ${amount(share)}`
      : `${remainder} pay ${amount(share + 1n)}\n${count - remainder} pay ${amount(share)}`;
    show(`Tip: ${amount(gratuity)}\nTotal: ${amount(grand)}\n${split}`);
  });
  const show = outputBox(content, 'Bill split', 4);
}

function timestamp(content) {
  const mode = select({ seconds: 'Unix seconds', ms: 'Unix milliseconds', utc: 'UTC date and time' });
  const input = element('input');
  input.required = true;
  function setup() {
    const isDate = mode.value === 'utc';
    input.type = isDate ? 'datetime-local' : 'number';
    input.step = isDate ? '.001' : '1';
    const now = Date.now();
    input.value = isDate ? new Date(now).toISOString().slice(0, -1) : String(mode.value === 'seconds' ? Math.floor(now / 1000) : now);
  }
  mode.addEventListener('change', setup);
  setup();
  toolForm(content, [field('Input format', mode), field('Input value', input)], 'Convert timestamp', () => {
    const date = mode.value === 'utc' ? new Date(input.value + 'Z') : new Date(input.valueAsNumber * (mode.value === 'seconds' ? 1000 : 1));
    if (!Number.isFinite(date.getTime())) return show('', 'Enter a valid date or timestamp.');
    show(`UTC: ${date.toISOString()}\nUnix seconds: ${date.getTime() / 1000}\nUnix milliseconds: ${date.getTime()}`);
  });
  const show = outputBox(content, 'Timestamp formats', 4);
}

function percentage(content) {
  const value = numberInput(100);
  const percent = numberInput(10);
  const mode = select({ share: 'Find a percentage of a number', add: 'Increase by a percentage', subtract: 'Decrease by a percentage', change: 'Find percentage change' });
  const secondField = field('Percentage', percent);
  mode.addEventListener('change', () => {
    secondField.firstElementChild.textContent = mode.value === 'change' ? 'New value' : 'Percentage';
  });
  toolForm(content, [field('Operation', mode), field('Starting value', value), secondField], 'Calculate', () => {
    const a = value.valueAsNumber;
    const b = percent.valueAsNumber;
    const ratio = b / 100;
    if (mode.value === 'change' && a === 0) return show('', 'Percentage change needs a nonzero starting value.');
    const result = mode.value === 'change' ? (b - a) / Math.abs(a) * 100
      : mode.value === 'share' ? a * ratio : a * (1 + (mode.value === 'add' ? ratio : -ratio));
    show(Number.isFinite(result) ? Number(result.toPrecision(12)) + (mode.value === 'change' ? '%' : '') : '', Number.isFinite(result) ? '' : 'The result is outside the supported number range.');
  });
  const show = outputBox(content, 'Result', 2);
}

function dateCalculator(content) {
  const mode = select({ difference: 'Count days between dates', shift: 'Add or subtract days' });
  const difference = element('section');
  const shifted = element('section');
  content.append(field('Operation', mode), difference, shifted);
  daysBetween(difference);
  shiftDate(shifted);
  function update() {
    difference.hidden = mode.value !== 'difference';
    shifted.hidden = !difference.hidden;
  }
  mode.addEventListener('change', update);
  update();
}

export const calculatorTools = { units, dateCalculator, splitBill, timestamp, percentage };
