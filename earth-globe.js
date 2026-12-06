/* =========================================================================
   earth-globe.js — שכבת ערים, מדינות, גבולות ובחירת נ.צ. על גלובוס כדוה״א
   ========================================================================= */

/* =========================================================================
   זום עמוק לכדור הארץ + ערים מרכזיות בעולם + בחירת נ.צ. ולחיצה לצלילה
   ========================================================================= */
const WORLD_CITIES_3D = [
  { id: "jerusalem", name: "ירושלים", country: "ישראל", lat: 31.778, lon: 35.235 },
  { id: "tel_aviv", name: "תל אביב", country: "ישראל", lat: 32.085, lon: 34.782 },
  { id: "haifa", name: "חיפה", country: "ישראל", lat: 32.794, lon: 34.990 },
  { id: "eilat", name: "אילת", country: "ישראל", lat: 29.558, lon: 34.952 },
  { id: "cairo", name: "קהיר", country: "מצרים", lat: 30.044, lon: 31.236 },
  { id: "amman", name: "עמאן", country: "ירדן", lat: 31.954, lon: 35.911 },
  { id: "beirut", name: "ביירות", country: "לבנון", lat: 33.894, lon: 35.502 },
  { id: "istanbul", name: "איסטנבול", country: "טורקיה", lat: 41.008, lon: 28.978 },
  { id: "athens", name: "אתונה", country: "יוון", lat: 37.984, lon: 23.728 },
  { id: "rome", name: "רומא", country: "איטליה", lat: 41.903, lon: 12.496 },
  { id: "paris", name: "פריז", country: "צרפת", lat: 48.857, lon: 2.352 },
  { id: "london", name: "לונדון", country: "בריטניה", lat: 51.507, lon: -0.128 },
  { id: "berlin", name: "ברלין", country: "גרמניה", lat: 52.520, lon: 13.405 },
  { id: "madrid", name: "מדריד", country: "ספרד", lat: 40.417, lon: -3.704 },
  { id: "moscow", name: "מוסקבה", country: "רוסיה", lat: 55.756, lon: 37.617 },
  { id: "dubai", name: "דובאי", country: "איחוד האמירויות", lat: 25.205, lon: 55.271 },
  { id: "delhi", name: "ניו דלהי", country: "הודו", lat: 28.614, lon: 77.209 },
  { id: "beijing", name: "בייג'ינג", country: "סין", lat: 39.904, lon: 116.407 },
  { id: "seoul", name: "סיאול", country: "קוריאה הדרומית", lat: 37.567, lon: 126.978 },
  { id: "tokyo", name: "טוקיו", country: "יפן", lat: 35.676, lon: 139.650 },
  { id: "sydney", name: "סידני", country: "אוסטרליה", lat: -33.869, lon: 151.209 },
  { id: "johannesburg", name: "יוהנסבורג", country: "דרום אפריקה", lat: -26.204, lon: 28.047 },
  { id: "newyork", name: "ניו יורק", country: "ארה״ב", lat: 40.713, lon: -74.006 },
  { id: "chicago", name: "שיקגו", country: "ארה״ב", lat: 41.878, lon: -87.630 },
  { id: "los_angeles", name: "לוס אנג'לס", country: "ארה״ב", lat: 34.052, lon: -118.244 },
  { id: "toronto", name: "טורונטו", country: "קנדה", lat: 43.653, lon: -79.383 },
  { id: "mexico_city", name: "מקסיקו סיטי", country: "מקסיקו", lat: 19.433, lon: -99.133 },
  { id: "rio", name: "ריו דה ז'ניירו", country: "ברזיל", lat: -22.907, lon: -43.173 },
  { id: "buenos_aires", name: "בואנוס איירס", country: "ארגנטינה", lat: -34.604, lon: -58.382 }
];

let earthCitiesGroup = null;
let cityPickMarkers = [];
let isEarthCityClickBound = false;

