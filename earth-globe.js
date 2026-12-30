/* =========================================================================
   earth-globe.js — גלובוס כדוה״א: גבולות, שמות מדינות, סמן מיקום פעיל,
                    זיהוי עיר/מדינה/אוקיינוס בריחוף ובחירת נ.צ. חכמה בזום
   ========================================================================= */

// סף יחס גובה הגלובוס למסך (42% מגובה המסך) לפתיחת זיהוי ריחוף ובחירת מיקום בלחיצה
// עובד באופן אחיד לחלוטין גם בתצוגה נוחה וגם במצב AU אמיתי!
const EARTH_GLOBE_PICK_SCREEN_FRAC = 0.42;

// ערי השלמה נוספות (עמאן, ביירות וכו׳) במידה ואינן במאגר OFFLINE_CITIES_DB
const WORLD_CITIES_3D = [
  { id: "jerusalem", name: "ירושלים", country: "ישראל", lat: 31.778, lon: 35.235, elev: 754 },
  { id: "tel_aviv", name: "תל אביב", country: "ישראל", lat: 32.085, lon: 34.782, elev: 15 },
  { id: "haifa", name: "חיפה", country: "ישראל", lat: 32.794, lon: 34.990, elev: 150 },
  { id: "eilat", name: "אילת", country: "ישראל", lat: 29.558, lon: 34.952, elev: 25 },
  { id: "cairo", name: "קהיר", country: "מצרים", lat: 30.044, lon: 31.236, elev: 23 },
  { id: "amman", name: "עמאן", country: "ירדן", lat: 31.954, lon: 35.911, elev: 770 },
  { id: "beirut", name: "ביירות", country: "לבנון", lat: 33.894, lon: 35.502, elev: 40 },
  { id: "istanbul", name: "איסטנבול", country: "טורקיה", lat: 41.008, lon: 28.978, elev: 40 },
  { id: "athens", name: "אתונה", country: "יוון", lat: 37.984, lon: 23.728, elev: 70 },
  { id: "rome", name: "רומא", country: "איטליה", lat: 41.903, lon: 12.496, elev: 21 },
  { id: "paris", name: "פריז", country: "צרפת", lat: 48.857, lon: 2.352, elev: 35 },
  { id: "london", name: "לונדון", country: "בריטניה", lat: 51.507, lon: -0.128, elev: 11 },
  { id: "berlin", name: "ברלין", country: "גרמניה", lat: 52.520, lon: 13.405, elev: 34 },
  { id: "madrid", name: "מדריד", country: "ספרד", lat: 40.417, lon: -3.704, elev: 667 },
  { id: "moscow", name: "מוסקבה", country: "רוסיה", lat: 55.756, lon: 37.617, elev: 156 },
  { id: "dubai", name: "דובאי", country: "איחוד האמירויות", lat: 25.205, lon: 55.271, elev: 5 },
  { id: "delhi", name: "ניו דלהי", country: "הודו", lat: 28.614, lon: 77.209, elev: 216 },
  { id: "beijing", name: "בייג׳ינג", country: "סין", lat: 39.904, lon: 116.407, elev: 43 },
  { id: "seoul", name: "סיאול", country: "קוריאה הדרומית", lat: 37.567, lon: 126.978, elev: 38 },
  { id: "tokyo", name: "טוקיו", country: "יפן", lat: 35.676, lon: 139.650, elev: 40 },
  { id: "sydney", name: "סידני", country: "אוסטרליה", lat: -33.869, lon: 151.209, elev: 19 },
  { id: "johannesburg", name: "יוהנסבורג", country: "דרום אפריקה", lat: -26.204, lon: 28.047, elev: 1753 },
  { id: "newyork", name: "ניו יורק", country: "ארה״ב", lat: 40.713, lon: -74.006, elev: 10 },
  { id: "chicago", name: "שיקגו", country: "ארה״ב", lat: 41.878, lon: -87.630, elev: 181 },
  { id: "los_angeles", name: "לוס אנג׳לס", country: "ארה״ב", lat: 34.052, lon: -118.244, elev: 89 },
  { id: "toronto", name: "טורונטו", country: "קנדה", lat: 43.653, lon: -79.383, elev: 76 },
  { id: "mexico_city", name: "מקסיקו סיטי", country: "מקסיקו", lat: 19.433, lon: -99.133, elev: 2240 },
  { id: "rio", name: "ריו דה ז׳ניירו", country: "ברזיל", lat: -22.907, lon: -43.173, elev: 11 },
  { id: "buenos_aires", name: "בואנוס איירס", country: "ארגנטינה", lat: -34.604, lon: -58.382, elev: 25 }
];

