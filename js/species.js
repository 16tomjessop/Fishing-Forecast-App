/* FISH GUIDE
   season   twelve digits, January to December, per region: 0 not around, 1 slow, 2 fair, 3 peak.
   from     shore, kayak or both.   ground: any one of these suits it (see spots.js).
   likes    temp   [too cold, comfortable from, comfortable to, too warm] in °C
            sea    [from, to] wave height at the beach front in metres that suits it
            colour the water it prefers: 0 clear, 1 a little colour, 2 dirty, 3 brown
            wind   strongest wind in km/h it fishes well in
            press  'falling' or 'steady';  rain 'after' or 'dry';  tide 'in';  light 'low' or 'night'
   weigh    how much each of those matters: 3 a lot, 2 some, 1 hardly.
   lead     what the days before do. `when` gets the look-back built in engine.js (leadUp).
   Where the seasons and preferences come from, and which are judgement calls: docs/RESEARCH.md. */
(function (root) {
  const KZN = ['kznN', 'kznS'];
  const rule = (regions, when, add, why) => ({ regions, when, add, why });

  const afterRain = rule(null, (l, s) => l.rain72 >= 15 && s.ground.includes('river'), 1.2,
    'Rain in the last three days should have the river pushing out coloured water.');
  const coldSnap = rule(null, l => l.sstChange != null && l.sstChange <= -2, -2,
    'The water has dropped 2°C or more in two days, which puts most fish off the bite.');
  const kznSW = rule(KZN, l => l.blew('SW', 8, 72), 1,
    'The south-westerly of the last few days usually gets edible fish feeding on this coast.');

  const SPECIES = [
    { id: 'shad', name: 'Shad (elf)', from: 'shore', ground: ['sand', 'rock'],
      season: { kznN: '111123333001', kznS: '111123333001', wild: '111223333001', ec: '222222222002', garden: '222221111002', falseb: '333221111002', west: '222210000001' },
      likes: { temp: [13, 16, 22, 26], sea: [0.8, 2.0], colour: 1, wind: 25, press: 'falling', light: 'low', rain: 'dry' },
      weigh: { temp: 2, sea: 2, colour: 1, wind: 3, press: 2, light: 3, rain: 2 },
      lead: [kznSW, coldSnap,
        rule(['ec'], l => l.blew('SW', 8, 72, 24) && !l.blew('SW', 8, 24, 0, 30), 1.2, 'A south-wester or wester blew and has eased, the classic lead-up for elf off the open rocks.')],
      closed: [[10, 1, 11, 30]], size: 30, bag: 4, bait: 'Sardine fillet, spoons',
      tip: 'First and last light, in moving white water.' },

    { id: 'kob', name: 'Kob', from: 'shore', ground: ['sand', 'river'],
      season: { kznN: '111123333222', kznS: '111123333222', wild: '333322222233', ec: '333322222233', garden: '333311111333', falseb: '333311112333', west: '222100001222' },
      likes: { temp: [13, 16, 24, 27], sea: [1.0, 1.9], colour: 2, wind: 25, press: 'falling', light: 'night', tide: 'in', rain: 'after' },
      weigh: { temp: 1, sea: 2, colour: 3, wind: 2, press: 2, light: 3, tide: 2, rain: 2 },
      lead: [afterRain, kznSW, coldSnap,
        rule(['ec'], l => l.blew('SW', 10, 96, 48, 30) && l.seaDropping, 1.5, 'A heavy south-wester has passed and the sea is settling, very good for kob in the bay.'),
        rule(['ec', 'garden'], l => l.colour === 0, -1, 'The water looks clear, and kob do not like clear water.'),
        rule(['falseb'], (l, s) => l.blew('SE', 8, 48) && ['strandfontein', 'macassar', 'muizenberg'].includes(s.id), 1.4, 'The south-easter colours the water along these northern beaches, which suits kob.'),
        rule(['falseb'], (l, s) => l.blew('NW', 6, 48) && ['strand', 'gordonsbay'].includes(s.id), 1.4, 'A north-wester pushes the coloured water into this corner of the bay.'),
        rule(['falseb'], (l, s) => l.blew('SE', 8, 48) && s.id === 'strand', -1, 'The south-easter leaves the water clean and cold at Strand.')],
      size: 60, bag: 1, bait: 'Chokka, sardine, live mullet', limitNote: 'From the shore east of Cape Agulhas. West of Agulhas it is 50 cm and 5 a day', west: { size: 50, bag: 5 },
      tip: 'Dusk into the night on a pushing tide. "Ginger beer" coloured water is what you want.' },

    { id: 'garrick', name: 'Garrick (leervis)', from: 'both', ground: ['sand', 'river', 'rock'],
      season: { kznN: '111112333221', kznS: '111112333221', wild: '222223332222', ec: '333310000133', garden: '333300000333', falseb: '333200000123', west: '222100000012' },
      likes: { temp: [14, 17, 23, 26], sea: [0.6, 1.8], colour: 0, wind: 22, press: 'falling', light: 'low', tide: 'in', rain: 'dry' },
      weigh: { temp: 2, sea: 2, colour: 2, wind: 3, press: 2, light: 3, tide: 2, rain: 3 },
      lead: [coldSnap], size: 70, bag: 2, bait: 'Live mullet or live shad (in season and legal size), plugs',
      tip: 'The first hour of light with a live bait.' },

    { id: 'bream', name: 'Bronze bream', from: 'shore', ground: ['rock'],
      season: { kznN: '111223333211', kznS: '111223333211', wild: '222223332222', ec: '222233222222', garden: '111123322111', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [13, 16, 23, 26], sea: [1.3, 2.6], colour: 1, wind: 35, tide: 'in' },
      weigh: { temp: 1, sea: 3, colour: 1, wind: 1, tide: 2 },
      lead: [coldSnap, rule([...KZN, 'wild', 'ec'], l => l.blew('SW', 8, 72), 1.4, 'A good south-wester has stirred the sea up. Bream feed hardest when the sea is up.')],
      size: 30, bag: 2, bait: 'Red bait, prawn', tip: 'White water over gullies and reef.' },

    { id: 'blacktail', name: 'Blacktail (dassie)', from: 'shore', ground: ['rock'],
      season: { kznN: '222222222222', kznS: '222222222222', wild: '222222222222', ec: '222222222222', garden: '222233322222', falseb: '222233322222', west: '111111111111' },
      likes: { temp: [12, 16, 22, 27], sea: [0.8, 2.0], colour: 0, wind: 30, press: 'falling', light: 'low', tide: 'in' },
      weigh: { temp: 1, sea: 2, colour: 1, wind: 2, press: 2, light: 2, tide: 2 },
      lead: [coldSnap], size: 20, bag: 5, bait: 'Red bait, prawn, crab', tip: 'Around all year. Good fun near high tide in the gullies.' },

    { id: 'grunter', name: 'Spotted grunter', from: 'shore', ground: ['river'],
      season: { kznN: '332211123333', kznS: '332211123333', wild: '332211123333', ec: '333331112333', garden: '333221112333', falseb: '111000000111', west: '000000000000' },
      likes: { temp: [15, 18, 27, 29], sea: [0, 1.4], colour: 1, wind: 18, press: 'steady', light: 'night', tide: 'in', rain: 'dry' },
      weigh: { temp: 2, sea: 1, colour: 1, wind: 3, press: 2, light: 2, tide: 3, rain: 2 },
      lead: [coldSnap], size: 40, bag: 5, bait: 'Sand prawn, mud prawn', tip: 'A calm day and a pushing tide at the river mouth.' },

    { id: 'galjoen', name: 'Galjoen', from: 'shore', ground: ['rock'],
      season: { kznN: '000000000000', kznS: '000000000000', wild: '000000000000', ec: '001122221100', garden: '001123333100', falseb: '002233332100', west: '002233332100' },
      likes: { temp: [10, 12, 18, 21], sea: [1.6, 3.0], colour: 1, wind: 30, press: 'falling', tide: 'in' },
      weigh: { temp: 2, sea: 3, colour: 1, wind: 1, press: 2, tide: 2 },
      lead: [rule(null, l => l.blew('NW', 6, 72) && l.seaMax >= 2, 1.4, 'A cold front has been through and left foamy white water, which is what galjoen like.')],
      closed: [[10, 15, 12, 31], [1, 1, 2, 29]], size: 35, bag: 2, bait: 'Red bait, white mussel', tip: 'Foamy white water, but not huge surf crashing on the rocks.' },

    { id: 'steenbras', name: 'White steenbras', from: 'shore', ground: ['sand', 'river'],
      season: { kznN: '000000000000', kznS: '000000000000', wild: '000001221000', ec: '222223322222', garden: '222222222222', falseb: '333222222333', west: '333222222333' },
      likes: { temp: [12, 15, 21, 24], sea: [1.0, 1.9], colour: 1, wind: 18, press: 'falling', light: 'night', tide: 'in' },
      weigh: { temp: 1, sea: 3, colour: 2, wind: 3, press: 2, light: 2, tide: 2 },
      lead: [coldSnap,
        rule(['falseb'], (l, s) => l.blew('SE', 8, 48) && ['strandfontein', 'muizenberg'].includes(s.id), 1.2, 'The south-easter has coloured the water along these beaches.'),
        rule(['ec'], (l, s, m) => m >= 5 && m <= 8 && l.blew('SE', 8, 72), 1.2, 'A winter south-easter is a good sign for steenbras here.')],
      size: 60, bag: 1, bait: 'Sand prawn, bloodworm, white mussel', tip: 'A calm sea with a small, regular swell over the sandbanks.' },

    { id: 'cracker', name: 'White musselcracker', from: 'shore', ground: ['rock'],
      season: { kznN: '000001100000', kznS: '000012210000', wild: '222111122333', ec: '211111123333', garden: '211111123333', falseb: '111000011222', west: '000000000000' },
      likes: { temp: [12, 15, 21, 25], sea: [1.4, 2.8], colour: 0, wind: 28, press: 'falling', light: 'low', tide: 'in', rain: 'dry' },
      weigh: { temp: 1, sea: 3, colour: 1, wind: 2, press: 2, light: 2, tide: 2, rain: 1 },
      lead: [coldSnap, rule(['ec', 'garden'], l => l.blew('SW', 8, 72, 24), 1.3, 'Two days or so after a south-wester is when musselcracker come on.')],
      size: 60, bag: 2, bait: 'Crab, red bait, chokka', tip: 'Working white water off deep ledges. Only with a safe place to stand.' },

    { id: 'stumpie', name: 'Natal stumpnose', from: 'shore', ground: ['sand', 'river', 'rock'],
      season: { kznN: '332221111233', kznS: '222221111222', wild: '111111111111', ec: '000000000000', garden: '000000000000', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [16, 19, 26, 28], sea: [0.8, 1.9], colour: 1, wind: 28, tide: 'in', light: 'low' },
      weigh: { temp: 1, sea: 2, colour: 2, wind: 2, tide: 2, light: 2 },
      lead: [kznSW, coldSnap], size: 25, bag: 5, bait: 'Chokka, prawn', tip: 'Working water off the beach.' },

    { id: 'kingfish', name: 'Kingfish', from: 'both', ground: ['sand', 'river', 'rock'],
      season: { kznN: '333211111333', kznS: '222100000122', wild: '221000000122', ec: '000000000000', garden: '000000000000', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [20, 24, 29, 31], sea: [0.6, 1.8], colour: 1, wind: 24, press: 'falling', light: 'low', tide: 'in', rain: 'dry' },
      weigh: { temp: 3, sea: 2, colour: 1, wind: 3, press: 2, light: 3, tide: 2, rain: 1 },
      lead: [coldSnap], size: null, bag: 5, bait: 'Live bait, poppers', tip: 'Dawn and dusk in warm water.' },

    { id: 'rays', name: 'Diamond and honeycomb rays', from: 'shore', ground: ['sand', 'river'],
      season: { kznN: '333211111233', kznS: '222111112222', wild: '111000000011', ec: '000000000000', garden: '000000000000', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [19, 22, 28, 30], sea: [0.5, 1.6], colour: 2, wind: 28, tide: 'in' },
      weigh: { temp: 2, sea: 2, colour: 2, wind: 2, tide: 1 },
      lead: [rule(KZN, l => l.blewDays('NE', 2), 2, 'The north-easter has blown for two days or more, the usual trigger for rays on this coast.')],
      release: true, bag: 1, size: null, bait: 'Sardine, mackerel, chokka', tip: 'Heavy tackle off the sand. Unhook in the wash and let them go.' },

    { id: 'sharks', name: 'Inshore sharks', from: 'shore', ground: ['sand', 'river', 'rock'],
      season: { kznN: '222222222222', kznS: '222233332222', wild: '222233332222', ec: '333311111133', garden: '222211111122', falseb: '222100000122', west: '000000000000' },
      likes: { temp: [14, 17, 26, 29], sea: [0.6, 2.0], colour: 2, wind: 28, light: 'night' },
      weigh: { temp: 1, sea: 2, colour: 3, wind: 2, light: 2 },
      lead: [rule(KZN, l => l.blewDays('NE', 2), 1.2, 'Two or three days of north-easter usually bring the sharks on.'),
        rule(['ec'], l => l.blewDays('SE', 2), 1, 'After a couple of days of south-easter the bronzies move in.')],
      release: true, bag: 1, size: null, bait: 'Fish baits on heavy tackle', tip: 'Catch and release. Several species are protected.' },

    { id: 'couta', name: 'Couta (king mackerel)', from: 'kayak', ground: ['sand', 'rock', 'river'],
      season: { kznN: '233332100022', kznS: '233332100022', wild: '111100000001', ec: '000000000000', garden: '111000000001', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [20, 23, 27, 29], sea: [0, 1.3], colour: 0, wind: 18, press: 'falling', light: 'low', rain: 'dry' },
      weigh: { temp: 3, sea: 2, colour: 2, wind: 3, press: 1, light: 3, rain: 2 },
      lead: [coldSnap, rule(KZN, l => l.blew('NE', 10, 72) && (l.sstChange == null || l.sstChange > -0.8), 1.2, 'The north-easter has been pushing warm water down the coast, which brings gamefish in.')],
      size: null, bag: 10, bait: 'Live mackerel, slow-trolled sardine', tip: 'Along the colour line at first light.' },

    { id: 'nsnoek', name: 'Natal snoek (queen mackerel)', from: 'both', ground: ['rock', 'river'],
      season: { kznN: '333321111233', kznS: '333321111233', wild: '111100000001', ec: '000000000000', garden: '000000000000', falseb: '000000000000', west: '000000000000' },
      likes: { temp: [19, 22, 27, 29], sea: [0, 1.4], colour: 0, wind: 18, light: 'low', rain: 'dry' },
      weigh: { temp: 2, sea: 2, colour: 3, wind: 3, light: 3, rain: 2 },
      lead: [coldSnap, rule(KZN, l => l.blew('NE', 10, 72) && (l.sstChange == null || l.sstChange > -0.8), 1, 'The north-easter has been pushing warm water down the coast.')],
      size: null, bag: 10, bait: 'Small spoons, sardine fillet', tip: 'Just behind the backline, near river mouths and reef.' },

    { id: 'yellowtail', name: 'Yellowtail', from: 'kayak', ground: ['rock', 'sand'],
      season: { kznN: '000000000000', kznS: '000001210000', wild: '000001210000', ec: '222100000122', garden: '333300000013', falseb: '333322222233', west: '222111332222' },
      likes: { temp: [13, 15, 22, 25], sea: [0, 1.3], colour: 0, wind: 18, press: 'falling', light: 'low' },
      weigh: { temp: 3, sea: 2, colour: 3, wind: 3, press: 1, light: 3 },
      lead: [coldSnap, rule(['falseb'], (l, s, m) => (m >= 10 || m <= 4) && l.blew('SE', 8, 72, 12), 1, 'The south-easter has been pushing bait and warmer water into the bay.')],
      size: null, bag: 10, bait: 'Live bait, spoons', tip: 'Clear water with birds working.' },

    { id: 'geelbek', name: 'Geelbek (Cape salmon)', from: 'kayak', ground: ['rock', 'sand'],
      season: { kznN: '000000000000', kznS: '000001233330', wild: '000001221000', ec: '000000000000', garden: '222100000122', falseb: '333100000133', west: '000000000000' },
      likes: { temp: [14, 16, 22, 25], sea: [0, 1.3], colour: 1, wind: 18, press: 'falling', light: 'night' },
      weigh: { temp: 1, sea: 2, colour: 1, wind: 3, press: 2, light: 2 },
      lead: [coldSnap], size: 60, bag: 2, bait: 'Live bait, sardine', tip: 'Stocks are badly depleted. Release what you can.' },

    { id: 'snoek', name: 'Cape snoek', from: 'kayak', ground: ['rock', 'sand'],
      season: { kznN: '000000000000', kznS: '000000000000', wild: '000000000000', ec: '000000000000', garden: '000000000000', falseb: '200000022332', west: '111133333111' },
      likes: { temp: [10, 13, 18, 21], sea: [0, 1.4], colour: 0, wind: 20, press: 'falling', light: 'low' },
      weigh: { temp: 2, sea: 2, colour: 1, wind: 3, press: 2, light: 2 },
      lead: [], size: 60, bag: 10, bait: 'Sardine, spoons', tip: 'Follow the shoals. They move a lot from year to year.' },

    { id: 'hottentot', name: 'Hottentot', from: 'both', ground: ['rock'],
      season: { kznN: '000000000000', kznS: '000000000000', wild: '000000000000', ec: '000000000000', garden: '000000000000', falseb: '222222222222', west: '222222222222' },
      likes: { temp: [9, 11, 18, 22], sea: [0.4, 2.0], colour: 0, wind: 28, tide: 'in' },
      weigh: { temp: 1, sea: 2, colour: 1, wind: 2, tide: 1 },
      lead: [], size: 22, bag: 10, bait: 'Red bait, prawn, white mussel', tip: 'In and around the kelp, all year.' },

    { id: 'wstump', name: 'White stumpnose', from: 'both', ground: ['sand'], only: ['langebaan'],
      season: { kznN: '000000000000', kznS: '000000000000', wild: '000000000000', ec: '000000000000', garden: '000000000000', falseb: '000000000000', west: '111111112331' },
      likes: { temp: [11, 14, 20, 24], sea: [0, 1.0], colour: 1, wind: 22, tide: 'in' },
      weigh: { temp: 1, sea: 1, colour: 1, wind: 3, tide: 2 },
      lead: [], size: 25, bag: 10, bait: 'Prawn, white mussel', tip: 'Drift the lagoon channels on a calm spring day.' },
  ];

  const api = { SPECIES };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