function latLonToEarthLocal(latDeg, lonDeg, r) {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.sin(lat),
    -r * Math.cos(lat) * Math.sin(lon)
  );
}

function buildEarthCitiesOverlay() {
  if (earthCitiesGroup || !threeEarthMesh) return;
  earthCitiesGroup = new THREE.Group();
  const r = 3.215;

  // קווי קואורדינטות עדינים על הגלובוס להכוונה בזום
  const gridMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 });
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 6) pts.push(latLonToEarthLocal(lat, lon, r));
    earthCitiesGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const pts = [];
    for (let lat = -84; lat <= 84; lat += 6) pts.push(latLonToEarthLocal(lat, lon, r));
    earthCitiesGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }

  const dotGeo = new THREE.SphereGeometry(0.032, 8, 8);
  WORLD_CITIES_3D.forEach(city => {
    const pos = latLonToEarthLocal(city.lat, city.lon, r);
    const isSelected = activeLocationKey === city.id;

    const dotMat = new THREE.MeshBasicMaterial({
      color: isSelected ? 0xfbbf24 : 0x38bdf8
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.copy(pos);
    dot.userData = { city };
    earthCitiesGroup.add(dot);

    const label = createHebrewLabelSprite(`${city.name}`, city.country, false);
    label.userData.city = city;
    label.position.copy(pos.clone().multiplyScalar(1.015));
    label.scale.set(0.52, 0.2, 1);
    label.visible = false;
    earthCitiesGroup.add(label);

    cityPickMarkers.push({ city, dot, dotMat, label });
  });

  buildEarthCountriesOverlay(earthCitiesGroup, r);
  threeEarthMesh.add(earthCitiesGroup);
}

const WORLD_COUNTRIES_3D = [
  { name: "ישראל", lat: 31.4, lon: 35.0 },
  { name: "מצרים", lat: 26.8, lon: 30.8 },
  { name: "ערב הסעודית", lat: 24.0, lon: 45.0 },
  { name: "טורקיה", lat: 39.0, lon: 35.2 },
  { name: "איראן", lat: 32.4, lon: 53.7 },
  { name: "צרפת", lat: 46.6, lon: 2.2 },
  { name: "ספרד", lat: 40.4, lon: -3.7 },
  { name: "איטליה", lat: 42.8, lon: 12.6 },
  { name: "גרמניה", lat: 51.2, lon: 10.4 },
  { name: "בריטניה", lat: 54.5, lon: -2.5 },
  { name: "אוקראינה", lat: 49.0, lon: 31.2 },
  { name: "פולין", lat: 52.0, lon: 19.1 },
  { name: "רוסיה", lat: 61.5, lon: 95.0 },
  { name: "סין", lat: 35.8, lon: 104.2 },
  { name: "הודו", lat: 21.0, lon: 78.9 },
  { name: "יפן", lat: 36.2, lon: 138.3 },
  { name: "אינדונזיה", lat: -2.5, lon: 118.0 },
  { name: "אוסטרליה", lat: -25.3, lon: 133.8 },
  { name: "דרום אפריקה", lat: -29.0, lon: 24.0 },
  { name: "מרוקו", lat: 31.8, lon: -7.1 },
  { name: "ניגריה", lat: 9.1, lon: 8.7 },
  { name: "אתיופיה", lat: 9.1, lon: 40.5 },
  { name: "ארה״ב", lat: 39.8, lon: -98.6 },
  { name: "קנדה", lat: 56.1, lon: -106.3 },
  { name: "מקסיקו", lat: 23.6, lon: -102.5 },
  { name: "ברזיל", lat: -14.2, lon: -51.9 },
  { name: "ארגנטינה", lat: -38.4, lon: -63.6 }
];

let countryLabelSprites = [];
let countryBordersLoaded = false;
let countryBordersMesh = null;

function createCountryLabelSprite(name) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.font = "bold 28px 'Assistant', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
  ctx.strokeText(name, 128, 32);
  ctx.fillStyle = "#fde68a";
  ctx.fillText(name, 128, 32);

  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false
    })
  );
}

