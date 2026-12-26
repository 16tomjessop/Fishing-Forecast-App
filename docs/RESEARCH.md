# What matters for fishing the sea, and how the app uses it

Researched in December 2026. **How sure** says how solid each point is. Most of it is experienced anglers agreeing with each other, not measurement. The numbers in the code are starting points to correct against what happens on the beach.

## Is swell useful beyond the kayak launch?

Yes, in four ways.

1. **It feeds the fish.** Medium, broken "working" water stirs up food and gives cover. For kob and white steenbras a False Bay columnist suggests 1.2 to 1.8 m, with 2.5 m and more suiting galjoen and musselcracker instead ([District Mail](https://novanews.co.za/districtmailhelderberg/angling-column-kob-like-the-ginger-beer-water-20230628/)). Bronze bream feed hardest when the sea is up ([onWater](https://www.onwaterapp.com/za/species/bronze-bream-za)). Couta and yellowtail prefer it calm ([BaitLine](https://baitline.co.za/fishing-guide/king-mackerel/)).
2. **It colours the water**, along with rain and onshore wind.
3. **The change matters.** Around Gqeberha, anglers rate kob highly about three days after a heavy south-westerly gale, once the swell settles ([Sealine](https://sealine.co.za/threads/ideal-wind-directions-for-ec-area-edibles.23160/)).
4. **It decides whether the rocks are safe.** Long lulls can hide much bigger sets ([Bureau of Meteorology](https://www.bom.gov.au/weather-and-climate/specialised-forecasts-and-observations/coasts-and-oceans/marine-weather-safety/rock-fishing-safety)).

## The weather, factor by factor

| Factor | Off the beach | On the kayak | How sure |
|---|---|---|---|
| Wind speed | Casting and holding bottom. Many anglers stop near 25 km/h ([Sealine](https://sealine.co.za/threads/ideal-wind-directions-for-ec-area-edibles.23160/)). | The main limit after surf. Beginners cope to about 10 knots (19 km/h), novices struggle at 11 to 16 knots ([American Canoe Association](https://americancanoe.org/wp-content/uploads/2025/06/Beaufort-Scale-for-Paddlers.pdf)). One kayak guide stays off the ocean over 13 knots (24 km/h) ([Bending Branches](https://bendingbranches.com/blogs/resources/kayak-fishing-safety-on-the-ocean-swell-and-wind)). | Good |
| Wind direction | Offshore helps casting. What it does to the fish depends on the coast, see below. | An offshore wind can blow a kayak out to sea, so it gets a stricter limit. | Good for safety, fair for fish |
| Swell height and period | As above. | Period counts as much as height. The app turns both into a breaking height using Komar and Gaughan's formula. | Good |
| Tide | A pushing tide suits most species. | Avoid big spring highs on steep beaches, where the shorebreak is heavy ([Angler Publications](https://www.anglerpublications.co.za/?p=5667)). | Fair |
| Light | Dawn and dusk for shad, garrick and gamefish, night for kob. | First light, and before the sea breeze. | Good |
| Water temperature | Each fish has a comfortable range, and sharp drops put them off. | The same. Couta like it over about 22 to 23°C ([The Sardine](https://thesardine.co.za/big-couta-time-in-kzn-2026)). | Good |
| Water colour | Kob like it dirty. In lab trials very young dusky kob spent about 70 to 80% of their time in the cloudy side ([Frontiers in Marine Science](https://www.frontiersin.org/articles/10.3389/fmars.2022.953607)). | Gamefish like clean water or the edge of it. | Fair |
| Rain | Rivers push out coloured water, good for kob. Hard on garrick and grunter. | Poor visibility. | Fair |
| Barometer | Popular belief says a falling glass is best. A long bass study found no direct link, and a fish changing depth by a foot or two feels as much pressure change as most weather brings ([In-Fisherman](https://www.in-fisherman.com/editorial/barometric-pressure-and-bass/153689)). | The same. | Weak, so it is 8% of the beach rating for the day |
| Lightning | Leave. | Leave. | Certain |

## The days before, by coast

| Coast | What anglers report | Source |
|---|---|---|
| KZN | Two or three days of north-easter brings sharks and rays. Edible fish bite better after a south-wester. | [Zululand Observer](https://www.citizen.co.za/zululand-observer/sports-news/2026/01/06/the-answer-is-blowing-in-the-wind/) |
| KZN gamefish | A strong north-easter pushed warm water down the coast and switched them on. | [IOL](https://iol.co.za/thepost/sport/2026-03-18-gamefish-heat-up-as-north-easterly-winds-flip-the-switch/) |
| Eastern Cape | Elf and musselcracker two days after a moderate south-wester. Three or more days of south-easter cools the water 2 to 3°C and suits sharks. | [Sealine](https://sealine.co.za/threads/ideal-wind-directions-for-ec-area-edibles.23160/), [The Herald](https://www.pressreader.com/south-africa/the-herald-south-africa/20171208/282402694719702) |
| False Bay | A south-easter colours the northern beaches (Strandfontein to Macassar) and cleans up Strand. A north-wester does the opposite. | [District Mail](https://novanews.co.za/districtmailhelderberg/angling-column-kob-like-the-ginger-beer-water-20230628/), [Cape Fishing Map](https://capefishingmap.co.za/guides/best-fishing-spots-cape-town/) |
| Cape, galjoen | White, foamy water after a cold front. | [Cape Fishing Map](https://capefishingmap.co.za/fish/galjoen/) |

**Where sources disagree.** The Zululand Observer says a north-easter cools KZN water and IOL says it brings warm water. Both can happen, so the app only gives gamefish the bonus when the forecast water temperature is holding up.

## Seasons

The month-by-month bars live in `js/species.js`. Main sources:

- Species pages on [BaitLine](https://baitline.co.za/fishing-guide/), and the ORI [queen mackerel fact sheet](https://saambr.org.za/wp-content/uploads/2023/03/ORI-Fish-Fact-Queen-Mackerel-ZC-LB.pdf).
- KZN: [ECR season guide](https://ecr.co.za/east-coast-breakfast/where-to-fish-kzn-season-guide), [ShowMe North Coast](https://showme.co.za/fishing-on-the-north-coast-kwazulu-natal/).
- Eastern Cape and Wild Coast: [FishingHQ](https://fishinghq.app/regions/coast-eastern-cape-and-wild-coast), [Hole in the Wall](https://www.hole-in-the-wall.co.za/fishing).
- Garden Route: [Stilbaai](https://gardenroutefishing.co.za/town/stilbaai), [Plettenberg Bay](https://gardenroutefishing.co.za/town/plettenberg-bay), [St Francis Bay](https://gardenroutefishing.co.za/town/st-francis-bay).
- False Bay: [Angler Publications](https://www.anglerpublications.co.za/fishing/2022/02/where-to-fish-part-3/).

**Judgement calls.** Sources give a few peak months and rarely all twelve, so the months in between are filled in by reasoning. The weakest are sharks and rays outside KZN, hottentot, white stumpnose, and most Wild Coast entries.

## Bazley Beach

Set up for shad off the beach, so shad always has its own line on Home. What may bite lists fish from most to least likely, with no fish pinned. Local guides list shad, kob and garrick as its winter fish, with stumpnose and flatfish in summer ([ShowMe](https://showme.co.za/tourism/fishing-at-bazley-and-ifafa-beach/)), and shad off Ndesingane, the point to the north ([KZN fishing hotspots](https://kznnorthhappenings.co.za/fishinghotspots.htm)). None of them gives wind, swell or tide, so the app uses its general shad settings: first and last light, a light wind and 0.8 to 2 m of working water. The position comes from [WikiFish](https://www.wikifish.co.za/destinations/bazely-high-rock-south-coast).

## The underwater map

No free survey covers the bottom close to the beach along this coast, so the map uses what can be measured from outside. It does not change the ratings.

- **Where waves break.** Waves break over shallow ground. The map counts how often each 10 m square is white water over 37 to 126 clear Sentinel-2 passes from 2024 to 2026. Yellow is most often. An orange gap inside the yellow breaks less, so it is usually deeper. Because it is an average, it shows banks, ledges and gullies that stay put, not this week's sandbank.
- **The bottom itself.** Fine light and dark detail is averaged over two separate halves of the calmest passes, and drawn only where the halves agree. Reef and sand look the same in both. Silt and glint do not. Clear spots such as Kommetjie, Cape Recife, Langebaan and Sodwana show a lot, and most of KZN shows little. Pale as sand and dark as reef, weed or kelp is the usual reading, not a checked one. Comparing light and dark in clear Sentinel-2 passes has placed sandbars to within about 7 m on surveyed beaches ([Remote Sensing](https://www.mdpi.com/2072-4292/18/1/132)), but nothing here has been checked against a survey.
- **Depth further out.** The GEBCO 2026 grid, one value every 450 m or so. It does pick up Aliwal Shoal, Protea Banks and Seal Island. It reads about 19 to 20 m over Aliwal Shoal, whose top is [about 6 m down](https://en.wikipedia.org/wiki/Aliwal_Shoal), so it flattens reefs. It is unreliable near land, so no depth line is drawn within 900 m of the shore. "High ground" stands at least 5 m above the seabed around it. Marks caused by a misplaced shoreline in the grid (Cape Recife, Hole in the Wall, Lubanzi, Mazeppa Bay) were taken out by eye.

## The kayak call

| | Fine up to / no above |
|---|---|
| Surf breaking on the beach | 1.0 m / 1.5 m |
| Sea behind the backline | 1.5 m / 2.0 m |
| Wind | 18 / 25 km/h |
| Gusts | 30 / 40 km/h |
| Offshore wind | 13 / 20 km/h |

Between the two numbers it says "Only with care". The wind and sea limits sit near the published advice above. **The surf limits are the app's own**, because no South African source gave a figure. For comparison, the Australian Bureau of Meteorology tells novice paddlers to stay under 0.5 m waves ([source](https://www.bom.gov.au/weather-and-climate/specialised-forecasts-and-observations/coasts-and-oceans/marine-weather-safety/water-sports-safety)).

A launch window counts only if every hour of a three hour trip passes and it is daylight throughout. If any reading is missing, or the forecast is over a day old, the app says "Can't say".

The pressure graph on each spot page shows where the day sits between one high or low and the next. It uses a 24 hour average, because the barometer also rises and falls a little twice a day, and ignores swings under 2 hPa. It is there to show a front coming. It does not change the ratings.

Tide heights read like a South African tide table, in metres above chart datum. The model gives the tide from sea level, so its own 13 day average is set to the mean level that the SA Navy Hydrographic Office lists for the nearest port ([tide tables](https://www.sanho.co.za/tides/Forward%202025.pdf)). For Durban on 26 December 2026 this gave 2.0, 0.3 and 2.0 m, against a published 1.98, 0.33 and 1.95 m, with the model turning 24 to 32 minutes earlier ([Tide-Forecast](https://www.tide-forecast.com/locations/Durban-South-Africa/tides/latest)).

## How the ratings are pitched

Every day has a dawn and a pushing tide, so those choose the best hours but do not lift the day's rating. The day is rated on what changes: wind, sea, rain and pressure, and for fish the water and the days before as well. The bands were set against live forecasts for 13 spots over seven days, on 25 December 2026, so that "Very good" stays the exception. They compare days with each other. They are not odds of catching something.

## Rules

Limits come from the [SAAMBR and ORI list](https://saambr.org.za/wp-content/uploads/2023/03/Linefishing-regs-for-the-smart-phone-interactive.pdf), whose footnote points to the 2017/18 brochure. No newer official list turned up, so **check with DFFE before keeping fish**. Kob uses the stricter shore limit even from a kayak. Emergency numbers were [published by EWN in September 2026](https://www.ewn.co.za/2026/09/22/nsri-urges-safety-prioritisation-after-uptick-in-coastline-rescue-incidents).
