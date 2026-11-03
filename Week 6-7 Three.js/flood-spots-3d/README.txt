Flood Spots 3D - Three.js

Files
  index.html      the app (Three.js loads from the jsDelivr CDN)
  sensors.json    FloodNet sensors: location, flood counts and typical depth per rain level
  boroughs.json   borough outlines (meters from -73.95, 40.70)
  tiles/          all 1,082,407 NYC buildings in 184 tiles of 2.5 km (base64 binary)
  make_tiles.py   rebuilds tiles/ from the Building Footprints shapefile

Run it
  Browsers block loading data files from a double-clicked HTML file, so use a local web server:
    python -m http.server 8000      then open http://localhost:8000
  or VS Code's "Live Server" extension. To put it online, upload the whole folder to
  GitHub Pages, Netlify or any static host.

Controls
  Drag = rotate, scroll = zoom, right-drag = move, click a circle for details.