// שמות מדינות מרכזיות בעברית המוצגים בקביעות על הגלובוס בזום קרוב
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

// מיפוי קודי ISO-3166 מספריים (מתוך world-atlas/countries-110m.json) לקוד Alpha-2 לתרגום אוטומטי לעברית
const ISO_NUM_TO_ALPHA2 = {
  "004":"AF","008":"AL","010":"AQ","012":"DZ","024":"AO","031":"AZ","032":"AR","036":"AU","040":"AT","044":"BS",
  "050":"BD","051":"AM","056":"BE","064":"BT","068":"BO","070":"BA","072":"BW","076":"BR","084":"BZ","090":"SB",
  "096":"BN","100":"BG","104":"MM","108":"BI","112":"BY","116":"KH","120":"CM","124":"CA","140":"CF","144":"LK",
  "148":"TD","152":"CL","156":"CN","158":"TW","170":"CO","178":"CG","180":"CD","188":"CR","191":"HR","192":"CU",
  "196":"CY","203":"CZ","204":"BJ","208":"DK","214":"DO","218":"EC","222":"SV","226":"GQ","231":"ET","232":"ER",
  "233":"EE","238":"FK","242":"FJ","246":"FI","250":"FR","260":"TF","262":"DJ","266":"GA","268":"GE","270":"GM",
  "275":"PS","276":"DE","288":"GH","300":"GR","304":"GL","320":"GT","324":"GN","328":"GY","332":"HT","340":"HN",
  "348":"HU","352":"IS","356":"IN","360":"ID","364":"IR","368":"IQ","372":"IE","376":"IL","380":"IT","384":"CI",
  "388":"JM","392":"JP","398":"KZ","400":"JO","404":"KE","408":"KP","410":"KR","414":"KW","417":"KG","418":"LA",
  "422":"LB","426":"LS","428":"LV","430":"LR","434":"LY","440":"LT","442":"LU","450":"MG","454":"MW","458":"MY",
  "466":"ML","478":"MR","484":"MX","496":"MN","498":"MD","499":"ME","504":"MA","508":"MZ","512":"OM","516":"NA",
  "524":"NP","528":"NL","540":"NC","548":"VU","554":"NZ","558":"NI","562":"NE","566":"NG","578":"NO","586":"PK",
  "591":"PA","598":"PG","600":"PY","604":"PE","608":"PH","616":"PL","620":"PT","624":"GW","626":"TL","630":"PR",
  "634":"QA","642":"RO","643":"RU","646":"RW","682":"SA","686":"SN","688":"RS","694":"SL","703":"SK","704":"VN",
  "705":"SI","706":"SO","710":"ZA","716":"ZW","724":"ES","728":"SS","729":"SD","732":"EH","740":"SR","748":"SZ",
  "752":"SE","756":"CH","760":"SY","762":"TJ","764":"TH","768":"TG","780":"TT","784":"AE","788":"TN","792":"TR",
  "795":"TM","800":"UG","804":"UA","807":"MK","818":"EG","826":"GB","834":"TZ","840":"US","854":"BF","858":"UY",
  "860":"UZ","862":"VE","887":"YE","894":"ZM"
};

const COUNTRY_HEB_OVERRIDES = {
  IL: "ישראל",
  US: "ארה״ב",
  GB: "בריטניה",
  AE: "איחוד האמירויות",
  RU: "רוסיה",
  KR: "קוריאה הדרומית",
  KP: "קוריאה הצפונית",
  CZ: "צ׳כיה",
  CD: "קונגו הדמוקרטית",
  CG: "הרפובליקה של קונגו",
  CF: "הרפובליקה המרכז-אפריקאית",
  PS: "יהודה ושומרון / עזה"
};

