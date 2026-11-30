import { button, element, shuffle } from './ui.js';
import { field, numberInput, select, toolForm } from './tool-ui.js';

const wordBanks = {
  christmas: 'Snowflake|Candy cane|Stocking|Reindeer|Holly|Gift|Bell|Wreath|Poinsettia|Gingerbread|Ornament|Sleigh|Warm cocoa|Mistletoe|Snowman|Star|Carol|Fireplace|Ribbon|Tree|Elf|Candle|Nutcracker|Mittens|Pinecone|Scarf|Icicle|Cookies|Tinsel|Drum',
  halloween: 'Pumpkin|Bat|Ghost|Black cat|Spider|Cobweb|Costume|Moon|Owl|Broom|Cauldron|Candy corn|Mask|Mummy|Monster|Lantern|Skeleton|Witch hat|Haunted house|Potion|Werewolf|Vampire|Jack-o’-lantern|Fog|Raven|Graveyard|Trick or treat|Candy bag|Scarecrow|Flashlight',
  thanksgiving: 'Turkey|Pumpkin pie|Corn|Gravy|Sweet potato|Stuffing|Cranberries|Dinner roll|Apron|Family|Thankful note|Harvest|Leaf|Squash|Apple cider|Serving dish|Mashed potatoes|Napkin|Tablecloth|Leftovers|Recipe|Pecan pie|Butternut|Football|Parade|Acorn|Bread basket|Casserole|Pear|Gourd',
  newYear: 'Midnight|Confetti|Calendar|Fireworks|Resolution|Sparkler|Countdown|Clock|Party hat|Streamer|Balloon|Music|Toast|Dance|New goals|Fresh start|Photograph|Cheers|Ribbon|Disco ball|Glitter|Mocktail|First sunrise|Group selfie|Time capsule|Party game|Noise maker|Celebration|Invitation|Party horns',
  birthday: 'Cake|Candles|Balloon|Cupcake|Present|Bow|Party hat|Confetti|Invitation|Card|Birthday wish|Party game|Sprinkles|Ice cream|Goody bag|Piñata|Bunting|Surprise|Paper plate|Juice|Photo booth|Music|Friends|Streamers|Gift wrap|Birthday song|Pizza|Party favor|Guest|Chocolate',
  roadTrip: 'Bridge|Bicycle|Red truck|Railroad crossing|Water tower|Barn|Roadwork|School bus|Exit sign|Wind turbine|Motorcycle|Rest area|Flag|Tunnel|River|License plate|Gas station|Horse|Tractor|Camping trailer|Town sign|Speed limit sign|Traffic light|Fire station|Dog|Billboard|Long trailer|Mountain|Roundabout|Yellow car',
  spring: 'Tulip|Daffodil|Robin|Puddle|Umbrella|Rain boots|Kite|Seedling|Flower bud|Butterfly|Ladybug|Daisy|Picnic|Sunshine|Worm|Nest|Raincoat|Rainbow|Blossom|Bee|Fresh grass|Gardening gloves|Blue sky|Birdsong|Watering can|Bunny|Garden rake|Flowerpot|Clouds|Sparrow',
  family: 'Recipe swap|Group photo|Board game|Storyteller|Picnic blanket|Favorite song|Grandparent|Photo album|Matching shirts|Family tree|Name tag|Karaoke|Potluck dish|Trivia|Lawn chair|Hug|Icebreaker|Dessert table|Old picture|First-time guest|Inside joke|Dance move|Homemade treat|Garden game|Family pet|Sibling pair|Memory|Campfire|Postcard|Team game',
};

const bingoThemes = {
  christmas: 'Christmas',
  halloween: 'Halloween',
  thanksgiving: 'Thanksgiving',
  newYear: 'New Year',
  birthday: 'Birthday',
  roadTrip: 'Road Trip',
  spring: 'Spring',
  family: 'Family Reunion',
};

function paper(title, className) {
  const page = element('section', '', 'print-paper ' + className);
  page.append(element('h3', title));
  return page;
}

const printButton = () => button('Print or save as PDF', () => window.print(), 'button primary');

function chessScoresheet(content) {
  const page = paper('Chess Scoresheet', 'chess-sheet');
  const fields = element('div', '', 'score-fields');
  for (const label of ['White', 'Black', 'Event', 'Date', 'Round', 'Board']) {
    fields.append(element('div', label));
  }
  const columns = element('div', '', 'score-columns');
  for (const start of [1, 31]) {
    const table = element('table', '', 'score-table');
    table.setAttribute('aria-label', `Moves ${start} to ${start + 29}`);
    const heading = table.createTHead().insertRow();
    for (const label of ['#', 'White', 'Black']) {
      const header = element('th', label);
      header.scope = 'col';
      heading.append(header);
    }
    const body = table.createTBody();
    for (let move = start; move < start + 30; move++) {
      const row = body.insertRow();
      const number = element('th', String(move));
      number.scope = 'row';
      row.append(number, element('td'), element('td'));
    }
    columns.append(table);
  }
  const result = element('div', '', 'score-fields');
  result.append(element('div', 'Result (1–0, 0–1, or ½–½)'), element('div', 'White signature'), element('div', 'Black signature'));
  page.append(fields, columns, result);
  content.append(printButton(), page);
}

function bingo(content) {
  const theme = select(bingoThemes);
  const cards = numberInput(4, { min: 1, max: 24, step: 1 });
  const caller = element('input');
  caller.type = 'checkbox';
  caller.checked = true;
  const papers = element('div', '', 'print-paper print-packet bingo-packet');
  let count = cards.valueAsNumber;
  function build() {
    const words = wordBanks[theme.value].split('|');
    const title = bingoThemes[theme.value] + ' Bingo';
    if (cards.validity.valid) count = cards.valueAsNumber;
    papers.replaceChildren();
    for (let card = 1; card <= count; card++) {
      const page = element('section', '', 'packet-page bingo-page');
      page.append(element('h3', title), element('p', `Card ${card} · Name ________________________`));
      const table = element('table', '', 'bingo-table');
      table.setAttribute('aria-label', `${title} card ${card}`);
      const head = table.createTHead().insertRow();
      for (const letter of 'BINGO') {
        const cell = element('th', letter);
        cell.scope = 'col';
        head.append(cell);
      }
      const deck = shuffle(words).slice(0, 24);
      deck.splice(12, 0, 'FREE');
      const body = table.createTBody();
      for (let rowIndex = 0; rowIndex < 5; rowIndex++) {
        const row = body.insertRow();
        for (const term of deck.slice(rowIndex * 5, rowIndex * 5 + 5)) {
          row.append(element('td', term, term === 'FREE' ? 'bingo-free' : ''));
        }
      }
      page.append(table);
      papers.append(page);
    }
    if (caller.checked) {
      const page = element('section', '', 'packet-page bingo-page');
      page.append(element('h3', title + ' · Caller sheet'), element('p', 'Cut apart the prompts, mix them, and draw one at a time.'));
      const grid = element('ul', '', 'bingo-calls');
      grid.append(...words.map(word => element('li', word)));
      page.append(grid);
      papers.append(page);
    }
  }
  toolForm(content, [field('Theme', theme), field('Number of cards', cards), field('Include caller sheet', caller)], 'Generate cards', build);
  theme.addEventListener('change', build);
  content.append(printButton(), papers);
  build();
}

export const newPrintables = { chessScoresheet, bingo };
