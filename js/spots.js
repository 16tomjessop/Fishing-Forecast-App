/* FISHING SPOTS
   facing   compass bearing the beach looks out to sea. An offshore wind blows from facing + 180.
   shelter  how much of the open-sea swell reaches the launch: 1 = open beach, 0.5 = tucked in.
   ground   what you are fishing over: sand, rock, river (a river mouth is close by).
   launch   true where a kayak launch through or around the surf is realistic.
   target   optional: the fish this spot is mainly fished for (ids from species.js), always given a line on Home and in the spot's list.
   Positions, facings and shelter values are estimates to start from. Correct them with local knowledge. */
(function (root) {
  const REGIONS = {
    kznN:   { name: 'KZN North Coast & Zululand' },
    kznS:   { name: 'Durban & KZN South Coast' },
    wild:   { name: 'Wild Coast' },
    ec:     { name: 'Eastern Cape' },
    garden: { name: 'Garden Route & Southern Cape' },
    falseb: { name: 'False Bay & Overberg' },
    west:   { name: 'Cape Peninsula & West Coast' },
  };

  const S = (id, name, region, lat, lon, facing, ground, shelter, launch, note) =>
    ({ id, name, region, lat, lon, facing, ground: ground.split(' '), shelter, launch, note });

  const SPOTS = [
    // KZN North Coast & Zululand
    S('sodwana', 'Sodwana Bay', 'kznN', -27.542, 32.680, 105, 'sand rock', 0.75, true, 'Launches run from the bay behind Jesser Point. Marine protected area, so check the zone rules.'),
    S('capevidal', 'Cape Vidal', 'kznN', -28.128, 32.560, 110, 'sand rock', 0.8, true, 'The rock ledges are reached at low tide. Inside iSimangaliso, so check the zone rules.'),
    S('stlucia', 'St Lucia', 'kznN', -28.385, 32.424, 110, 'sand river', 1, false, 'Big water at the estuary mouth, known for rays and kob. Crocodiles and sharks: no wading.'),
    S('richardsbay', 'Richards Bay', 'kznN', -28.795, 32.105, 130, 'sand river', 1, false, 'Beaches and breakwater north of the harbour.'),
    S('mtunzini', 'Mtunzini', 'kznN', -28.965, 31.800, 130, 'sand river', 1, false, 'Surf beach by the Mlalazi River. Kob and garrick in winter, stumpnose and rays in summer.'),
    S('tugela', 'Tugela Mouth', 'kznN', -29.225, 31.505, 125, 'sand river', 1, false, 'Often brown after inland rain, which suits kob and sharks.'),
    S('zinkwazi', 'Zinkwazi', 'kznN', -29.283, 31.443, 125, 'sand rock river', 0.9, true, 'Boiling Pots is known for shad and kob when the water is dirty. Rocks near the launch.'),
    S('blythedale', 'Blythedale', 'kznN', -29.378, 31.350, 125, 'sand rock', 1, false, 'Shad, kob and garrick in winter.'),
    S('tinleymanor', 'Tinley Manor', 'kznN', -29.449, 31.290, 120, 'sand rock', 0.9, true, 'Steep beach with a big shorebreak at high tide.'),
    S('saltrock', 'Salt Rock', 'kznN', -29.504, 31.240, 120, 'rock sand', 0.85, true, 'Deep water off the rocks. A regular Natal snoek spot.'),
    S('ballito', 'Ballito', 'kznN', -29.540, 31.224, 120, 'rock sand', 0.9, true, 'Rocks on both sides of the launch.'),
    S('umdloti', 'Umdloti', 'kznN', -29.668, 31.120, 115, 'rock sand river', 0.9, true, 'Natal snoek take small spoons and fillet baits here.'),
    // Durban & KZN South Coast
    S('umhlanga', 'Umhlanga', 'kznS', -29.728, 31.089, 110, 'rock sand', 0.85, true, "Granny's Pool launch. Rocks near the launch, and a heavy shorebreak on a big high tide."),
    S('bluelagoon', 'Blue Lagoon', 'kznS', -29.811, 31.041, 100, 'sand river', 1, false, 'Umgeni River mouth. Snoek and kob when the river is running.'),
    S('vetchs', "Vetch's Beach, Durban", 'kznS', -29.867, 31.050, 80, 'sand', 0.45, true, "Durban's sheltered launch, behind Vetch's Pier."),
    S('amanzimtoti', 'Amanzimtoti', 'kznS', -30.052, 30.888, 120, 'sand rock', 1, false, 'Open beach with rocky points.'),
    S('winkelspruit', 'Winkelspruit', 'kznS', -30.095, 30.865, 122, 'sand rock', 0.95, true, 'Open surf launch.'),
    S('umkomaas', 'Umkomaas', 'kznS', -30.205, 30.803, 128, 'sand river', 1, false, 'Kob, stumpnose and grunter at the river mouth.'),
    S('scottburgh', 'Scottburgh', 'kznS', -30.287, 30.758, 125, 'sand rock river', 0.85, false, 'Beach, rocks and a small river mouth.'),
    S('rockybay', 'Rocky Bay (Park Rynie)', 'kznS', -30.337, 30.737, 120, 'rock sand', 0.7, true, 'The point takes some of the southerly swell off the launch.'),
    { ...S('bazley', 'Bazley Beach', 'kznS', -30.436, 30.666, 125, 'sand rock', 1, false, 'Sand between two rocky points, High Rocks and Ndesingane. Known for shad, kob and garrick in winter. Rock boots on the points, and not alone.'), target: ['shad'] },
    S('hibberdene', 'Hibberdene', 'kznS', -30.575, 30.577, 125, 'sand rock river', 0.95, false, 'River mouth and rocky ledges.'),
    S('mfazazana', 'Mfazazana', 'kznS', -30.533, 30.608, 125, 'rock sand', 0.95, false, 'Quiet rocky point between Pennington and Hibberdene.'),
    S('portshepstone', 'Port Shepstone', 'kznS', -30.740, 30.460, 125, 'rock river', 1, false, 'Umzimkulu River mouth. Known for big bronze bream.'),
    S('shellybeach', 'Shelly Beach', 'kznS', -30.803, 30.412, 125, 'rock sand', 0.7, true, 'Main ski-boat launch on the lower South Coast.'),
    S('margate', 'Margate', 'kznS', -30.864, 30.372, 125, 'sand rock', 1, false, 'Beach with rocks at both ends. Keep clear of bathers.'),
    S('southbroom', 'Southbroom', 'kznS', -30.921, 30.327, 125, 'sand rock', 1, false, 'Rocky points either side of the beach.'),
    S('portedward', 'Port Edward', 'kznS', -31.055, 30.230, 130, 'rock sand', 0.85, true, 'Deep water close in and a good garrick coast in winter.'),
    // Wild Coast
    S('portstjohns', 'Port St Johns', 'wild', -31.637, 29.556, 130, 'sand rock river', 0.9, false, 'Umzimvubu River mouth. Kob in dirty water. Known for sharks, so no wading.'),
    S('mdumbi', 'Mdumbi', 'wild', -31.936, 29.221, 125, 'sand rock river', 0.8, true, 'The headland takes some of the south-westerly swell. Remote, so nobody close by to help.'),
    S('lwandile', 'Lwandile', 'wild', -31.895, 29.262, 130, 'rock sand', 0.95, false, 'Quiet and remote. Fish it with a partner.'),
    S('coffeebay', 'Coffee Bay', 'wild', -31.988, 29.154, 135, 'sand rock river', 0.85, true, 'Bay with rocky points at each end.'),
    S('holeinthewall', 'Hole in the Wall', 'wild', -32.041, 29.114, 135, 'rock sand', 0.95, false, 'Gullies and ledges for bream, blacktail and musselcracker.'),
    S('lubanzi', 'Lubanzi', 'wild', -32.075, 29.092, 135, 'sand rock', 0.95, false, 'Remote beach and point.'),
    S('mazeppa', 'Mazeppa Bay', 'wild', -32.478, 28.655, 135, 'rock sand', 1, false, 'Famous for kob and big sharks.'),
    S('keimouth', 'Kei Mouth', 'wild', -32.684, 28.388, 140, 'sand rock river', 1, false, 'Kob at the river mouth.'),
    // Eastern Cape
    S('gonubie', 'Gonubie', 'ec', -32.940, 28.028, 145, 'rock sand river', 0.9, false, 'River mouth, beach and gullies.'),
    S('eastlondon', 'East London (Nahoon)', 'ec', -32.985, 27.954, 140, 'sand rock river', 0.9, false, 'Beach, reef and river mouth.'),
    S('portalfred', 'Port Alfred', 'ec', -33.606, 26.903, 155, 'sand river', 1, false, 'Kowie River mouth and long beaches. Kob mostly November to April.'),
    S('bluewater', 'Bluewater Bay, Gqeberha', 'ec', -33.855, 25.648, 120, 'sand river', 0.75, true, 'Inside Algoa Bay by the Swartkops River.'),
    S('caperecife', 'Cape Recife, Gqeberha', 'ec', -34.026, 25.702, 150, 'rock sand', 0.95, false, 'Reefs on the edge of the bay. Winter south-easter is good for steenbras and musselcracker.'),
    S('bluehorizon', 'Blue Horizon Bay', 'ec', -33.977, 25.130, 185, 'sand', 1, false, 'Wild side beach for kob and bronze whalers. Best with less than 2.5 m of swell.'),
    S('gamtoos', 'Gamtoos Mouth', 'ec', -33.970, 25.046, 170, 'sand river', 1, false, 'River mouth on the open side of the coast.'),
    S('jbay', 'Jeffreys Bay', 'ec', -34.050, 24.928, 120, 'rock sand', 0.8, false, 'Rocks and beach. The point turns the bigger south-westerly swells.'),
    S('stfrancis', 'St Francis Bay', 'ec', -34.170, 24.840, 100, 'sand river', 0.6, true, 'Kromme River mouth gives shelter when the westerly blows.'),
    // Garden Route & Southern Cape
    S('plett', 'Plettenberg Bay', 'garden', -34.058, 23.380, 110, 'sand river', 0.65, true, 'The bay is sheltered by Robberg from south-westerly swell. Robberg itself needs a permit.'),
    S('sedgefield', 'Sedgefield', 'garden', -34.032, 22.800, 175, 'sand rock river', 1, false, 'Open beaches and gullies.'),
    S('mosselbay', 'Mossel Bay', 'garden', -34.182, 22.150, 60, 'rock sand', 0.55, true, 'The bay is protected from south-westerly swell.'),
    S('stilbaai', 'Stilbaai', 'garden', -34.383, 21.428, 140, 'sand rock river', 0.8, true, 'Kob after dark on the surf beaches. Goukou River mouth. Parts are protected, so check.'),
    S('witsand', 'Witsand (Breede River)', 'garden', -34.398, 20.848, 140, 'sand river', 0.85, false, 'Big kob, grunter and garrick by the river mouth.'),
    S('struisbaai', 'Struisbaai', 'garden', -34.800, 20.058, 90, 'sand', 0.6, true, 'Long beach, sheltered from westerly swell.'),
    // False Bay & Overberg
    S('hermanus', 'Hermanus', 'falseb', -34.421, 19.245, 190, 'rock', 0.95, false, 'Rock ledges with deep water. Watch for freak waves.'),
    S('kleinmond', 'Kleinmond', 'falseb', -34.345, 19.030, 200, 'sand rock river', 1, false, 'Kob, steenbras and garrick by the lagoon mouth.'),
    S('gordonsbay', "Gordon's Bay", 'falseb', -34.155, 18.862, 290, 'rock sand', 0.5, true, 'Sheltered from the south-easter. Kob can come on after a north-wester.'),
    S('strand', 'Strand', 'falseb', -34.115, 18.823, 235, 'sand river', 0.6, true, 'Kob from September. A north-wester pushes the coloured water in here.'),
    S('macassar', 'Macassar', 'falseb', -34.080, 18.750, 190, 'sand river', 0.8, false, 'Go in a group. The south-easter pushes coloured water this way.'),
    S('strandfontein', 'Strandfontein', 'falseb', -34.089, 18.553, 180, 'sand', 0.8, false, 'Kob and steenbras after a south-easter has coloured the water.'),
    S('muizenberg', 'Muizenberg', 'falseb', -34.108, 18.475, 150, 'sand', 0.7, false, 'Shallow surf for kob, steenbras and sharks. Shared with surfers.'),
    S('fishhoek', 'Fish Hoek', 'falseb', -34.138, 18.434, 110, 'sand rock', 0.45, true, 'Sheltered kayak launch in the corner of the bay.'),
    S('millers', "Miller's Point", 'falseb', -34.231, 18.476, 90, 'rock', 0.4, true, 'Slipway launch for yellowtail. The south-easter blows straight in. Check the protected zones.'),
    // Cape Peninsula & West Coast
    S('kommetjie', 'Kommetjie', 'west', -34.139, 18.322, 260, 'rock sand', 0.9, false, 'Kelp gullies for galjoen and hottentot.'),
    S('houtbay', 'Hout Bay', 'west', -34.048, 18.352, 200, 'sand rock', 0.55, true, 'Harbour launch. Very strong wind funnels through here in summer.'),
    S('bigbay', 'Big Bay, Blouberg', 'west', -33.794, 18.456, 265, 'sand rock', 0.8, true, 'Rock ledges and a beach launch. The wind gets up on summer afternoons.'),
    S('melkbos', 'Melkbosstrand', 'west', -33.725, 18.440, 260, 'sand rock', 0.9, true, 'Steenbras, kob and blacktail, and galjoen in the gullies.'),
    S('yzerfontein', 'Yzerfontein', 'west', -33.345, 18.150, 220, 'rock sand', 0.7, true, 'Slipway launch, busy in the snoek run.'),
    S('langebaan', 'Langebaan', 'west', -33.090, 18.030, 270, 'sand', 0.15, true, 'Flat lagoon water. White stumpnose in spring. Protected zones, so check first.'),
    S('paternoster', 'Paternoster', 'west', -32.807, 17.893, 300, 'sand rock', 0.75, true, 'Beach launch among the fishing boats.'),
    S('elandsbay', 'Elands Bay', 'west', -32.312, 18.332, 280, 'sand rock', 0.75, true, 'The point gives a little shelter from south-westerly swell.'),
  ];

  const api = { REGIONS, SPOTS };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