let _heRegionDisplayNames = null;
try {
  if (typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function") {
    _heRegionDisplayNames = new Intl.DisplayNames(["he"], { type: "region" });
  }
} catch (e) {}

let earthCitiesGroup = null;
let activeLocationPinMesh = null;
let activeLocationRingMesh = null;
let isEarthCityClickBound = false;
let countryLabelSprites = [];
let countryBordersLoaded = false;
let countryBordersMesh = null;
let earthCountryPolygons = []; // [{ feature, nameHeb, nameEn, minLon, maxLon, minLat, maxLat, wraps }]
let _earthCombinedCitiesCache = null;

const _earthPosTmp = new THREE.Vector3();
const _earthLocalTmp = new THREE.Vector3();

function latLonToEarthLocal(latDeg, lonDeg, r) {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.sin(lat),
    -r * Math.cos(lat) * Math.sin(lon)
  );
}

// חישוב חלק גובה המסך שתופס כדור הארץ (זהה במצב נוח ובמצב AU!)
function getEarthScreenHeightFraction() {
  if (!threeEarthMesh || !threeCamera || isGroundMode) return 0;
  threeEarthMesh.getWorldPosition(_earthPosTmp);
  const camDist = threeCamera.position.distanceTo(_earthPosTmp);
  const earthScale = threeEarthAxialGroup ? threeEarthAxialGroup.scale.x : 1.0;
  const earthWorldR = 3.2 * earthScale;
  if (camDist <= earthWorldR * 1.02) return 2.0;
  const tanHalfFov = Math.tan((threeCamera.fov * 0.5) * DEG_TO_RAD);
  if (tanHalfFov <= 1e-6) return 0;
  const angHalf = Math.asin(Math.min(0.9999, earthWorldR / camDist));
  return Math.tan(angHalf) / tanHalfFov;
}

// האם הגלובוס קרוב וגדול מספיק במסך כדי לאפשר בחירת מיקום בלחיצה וזיהוי מדינה/עיר בריחוף
function isEarthGlobePickReady() {
  if (isGroundMode || activeView !== "solar") return false;
  if (typeof isInterstellarMode !== "undefined" && isInterstellarMode) return false;
  if (typeof isZoomingToTarget !== "undefined" && isZoomingToTarget) return false;
  return getEarthScreenHeightFraction() >= EARTH_GLOBE_PICK_SCREEN_FRAC;
}

function getCombinedEarthCitiesList() {
  if (_earthCombinedCitiesCache) return _earthCombinedCitiesCache;
  const list = [];
  if (typeof OFFLINE_CITIES_DB !== "undefined" && Array.isArray(OFFLINE_CITIES_DB)) {
    for (let i = 0; i < OFFLINE_CITIES_DB.length; i++) {
      const c = OFFLINE_CITIES_DB[i];
      list.push({
        id: `builtin_${c.id}`,
        name: c.name,
        country: c.country,
        lat: c.lat,
        lon: c.lon,
        elev: c.elev,
        tz: c.tz
      });
    }
  }
  // השלמת ערים מ-WORLD_CITIES_3D אם אינן כבר קיימות ברדיוס 25 ק״מ
  for (let i = 0; i < WORLD_CITIES_3D.length; i++) {
    const w = WORLD_CITIES_3D[i];
    const dup = list.some(c => Math.hypot((c.lat - w.lat) * 111.3, (c.lon - w.lon) * 111.3 * Math.cos(w.lat * DEG_TO_RAD)) < 25);
    if (!dup) {
      list.push({
        id: w.id,
        name: w.name,
        country: w.country,
        lat: w.lat,
        lon: w.lon,
        elev: w.elev,
        tz: Math.round(w.lon / 15)
      });
    }
  }
  _earthCombinedCitiesCache = list;
  return list;
}