function buildEarthCountriesOverlay(parentGroup, r) {
  // 1. שמות מדינות מרכזיות בעברית
  WORLD_COUNTRIES_3D.forEach(c => {
    const pos = latLonToEarthLocal(c.lat, c.lon, r * 1.012);
    const sprite = createCountryLabelSprite(c.name);
    sprite.position.copy(pos);
    sprite.visible = false;
    parentGroup.add(sprite);
    countryLabelSprites.push(sprite);
  });

  // 2. קווי גבול של כל המדינות בעולם (נטען פעם אחת מ-world-atlas)
  if (countryBordersLoaded || typeof d3 === "undefined" || typeof topojson === "undefined") return;
  countryBordersLoaded = true;

  d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json").then(data => {
    const mesh = topojson.mesh(data, data.objects.countries);
    const positions = [];
    const borderR = r + 0.002;

    mesh.coordinates.forEach(line => {
      for (let i = 0; i < line.length - 1; i++) {
        const [lon1, lat1] = line[i];
        const [lon2, lat2] = line[i + 1];
        // דילוג על קפיצות בקו התאריך (±180°) כדי שלא יימתח קו לרוחב הכדור
        if (Math.abs(lon1 - lon2) > 90) continue;
        const p1 = latLonToEarthLocal(lat1, lon1, borderR);
        const p2 = latLonToEarthLocal(lat2, lon2, borderR);
        positions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.22
    });
    countryBordersMesh = new THREE.LineSegments(geo, mat);
    countryBordersMesh.visible = false;
    parentGroup.add(countryBordersMesh);
  }).catch(err => {
    console.warn("Country borders failed to load:", err);
  });
}

function refreshSelectedCityVisuals() {
  cityPickMarkers.forEach(({ city, dotMat }) => {
    const active = activeLocationKey === city.id || (activeLocationKey === "bneibrak" && city.id === "tel_aviv");
    dotMat.color.setHex(active ? 0xfbbf24 : 0x38bdf8);
  });
}

