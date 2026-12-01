// Sun Scout — export building heights for one city from Google Open Buildings.
//
// HOW TO USE (about 10 minutes of clicking, then Google does the work):
// 1. Open https://code.earthengine.google.com and sign in (free for non-commercial use; register if asked).
// 2. Paste this whole file into the middle panel and press "Run".
// 3. Open the "Tasks" tab on the right and press "RUN" next to the export. It saves a CSV to your Google Drive.
//    (A big city can take 30–90 minutes.)
// 4. Send that CSV to Claude, or run: python3 tools/make_height_tiles.py <file.csv>
//
// Data: Open Buildings V3 footprints + Open Buildings 2.5D Temporal (2023) heights, Google Research, CC BY 4.0.

// ── Pick your city: change CITY to one of the names below, or add your own box [west, south, east, north] ──
var CITIES = {
  chennai:   [80.10, 12.85, 80.33, 13.23],
  mumbai:    [72.77, 18.89, 73.03, 19.28],
  bengaluru: [77.45, 12.83, 77.78, 13.14],
  hyderabad: [78.30, 17.27, 78.62, 17.56],
  delhi:     [76.95, 28.45, 77.35, 28.80]
};
var CITY = 'chennai';

var box = ee.Geometry.Rectangle(CITIES[CITY]);
Map.centerObject(box, 11);

// building heights (metres) for 2023, the latest year in the dataset
var heights = ee.ImageCollection('GOOGLE/Research/open-buildings-temporal/v1')
  .filterBounds(box)
  .filterDate('2023-01-01', '2024-01-01')
  .mosaic()
  .select('building_height');

// building footprints, keeping only confident detections
var buildings = ee.FeatureCollection('GOOGLE/Research/open-buildings/v3/polygons')
  .filterBounds(box)
  .filter(ee.Filter.gte('confidence', 0.7));

// height near the top of each footprint (90th percentile); the middle value is dragged down by the edges
var withH = heights.reduceRegions({
  collection: buildings,
  reducer: ee.Reducer.percentile([90]),
  scale: 4,
  tileScale: 4
}).filter(ee.Filter.notNull(['p90']))
  .map(function (f) {
    var c = f.geometry().centroid(1).coordinates();   // footprint centre (lng, lat)
    return ee.Feature(null, {
      lat: c.get(1),
      lng: c.get(0),
      h: ee.Number(f.get('p90')).multiply(10).round().divide(10),
      a: ee.Number(f.get('area_in_meters')).round()          // footprint area, to draw buildings the map is missing
    });
  });

Map.addLayer(heights.updateMask(heights.gt(2)), { min: 0, max: 40, palette: ['ffffcc', 'fd8d3c', 'bd0026'] }, 'building height (m)');
print('Buildings to export (approx):', buildings.size());

Export.table.toDrive({
  collection: withH,
  description: 'sunscout_heights_' + CITY,
  fileFormat: 'CSV',
  selectors: ['lat', 'lng', 'h', 'a']
});