function getHebrewCountryNameFromFeature(feat) {
  const rawId = feat && feat.id !== undefined ? String(feat.id).padStart(3, "0") : "";
  const alpha2 = ISO_NUM_TO_ALPHA2[rawId] || "";
  if (alpha2 && COUNTRY_HEB_OVERRIDES[alpha2]) return COUNTRY_HEB_OVERRIDES[alpha2];
  if (alpha2 && _heRegionDisplayNames) {
    try {
      const he = _heRegionDisplayNames.of(alpha2);
      if (he && he !== alpha2) return he;
    } catch (e) {}
  }
  return (feat && feat.properties && feat.properties.name) ? feat.properties.name : null;
}

function buildCountryPolygonsIndex(topoData) {
  if (earthCountryPolygons.length || typeof topojson === "undefined" || !topoData?.objects?.countries) return;
  try {
    const fc = topojson.feature(topoData, topoData.objects.countries);
    if (!fc || !Array.isArray(fc.features)) return;
    const out = [];
    for (let i = 0; i < fc.features.length; i++) {
      const feat = fc.features[i];
      if (!feat || !feat.geometry) continue;
      let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
      const scanCoords = (arr) => {
        if (!Array.isArray(arr) || !arr.length) return;
        if (typeof arr[0] === "number") {
          const lo = arr[0], la = arr[1];
          if (lo < minLon) minLon = lo;
          if (lo > maxLon) maxLon = lo;
          if (la < minLat) minLat = la;
          if (la > maxLat) maxLat = la;
        } else {
          for (let k = 0; k < arr.length; k++) scanCoords(arr[k]);
        }
      };
      scanCoords(feat.geometry.coordinates);
      const nameHeb = getHebrewCountryNameFromFeature(feat);
      if (!nameHeb) continue;
      out.push({
        feature: feat,
        nameHeb,
        nameEn: (feat.properties && feat.properties.name) || "",
        minLon, maxLon, minLat, maxLat,
        wraps: (maxLon - minLon) > 180
      });
    }
    earthCountryPolygons = out;
  } catch (e) {}
}

function findCountryAtLatLon(latDeg, lonDeg) {
  if (!earthCountryPolygons.length || typeof d3 === "undefined" || typeof d3.geoContains !== "function") return null;
  const pt = [lonDeg, latDeg];
  for (let i = 0; i < earthCountryPolygons.length; i++) {
    const c = earthCountryPolygons[i];
    if (latDeg < c.minLat - 0.5 || latDeg > c.maxLat + 0.5) continue;
    if (!c.wraps && (lonDeg < c.minLon - 0.5 || lonDeg > c.maxLon + 0.5)) continue;
    try {
      if (d3.geoContains(c.feature, pt)) return c.nameHeb;
    } catch (e) {}
  }
  return null;
}

function getOceanOrSeaHebrew(lat, lon) {
  if (lat > 66.5) return "האוקיינוס הארקטי";
  if (lat < -60.0) return "האוקיינוס הדרומי";
  if (lat >= 30.0 && lat <= 45.8 && lon >= -5.8 && lon <= 36.5) return "הים התיכון";
  if (lat >= 12.5 && lat <= 30.2 && lon >= 32.2 && lon <= 43.8 && (lon - 32.2) < (30.5 - lat) * 0.72 + 4.5) return "ים סוף";
  if (lat >= 23.5 && lat <= 30.5 && lon >= 47.5 && lon <= 56.5) return "המפרץ הפרסי";
  if (lat >= 40.8 && lat <= 47.4 && lon >= 27.3 && lon <= 42.0) return "הים השחור";
  if (lat >= 36.5 && lat <= 47.2 && lon >= 46.5 && lon <= 54.5) return "הים הכספי";
  if (lon >= 20.0 && lon <= 147.0 && lat <= 30.0) return "האוקיינוס ההודי";
  if ((lon >= -70.0 && lon <= 20.0) || (lat > 10.0 && lon >= -98.0 && lon <= -70.0)) return "האוקיינוס האטלנטי";
  return "האוקיינוס השקט";
}