function selectCityAndDive(cityOrId, diveImmediately = false) {
  const city = typeof cityOrId === "string"
    ? WORLD_CITIES_3D.find(c => c.id === cityOrId)
    : cityOrId;
  if (!city) return;

  const prevTz = typeof getLocationTimezone === "function"
    ? getLocationTimezone(activeLocationKey, activeDate)
    : 2;

  if (typeof LOCATIONS === "object" && (!LOCATIONS[city.id] || city.id === "custom_pin")) {
    LOCATIONS[city.id] = {
      name: `${city.name} (${city.country})`,
      lat: city.lat,
      lon: city.lon,
      tz: Math.round(city.lon / 15)
    };
  }

  activeLocationKey = city.id;
  if (typeof fetchElevationForLocation === "function") {
    fetchElevationForLocation(city.id);
  }
  const newTz = typeof getLocationTimezone === "function"
    ? getLocationTimezone(activeLocationKey, activeDate)
    : 2;

  activeMinuteOfDay += (newTz - prevTz) * 60;
  while (activeMinuteOfDay < 0) {
    activeMinuteOfDay += 1440;
    activeDate.setDate(activeDate.getDate() - 1);
  }
  while (activeMinuteOfDay >= 1440) {
    activeMinuteOfDay -= 1440;
    activeDate.setDate(activeDate.getDate() + 1);
  }

  const locSelect = document.getElementById("selectLocation");
  if (locSelect) {
    let opt = Array.from(locSelect.options).find(o => o.value === city.id);
    if (!opt) {
      opt = document.createElement("option");
      opt.value = city.id;
      opt.textContent = `${city.name} (${city.country})`;
      locSelect.appendChild(opt);
    }
    locSelect.value = city.id;
  }

  // עדכון השעון, המחוון והתאריך בממשק לשעה המקומית של העיר החדשה
  const slider = document.getElementById("sliderTime");
  const clock = document.getElementById("textClock");
  if (slider) slider.value = Math.floor(activeMinuteOfDay);
  if (clock && typeof formatTime === "function") {
    clock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  refreshSelectedCityVisuals();
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  const statusEl = document.getElementById("earthZoomStatus");
  if (statusEl) {
    statusEl.textContent = `📍 נבחר: ${city.name}, ${city.country} (${city.lat.toFixed(2)}°, ${city.lon.toFixed(2)}°)`;
  }

  if (diveImmediately && typeof switchView === "function") {
    switchView("horizon");
  }
}

function bindEarthGlobeClick() {
  if (isEarthCityClickBound || !threeRenderer || !threeEarthMesh) return;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0, downY = 0;

  const dom = threeRenderer.domElement;
  dom.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  dom.addEventListener("pointerup", (e) => {
    if (isGroundMode || activeView !== "solar") return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, threeCamera);

    // בדיקת לחיצה ישירה על נקודת עיר או על תווית השם שלה
    const cityTargets = [];
    cityPickMarkers.forEach(m => {
      cityTargets.push(m.dot);
      if (m.label && m.label.visible) cityTargets.push(m.label);
    });
    const cityHits = raycaster.intersectObjects(cityTargets, false);
    if (cityHits.length > 0 && cityHits[0].object.userData.city) {
      selectCityAndDive(cityHits[0].object.userData.city, false);
      return;
    }

    // לחיצה על כל נקודה בגלובוס כדור הארץ מחשבת נ.צ. מדויק
    const earthHits = raycaster.intersectObject(threeEarthMesh, false);
    if (earthHits.length > 0) {
      const localPt = threeEarthMesh.worldToLocal(earthHits[0].point.clone()).normalize();
      const latDeg = Math.asin(Math.max(-1, Math.min(1, localPt.y))) * RAD_TO_DEG;
      let lonDeg = Math.atan2(-localPt.z, localPt.x) * RAD_TO_DEG;
      if (lonDeg > 180) lonDeg -= 360;
      if (lonDeg < -180) lonDeg += 360;

      const customCity = {
        id: "custom_pin",
        name: "נקודה שנבחרה",
        country: "גלובוס",
        lat: Number(latDeg.toFixed(2)),
        lon: Number(lonDeg.toFixed(2))
      };
      selectCityAndDive(customCity, false);
    }
  });

  isEarthCityClickBound = true;
}

// עדכון נראות תוויות הערים והמדינות לפי מרחק המצלמה מכדור הארץ
function updateEarthZoomLabels() {
  if (isGroundMode || !threeEarthMesh || !threeCamera) return;

  buildEarthCitiesOverlay();
  bindEarthGlobeClick();

  const earthPos = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(earthPos);
  const camDist = threeCamera.position.distanceTo(earthPos);
  const showCityLabels = camDist < 18.0;

  if (earthCitiesGroup) earthCitiesGroup.visible = camDist < 34.0;
  const distFromSurface = Math.max(0.35, camDist - 3.2);
  const labelW = Math.min(0.62, Math.max(0.11, distFromSurface * 0.11));
  const labelH = labelW * 0.38;

  cityPickMarkers.forEach(({ label }) => {
    label.visible = showCityLabels;
    if (showCityLabels) {
      label.scale.set(labelW, labelH, 1);
    }
  });

  const showCountryLabels = camDist < 26.0;
  const countryW = Math.min(0.75, Math.max(0.16, distFromSurface * 0.13));
  const countryH = countryW * 0.25;
  countryLabelSprites.forEach(sprite => {
    sprite.visible = showCountryLabels;
    if (showCountryLabels) {
      sprite.scale.set(countryW, countryH, 1);
    }
  });

  if (countryBordersMesh) {
    const showBorders = camDist < 18.0;
    countryBordersMesh.visible = showBorders;
    if (showBorders) {
      const t = Math.min(1, Math.max(0, (18.0 - camDist) / 10.0));
      countryBordersMesh.material.opacity = t * 0.24;
    }
  }
}