function findNearestEarthCity(latDeg, lonDeg, maxDistKm) {
  const cities = getCombinedEarthCitiesList();
  const cosLat = Math.max(0.08, Math.cos(latDeg * DEG_TO_RAD));
  let best = null;
  let bestKm = maxDistKm;
  for (let i = 0; i < cities.length; i++) {
    const c = cities[i];
    const dLatKm = (c.lat - latDeg) * 111.32;
    if (Math.abs(dLatKm) > bestKm) continue;
    let dLon = c.lon - lonDeg;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLonKm = dLon * 111.32 * cosLat;
    if (Math.abs(dLonKm) > bestKm) continue;
    const dKm = Math.hypot(dLatKm, dLonKm);
    if (dKm < bestKm) {
      bestKm = dKm;
      best = c;
    }
  }
  return best ? { city: best, distKm: bestKm } : null;
}

// פענוח גיאוגרפי מיידי (0ms אופליין) של כל נקודת נ.צ. על כדור הארץ -> עיר / מדינה / ים
function resolveEarthLatLonInfo(latDeg, lonDeg, screenFrac = 0.5) {
  const countryHeb = findCountryAtLatLon(latDeg, lonDeg);
  const landRadiusKm = Math.max(20, Math.min(125, 58 / Math.max(0.35, screenFrac)));
  const seaRadiusKm = Math.min(34, landRadiusKm * 0.42);
  const hitCity = findNearestEarthCity(latDeg, lonDeg, countryHeb ? landRadiusKm : seaRadiusKm);

  if (hitCity) {
    const c = hitCity.city;
    return {
      kind: "city",
      icon: "📍",
      city: c,
      name: c.name,
      country: c.country,
      label: `${c.name}, ${c.country}`,
      lat: latDeg,
      lon: lonDeg
    };
  }
  if (countryHeb) {
    return {
      kind: "country",
      icon: "🌍",
      city: null,
      name: countryHeb,
      country: "",
      label: countryHeb,
      lat: latDeg,
      lon: lonDeg
    };
  }
  const seaHeb = getOceanOrSeaHebrew(latDeg, lonDeg);
  return {
    kind: "ocean",
    icon: "🌊",
    city: null,
    name: seaHeb,
    country: "",
    label: seaHeb,
    lat: latDeg,
    lon: lonDeg
  };
}

function worldPointToEarthLatLon(worldPoint) {
  if (!threeEarthMesh || !worldPoint) return null;
  _earthLocalTmp.copy(worldPoint);
  threeEarthMesh.worldToLocal(_earthLocalTmp).normalize();
  const latDeg = Math.asin(Math.max(-1, Math.min(1, _earthLocalTmp.y))) * RAD_TO_DEG;
  let lonDeg = Math.atan2(-_earthLocalTmp.z, _earthLocalTmp.x) * RAD_TO_DEG;
  if (lonDeg > 180) lonDeg -= 360;
  if (lonDeg < -180) lonDeg += 360;
  return { latDeg, lonDeg };
}

// בועת ריחוף חיה על הגלובוס (מופעלת ע״י sky-stars.js כשהגלובוס קרוב וממלא את המסך)
function getEarthGlobeHoverLabel(worldPoint) {
  if (!isEarthGlobePickReady()) return null;
  const ll = worldPointToEarthLatLon(worldPoint);
  if (!ll) return null;
  const frac = getEarthScreenHeightFraction();
  const info = resolveEarthLatLonInfo(ll.latDeg, ll.lonDeg, frac);
  const latStr = ll.latDeg.toFixed(2);
  const lonStr = ll.lonDeg.toFixed(2);
  return `${info.icon} ${info.label} (${latStr}°, ${lonStr}°)`;
}

function buildEarthCitiesOverlay() {
  if (earthCitiesGroup || !threeEarthMesh) return;
  earthCitiesGroup = new THREE.Group();
  const rSurface = 3.2022; // צמוד כמעט לחלוטין לפני השטח (3.2) ומתחת לשכבת העננים (3.210) — ללא ריחוף!

  // סמן יחיד ונקי בצבע זהב עבור המיקום הפעיל כרגע (צמוד לפני השטח)
  activeLocationPinMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  earthCitiesGroup.add(activeLocationPinMesh);

  activeLocationRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.036, 0.056, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
  );
  earthCitiesGroup.add(activeLocationRingMesh);

  buildEarthCountriesOverlay(earthCitiesGroup, rSurface);
  threeEarthMesh.add(earthCitiesGroup);
  refreshSelectedCityVisuals();
}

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
  // 1. שמות מדינות מרכזיות בעברית (קבועים על הגלובוס בזום קרוב, צמודים יותר לפני השטח)
  WORLD_COUNTRIES_3D.forEach(c => {
    const pos = latLonToEarthLocal(c.lat, c.lon, 3.212);
    const sprite = createCountryLabelSprite(c.name);
    sprite.position.copy(pos);
    sprite.visible = false;
    parentGroup.add(sprite);
    countryLabelSprites.push(sprite);
  });

  // 2. קווי גבול ופוליגונים של כל ~177 מדינות העולם (נטען פעם אחת מ-world-atlas + מטמון sw.js)
  if (countryBordersLoaded || typeof d3 === "undefined" || typeof topojson === "undefined") return;
  countryBordersLoaded = true;

  d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json").then(data => {
    buildCountryPolygonsIndex(data);

    const mesh = topojson.mesh(data, data.objects.countries);
    const positions = [];
    const borderR = r; // 3.2022 — צמוד ישירות לפני השטח!

    mesh.coordinates.forEach(line => {
      for (let i = 0; i < line.length - 1; i++) {
        const [lon1, lat1] = line[i];
        const [lon2, lat2] = line[i + 1];
        if (Math.abs(lon1 - lon2) > 90) continue;
        // חלוקת מקטעי גבול ארוכים (> 1.5°) לקשתות עדינות כדי שלא ישקעו לתוך הכדור כשהגבול צמוד לפני השטח
        const segDeg = Math.hypot(lon2 - lon1, lat2 - lat1);
        const steps = Math.max(1, Math.ceil(segDeg / 1.5));
        let prev = latLonToEarthLocal(lat1, lon1, borderR);
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          const cur = latLonToEarthLocal(lat1 + (lat2 - lat1) * f, lon1 + (lon2 - lon1) * f, borderR);
          positions.push(prev.x, prev.y, prev.z, cur.x, cur.y, cur.z);
          prev = cur;
        }
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.24
    });
    countryBordersMesh = new THREE.LineSegments(geo, mat);
    countryBordersMesh.visible = false;
    parentGroup.add(countryBordersMesh);
  }).catch(err => {
    console.warn("Country borders failed to load:", err);
  });
}

function refreshSelectedCityVisuals() {
  if (!activeLocationPinMesh || typeof LOCATIONS === "undefined") return;
  const loc = LOCATIONS[activeLocationKey];
  if (!loc || typeof loc.lat !== "number" || typeof loc.lon !== "number") return;
  const pos = latLonToEarthLocal(loc.lat, loc.lon, 3.2042);
  activeLocationPinMesh.position.copy(pos);
  if (activeLocationRingMesh) {
    activeLocationRingMesh.position.copy(pos).multiplyScalar(1.0005);
    activeLocationRingMesh.lookAt(pos.clone().multiplyScalar(2.0));
  }
}

function selectCityAndDive(cityOrId, diveImmediately = false) {
  const city = typeof cityOrId === "string"
    ? WORLD_CITIES_3D.find(c => c.id === cityOrId)
    : cityOrId;
  if (!city) return;

  const prevTz = typeof getLocationTimezone === "function"
    ? getLocationTimezone(activeLocationKey, activeDate)
    : 2;

  const displayLocName = city.country && city.country !== "ישראל" && city.country !== "גלובוס"
    ? `${city.name} (${city.country})`
    : city.name;

  if (typeof LOCATIONS === "object" && (!LOCATIONS[city.id] || city.id === "custom_pin")) {
    LOCATIONS[city.id] = {
      name: displayLocName,
      lat: city.lat,
      lon: city.lon,
      tz: typeof city.tz === "number" ? city.tz : Math.round(city.lon / 15),
      elevation: typeof city.elev === "number" ? Math.round(city.elev) : undefined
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
      locSelect.appendChild(opt);
    }
    opt.textContent = LOCATIONS[city.id] ? LOCATIONS[city.id].name : displayLocName;
    locSelect.value = city.id;
  }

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

  if (typeof updateHeaderCityBadge === "function") {
    updateHeaderCityBadge();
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
    if (e.button === 2) return;
    // בחירת מיקום בלחיצה פעילה רק כשהגלובוס כבר קרוב וממלא את המסך!
    // לפני כן, לחיצה על כדור הארץ רק תמקד ותקרב אליו דרך onPlanetPointerUp
    if (!isEarthGlobePickReady()) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, threeCamera);

    const earthHits = raycaster.intersectObject(threeEarthMesh, false);
    if (earthHits.length > 0) {
      const ll = worldPointToEarthLatLon(earthHits[0].point);
      if (!ll) return;
      const frac = getEarthScreenHeightFraction();
      const info = resolveEarthLatLonInfo(ll.latDeg, ll.lonDeg, frac);

      if (info.kind === "city" && info.city) {
        selectCityAndDive({
          id: info.city.id,
          name: info.city.name,
          country: info.city.country,
          lat: Number(info.city.lat.toFixed(4)),
          lon: Number(info.city.lon.toFixed(4)),
          elev: info.city.elev,
          tz: info.city.tz
        }, false);
      } else {
        selectCityAndDive({
          id: "custom_pin",
          name: info.name,
          country: "",
          lat: Number(ll.latDeg.toFixed(2)),
          lon: Number(ll.lonDeg.toFixed(2))
        }, false);
      }
    }
  });

  isEarthCityClickBound = true;
}

// עדכון נראות גבולות המדינות, שמות המדינות הקבועים וסמן המיקום הפעיל (מותאם גם לתצוגה נוחה וגם ל-AU!)
function updateEarthZoomLabels() {
  if (isGroundMode || !threeEarthMesh || !threeCamera) return;
  if (typeof isInterstellarMode !== "undefined" && isInterstellarMode) {
    if (earthCitiesGroup) earthCitiesGroup.visible = false;
    return;
  }

  buildEarthCitiesOverlay();
  bindEarthGlobeClick();

  threeEarthMesh.getWorldPosition(_earthPosTmp);
  const camDist = threeCamera.position.distanceTo(_earthPosTmp);
  const earthScale = threeEarthAxialGroup ? Math.max(1e-6, threeEarthAxialGroup.scale.x) : 1.0;
  const distLocal = camDist / earthScale; // מרחק במרחב המקומי של הגלובוס (רדיוס 3.2 — זהה לנוחה ול-AU!)
  const screenFrac = getEarthScreenHeightFraction();

  if (earthCitiesGroup) {
    earthCitiesGroup.visible = screenFrac > 0.20;
  }
  if (!earthCitiesGroup || !earthCitiesGroup.visible) return;

  const distFromSurface = Math.max(0.35, distLocal - 3.2);

  // סמן המיקום הפעיל (גודל קריא ועדין בכל רמת זום)
  if (activeLocationPinMesh) {
    const pinScale = Math.max(0.42, Math.min(1.35, distFromSurface * 0.14));
    activeLocationPinMesh.scale.setScalar(pinScale);
    if (activeLocationRingMesh) activeLocationRingMesh.scale.setScalar(pinScale);
  }

  // שמות המדינות הקבועים בעברית
  const showCountryLabels = screenFrac > 0.27;
  const countryW = Math.min(0.75, Math.max(0.16, distFromSurface * 0.13));
  const countryH = countryW * 0.25;
  countryLabelSprites.forEach(sprite => {
    sprite.visible = showCountryLabels;
    if (showCountryLabels) {
      sprite.scale.set(countryW, countryH, 1);
    }
  });

  // קווי גבולות המדינות — נכנסים ברכות לקראת סף בחירת המיקום
  if (countryBordersMesh) {
    const showBorders = screenFrac > 0.34;
    countryBordersMesh.visible = showBorders;
    if (showBorders) {
      const t = Math.min(1, Math.max(0, (screenFrac - 0.34) / 0.32));
      countryBordersMesh.material.opacity = t * 0.26;
    }
  }
}
