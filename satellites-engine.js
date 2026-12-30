/* =========================================================================
   satellites-engine.js — מנוע לוויינים מתקדם למבט האופק (SGP4 • תואם סטלריום)
   • פועל אך ורק במבט האופק (ללא תצוגה במבט החלל / גלובוס)
   • קטלוג CelesTrak מלא (כולל כל אלפי לווייני סטארלינק, GEO, GPS, מזג אוויר
     ובהירים/תחנות חלל) + שליפת כל מספר NORAD לפי דרישה בחיפוש
   • סינון בהירות פיזיקלי אמיתי (גודל בסיס stdMag + מרחק אלכסוני + זווית פאזה
     למברטיאנית + הכחדה אטמוספרית + הסתרה בצל כדוה״א) מול סף הזום currentStarMagLimit
     — מונע הצפת שמיים וחושף לוויינים חלשים בהדרגה בזום בדיוק כמו סטלריום!
   • פרופגציה דו-שכבתית (Active/Background Batching) ל-60fps חלק גם עם 10,000+ לוויינים
   • הקרנת 48-ביט RTE + 6 מודלים תלת-ממדיים מפורטים בזום עמוק + מטמון Cache API לאופליין
   ========================================================================= */

let showSatellitesLayer = true;
let showSatelliteOrbits = false;
let showSatelliteLabels = false;
let satellitesRuntime = [];
let satellitesByNorad = new Map();
let satellitesHorizonGroup = null;
let satellitesPointsMesh = null;
let satellitesPointsMat = null;
let satellitesArcsLine = null;
let satellitesInitialized = false;
let satellitesUiInitialized = false;
let satellitesTleVersion = 1;

const SAT_MAX_POINTS = 2600;       // מקסימום נקודות מעל האופק בו-זמנית (גם מתוך 10,000+ סטארלינק, רק ~450 מעל האופק)
const SAT_MAX_RUNTIME = 16000;     // קיבולת מלאה לכל הקטלוג של CelesTrak ללא חיתוך
const SAT_TLE_CACHE_NAME = "solar-sim-sat-tle-v1";
const SAT_TLE_CACHE_KEY = "solarSimSatTleCacheV3";
const SAT_TLE_TTL_MS = 3 * 3600 * 1000; // רענון אוטומטי מ-CelesTrak כל 3 שעות + שמירה מלאה לאופליין

const SATELLITE_GROUPS_META = {
  bright:   { label: "בהירים ותחנות חלל", color: 0x38bdf8, defaultOn: true,  cap: 650   },
  weather:  { label: "מזג אוויר (NOAA)",   color: 0x60a5fa, defaultOn: false, cap: 250   },
  gps:      { label: "ניווט (GPS)",        color: 0xfbbf24, defaultOn: false, cap: 120   },
  geo:      { label: "גיאוסטציונריים (GEO)", color: 0xc084fc, defaultOn: false, cap: 1200  },
  starlink: { label: "סטארלינק (Starlink)", color: 0xe2e8f0, defaultOn: false, cap: 14000 },
  custom:   { label: "שליפת NORAD אישית",  color: 0x2dd4bf, defaultOn: true,  cap: 200   }
};

const satelliteGroupState = {
  bright: true,
  weather: false,
  gps: false,
  geo: false,
  starlink: false,
  custom: true
};

const satelliteGroupFetched = new Set();
const satelliteGroupFetching = new Set();
let satLastTleUpdateMs = 0;
let satLastArcBuildMs = 0;
let satLastArcKey = "";
let satPassCache = new Map();

// ניהול פרופגציה דו-שכבתית (60fps עם 10,000+ לוויינים)
let satActiveIndices = [];
let satBgCursor = 0;
let satLastFullSweepKey = "";
let satLastPropUtcMs = 0;

// שמות עבריים ובהירות תקנית (stdMag במרחק 1,000 ק״מ ובפאזת 90° — תואם נוסחת סטלריום/מולצ׳ן)
const SATELLITES_KNOWN_META = {
  "25544": { id: "iss", heb: "תחנת החלל הבינלאומית (ISS)", shortHeb: "ISS", stdMag: -1.3, spanM: 109.0, modelType: "iss", color: 0x38bdf8, isStation: true },
  "48274": { id: "css", heb: "תחנת החלל טיאנגונג", shortHeb: "טיאנגונג", stdMag: -0.2, spanM: 55.0, modelType: "css", color: 0x34d399, isStation: true },
  "20580": { id: "hst", heb: "טלסקופ החלל האבל", shortHeb: "האבל", stdMag: 2.2, spanM: 13.2, modelType: "hst", color: 0xfbbf24, isStation: true },
  "25994": { heb: "לוויין המחקר טרה (Terra)", shortHeb: "Terra", stdMag: 3.3, spanM: 6.8, modelType: "solar_sat" },
  "27424": { heb: "לוויין המחקר אקווה (Aqua)", shortHeb: "Aqua", stdMag: 3.4, spanM: 6.5, modelType: "solar_sat" },
  "27386": { heb: "אנביסאט (Envisat)", shortHeb: "Envisat", stdMag: 2.6, spanM: 10.5, modelType: "solar_sat" },
  "16908": { heb: "אג׳יסאי (Ajisai)", shortHeb: "Ajisai", stdMag: 2.3, spanM: 2.2, modelType: "solar_sat" },
  "37849": { heb: "סואומי NPP", shortHeb: "Suomi NPP", stdMag: 3.6, spanM: 5.8, modelType: "solar_sat" },
  "39084": { heb: "לנדסאט 8 (Landsat 8)", shortHeb: "Landsat 8", stdMag: 3.7, spanM: 5.6, modelType: "solar_sat" },
  "49260": { heb: "לנדסאט 9 (Landsat 9)", shortHeb: "Landsat 9", stdMag: 3.7, spanM: 5.6, modelType: "solar_sat" },
  "40697": { heb: "סנטינל 2A (Sentinel-2A)", shortHeb: "Sentinel-2A", stdMag: 3.5, spanM: 5.2, modelType: "solar_sat" },
  "42063": { heb: "סנטינל 2B (Sentinel-2B)", shortHeb: "Sentinel-2B", stdMag: 3.5, spanM: 5.2, modelType: "solar_sat" },
  "33053": { heb: "טלסקופ הגמא פרמי (Fermi)", shortHeb: "Fermi", stdMag: 4.1, spanM: 4.5, modelType: "solar_sat" },
  "32794": { heb: "לוויין תקשורת עמוס 3 (Amos-3)", shortHeb: "עמוס 3", stdMag: 4.2, spanM: 22.0, modelType: "comm_dish" },
  "39237": { heb: "לוויין תקשורת עמוס 4 (Amos-4)", shortHeb: "עמוס 4", stdMag: 4.1, spanM: 24.0, modelType: "comm_dish" },
  "44476": { heb: "לוויין תקשורת עמוס 17 (Amos-17)", shortHeb: "עמוס 17", stdMag: 4.0, spanM: 26.0, modelType: "comm_dish" },
  "54048": { heb: "הוטבירד 13F (Hotbird)", shortHeb: "Hotbird 13F", stdMag: 4.0, spanM: 28.0, modelType: "comm_dish" }
};

const SATELLITES_FALLBACK_CATALOG = [
  {"norad": "25544", "heb": "תחנת החלל הבינלאומית (ISS)", "shortHeb": "ISS", "eng": "ISS (ZARYA)", "group": "bright", "mag": -3.2, "spanM": 109.0, "modelType": "iss", "l1": "1 25544U 98067A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 25544  51.6416 142.3850 0000421 118.4200 241.7300 15.49815234532101"},
  {"norad": "48274", "heb": "תחנת החלל טיאנגונג", "shortHeb": "טיאנגונג", "eng": "CSS (TIANHE)", "group": "bright", "mag": -1.8, "spanM": 55.0, "modelType": "css", "l1": "1 48274U 21035A   26360.50000000  .00001850  00000-0  28500-4 0  9991", "l2": "2 48274  41.4730  86.4100 0000512 204.1500 155.9200 15.60412890321403"},
  {"norad": "20580", "heb": "טלסקופ החלל האבל", "shortHeb": "האבל", "eng": "HST (HUBBLE)", "group": "bright", "mag": 1.5, "spanM": 13.2, "modelType": "hst", "l1": "1 20580U 90037B   26360.50000000  .00001850  00000-0  28500-4 0  9999", "l2": "2 20580  28.4695 215.1200 0000265 185.3100 174.7800 15.16842105742107"},
  {"norad": "25994", "heb": "לוויין המחקר טרה (Terra)", "shortHeb": "Terra", "eng": "TERRA", "group": "bright", "mag": 2.2, "spanM": 6.8, "modelType": "solar_sat", "l1": "1 25994U 99068A   26360.50000000  .00001850  00000-0  28500-4 0  9996", "l2": "2 25994  98.1812  48.2100 0000142  92.1400 268.0200 14.57112040428106"},
  {"norad": "27424", "heb": "לוויין המחקר אקווה (Aqua)", "shortHeb": "Aqua", "eng": "AQUA", "group": "bright", "mag": 2.3, "spanM": 6.5, "modelType": "solar_sat", "l1": "1 27424U 02022A   26360.50000000  .00001850  00000-0  28500-4 0  9990", "l2": "2 27424  98.2140 112.4500 0000158  88.4000 271.7500 14.57108412345201"},
  {"norad": "27386", "heb": "אנביסאט (Envisat)", "shortHeb": "Envisat", "eng": "ENVISAT", "group": "bright", "mag": 1.8, "spanM": 10.5, "modelType": "solar_sat", "l1": "1 27386U 02009A   26360.50000000  .00001850  00000-0  28500-4 0  9992", "l2": "2 27386  98.4120 294.6100 0000112  74.2000 285.9400 14.37721850284102"},
  {"norad": "37849", "heb": "סואומי NPP", "shortHeb": "Suomi NPP", "eng": "SUOMI NPP", "group": "bright", "mag": 2.5, "spanM": 5.8, "modelType": "solar_sat", "l1": "1 37849U 11061A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 37849  98.7420 201.3400 0000135 101.4000 258.7100 14.19554210728404"},
  {"norad": "39084", "heb": "לנדסאט 8 (Landsat 8)", "shortHeb": "Landsat 8", "eng": "LANDSAT 8", "group": "bright", "mag": 2.6, "spanM": 5.6, "modelType": "solar_sat", "l1": "1 39084U 13008A   26360.50000000  .00001850  00000-0  28500-4 0  9991", "l2": "2 39084  98.2105  64.8200 0000128  95.1200 265.0100 14.57104218692104"},
  {"norad": "49260", "heb": "לנדסאט 9 (Landsat 9)", "shortHeb": "Landsat 9", "eng": "LANDSAT 9", "group": "bright", "mag": 2.6, "spanM": 5.6, "modelType": "solar_sat", "l1": "1 49260U 21088A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 49260  98.2180 154.3100 0000131  91.4500 268.6800 14.57109120268409"},
  {"norad": "40697", "heb": "סנטינל 2A (Sentinel-2A)", "shortHeb": "Sentinel-2A", "eng": "SENTINEL-2A", "group": "bright", "mag": 2.4, "spanM": 5.2, "modelType": "solar_sat", "l1": "1 40697U 15028A   26360.50000000  .00001850  00000-0  28500-4 0  9997", "l2": "2 40697  98.5680 318.2200 0000121  86.1000 274.0200 14.30818450594107"},
  {"norad": "42063", "heb": "סנטינל 2B (Sentinel-2B)", "shortHeb": "Sentinel-2B", "eng": "SENTINEL-2B", "group": "bright", "mag": 2.4, "spanM": 5.2, "modelType": "solar_sat", "l1": "1 42063U 17013A   26360.50000000  .00001850  00000-0  28500-4 0  9992", "l2": "2 42063  98.5675 138.2200 0000119  88.2000 271.9200 14.30819010498203"},
  {"norad": "41335", "heb": "סנטינל 3A (Sentinel-3A)", "shortHeb": "Sentinel-3A", "eng": "SENTINEL-3A", "group": "bright", "mag": 2.5, "spanM": 5.0, "modelType": "solar_sat", "l1": "1 41335U 16011A   26360.50000000  .00001850  00000-0  28500-4 0  9990", "l2": "2 41335  98.6280 241.5500 0000124  90.1500 269.9800 14.26735120551208"},
  {"norad": "36508", "heb": "קריוסאט 2 (CryoSat-2)", "shortHeb": "CryoSat-2", "eng": "CRYOSAT 2", "group": "bright", "mag": 2.8, "spanM": 4.6, "modelType": "solar_sat", "l1": "1 36508U 10013A   26360.50000000  .00001850  00000-0  28500-4 0  9992", "l2": "2 36508  92.0280  17.4400 0001380 112.4000 247.7200 14.52105400862102"},
  {"norad": "16908", "heb": "אג׳יסאי (Ajisai)", "shortHeb": "Ajisai", "eng": "AJISAI (EGS)", "group": "bright", "mag": 1.9, "spanM": 2.2, "modelType": "solar_sat", "l1": "1 16908U 86061A   26360.50000000  .00001850  00000-0  28500-4 0  9990", "l2": "2 16908  50.0120 274.1800 0001120  62.3000 297.8100 12.44482150819209"},
  {"norad": "28376", "heb": "אורה (Aura)", "shortHeb": "Aura", "eng": "AURA", "group": "bright", "mag": 2.5, "spanM": 6.2, "modelType": "solar_sat", "l1": "1 28376U 04026A   26360.50000000  .00001850  00000-0  28500-4 0  9993", "l2": "2 28376  98.2015 125.1000 0000140  84.5000 275.6200 14.57111030184204"},
  {"norad": "39766", "heb": "ALOS-2 (דאיצ׳י 2)", "shortHeb": "ALOS-2", "eng": "ALOS-2", "group": "bright", "mag": 2.1, "spanM": 9.9, "modelType": "solar_sat", "l1": "1 39766U 14029A   26360.50000000  .00001850  00000-0  28500-4 0  9992", "l2": "2 39766  97.9210  19.6500 0000165  79.2000 280.9100 14.79184200668200"},
  {"norad": "33053", "heb": "טלסקופ הגמא פרמי (Fermi)", "shortHeb": "Fermi", "eng": "FGST (FERMI)", "group": "bright", "mag": 2.9, "spanM": 4.5, "modelType": "solar_sat", "l1": "1 33053U 08029A   26360.50000000  .00001850  00000-0  28500-4 0  9998", "l2": "2 33053  25.5810 302.4500 0001210 144.2000 215.9200 15.10621400991206"},
  {"norad": "25867", "heb": "טלסקופ צ׳נדרה (Chandra)", "shortHeb": "Chandra", "eng": "CXO (CHANDRA)", "group": "bright", "mag": 4.5, "spanM": 19.5, "modelType": "solar_sat", "l1": "1 25867U 99040B   26360.50000000  .00000050  00000-0  00000-0 0  9997", "l2": "2 25867  36.2400 184.1000 0742000 278.4000  81.6000  0.37821400038105"},
  {"norad": "26070", "heb": "משגר SL-16 R/B", "shortHeb": "SL-16 R/B", "eng": "SL-16 R/B", "group": "bright", "mag": 1.7, "spanM": 11.4, "modelType": "rocket_body", "l1": "1 26070U 00006B   26360.50000000  .00001850  00000-0  28500-4 0  9996", "l2": "2 26070  70.9980 188.4200 0002150 134.1000 226.0200 14.15241800384104"},
  {"norad": "31793", "heb": "משגר SL-16 R/B (#2)", "shortHeb": "SL-16 R/B", "eng": "SL-16 R/B", "group": "bright", "mag": 1.8, "spanM": 11.4, "modelType": "rocket_body", "l1": "1 31793U 07029B   26360.50000000  .00001850  00000-0  28500-4 0  9996", "l2": "2 31793  71.0040  35.1200 0001980  52.4000 307.7200 14.14892100941202"},
  {"norad": "41859", "heb": "משגר CZ-2D R/B", "shortHeb": "CZ-2D R/B", "eng": "CZ-2D R/B", "group": "bright", "mag": 2.0, "spanM": 9.2, "modelType": "rocket_body", "l1": "1 41859U 16069B   26360.50000000  .00001850  00000-0  28500-4 0  9994", "l2": "2 41859  97.4120 260.3100 0003120 165.8000 194.3100 14.68214500523100"},
  {"norad": "25338", "heb": "לוויין מזג אוויר NOAA 15", "shortHeb": "NOAA 15", "eng": "NOAA 15", "group": "weather", "mag": 3.1, "spanM": 4.2, "modelType": "comm_dish", "l1": "1 25338U 98030A   26360.50000000  .00001850  00000-0  28500-4 0  9996", "l2": "2 25338  98.5820  76.4100 0001120 124.2000 235.9100 14.26084120482109"},
  {"norad": "28654", "heb": "לוויין מזג אוויר NOAA 18", "shortHeb": "NOAA 18", "eng": "NOAA 18", "group": "weather", "mag": 3.0, "spanM": 4.2, "modelType": "comm_dish", "l1": "1 28654U 05018A   26360.50000000  .00001850  00000-0  28500-4 0  9994", "l2": "2 28654  98.8910 164.2800 0001410 210.4000 149.7100 14.12591420912403"},
  {"norad": "33591", "heb": "לוויין מזג אוויר NOAA 19", "shortHeb": "NOAA 19", "eng": "NOAA 19", "group": "weather", "mag": 2.9, "spanM": 4.2, "modelType": "comm_dish", "l1": "1 33591U 09005A   26360.50000000  .00001850  00000-0  28500-4 0  9990", "l2": "2 33591  99.0410 248.1200 0001380  98.6000 261.5100 14.12485210918201"},
  {"norad": "43013", "heb": "לוויין מזג אוויר NOAA 20", "shortHeb": "NOAA 20", "eng": "NOAA 20 (JPSS-1)", "group": "weather", "mag": 2.6, "spanM": 5.8, "modelType": "solar_sat", "l1": "1 43013U 17073A   26360.50000000  .00001850  00000-0  28500-4 0  9994", "l2": "2 43013  98.7480  21.8500 0000145  72.1000 288.0100 14.19561040469105"},
  {"norad": "38771", "heb": "מטאופ B (METOP-B)", "shortHeb": "METOP-B", "eng": "METOP-B", "group": "weather", "mag": 2.7, "spanM": 6.4, "modelType": "solar_sat", "l1": "1 38771U 12049A   26360.50000000  .00001850  00000-0  28500-4 0  9997", "l2": "2 38771  98.7020 312.4000 0000152  85.4000 274.7100 14.21495210738108"},
  {"norad": "43689", "heb": "מטאופ C (METOP-C)", "shortHeb": "METOP-C", "eng": "METOP-C", "group": "weather", "mag": 2.7, "spanM": 6.4, "modelType": "solar_sat", "l1": "1 43689U 18087A   26360.50000000  .00001850  00000-0  28500-4 0  9999", "l2": "2 43689  98.7120 132.4000 0000149  89.2000 270.9100 14.21494820419202"},
  {"norad": "36585", "heb": "לוויין ניווט GPS IIF-1", "shortHeb": "GPS IIF-1", "eng": "GPS BIIF-1 (PRN 25)", "group": "gps", "mag": 7.4, "spanM": 5.3, "modelType": "comm_dish", "l1": "1 36585U 10022A   26360.50000000  .00000050  00000-0  00000-0 0  9999", "l2": "2 36585  55.1240  25.4100 0008420  42.1000 317.9000  2.00563210121406"},
  {"norad": "41019", "heb": "לוויין ניווט GPS IIF-11", "shortHeb": "GPS IIF-11", "eng": "GPS BIIF-11 (PRN 10)", "group": "gps", "mag": 7.4, "spanM": 5.3, "modelType": "comm_dish", "l1": "1 41019U 15062A   26360.50000000  .00000050  00000-0  00000-0 0  9996", "l2": "2 41019  55.4120 145.8200 0006210 118.4000 241.6000  2.00562840081400"},
  {"norad": "43873", "heb": "לוויין ניווט GPS III-1", "shortHeb": "GPS III-1", "eng": "GPS III SV01 (PRN 04)", "group": "gps", "mag": 7.2, "spanM": 5.5, "modelType": "comm_dish", "l1": "1 43873U 18109A   26360.50000000  .00000050  00000-0  00000-0 0  9991", "l2": "2 43873  54.9820 265.1100 0002140 204.5000 155.5000  2.00563450058406"},
  {"norad": "48859", "heb": "לוויין ניווט GPS III-5", "shortHeb": "GPS III-5", "eng": "GPS III SV05 (PRN 11)", "group": "gps", "mag": 7.2, "spanM": 5.5, "modelType": "comm_dish", "l1": "1 48859U 21054A   26360.50000000  .00000050  00000-0  00000-0 0  9993", "l2": "2 48859  55.2100  85.4000 0001850 312.2000  47.8000  2.00563120040101"},
  {"norad": "32794", "heb": "לוויין תקשורת עמוס 3 (Amos-3)", "shortHeb": "עמוס 3", "eng": "AMOS-3", "group": "geo", "mag": 8.5, "spanM": 22.0, "modelType": "comm_dish", "l1": "1 32794U 08022A   26360.50000000  .00000050  00000-0  00000-0 0  9994", "l2": "2 32794   0.0480  92.4000 0000210 180.0000  95.2000  1.00270510068103"},
  {"norad": "39237", "heb": "לוויין תקשורת עמוס 4 (Amos-4)", "shortHeb": "עמוס 4", "eng": "AMOS-4", "group": "geo", "mag": 8.4, "spanM": 24.0, "modelType": "comm_dish", "l1": "1 39237U 13045A   26360.50000000  .00000050  00000-0  00000-0 0  9994", "l2": "2 39237   0.0320  92.4000 0000195 180.0000 164.2000  1.00270820048803"},
  {"norad": "44476", "heb": "לוויין תקשורת עמוס 17 (Amos-17)", "shortHeb": "עמוס 17", "eng": "AMOS-17", "group": "geo", "mag": 8.2, "spanM": 26.0, "modelType": "comm_dish", "l1": "1 44476U 19050A   26360.50000000  .00000050  00000-0  00000-0 0  9997", "l2": "2 44476   0.0250  92.4000 0000180 180.0000 116.2000  1.00270450027005"},
  {"norad": "54048", "heb": "הוטבירד 13F (Hotbird 13°E)", "shortHeb": "Hotbird 13F", "eng": "HOTBIRD 13F", "group": "geo", "mag": 8.3, "spanM": 28.0, "modelType": "comm_dish", "l1": "1 54048U 22134A   26360.50000000  .00000050  00000-0  00000-0 0  9990", "l2": "2 54048   0.0380  92.4000 0000175 180.0000 112.2000  1.00270610015202"},
  {"norad": "44713", "heb": "סטארלינק 1007", "shortHeb": "STARLINK-1007", "eng": "STARLINK-1007", "group": "starlink", "mag": 4.2, "spanM": 10.5, "modelType": "solar_sat", "l1": "1 44713U 19074A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 44713  53.0540  18.2100 0000145  92.1000 267.9000 15.06412510381205"},
  {"norad": "48278", "heb": "סטארלינק 2551", "shortHeb": "STARLINK-2551", "eng": "STARLINK-2551", "group": "starlink", "mag": 4.2, "spanM": 10.5, "modelType": "solar_sat", "l1": "1 48278U 21036A   26360.50000000  .00001850  00000-0  28500-4 0  9996", "l2": "2 48278  53.2150  78.4200 0000138  88.4000 271.6000 15.06421040310205"},
  {"norad": "53720", "heb": "סטארלינק 4612", "shortHeb": "STARLINK-4612", "eng": "STARLINK-4612", "group": "starlink", "mag": 4.1, "spanM": 11.0, "modelType": "solar_sat", "l1": "1 53720U 22107A   26360.50000000  .00001850  00000-0  28500-4 0  9994", "l2": "2 53720  53.2180 138.6100 0000142  95.2000 264.8000 15.06398420234108"},
  {"norad": "56412", "heb": "סטארלינק 6104", "shortHeb": "STARLINK-6104", "eng": "STARLINK-6104", "group": "starlink", "mag": 4.0, "spanM": 11.5, "modelType": "solar_sat", "l1": "1 56412U 23061A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 56412  43.0010 198.8100 0000130  84.1000 275.9000 15.08841200198204"},
  {"norad": "58124", "heb": "סטארלינק 30812", "shortHeb": "STARLINK-30812", "eng": "STARLINK-30812", "group": "starlink", "mag": 4.0, "spanM": 11.5, "modelType": "solar_sat", "l1": "1 58124U 23166A   26360.50000000  .00001850  00000-0  28500-4 0  9993", "l2": "2 58124  43.0020 258.9200 0000128  91.5000 268.5000 15.08839100174203"},
  {"norad": "60112", "heb": "סטארלינק 31904", "shortHeb": "STARLINK-31904", "eng": "STARLINK-31904", "group": "starlink", "mag": 4.0, "spanM": 11.5, "modelType": "solar_sat", "l1": "1 60112U 24112A   26360.50000000  .00001850  00000-0  28500-4 0  9995", "l2": "2 60112  53.1580 318.1200 0000134  86.7000 273.3000 15.06411200132100"}
];

/* =========================================================================
   1. סיווג לוויינים, בהירות תקנית (stdMag), גובה מסלול ממוצע ומודלים 3D
   ========================================================================= */
const SAT_MODEL_SUN_UNIFORM = { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() };
const SAT_MODEL_LIT_UNIFORM = { value: 1.0 };
const sat3dModelsByType = {};
let sat3dModelHolder = null;
let sat3dActiveModelType = null;
let sat3dTexCache = null;

function estimateAltKmFromSatrec(satrec) {
  if (!satrec || typeof satrec.no !== "number" || satrec.no <= 0) return 550;
  // satrec.no היא מהירות זוויתית ממוצעת ברדיאנים לדקה; חוק קפלר השלישי -> חצי ציר גדול a
  const nRadSec = satrec.no / 60.0;
  const aKm = Math.cbrt(398600.4418 / (nRadSec * nRadSec));
  if (!isFinite(aKm)) return 550;
  return Math.max(150, aKm - 6371.0);
}

function classifySatelliteMeta(norad, rawName, groupKey, meanAltKm = 550) {
  const cleanName = String(rawName || `SAT ${norad}`).replace(/^0\s+/, "").trim();
  const up = cleanName.toUpperCase();
  const known = SATELLITES_KNOWN_META[norad] || null;

  let modelType = known ? known.modelType : "solar_sat";
  let spanM = known ? known.spanM : 6.0;
  let stdMag = known ? known.stdMag : 4.6;
  let isStation = Boolean(known && known.isStation);

  if (!known) {
    if (up.includes("R/B") || up.includes("CENTAUR") || up.includes("FREGAT") || up.includes("BREEZE") || up.includes("SL-16") || up.includes("SL-8") || up.includes("CZ-")) {
      modelType = "rocket_body";
      spanM = 10.5;
      stdMag = 3.2;
    } else if (groupKey === "geo" || meanAltKm > 30000 || up.includes("AMOS") || up.includes("INTELSAT") || up.includes("EUTELSAT") || up.includes("HOTBIRD") || up.includes("ASTRA") || up.includes("ARABSAT") || up.includes("NILESAT") || up.includes("METEOSAT") || up.includes("GOES") || up.includes("HIMAWARI")) {
      modelType = "comm_dish";
      spanM = 24.0;
      stdMag = 4.2; // במרחק ~37,500 ק״מ נותן בהירות נראית ~12.0 mag (נחשף בזום טלסקופי)
    } else if (groupKey === "gps" || (meanAltKm > 15000 && meanAltKm < 26000) || up.includes("GPS ") || up.includes("NAVSTAR") || up.includes("GALILEO") || up.includes("GLONASS")) {
      modelType = "comm_dish";
      spanM = 5.4;
      stdMag = 5.2; // במרחק ~21,000 ק״מ נותן בהירות נראית ~11.8 mag (נחשף בזום טלסקופי)
    } else if (groupKey === "starlink" || up.includes("STARLINK")) {
      modelType = "solar_sat";
      spanM = 10.8;
      stdMag = 6.0; // במעבר מעל הראש (~550 ק״מ, מואר) -> ~4.4–5.0 mag; נמוך באופק -> ~8–9 mag
    } else if (groupKey === "weather" || up.includes("NOAA") || up.includes("METOP")) {
      modelType = up.includes("NOAA 1") ? "comm_dish" : "solar_sat";
      spanM = 5.5;
      stdMag = 4.2;
    } else if (up.includes("ISS") || up.includes("ZARYA")) {
      modelType = "iss"; spanM = 109.0; stdMag = -1.3; isStation = true;
    } else if (up.includes("TIANHE") || up.includes("TIANGONG") || up.includes("CSS")) {
      modelType = "css"; spanM = 55.0; stdMag = -0.2; isStation = true;
    } else if (up.includes("HUBBLE") || up === "HST") {
      modelType = "hst"; spanM = 13.2; stdMag = 2.2; isStation = true;
    } else {
      modelType = "solar_sat";
      spanM = 6.2;
      stdMag = groupKey === "bright" ? 3.8 : 5.2;
    }
  }

  const grpMeta = SATELLITE_GROUPS_META[groupKey] || SATELLITE_GROUPS_META.bright;
  const colorHex = (known && known.color) ? known.color : grpMeta.color;
  const heb = (known && known.heb)
    ? known.heb
    : (up.includes("AMOS") ? `לוויין תקשורת ${cleanName}` : (up.includes("STARLINK") ? cleanName.replace(/^STARLINK/i, "סטארלינק") : cleanName));
  const shortHeb = (known && known.shortHeb) ? known.shortHeb : (cleanName.length > 16 ? cleanName.slice(0, 15) + "…" : cleanName);
  const id = (known && known.id) ? known.id : `n${norad}`;

  // בהירות נראית מקורבת בזניט (לצרכי מיון בחיפוש ובמאתר מעברים)
  const approxZenithMag = stdMag + 5.0 * Math.log10(Math.max(250, meanAltKm) / 1000.0);

  return {
    id, norad, heb, shortHeb, eng: cleanName, group: groupKey,
    stdMag, mag: approxZenithMag, spanM, modelType, color: colorHex, isStation
  };
}

function getSatelliteModelTypeLabel(modelType) {
  if (modelType === "iss") return "תחנת חלל מודולרית (~109 מ׳)";
  if (modelType === "css") return "תחנת חלל תלת-מודולית (~55 מ׳)";
  if (modelType === "hst") return "טלסקופ חלל אופטי (~13 מ׳)";
  if (modelType === "rocket_body") return "שלב משגר גלילי (Rocket Body)";
  if (modelType === "comm_dish") return "לוויין תקשורת / ניווט עם אנטנות צלחת";
  return "לוויין תצפית ומדע עם פאנלים סולאריים";
}

function getSatOrbitRegimeLabel(altKm) {
  if (altKm > 32000 && altKm < 39000) return "מסלול גיאוסטציונרי (GEO)";
  if (altKm >= 2000) return "מסלול בינוני / גבוה (MEO/HEO)";
  return "מסלול לווייני נמוך (LEO)";
}

function getSatelliteProceduralTextures() {
  if (sat3dTexCache) return sat3dTexCache;

  const mkPanelTex = (bg, cellA, cellB, lineCol) => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      for (let x = 0; x < 128; x += 16) {
        ctx.fillStyle = ((x + y) / 16) % 2 === 0 ? cellA : cellB;
        ctx.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= 128; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  const mkFoilTex = () => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#b47b1e";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 140; i++) {
      const x = (i * 37) % 128, y = (i * 53) % 128;
      ctx.fillStyle = i % 3 === 0 ? "rgba(254, 240, 138, 0.45)" : (i % 3 === 1 ? "rgba(120, 53, 15, 0.35)" : "rgba(245, 158, 11, 0.4)");
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 14, y + ((i % 7) - 3) * 3);
      ctx.lineTo(x + 7, y + 14);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  sat3dTexCache = {
    issSolar: mkPanelTex("#6b3810", "#b86b24", "#9e5619", "rgba(255, 224, 150, 0.48)"),
    blueSolar: mkPanelTex("#0c1d3d", "#16356b", "#102854", "rgba(147, 197, 253, 0.42)"),
    goldFoil: mkFoilTex()
  };
  return sat3dTexCache;
}

// שיידר תאורת שמש פיזיקלי ייעודי למודלי הלוויינים (ללא השפעה על תאורת שאר הסצנה!)
function createSatLitMaterial(colorHex, specStrength = 0.45, mapTex = null, doubleSide = false) {
  return new THREE.ShaderMaterial({
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: new THREE.Color(colorHex) },
      uSunDir: SAT_MODEL_SUN_UNIFORM,
      uLitFactor: SAT_MODEL_LIT_UNIFORM,
      uSpec: { value: specStrength },
      uHasMap: { value: mapTex ? 1.0 : 0.0 },
      uMap: { value: mapTex || new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vNormW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormW = normalize(mat3(modelMatrix) * normal);
        vec4 wPos = modelMatrix * vec4(position, 1.0);
        vViewDir = normalize(cameraPosition - wPos.xyz);
        gl_Position = projectionMatrix * mvPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uBaseColor;
      uniform vec3 uSunDir;
      uniform float uLitFactor;
      uniform float uSpec;
      uniform float uHasMap;
      uniform sampler2D uMap;
      varying vec3 vNormW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vNormW);
        if (!gl_FrontFacing) n = -n;
        vec3 base = uBaseColor;
        if (uHasMap > 0.5) base *= texture2D(uMap, vUv).rgb;

        vec3 sunD = normalize(uSunDir);
        float ndl = max(0.0, dot(n, sunD));
        vec3 halfV = normalize(sunD + normalize(vViewDir));
        float spec = pow(max(0.0, dot(n, halfV)), 28.0) * uSpec;

        // תאורת שמש ישירה + החזרת אור כחלחלה עדינה מכדור הארץ (Earthshine)
        float earthShine = 0.20 + 0.14 * max(0.0, -n.y);
        vec3 litCol = base * (earthShine + ndl * 1.15 * uLitFactor) + vec3(1.0, 0.96, 0.88) * spec * uLitFactor;
        gl_FragColor = vec4(litCol, 1.0);
      }
    `
  });
}

function buildSatellite3DModel(modelType) {
  if (sat3dModelsByType[modelType]) return sat3dModelsByType[modelType];
  const tex = getSatelliteProceduralTextures();
  const g = new THREE.Group();

  const matWhite = createSatLitMaterial(0xeef2f7, 0.35);
  const matSilver = createSatLitMaterial(0xb8c4d4, 0.72);
  const matDark = createSatLitMaterial(0x334155, 0.25);
  const matGold = createSatLitMaterial(0xffffff, 0.85, tex.goldFoil);
  const matIssSolar = createSatLitMaterial(0xffffff, 0.55, tex.issSolar, true);
  const matBlueSolar = createSatLitMaterial(0xffffff, 0.65, tex.blueSolar, true);

  if (modelType === "iss") {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.036, 0.036), matSilver);
    g.add(truss);

    const wingXs = [-0.44, -0.35, 0.35, 0.44];
    wingXs.forEach(wx => {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.68), matDark);
      mast.position.set(wx, 0, 0);
      g.add(mast);
      [-0.20, 0.20].forEach(wz => {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.005, 0.28), matIssSolar);
        wing.position.set(wx, 0, wz);
        g.add(wing);
      });
    });

    [-0.18, 0.18].forEach(rx => {
      const rad = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.006, 0.19), matWhite);
      rad.position.set(rx, -0.02, -0.14);
      g.add(rad);
    });

    const habMain = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.46, 16), matWhite);
    habMain.rotation.x = Math.PI * 0.5;
    habMain.position.set(0, -0.025, 0.02);
    g.add(habMain);

    const labCross = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 14), matSilver);
    labCross.rotation.z = Math.PI * 0.5;
    labCross.position.set(0, -0.025, 0.14);
    g.add(labCross);

    [-0.08, 0.08].forEach(sx => {
      const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.042), matBlueSolar);
      rWing.position.set(sx, -0.02, -0.16);
      g.add(rWing);
    });
  } else if (modelType === "hst") {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.86, 22), matSilver);
    tube.rotation.x = Math.PI * 0.5;
    g.add(tube);

    const aft = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.19, 0.30, 22), matWhite);
    aft.rotation.x = Math.PI * 0.5;
    aft.position.z = -0.32;
    g.add(aft);

    const door = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 20), matSilver);
    door.position.set(0, 0.14, 0.46);
    door.rotation.x = Math.PI * 0.22;
    g.add(door);

    const bore = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), matDark);
    bore.position.set(0, 0, 0.432);
    g.add(bore);

    [-0.36, 0.36].forEach(wx => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), matSilver);
      arm.rotation.z = Math.PI * 0.5;
      arm.position.set(wx * 0.6, 0, -0.05);
      g.add(arm);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.008, 0.15), matBlueSolar);
      panel.position.set(wx, 0, -0.05);
      g.add(panel);
    });

    [-0.25, 0.25].forEach(ay => {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 8), matSilver);
      mast.position.set(0, ay, -0.10);
      g.add(mast);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), matWhite);
      dish.position.set(0, ay * 1.42, -0.10);
      dish.rotation.x = ay > 0 ? Math.PI : 0;
      g.add(dish);
    });
  } else if (modelType === "css") {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.46, 18), matWhite);
    core.rotation.x = Math.PI * 0.5;
    g.add(core);

    const labs = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.62, 18), matSilver);
    labs.rotation.z = Math.PI * 0.5;
    labs.position.z = 0.14;
    g.add(labs);

    [-0.34, 0.34].forEach(wx => {
      [-0.17, 0.17].forEach(wz => {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.006, 0.30), matBlueSolar);
        w.position.set(wx, 0, 0.14 + wz);
        g.add(w);
      });
    });
    [-0.14, 0.14].forEach(wx => {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.005, 0.065), matBlueSolar);
      w2.position.set(wx, 0, -0.16);
      g.add(w2);
    });
  } else if (modelType === "rocket_body") {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.72, 22), matWhite);
    tank.rotation.x = Math.PI * 0.5;
    g.add(tank);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.134, 0.134, 0.11, 22), matDark);
    band.rotation.x = Math.PI * 0.5;
    band.position.z = 0.18;
    g.add(band);

    const adapter = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.12, 20), matSilver);
    adapter.rotation.x = Math.PI * 0.5;
    adapter.position.z = 0.42;
    g.add(adapter);

    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.18, 20, 1, true), matDark);
    nozzle.rotation.x = Math.PI * 0.5;
    nozzle.position.z = -0.44;
    g.add(nozzle);
  } else if (modelType === "comm_dish") {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.24), matGold);
    g.add(bus);

    [-0.36, 0.36].forEach(wx => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.16), matBlueSolar);
      wing.position.set(wx, 0, 0);
      g.add(wing);
    });

    [-0.17, 0.17].forEach(dz => {
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), matWhite);
      dish.position.set(0, -0.02, dz);
      dish.rotation.x = dz > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      g.add(dish);
    });
  } else {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.26), matGold);
    g.add(bus);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.09, 16), matSilver);
    lens.position.set(0, -0.11, 0.03);
    g.add(lens);

    [-0.34, 0.34].forEach(wx => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.17), matBlueSolar);
      wing.position.set(wx, 0, 0);
      g.add(wing);
    });
  }

  g.visible = false;
  sat3dModelsByType[modelType] = g;
  return g;
}

/* =========================================================================
   2. ניהול מטמון TLE (Cache API לקבצים גדולים + localStorage + CelesTrak חי)
   ========================================================================= */
async function readSatTleGroupCache(groupKey) {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(SAT_TLE_CACHE_NAME);
      const res = await cache.match(`https://sat-tle.local/${groupKey}`);
      if (res) {
        const ts = parseInt(res.headers.get("X-Cached-At") || "0", 10) || 0;
        const text = await res.text();
        if (text && text.length > 40) return { ts, text };
      }
    } catch (e) {}
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(SAT_TLE_CACHE_KEY) || "null");
    if (parsed && parsed.groups && parsed.groups[groupKey] && parsed.groups[groupKey].text) {
      return parsed.groups[groupKey];
    }
  } catch (e) {}
  return null;
}

async function writeSatTleGroupCache(groupKey, rawText) {
  const nowTs = Date.now();
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(SAT_TLE_CACHE_NAME);
      const resp = new Response(rawText, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-Cached-At": String(nowTs)
        }
      });
      await cache.put(`https://sat-tle.local/${groupKey}`, resp);
      return;
    } catch (e) {}
  }
  if (rawText && rawText.length < 400000) {
    try {
      const store = JSON.parse(localStorage.getItem(SAT_TLE_CACHE_KEY) || "null") || { groups: {} };
      if (!store.groups) store.groups = {};
      store.groups[groupKey] = { ts: nowTs, text: rawText };
      localStorage.setItem(SAT_TLE_CACHE_KEY, JSON.stringify(store));
    } catch (e) {}
  }
}

function parseTleTextToRecords(rawText, groupKey, maxCap = 14000) {
  const lines = String(rawText || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const parsed = [];
  const seen = new Set();
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].startsWith("1 ") && lines[i + 1].startsWith("2 ")) {
      const norad = lines[i].substring(2, 7).trim();
      if (!norad || seen.has(norad)) { i++; continue; }
      seen.add(norad);
      const nameLine = (i > 0 && !lines[i - 1].startsWith("1 ") && !lines[i - 1].startsWith("2 "))
        ? lines[i - 1]
        : `SAT ${norad}`;
      parsed.push({ norad, name: nameLine, l1: lines[i], l2: lines[i + 1], group: groupKey });
      i++;
      if (parsed.length >= maxCap) break;
    }
  }
  return parsed;
}

function upsertSatelliteRuntime(norad, nameStr, l1, l2, groupKey, tleSourceLabel, isFallback = false) {
  if (typeof satellite === "undefined") return null;
  let satrec = null;
  try {
    satrec = satellite.twoline2satrec(l1, l2);
  } catch (e) { return null; }
  if (!satrec || satrec.error) return null;

  const meanAltKm = estimateAltKmFromSatrec(satrec);
  const existing = satellitesByNorad.get(norad);
  if (existing) {
    if (isFallback && !existing.isFallback) return existing;
    existing.satrec = satrec;
    existing.tleSource = tleSourceLabel;
    existing.isFallback = Boolean(isFallback);
    existing.pickObj.tleSource = tleSourceLabel;
    existing.lastPropUtcMs = -1;
    existing.lastPropLocKey = "";
    existing.hasLiveRaDec = false;
    if (groupKey === "bright" && existing.data.group !== "bright" && existing.data.group !== "custom") {
      existing.data.group = "bright";
    }
    return existing;
  }

  if (satellitesRuntime.length >= SAT_MAX_RUNTIME) return null;
  const cfg = classifySatelliteMeta(norad, nameStr, groupKey, meanAltKm);
  const pickObj = {
    dir: new THREE.Vector3(0, 1, 0),
    worldDir: new THREE.Vector3(0, 1, 0),
    mag: cfg.mag,
    name: `🛰️ ${cfg.heb}`,
    shortLabel: `🛰️ ${cfg.shortHeb}`,
    raDeg: 0, decDeg: 0,
    isSatellite: true,
    satData: cfg,
    altKm: meanAltKm,
    rangeKm: meanAltKm,
    speedKmS: Math.sqrt(398600.4418 / Math.max(6500, 6371.0 + meanAltKm)),
    latDeg: 0, lonDeg: 0,
    azDeg: 0, elDeg: -90, appElDeg: -90,
    isSunlit: false,
    tleSource: tleSourceLabel
  };

  const rt = {
    data: cfg,
    satrec,
    tleSource: tleSourceLabel,
    isFallback: Boolean(isFallback),
    pickObj,
    visibleInHorizon: false,
    skyVisibility: 0.0,
    inActiveSet: false,
    lastPropUtcMs: -1,
    lastPropLocKey: "",
    hasLiveRaDec: false,
    lx: 0, ly: -500, lz: 0,
    appElDeg: -90,
    azDeg: 0
  };
  satellitesRuntime.push(rt);
  satellitesByNorad.set(norad, rt);
  return rt;
}

// מנקה את כל לווייני הגיבוי הפיקטיביים של קבוצה ברגע שנטענו נתוני CelesTrak אמיתיים!
function purgeFallbackForGroup(groupKey) {
  let removed = 0;
  const kept = [];
  satellitesByNorad.clear();
  for (let i = 0; i < satellitesRuntime.length; i++) {
    const rt = satellitesRuntime[i];
    if (rt.isFallback && rt.data.group === groupKey) {
      removed++;
      if (typeof groundSelectedStar !== "undefined" && groundSelectedStar === rt.pickObj) {
        groundSelectedStar = null;
        if (typeof isGroundLockActive !== "undefined") isGroundLockActive = false;
      }
      continue;
    }
    kept.push(rt);
    satellitesByNorad.set(rt.data.norad, rt);
  }
  if (removed > 0) {
    satellitesRuntime = kept;
    satActiveIndices = [];
    satLastFullSweepKey = "";
  }
}

function pruneDisabledGroupSatellites() {
  const kept = [];
  satellitesByNorad.clear();
  for (let i = 0; i < satellitesRuntime.length; i++) {
    const rt = satellitesRuntime[i];
    if (rt.data.group === "custom" || satelliteGroupState[rt.data.group]) {
      kept.push(rt);
      satellitesByNorad.set(rt.data.norad, rt);
    } else if (typeof groundSelectedStar !== "undefined" && groundSelectedStar === rt.pickObj) {
      groundSelectedStar = null;
      if (typeof isGroundLockActive !== "undefined") isGroundLockActive = false;
    }
  }
  satellitesRuntime = kept;
  satActiveIndices = [];
  satLastFullSweepKey = "";
  satellitesTleVersion++;
  satPassCache.clear();
  satLastArcKey = "";
  updateSatellitesStatusUi();
}

function loadFallbackGroup(groupKey) {
  for (let i = 0; i < SATELLITES_FALLBACK_CATALOG.length; i++) {
    const f = SATELLITES_FALLBACK_CATALOG[i];
    if (f.group === groupKey) {
      upsertSatelliteRuntime(f.norad, f.eng, f.l1, f.l2, groupKey, "אפמריס מובנה (אופליין)", true);
    }
  }
}

async function fetchSatelliteGroupTles(groupKey, forceRefresh = false) {
  if (typeof satellite === "undefined") return;
  if (satelliteGroupFetching.has(groupKey)) return;

  const meta = SATELLITE_GROUPS_META[groupKey];
  if (!meta) return;

  let loadedFromCache = false;
  const cached = await readSatTleGroupCache(groupKey);
  if (cached && cached.text) {
    const ageMs = Date.now() - (cached.ts || 0);
    const recs = parseTleTextToRecords(cached.text, groupKey, meta.cap);
    if (recs.length > 0) {
      purgeFallbackForGroup(groupKey);
      const srcLbl = ageMs < SAT_TLE_TTL_MS ? "CelesTrak (מטמון עדכני)" : "CelesTrak (מטמון אופליין)";
      for (let i = 0; i < recs.length; i++) {
        const r = recs[i];
        upsertSatelliteRuntime(r.norad, r.name, r.l1, r.l2, groupKey, srcLbl, false);
      }
      loadedFromCache = true;
      if (cached.ts > satLastTleUpdateMs) satLastTleUpdateMs = cached.ts;
      satellitesTleVersion++;
      satLastFullSweepKey = "";
      satPassCache.clear();
      updateSatellitesStatusUi();
      if (!forceRefresh && ageMs < SAT_TLE_TTL_MS) {
        satelliteGroupFetched.add(groupKey);
        return;
      }
    }
  }

  if (navigator.onLine === false) {
    if (!loadedFromCache) loadFallbackGroup(groupKey);
    updateSatellitesStatusUi();
    return;
  }

  satelliteGroupFetching.add(groupKey);
  updateSatellitesStatusUi("⏳ טוען TLE מ-CelesTrak...");

  let urls = [];
  if (groupKey === "bright") {
    urls = [
      "https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle",
      "https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle",
      "https://celestrak.org/NORAD/elements/gp.php?CATNR=20580&FORMAT=tle",
      "https://celestrak.org/NORAD/elements/gp.php?GROUP=science&FORMAT=tle"
    ];
  } else if (groupKey === "weather") {
    urls = ["https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=tle"];
  } else if (groupKey === "gps") {
    urls = ["https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=tle"];
  } else if (groupKey === "geo") {
    urls = ["https://celestrak.org/NORAD/elements/gp.php?GROUP=geo&FORMAT=tle"];
  } else if (groupKey === "starlink") {
    urls = ["https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle"];
  }

  try {
    const results = await Promise.allSettled(
      urls.map(u => fetch(u).then(r => r.ok ? r.text() : ""))
    );
    const combined = results
      .map(r => (r.status === "fulfilled" && r.value) ? r.value : "")
      .filter(Boolean)
      .join("\n");

    const recs = parseTleTextToRecords(combined, groupKey, meta.cap);
    if (recs.length > 0) {
      purgeFallbackForGroup(groupKey);
      for (let i = 0; i < recs.length; i++) {
        const r = recs[i];
        upsertSatelliteRuntime(r.norad, r.name, r.l1, r.l2, groupKey, "חי (CelesTrak)", false);
      }
      await writeSatTleGroupCache(groupKey, combined);
      satLastTleUpdateMs = Date.now();
      satelliteGroupFetched.add(groupKey);
      satellitesTleVersion++;
      satLastFullSweepKey = "";
      satPassCache.clear();
      satLastArcKey = "";
    } else if (groupKey === "bright" && !loadedFromCache) {
      loadFallbackGroup(groupKey);
      try {
        const rIss = await fetch("https://api.wheretheiss.at/v1/satellites/25544/tles");
        const j = rIss.ok ? await rIss.json() : null;
        if (j && j.line1 && j.line2) {
          upsertSatelliteRuntime("25544", "ISS (ZARYA)", j.line1, j.line2, "bright", "חי (WTIA)", false);
          satLastTleUpdateMs = Date.now();
          satellitesTleVersion++;
          satLastFullSweepKey = "";
          satPassCache.clear();
        }
      } catch (e) {}
    } else if (!loadedFromCache) {
      loadFallbackGroup(groupKey);
    }
  } catch (e) {
    if (!loadedFromCache) loadFallbackGroup(groupKey);
  } finally {
    satelliteGroupFetching.delete(groupKey);
    updateSatellitesStatusUi();
  }
}

// שליפה ישירה של כל לוויין בעולם לפי מספר NORAD (מתוך תיבת החיפוש 🔍)
async function fetchSatelliteByNorad(noradRaw) {
  const cleanNorad = String(noradRaw || "").replace(/\D/g, "").trim();
  if (!cleanNorad || typeof satellite === "undefined") return null;

  const existing = satellitesByNorad.get(cleanNorad);
  if (existing && !existing.isFallback) {
    ensureSatelliteLiveState(existing.pickObj);
    return existing;
  }

  try {
    const url = `https://celestrak.org/NORAD/elements/gp.php?CATNR=${encodeURIComponent(cleanNorad)}&FORMAT=tle`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const txt = await res.text();
    const recs = parseTleTextToRecords(txt, "custom", 2);
    if (!recs.length) return null;
    const r = recs[0];
    const rt = upsertSatelliteRuntime(r.norad, r.name, r.l1, r.l2, "custom", "חי (CelesTrak NORAD)", false);
    if (rt) {
      satellitesTleVersion++;
      satLastFullSweepKey = "";
      satPassCache.clear();
      ensureSatelliteLiveState(rt.pickObj);
      updateSatellitesStatusUi();
    }
    return rt;
  } catch (e) {
    return null;
  }
}

function updateSatellitesStatusUi(overrideText = null) {
  const el = document.getElementById("satellitesStatusLine");
  if (!el) return;
  if (overrideText) {
    el.textContent = overrideText;
    return;
  }
  const count = satellitesRuntime.length;
  let agePart = "אפמריס מובנה";
  if (satLastTleUpdateMs > 0) {
    const mins = Math.max(0, Math.round((Date.now() - satLastTleUpdateMs) / 60000));
    if (mins < 2) agePart = "עודכן עכשיו";
    else if (mins < 60) agePart = `עודכן לפני ${mins} דק׳`;
    else {
      const hrs = Math.round(mins / 60);
      agePart = hrs < 48 ? `עודכן לפני ${hrs} ש׳` : `עודכן לפני ${Math.round(hrs / 24)} ימים`;
    }
  }
  el.textContent = `🛰️ ${count.toLocaleString()} לוויינים • ${agePart}`;
}

function setSatellitesVisible(v) {
  showSatellitesLayer = Boolean(v);
  const cb = document.getElementById("chkHorizonSatellites");
  if (cb) cb.checked = showSatellitesLayer;
  if (satellitesHorizonGroup) satellitesHorizonGroup.visible = showSatellitesLayer && isGroundMode;
}

function setSatelliteOrbitsVisible(v) {
  showSatelliteOrbits = Boolean(v);
  const cb = document.getElementById("chkHorizonSatelliteOrbits");
  if (cb) cb.checked = showSatelliteOrbits;
  if (satellitesArcsLine) satellitesArcsLine.visible = showSatellitesLayer && showSatelliteOrbits && isGroundMode;
  if (showSatelliteOrbits) {
    satLastArcKey = "";
    satLastArcBuildMs = 0;
  }
}

function setSatelliteLabelsVisible(v) {
  showSatelliteLabels = Boolean(v);
  const cb = document.getElementById("chkHorizonSatelliteLabels");
  if (cb) cb.checked = showSatelliteLabels;
}

function setSatelliteGroupEnabled(groupKey, enabled) {
  if (!(groupKey in satelliteGroupState) || groupKey === "custom") return;
  satelliteGroupState[groupKey] = Boolean(enabled);
  const cb = document.getElementById(`chkSatGrp_${groupKey}`);
  if (cb) cb.checked = satelliteGroupState[groupKey];

  if (satelliteGroupState[groupKey]) {
    fetchSatelliteGroupTles(groupKey, false);
  } else {
    pruneDisabledGroupSatellites();
  }
  satLastArcKey = "";
  updateSatellitesStatusUi();
}

function refreshAllActiveSatelliteTles() {
  Object.keys(satelliteGroupState).forEach(gk => {
    if (gk !== "custom" && satelliteGroupState[gk]) {
      fetchSatelliteGroupTles(gk, true);
    }
  });
}

/* =========================================================================
   3. אתחול שכבות הגרפיקה במבט האופק בלבד (THREE.Points + Arcs + 3D Rig)
   ========================================================================= */
function initSatellites3D() {
  if (satellitesInitialized || typeof satellite === "undefined") return;
  satellitesInitialized = true;

  Object.keys(satelliteGroupState).forEach(gk => {
    if (gk !== "custom" && satelliteGroupState[gk]) {
      fetchSatelliteGroupTles(gk, false);
    }
  });
  updateSatellitesStatusUi();
}

function ensureSatellitesHorizonGroup() {
  if (satellitesHorizonGroup || !groundHorizonGroup) return;
  satellitesHorizonGroup = new THREE.Group();
  satellitesHorizonGroup.visible = showSatellitesLayer && isGroundMode;
  groundHorizonGroup.add(satellitesHorizonGroup);

  const pos = new Float32Array(SAT_MAX_POINTS * 3);
  const posLow = new Float32Array(SAT_MAX_POINTS * 3);
  const col = new Float32Array(SAT_MAX_POINTS * 3);
  const sizes = new Float32Array(SAT_MAX_POINTS);
  const alphas = new Float32Array(SAT_MAX_POINTS);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aPosLow", new THREE.BufferAttribute(posLow, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geo.setDrawRange(0, 0);

  satellitesPointsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDeepZoomMode: { value: 0.0 },
      uSatRefHi: { value: new THREE.Vector3(0, 0, -305) },
      uSatRefLo: { value: new THREE.Vector3(0, 0, 0) },
      uSatCamRight: { value: new THREE.Vector3(1, 0, 0) },
      uSatCamUp: { value: new THREE.Vector3(0, 1, 0) },
      uSatCamFwd: { value: new THREE.Vector3(0, 0, -1) },
      uSatRefRadius: { value: 305.0 }
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aPosLow;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uPixelRatio;
      uniform float uDeepZoomMode;
      uniform vec3 uSatRefHi;
      uniform vec3 uSatRefLo;
      uniform vec3 uSatCamRight;
      uniform vec3 uSatCamUp;
      uniform vec3 uSatCamFwd;
      uniform float uSatRefRadius;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        // הקרנת 48-ביט יחסית למרכז המצלמה בזום עמוק (FOV < 0.8°) — מונע קפיצות ורעידות
        if (uDeepZoomMode > 0.5) {
          vec3 delta = (position - uSatRefHi) + (aPosLow - uSatRefLo);
          float vx = dot(delta, uSatCamRight);
          float vy = dot(delta, uSatCamUp);
          float vz = uSatRefRadius + dot(delta, uSatCamFwd);
          if (vz <= 1.0) {
            vAlpha = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            return;
          }
          gl_Position = projectionMatrix * vec4(vx, vy, -vz, 1.0);
          gl_PointSize = (aAlpha > 0.01) ? clamp(aSize * uPixelRatio, 1.8, 22.0) : 0.0;
          #include <logdepthbuf_vertex>
          return;
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (aAlpha > 0.01) ? clamp(aSize * uPixelRatio, 1.8, 22.0) : 0.0;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        #include <logdepthbuf_fragment>
        if (vAlpha <= 0.01) discard;
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 7.5);
        float halo = exp(-d * 3.4) * 0.52 * smoothstep(1.0, 0.55, d);
        vec3 col = mix(vColor, vec3(1.0), core * 0.72);
        gl_FragColor = vec4(col, clamp(core + halo, 0.0, 1.0) * vAlpha);
      }
    `
  });

  satellitesPointsMesh = new THREE.Points(geo, satellitesPointsMat);
  satellitesPointsMesh.frustumCulled = false;
  satellitesPointsMesh.renderOrder = 5;
  satellitesHorizonGroup.add(satellitesPointsMesh);

  const arcGeo = new THREE.BufferGeometry();
  const arcMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  satellitesArcsLine = new THREE.LineSegments(arcGeo, arcMat);
  satellitesArcsLine.frustumCulled = false;
  satellitesArcsLine.visible = false;
  satellitesHorizonGroup.add(satellitesArcsLine);

  sat3dModelHolder = new THREE.Group();
  sat3dModelHolder.visible = false;
  sat3dModelHolder.renderOrder = 6;
  satellitesHorizonGroup.add(sat3dModelHolder);
}

function getSunEciUnitVec(utcDate) {
  if (typeof Astronomy !== "undefined") {
    const v = Astronomy.GeoVector("Sun", utcDate, false);
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  }
  return { x: 1, y: 0, z: 0 };
}

function isSatSunlitEci(posEci, sunUnit) {
  const proj = posEci.x * sunUnit.x + posEci.y * sunUnit.y + posEci.z * sunUnit.z;
  if (proj >= 0) return true;
  const r2 = posEci.x * posEci.x + posEci.y * posEci.y + posEci.z * posEci.z;
  const perp2 = Math.max(0, r2 - proj * proj);
  return perp2 > (6378.137 * 6378.137);
}

// חישוב בהירות נראית פיזיקלית של לוויין (נוסחת סטלריום/מולצ׳ן: stdMag + מרחק + פאזת שמש + הכחדה אטמוספרית)
function computeSatelliteApparentMag(stdMag, rangeKm, posEci, obsEciX, obsEciY, obsEciZ, sunEci, elDeg, isSunlit, atmoOn) {
  if (!isSunlit) return 99.0;
  const dx = obsEciX - posEci.x;
  const dy = obsEciY - posEci.y;
  const dz = obsEciZ - posEci.z;
  const dLen = Math.hypot(dx, dy, dz) || 1.0;
  const cosPa = Math.max(-1.0, Math.min(1.0, (sunEci.x * dx + sunEci.y * dy + sunEci.z * dz) / dLen));
  const pa = Math.acos(cosPa);
  const phi = Math.max(0.015, Math.sin(pa) + (Math.PI - pa) * Math.cos(pa));
  let ext = 0.0;
  if (atmoOn && elDeg < 60.0) {
    const sinEl = Math.sin(Math.max(1.0, elDeg) * DEG_TO_RAD);
    const airmass = 1.0 / Math.max(0.08, sinEl + 0.025 * Math.exp(-11.0 * sinEl));
    ext = 0.14 * Math.max(0.0, airmass - 1.0);
  }
  return stdMag + 5.0 * Math.log10(Math.max(100.0, rangeKm) / 1000.0) - 2.5 * Math.log10(phi) + ext;
}

function getSatelliteDisplayAngRadiusDeg(pickObj) {
  if (!pickObj || !pickObj.satData) return 0.002;
  const spanM = pickObj.satData.spanM || 6.0;
  const rangeM = Math.max(150000, (pickObj.rangeKm || 600) * 1000.0);
  const realHalfDeg = Math.atan((spanM * 0.5) / rangeM) * RAD_TO_DEG;
  return Math.max(realHalfDeg, 0.00055);
}

function getIdealSatelliteZoomFov(pickObj) {
  const angDiamDeg = getSatelliteDisplayAngRadiusDeg(pickObj) * 2.0;
  return Math.max(0.0018, Math.min(0.09, angDiamDeg * 3.8));
}

/* =========================================================================
   4. לולאת עדכון חיה במבט האופק בלבד (דו-שכבתית 60fps + סינון בהירות כסטלריום)
   ========================================================================= */
const _satColorTmp = new THREE.Color();
const _satEqAxisX = new THREE.Vector3(1, 0, 0);
const _satTmpH = new THREE.Vector3();
const _satTmpW = new THREE.Vector3();
const _satTmpInvZ = new THREE.Quaternion();
const _satTmpTargetDir = new THREE.Vector3();
const _satDzInvHQuat = new THREE.Quaternion();
const _satDzCamRight = new THREE.Vector3();
const _satDzCamUp = new THREE.Vector3();
const _satDzCamFwd = new THREE.Vector3();
const _satLocalPos = new THREE.Vector3();
const _satLocalAhead = new THREE.Vector3();
const _satLocalUp = new THREE.Vector3(0, 1, 0);
const _satLookMat = new THREE.Matrix4();

let _satSgp4EpochMode = 0;
function detectSatSgp4EpochMode(satrec, refUtcMs) {
  if (_satSgp4EpochMode !== 0) return _satSgp4EpochMode;
  if (typeof satellite === "undefined" || typeof satellite.sgp4 !== "function" || typeof satrec.jdsatepoch !== "number") {
    _satSgp4EpochMode = -1;
    return _satSgp4EpochMode;
  }
  try {
    const wholeMs = Math.floor(refUtcMs / 1000) * 1000;
    const refPv = satellite.propagate(satrec, new Date(wholeMs));
    if (!refPv || !refPv.position) { _satSgp4EpochMode = -1; return _satSgp4EpochMode; }
    const jd0 = (wholeMs / 86400000.0) + 2440587.5;
    const hasFProp = typeof satrec.jdsatepochF === "number";
    const epSum = hasFProp ? (satrec.jdsatepoch + satrec.jdsatepochF) : satrec.jdsatepoch;
    const pvCheck = satellite.sgp4(satrec, (jd0 - epSum) * 1440.0);
    const err = (pvCheck && pvCheck.position)
      ? Math.hypot(pvCheck.position.x - refPv.position.x, pvCheck.position.y - refPv.position.y, pvCheck.position.z - refPv.position.z)
      : 1e9;
    _satSgp4EpochMode = err < 0.05 ? (hasFProp ? 2 : 1) : -1;
  } catch (e) {
    _satSgp4EpochMode = -1;
  }
  return _satSgp4EpochMode;
}

function propagateSatExact(satrec, utcMs) {
  const mode = detectSatSgp4EpochMode(satrec, utcMs);
  if (mode === 1 || mode === 2) {
    const jdNow = (utcMs / 86400000.0) + 2440587.5;
    const ep = (typeof satrec.jdsatepochF === "number") ? (satrec.jdsatepoch + satrec.jdsatepochF) : satrec.jdsatepoch;
    const pv = satellite.sgp4(satrec, (jdNow - ep) * 1440.0);
    if (pv && pv.position && !isNaN(pv.position.x)) return pv;
  }
  return satellite.propagate(satrec, new Date(utcMs));
}

function getSatGstimeExact(utcMs) {
  const jdNow = (utcMs / 86400000.0) + 2440587.5;
  const g = satellite.gstime(jdNow);
  if (typeof g === "number" && !isNaN(g)) return g;
  return satellite.gstime(new Date(utcMs));
}

// חישוב מיידי לפי דרישה עבור לוויין בודד (עבור החיפוש 🔍 ופרטי עצם — גם כשהלוויין מתחת לאופק!)
function ensureSatelliteLiveState(pickObj, requireRaDec = false) {
  if (!pickObj || !pickObj.isSatellite || !pickObj.satData || typeof satellite === "undefined") return null;
  const item = satellitesByNorad.get(pickObj.satData.norad);
  if (!item || !item.satrec) return null;

  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const utcMs = (jd - 2440587.5) * 86400000.0;
  const sameCity = (item.lastPropLocKey === activeLocationKey);
  const raDecReady = !requireRaDec || item.hasLiveRaDec;
  if (sameCity && raDecReady && Math.abs(utcMs - item.lastPropUtcMs) < 900 && item.lastPropUtcMs > 0) {
    return pickObj;
  }

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const gmst = getSatGstimeExact(utcMs);
  const pv = propagateSatExact(item.satrec, utcMs);
  if (!pv || !pv.position || isNaN(pv.position.x)) return pickObj;

  const posEci = pv.position;
  const velEci = pv.velocity || { x: 0, y: 0, z: 0 };
  const posEcf = satellite.eciToEcf(posEci, gmst);
  const look = satellite.ecfToLookAngles(obsGd, posEcf);
  const gd = satellite.eciToGeodetic(posEci, gmst);
  const elDeg = look.elevation * RAD_TO_DEG;
  const appElDeg = elDeg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(elDeg) : 0);
  const azDeg = ((look.azimuth * RAD_TO_DEG) % 360 + 360) % 360;
  const sunEci = getSunEciUnitVec(new Date(utcMs));
  const sunlit = isSatSunlitEci(posEci, sunEci);
  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;

  const obsR = 6378.137 + obsGd.height;
  const obsLst = gmst + obsGd.longitude;
  const obsCosLat = Math.cos(obsGd.latitude);
  const obsEciX = obsR * obsCosLat * Math.cos(obsLst);
  const obsEciY = obsR * obsCosLat * Math.sin(obsLst);
  const obsEciZ = obsR * Math.sin(obsGd.latitude);

  pickObj.azDeg = azDeg;
  pickObj.elDeg = elDeg;
  pickObj.appElDeg = appElDeg;
  pickObj.altKm = gd.height;
  pickObj.rangeKm = look.rangeSat;
  pickObj.speedKmS = Math.hypot(velEci.x, velEci.y, velEci.z);
  pickObj.latDeg = satellite.degreesLat(gd.latitude);
  pickObj.lonDeg = satellite.degreesLong(gd.longitude);
  pickObj.isSunlit = sunlit;
  pickObj.mag = sunlit
    ? computeSatelliteApparentMag(item.data.stdMag, look.rangeSat, posEci, obsEciX, obsEciY, obsEciZ, sunEci, elDeg, true, atmoOn)
    : (item.data.stdMag + 6.5);
  item.appElDeg = appElDeg;
  item.azDeg = azDeg;
  item.lastPropUtcMs = utcMs;
  item.lastPropLocKey = activeLocationKey;

  if (typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid && threeZodiacGroup) {
    const { worldNorth, worldEast, worldUp } = lastHorizonBasis;
    const elR = appElDeg * DEG_TO_RAD;
    const azR = azDeg * DEG_TO_RAD;
    _satTmpH.copy(worldNorth).multiplyScalar(Math.cos(azR)).addScaledVector(worldEast, Math.sin(azR));
    _satTmpW.copy(_satTmpH).multiplyScalar(Math.cos(elR)).addScaledVector(worldUp, Math.sin(elR)).normalize();
    if (!pickObj.worldDir) pickObj.worldDir = new THREE.Vector3();
    pickObj.worldDir.copy(_satTmpW);
    _satTmpInvZ.copy(threeZodiacGroup.quaternion).invert();
    pickObj.dir.copy(_satTmpW).applyQuaternion(_satTmpInvZ).normalize();

    // חישוב RA/Dec J2000 אמיתי (גם כשהלוויין מתחת לאופק!) עבור פאנל "פרטי עצם"
    const trueElR = elDeg * DEG_TO_RAD;
    _satTmpW.copy(_satTmpH).multiplyScalar(Math.cos(trueElR)).addScaledVector(worldUp, Math.sin(trueElR)).normalize();
    _satTmpTargetDir.copy(_satTmpW).applyQuaternion(_satTmpInvZ).normalize();
    const eps = 23.4392911 * DEG_TO_RAD;
    _satTmpTargetDir.applyAxisAngle(_satEqAxisX, eps).normalize();
    pickObj.decDeg = Math.asin(Math.max(-1, Math.min(1, _satTmpTargetDir.y))) * RAD_TO_DEG;
    pickObj.raDeg = ((Math.atan2(-_satTmpTargetDir.z, _satTmpTargetDir.x) * RAD_TO_DEG) % 360 + 360) % 360;
    item.hasLiveRaDec = true;
  }
  return pickObj;
}

function updateSatellitesDeepZoomUniforms() {
  if (!satellitesPointsMat || !satellitesPointsMat.uniforms || !satellitesPointsMat.uniforms.uDeepZoomMode) return;
  const u = satellitesPointsMat.uniforms;
  const enableDeep = Boolean(
    isGroundMode &&
    showSatellitesLayer &&
    groundDiveProgress >= 0.99 &&
    threeCamera &&
    threeCamera.fov < 0.8 &&
    groundHorizonGroup
  );
  if (!enableDeep) {
    u.uDeepZoomMode.value = 0.0;
    return;
  }

  threeCamera.updateMatrixWorld();
  const me = threeCamera.matrixWorld.elements;
  _satDzInvHQuat.copy(groundHorizonGroup.quaternion).invert();

  _satDzCamRight.set(me[0], me[1], me[2]).normalize().applyQuaternion(_satDzInvHQuat).normalize();
  _satDzCamUp.set(me[4], me[5], me[6]).normalize().applyQuaternion(_satDzInvHQuat).normalize();
  _satDzCamFwd.set(-me[8], -me[9], -me[10]).normalize().applyQuaternion(_satDzInvHQuat).normalize();

  const rSky = 305.0;
  const cx = _satDzCamFwd.x * rSky;
  const cy = _satDzCamFwd.y * rSky;
  const cz = _satDzCamFwd.z * rSky;
  const hx = Math.fround(cx), hy = Math.fround(cy), hz = Math.fround(cz);

  u.uSatRefHi.value.set(hx, hy, hz);
  u.uSatRefLo.value.set(cx - hx, cy - hy, cz - hz);
  u.uSatCamRight.value.copy(_satDzCamRight);
  u.uSatCamUp.value.copy(_satDzCamUp);
  u.uSatCamFwd.value.copy(_satDzCamFwd);
  u.uSatRefRadius.value = rSky;
  u.uDeepZoomMode.value = 1.0;
}

function computeSatSmoothstep(e0, e1, x) {
  const t = Math.max(0.0, Math.min(1.0, (x - e0) / Math.max(1e-5, e1 - e0)));
  return t * t * (3.0 - 2.0 * t);
}

function updateSatellites3D(utcDate, effectiveDaylight = 0.0, starMagLimit = 6.0) {
  if (typeof satellite === "undefined") return;
  if (!satellitesInitialized) initSatellites3D();

  if (!isGroundMode) {
    if (satellitesHorizonGroup) satellitesHorizonGroup.visible = false;
    return;
  }

  ensureSatellitesHorizonGroup();
  if (!satellitesHorizonGroup) return;
  satellitesHorizonGroup.visible = showSatellitesLayer;
  if (!showSatellitesLayer || !satellitesRuntime.length) {
    if (satellitesPointsMesh) satellitesPointsMesh.geometry.setDrawRange(0, 0);
    if (sat3dModelHolder) sat3dModelHolder.visible = false;
    if (satellitesArcsLine) satellitesArcsLine.visible = false;
    return;
  }

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const utcMs = utcDate.getTime();
  const gmst = getSatGstimeExact(utcMs);
  const sunEci = getSunEciUnitVec(utcDate);
  const fovNow = threeCamera ? threeCamera.fov : 60;
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;
  const hasBasis = typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid && threeZodiacGroup;
  if (hasBasis) _satTmpInvZ.copy(threeZodiacGroup.quaternion).invert();

  const obsR = 6378.137 + obsGd.height;
  const obsLst = gmst + obsGd.longitude;
  const obsCosLat = Math.cos(obsGd.latitude);
  const obsEciX = obsR * obsCosLat * Math.cos(obsLst);
  const obsEciY = obsR * obsCosLat * Math.sin(obsLst);
  const obsEciZ = obsR * Math.sin(obsGd.latitude);

  // סף בהירות אחיד עם הכוכבים (+ מעט מרווח לדמדומים, ודעיכה מלאה באור יום כש-atmoOn פעיל)
  const satMagLimit = (typeof starMagLimit === "number" && isFinite(starMagLimit)) ? (starMagLimit + 0.45) : 6.0;
  const daySkyFade = atmoOn ? (1.0 - computeSatSmoothstep(0.62, 0.90, effectiveDaylight)) : 1.0;

  const totalCount = satellitesRuntime.length;
  const selSatPick = (typeof groundSelectedStar !== "undefined" && groundSelectedStar && groundSelectedStar.isSatellite)
    ? groundSelectedStar
    : null;

  const sweepKey = `${activeLocationKey}_${satellitesTleVersion}_${gndOn ? 1 : 0}`;
  const timeJumped = Math.abs(utcMs - satLastPropUtcMs) > 90000;
  const needFullSweep = (totalCount <= 800) || (sweepKey !== satLastFullSweepKey) || timeJumped || satActiveIndices.length === 0;
  satLastPropUtcMs = utcMs;

  const indicesToProcess = [];
  if (needFullSweep) {
    satLastFullSweepKey = sweepKey;
    satActiveIndices = [];
    for (let i = 0; i < totalCount; i++) {
      satellitesRuntime[i].inActiveSet = false;
      indicesToProcess.push(i);
    }
  } else {
    const nextActive = [];
    for (let k = 0; k < satActiveIndices.length; k++) {
      const idx = satActiveIndices[k];
      if (idx >= totalCount) continue;
      const it = satellitesRuntime[idx];
      if (it.appElDeg < -13.0 && !it.data.isStation && it.pickObj !== selSatPick) {
        it.inActiveSet = false;
        it.visibleInHorizon = false;
        it.skyVisibility = 0.0;
        continue;
      }
      nextActive.push(idx);
      indicesToProcess.push(idx);
    }
    satActiveIndices = nextActive;

    const batchSize = 600;
    for (let b = 0; b < batchSize; b++) {
      const idx = (satBgCursor + b) % totalCount;
      if (!satellitesRuntime[idx].inActiveSet) {
        indicesToProcess.push(idx);
      }
    }
    satBgCursor = (satBgCursor + batchSize) % totalCount;

    if (selSatPick && selSatPick.satData) {
      const selRt = satellitesByNorad.get(selSatPick.satData.norad);
      if (selRt && !selRt.inActiveSet) {
        const sIdx = satellitesRuntime.indexOf(selRt);
        if (sIdx >= 0) {
          selRt.inActiveSet = true;
          satActiveIndices.push(sIdx);
          indicesToProcess.push(sIdx);
        }
      }
    }
  }

  const posAttr = satellitesPointsMesh.geometry.attributes.position;
  const posLowAttr = satellitesPointsMesh.geometry.attributes.aPosLow;
  const colAttr = satellitesPointsMesh.geometry.attributes.aColor;
  const sizeAttr = satellitesPointsMesh.geometry.attributes.aSize;
  const alphaAttr = satellitesPointsMesh.geometry.attributes.aAlpha;
  const posArr = posAttr.array;
  const posLowArr = posLowAttr.array;
  const colArr = colAttr.array;
  const sizeArr = sizeAttr.array;
  const alphaArr = alphaAttr.array;

  const rSky = 305.0;
  let activeModelItem = null;
  let drawCount = 0;

  for (let p = 0; p < indicesToProcess.length; p++) {
    const idx = indicesToProcess[p];
    const item = satellitesRuntime[idx];
    if (!item || !item.satrec) continue;

    const pv = propagateSatExact(item.satrec, utcMs);
    if (!pv || !pv.position || isNaN(pv.position.x)) {
      item.visibleInHorizon = false;
      item.skyVisibility = 0.0;
      continue;
    }

    const posEci = pv.position;
    const posEcf = satellite.eciToEcf(posEci, gmst);
    const look = satellite.ecfToLookAngles(obsGd, posEcf);
    const elDeg = look.elevation * RAD_TO_DEG;
    const appElDeg = elDeg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(elDeg) : 0);
    const azDeg = ((look.azimuth * RAD_TO_DEG) % 360 + 360) % 360;

    item.appElDeg = appElDeg;
    item.azDeg = azDeg;
    item.lastPropUtcMs = utcMs;
    item.lastPropLocKey = activeLocationKey;

    const pk = item.pickObj;
    const isSelected = (pk === selSatPick);
    pk.azDeg = azDeg;
    pk.elDeg = elDeg;
    pk.appElDeg = appElDeg;
    pk.rangeKm = look.rangeSat;

    if (!item.inActiveSet && (appElDeg >= -10.0 || item.data.isStation || isSelected)) {
      item.inActiveSet = true;
      satActiveIndices.push(idx);
    }

    const visibleNow = (!gndOn && (totalCount <= 1000 || appElDeg >= -10.0 || isSelected || item.data.isStation)) || appElDeg >= 0.0;
    item.visibleInHorizon = visibleNow;
    if (!visibleNow) {
      item.skyVisibility = 0.0;
      if (!isSelected) continue;
    }

    const sunlit = isSatSunlitEci(posEci, sunEci);
    pk.isSunlit = sunlit;
    pk.tleSource = item.tleSource;

    const appMag = computeSatelliteApparentMag(
      item.data.stdMag, look.rangeSat, posEci,
      obsEciX, obsEciY, obsEciZ, sunEci, elDeg, sunlit, atmoOn
    );
    pk.mag = sunlit ? appMag : (item.data.stdMag + 6.5);

    // סינון פיזיקלי כסטלריום: לוויינים בצל כדוה״א מוסתרים (למעט נבחר), והמוארים נשלטים ע״י סף הבהירות של הזום!
    let skyVis = 0.0;
    if (visibleNow && sunlit && daySkyFade > 0.01) {
      const deltaMag = satMagLimit - appMag;
      const magVis = computeSatSmoothstep(-0.45, 0.95, deltaMag);
      skyVis = magVis * daySkyFade;
    }
    item.skyVisibility = skyVis;

    const shouldDrawOrTrack = isSelected || (visibleNow && skyVis > 0.02);
    if (!shouldDrawOrTrack) continue;

    if (isSelected || item.data.isStation || skyVis > 0.05) {
      const velEci = pv.velocity || { x: 0, y: 0, z: 0 };
      const gd = satellite.eciToGeodetic(posEci, gmst);
      pk.altKm = gd.height;
      pk.speedKmS = Math.hypot(velEci.x, velEci.y, velEci.z);
      pk.latDeg = satellite.degreesLat(gd.latitude);
      pk.lonDeg = satellite.degreesLong(gd.longitude);
    }

    const elR = appElDeg * DEG_TO_RAD;
    const azR = azDeg * DEG_TO_RAD;
    const lx = rSky * Math.cos(elR) * Math.sin(azR);
    const ly = rSky * Math.sin(elR);
    const lz = -rSky * Math.cos(elR) * Math.cos(azR);
    item.lx = lx; item.ly = ly; item.lz = lz;

    if (hasBasis) {
      const { worldNorth, worldEast, worldUp } = lastHorizonBasis;
      _satTmpH.copy(worldNorth).multiplyScalar(Math.cos(azR)).addScaledVector(worldEast, Math.sin(azR));
      _satTmpW.copy(_satTmpH).multiplyScalar(Math.cos(elR)).addScaledVector(worldUp, Math.sin(elR)).normalize();
      if (!pk.worldDir) pk.worldDir = new THREE.Vector3();
      pk.worldDir.copy(_satTmpW);
      pk.dir.copy(_satTmpW).applyQuaternion(_satTmpInvZ).normalize();

      if (isSelected) {
        const trueElR = elDeg * DEG_TO_RAD;
        _satTmpW.copy(_satTmpH).multiplyScalar(Math.cos(trueElR)).addScaledVector(worldUp, Math.sin(trueElR)).normalize();
        _satTmpTargetDir.copy(_satTmpW).applyQuaternion(_satTmpInvZ).normalize();
        const eps = 23.4392911 * DEG_TO_RAD;
        _satTmpTargetDir.applyAxisAngle(_satEqAxisX, eps).normalize();
        pk.decDeg = Math.asin(Math.max(-1, Math.min(1, _satTmpTargetDir.y))) * RAD_TO_DEG;
        pk.raDeg = ((Math.atan2(-_satTmpTargetDir.z, _satTmpTargetDir.x) * RAD_TO_DEG) % 360 + 360) % 360;
        item.hasLiveRaDec = true;
      }
    }

    const effectiveVis = isSelected ? Math.max(skyVis, fovNow < 6.0 ? 0.88 : 0.45) : skyVis;

    let hidePointForModel = false;
    if (isSelected && visibleNow && fovNow < 1.2) {
      activeModelItem = item;
      if (fovNow < 0.25) hidePointForModel = true;
    }

    if (visibleNow && effectiveVis > 0.02 && !hidePointForModel && drawCount < SAT_MAX_POINTS) {
      const p3 = drawCount * 3;
      const lxHi = Math.fround(lx), lyHi = Math.fround(ly), lzHi = Math.fround(lz);
      posArr[p3] = lxHi;
      posArr[p3 + 1] = lyHi;
      posArr[p3 + 2] = lzHi;
      posLowArr[p3] = lx - lxHi;
      posLowArr[p3 + 1] = ly - lyHi;
      posLowArr[p3 + 2] = lz - lzHi;

      _satColorTmp.setHex(item.data.color);
      colArr[p3] = _satColorTmp.r;
      colArr[p3 + 1] = _satColorTmp.g;
      colArr[p3 + 2] = _satColorTmp.b;

      const deltaMag = Math.max(0.0, satMagLimit - appMag);
      const basePx = item.data.isStation
        ? Math.min(9.0, 5.2 + deltaMag * 0.45)
        : Math.min(6.8, 2.2 + Math.pow(deltaMag, 1.15) * 0.55);
      const fadeModel = (isSelected && fovNow < 1.2) ? Math.max(0.0, (fovNow - 0.25) / 0.95) : 1.0;
      sizeArr[drawCount] = isSelected ? Math.max(basePx, 6.8) : basePx;
      alphaArr[drawCount] = effectiveVis * (sunlit ? 0.96 : 0.55) * fadeModel;
      drawCount++;
    }
  }

  posAttr.needsUpdate = true;
  posLowAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  sizeAttr.needsUpdate = true;
  alphaAttr.needsUpdate = true;
  satellitesPointsMesh.geometry.setDrawRange(0, drawCount);

  updateSatelliteDeepZoomModel(activeModelItem, utcDate, obsGd, fovNow);
  updateSatelliteHorizonArcs(utcDate, obsGd, gndOn, selSatPick, effectiveDaylight);
}

function updateSatelliteDeepZoomModel(item, utcDate, obsGd, fovNow) {
  if (!sat3dModelHolder) return;
  if (!item || !item.visibleInHorizon || fovNow >= 1.2) {
    sat3dModelHolder.visible = false;
    return;
  }

  const mType = item.data.modelType || "solar_sat";
  if (sat3dActiveModelType !== mType) {
    Object.values(sat3dModelsByType).forEach(m => { m.visible = false; });
    const m = buildSatellite3DModel(mType);
    if (m.parent !== sat3dModelHolder) sat3dModelHolder.add(m);
    m.visible = true;
    sat3dActiveModelType = mType;
  }

  if (typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid && typeof threeSunMesh !== "undefined" && threeSunMesh) {
    const sunW = new THREE.Vector3();
    threeSunMesh.getWorldPosition(sunW);
    sunW.sub(lastHorizonBasis.observerWorldPos).normalize();
    SAT_MODEL_SUN_UNIFORM.value.copy(sunW);
  }
  SAT_MODEL_LIT_UNIFORM.value = item.pickObj.isSunlit ? 1.0 : 0.16;

  sat3dModelHolder.position.set(item.lx, item.ly, item.lz);

  const aheadMs = utcDate.getTime() + 1000;
  const pv2 = propagateSatExact(item.satrec, aheadMs);
  _satLocalPos.set(item.lx, item.ly, item.lz);
  let oriented = false;
  if (pv2 && pv2.position && !isNaN(pv2.position.x)) {
    const l2 = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(pv2.position, getSatGstimeExact(aheadMs)));
    const e2Deg = l2.elevation * RAD_TO_DEG;
    const e2R = (e2Deg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(e2Deg) : 0)) * DEG_TO_RAD;
    const a2R = l2.azimuth;
    const rSky = 305.0;
    _satLocalAhead.set(
      rSky * Math.cos(e2R) * Math.sin(a2R),
      rSky * Math.sin(e2R),
      -rSky * Math.cos(e2R) * Math.cos(a2R)
    );
    if (_satLocalAhead.distanceToSquared(_satLocalPos) > 1e-8) {
      _satLookMat.lookAt(_satLocalAhead, _satLocalPos, _satLocalUp);
      sat3dModelHolder.quaternion.setFromRotationMatrix(_satLookMat);
      sat3dModelHolder.rotateZ(0.28);
      sat3dModelHolder.rotateX(0.18);
      oriented = true;
    }
  }
  if (!oriented) {
    _satLocalAhead.set(0, 0, 0);
    _satLookMat.lookAt(_satLocalAhead, _satLocalPos, _satLocalUp);
    sat3dModelHolder.quaternion.setFromRotationMatrix(_satLookMat);
    sat3dModelHolder.rotateY(0.5);
  }

  const angRad = getSatelliteDisplayAngRadiusDeg(item.pickObj) * DEG_TO_RAD;
  const worldDiam = 2.0 * 305.0 * Math.tan(angRad);
  const revealT = Math.min(1.0, Math.max(0.0, (1.2 - fovNow) / 0.8));
  sat3dModelHolder.scale.setScalar(Math.max(0.002, worldDiam * revealT));
  sat3dModelHolder.visible = revealT > 0.02;
  sat3dModelHolder.updateMatrixWorld(true);
}

function updateSatelliteHorizonArcs(utcDate, obsGd, gndOn, selSatPick, effectiveDaylight = 0.0) {
  if (!satellitesArcsLine) return;
  if (!showSatelliteOrbits) {
    satellitesArcsLine.visible = false;
    return;
  }

  const nowMs = performance.now();
  const selNorad = selSatPick && selSatPick.satData ? selSatPick.satData.norad : "";
  const dayBucket = Math.round(effectiveDaylight * 10);
  const arcKey = `${activeLocationKey}_${Math.floor(utcDate.getTime() / 15000)}_${selNorad}_${gndOn ? 1 : 0}_${dayBucket}_${satellitesTleVersion}`;
  if (arcKey === satLastArcKey && (nowMs - satLastArcBuildMs) < 12000) {
    const posA = satellitesArcsLine.geometry.attributes.position;
    satellitesArcsLine.visible = Boolean(posA && posA.count >= 2);
    return;
  }
  satLastArcKey = arcKey;
  satLastArcBuildMs = nowMs;

  const targets = [];
  const srcList = satActiveIndices.length > 0 ? satActiveIndices : null;
  const len = srcList ? srcList.length : satellitesRuntime.length;
  for (let k = 0; k < len; k++) {
    const it = satellitesRuntime[srcList ? srcList[k] : k];
    if (!it || !it.visibleInHorizon || !it.satrec) continue;
    if (it.pickObj === selSatPick) {
      targets.unshift(it);
    } else if (it.pickObj.altKm < 3000 && it.skyVisibility > 0.12) {
      targets.push(it);
    }
  }
  targets.sort((a, b) => {
    if (a.pickObj === selSatPick) return -1;
    if (b.pickObj === selSatPick) return 1;
    return a.pickObj.mag - b.pickObj.mag;
  });

  const chosen = targets.slice(0, 11);
  const segPos = [];
  const segCol = [];
  const baseMs = utcDate.getTime();
  const rSky = 304.0;

  for (let c = 0; c < chosen.length; c++) {
    const it = chosen[c];
    _satColorTmp.setHex(it.data.color);
    const isSel = it.pickObj === selSatPick;
    const mul = isSel ? 1.0 : 0.65;
    let prev = null;
    for (let s = -360; s <= 360; s += 20) {
      const ms = baseMs + s * 1000;
      const p2 = propagateSatExact(it.satrec, ms);
      if (!p2 || !p2.position || isNaN(p2.position.x)) { prev = null; continue; }
      const l2 = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(p2.position, getSatGstimeExact(ms)));
      const e2Deg = l2.elevation * RAD_TO_DEG;
      const e2 = (e2Deg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(e2Deg) : 0)) * DEG_TO_RAD;
      if (!gndOn || e2 >= 0.0) {
        const cur = [
          rSky * Math.cos(e2) * Math.sin(l2.azimuth),
          rSky * Math.sin(e2),
          -rSky * Math.cos(e2) * Math.cos(l2.azimuth)
        ];
        if (prev) {
          segPos.push(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2]);
          segCol.push(_satColorTmp.r * mul, _satColorTmp.g * mul, _satColorTmp.b * mul, _satColorTmp.r * mul, _satColorTmp.g * mul, _satColorTmp.b * mul);
        }
        prev = cur;
      } else {
        prev = null;
      }
    }
  }

  if (segPos.length >= 6) {
    if (satellitesArcsLine.geometry) satellitesArcsLine.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(segPos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(segCol, 3));
    satellitesArcsLine.geometry = g;
    satellitesArcsLine.visible = true;
  } else {
    satellitesArcsLine.visible = false;
  }
}

/* =========================================================================
   5. זיהוי עכבר/לחיצה ותוויות 2D במבט האופק
   ========================================================================= */
function findNearestSatelliteInHorizon(rayWorldDir, fovDeg) {
  if (!showSatellitesLayer || !isGroundMode || !satellitesRuntime.length || !threeZodiacGroup) return null;
  const maxAngRad = Math.max(0.0012, Math.min(1.6, fovDeg * 0.026)) * DEG_TO_RAD;
  const maxChord = 2.0 * Math.sin(maxAngRad * 0.5);
  const maxDistSq = maxChord * maxChord;
  const rx = rayWorldDir.x, ry = rayWorldDir.y, rz = rayWorldDir.z;

  let best = null;
  let bestScore = -Infinity;
  const srcList = satActiveIndices.length > 0 ? satActiveIndices : null;
  const len = srcList ? srcList.length : satellitesRuntime.length;

  for (let k = 0; k < len; k++) {
    const it = satellitesRuntime[srcList ? srcList[k] : k];
    if (!it || !it.visibleInHorizon) continue;
    const isSel = (typeof groundSelectedStar !== "undefined" && groundSelectedStar === it.pickObj);
    if (!isSel && it.skyVisibility <= 0.04) continue;
    const wd = it.pickObj.worldDir;
    if (!wd) continue;
    const dx = rx - wd.x, dy = ry - wd.y, dz = rz - wd.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq <= maxDistSq) {
      const score = (1.0 - Math.sqrt(distSq / maxDistSq)) + (it.data.isStation ? 0.35 : 0.0) - (it.pickObj.mag * 0.02);
      if (score > bestScore) {
        bestScore = score;
        best = it.pickObj;
      }
    }
  }
  return best;
}

function collectSatelliteLabelCandidates(camPos, localCamFwd, zQuat, cosViewCone, fovNow, cssW, cssH, outCandidates) {
  if (!showSatellitesLayer || !showSatelliteLabels || !isGroundMode || !satellitesRuntime.length || !threeCamera) return;
  const proj = new THREE.Vector3();

  const visibleSats = [];
  const srcList = satActiveIndices.length > 0 ? satActiveIndices : null;
  const len = srcList ? srcList.length : satellitesRuntime.length;
  for (let k = 0; k < len; k++) {
    const it = satellitesRuntime[srcList ? srcList[k] : k];
    if (!it || !it.visibleInHorizon) continue;
    const isSel = (typeof groundSelectedStar !== "undefined" && groundSelectedStar === it.pickObj);
    if (!isSel && it.skyVisibility <= 0.06) continue;
    if (it.pickObj.dir.dot(localCamFwd) < cosViewCone) continue;
    visibleSats.push(it);
  }
  if (!visibleSats.length) return;

  visibleSats.sort((a, b) => {
    if (groundSelectedStar === a.pickObj) return -1;
    if (groundSelectedStar === b.pickObj) return 1;
    if (a.data.isStation !== b.data.isStation) return a.data.isStation ? -1 : 1;
    return a.pickObj.mag - b.pickObj.mag;
  });

  const maxLabels = fovNow < 8 ? 24 : (fovNow < 25 ? 14 : 10);
  const limit = Math.min(visibleSats.length, maxLabels);

  for (let i = 0; i < limit; i++) {
    const it = visibleSats[i];
    const isSel = (groundSelectedStar === it.pickObj);
    const wd = it.pickObj.worldDir;
    if (!wd) continue;
    proj.copy(camPos).addScaledVector(wd, 100).project(threeCamera);
    if (proj.z > 1.0 || proj.z < -1.0) continue;
    const sx = (proj.x * 0.5 + 0.5) * cssW;
    const sy = (-proj.y * 0.5 + 0.5) * cssH;
    if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

    outCandidates.push({
      sx, sy,
      label: `🛰️ ${it.data.shortHeb}${it.pickObj.isSunlit ? "" : " (בצל)"}`,
      type: "meteor",
      alpha: isSel ? 1.0 : Math.min(0.95, Math.max(0.25, it.skyVisibility)),
      priority: isSel ? 1250 : (it.data.isStation ? 420 : 280 - i * 4),
      isSelected: isSel,
      hideIcon: true
    });
  }
}

/* =========================================================================
   6. מאתר מעברים רב-לווייני (לכל הלוויינים הבהירים — 24 / 48 שעות)
   ========================================================================= */
function scanSingleSatelliteNextPass(item, startMs, hoursAhead, obsGd, observer, stepSec = 90) {
  if (!item || !item.satrec) return null;
  let bestSunlit = null;
  let bestAny = null;
  let inPass = false;
  let curPeakEl = -90, curPeakMs = 0;
  const maxSec = hoursAhead * 3600;

  const refinePeak = (roughMs) => {
    let pEl = -90, pMs = roughMs, pSun = false, pNight = false;
    for (let off = -stepSec; off <= stepSec; off += 15) {
      const ms = roughMs + off * 1000;
      const dt = new Date(ms);
      const pv = propagateSatExact(item.satrec, ms);
      if (!pv || !pv.position || isNaN(pv.position.x)) continue;
      const look = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(pv.position, getSatGstimeExact(ms)));
      const el = look.elevation * RAD_TO_DEG;
      if (el > pEl) {
        pEl = el;
        pMs = ms;
        pSun = isSatSunlitEci(pv.position, getSunEciUnitVec(dt));
        if (observer) {
          const sEq = Astronomy.Equator("Sun", dt, observer, true, true);
          const sHor = Astronomy.Horizon(dt, observer, sEq.ra, sEq.dec, "normal");
          pNight = sHor.altitude < -4.0;
        }
      }
    }
    return { peakUtcMs: pMs, maxElDeg: pEl, isSunlit: pSun, isNight: pNight, isVisibleNightPass: pSun && pNight };
  };

  for (let sec = 60; sec <= maxSec; sec += stepSec) {
    const ms = startMs + sec * 1000;
    const pv = propagateSatExact(item.satrec, ms);
    if (!pv || !pv.position || isNaN(pv.position.x)) continue;
    const look = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(pv.position, getSatGstimeExact(ms)));
    const elDeg = look.elevation * RAD_TO_DEG;

    if (elDeg >= 10.0) {
      if (!inPass) {
        inPass = true;
        curPeakEl = elDeg;
        curPeakMs = ms;
      }
      if (elDeg > curPeakEl) {
        curPeakEl = elDeg;
        curPeakMs = ms;
      }
    } else if (inPass) {
      inPass = false;
      if (curPeakEl >= 15.0) {
        const ref = refinePeak(curPeakMs);
        const res = { item, ...ref };
        if (res.isVisibleNightPass && !bestSunlit) {
          bestSunlit = res;
          break;
        }
        if (!bestAny || res.maxElDeg > bestAny.maxElDeg) bestAny = res;
      }
    }
  }
  return bestSunlit || bestAny;
}

function findNextSatellitePass(satIdOrNorad = "iss") {
  if (typeof satellite === "undefined" || !satellitesRuntime.length) return null;
  const key = String(satIdOrNorad || "iss").toLowerCase();
  const item = satellitesByNorad.get(String(satIdOrNorad)) ||
    satellitesRuntime.find(s => s.data.id.toLowerCase() === key || s.data.norad === String(satIdOrNorad)) ||
    satellitesRuntime[0];
  if (!item || !item.satrec) return null;

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const startMs = (jd - 2440587.5) * 86400000.0;
  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const observer = typeof Astronomy !== "undefined" ? new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0)) : null;
  return scanSingleSatelliteNextPass(item, startMs, 48, obsGd, observer, 60);
}

function findUpcomingSatellitePasses(filterMode = "all", maxResults = 9) {
  if (typeof satellite === "undefined" || !satellitesRuntime.length) return [];

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const startMs = (jd - 2440587.5) * 86400000.0;
  const hourBucket = Math.floor(startMs / 1800000);
  const cacheKey = `${activeLocationKey}_${hourBucket}_${filterMode}_${satellitesTleVersion}`;
  if (satPassCache.has(cacheKey)) return satPassCache.get(cacheKey);

  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const observer = typeof Astronomy !== "undefined" ? new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0)) : null;

  let candidates = satellitesRuntime.filter(it => {
    if (!it.satrec || !satelliteGroupState[it.data.group]) return false;
    if (it.data.group === "geo" || it.pickObj.altKm > 15000) return false;
    if (filterMode === "stations") return it.data.isStation;
    return true;
  });

  candidates.sort((a, b) => {
    if (a.data.isStation !== b.data.isStation) return a.data.isStation ? -1 : 1;
    return a.data.mag - b.data.mag;
  });

  const scanCap = filterMode === "stations" ? 8 : 42;
  const hoursAhead = filterMode === "stations" ? 48 : 24;
  const stepSec = filterMode === "stations" ? 60 : 120;
  const passes = [];

  for (let i = 0; i < Math.min(candidates.length, scanCap); i++) {
    const p = scanSingleSatelliteNextPass(candidates[i], startMs, hoursAhead, obsGd, observer, stepSec);
    if (p) passes.push(p);
  }

  passes.sort((a, b) => {
    if (a.isVisibleNightPass !== b.isVisibleNightPass) return a.isVisibleNightPass ? -1 : 1;
    const scoreA = (a.item.data.isStation ? 40 : 0) + a.maxElDeg * 0.6 - a.item.data.mag * 5 - ((a.peakUtcMs - startMs) / 3600000) * 1.4;
    const scoreB = (b.item.data.isStation ? 40 : 0) + b.maxElDeg * 0.6 - b.item.data.mag * 5 - ((b.peakUtcMs - startMs) / 3600000) * 1.4;
    return scoreB - scoreA;
  });

  const top = passes.slice(0, maxResults);
  if (satPassCache.size > 24) satPassCache.clear();
  satPassCache.set(cacheKey, top);
  return top;
}

function jumpToSatellitePass(pass) {
  if (!pass || !pass.item) return;

  const targetUtc = new Date(pass.peakUtcMs);
  let tz = getLocationTimezone(activeLocationKey, targetUtc);
  let localDt = new Date(targetUtc.getTime() + tz * 3600000);
  const tzCheck = getLocationTimezone(activeLocationKey, new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate()));
  if (tzCheck !== tz) {
    tz = tzCheck;
    localDt = new Date(targetUtc.getTime() + tz * 3600000);
  }

  activeDate = new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate());
  activeMinuteOfDay = localDt.getUTCHours() * 60 + localDt.getUTCMinutes() + localDt.getUTCSeconds() / 60;

  setSatellitesVisible(true);
  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  const obsPanel = document.getElementById("obsToolsPanel");
  if (obsPanel) obsPanel.classList.add("hidden");

  if (!isGroundMode && typeof switchView === "function") {
    switchView("horizon");
  }

  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  if (isGroundMode) {
    ensureSatelliteLiveState(pass.item.pickObj);
    groundSelectedStar = pass.item.pickObj;
    groundTrackedTarget = null;
    groundTargetDir = null;
    isGroundLockActive = true;
    if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  }
}

function jumpToNextSatellitePass(satIdOrNorad = "iss") {
  const pass = findNextSatellitePass(satIdOrNorad);
  if (pass) jumpToSatellitePass(pass);
}

function hideSatellitesForSpaceMode() {
  if (satellitesHorizonGroup) satellitesHorizonGroup.visible = false;
  if (sat3dModelHolder) sat3dModelHolder.visible = false;
}

function initSatellitesUI() {
  if (satellitesUiInitialized) return;
  satellitesUiInitialized = true;

  document.getElementById("chkHorizonSatellites")?.addEventListener("change", (e) => {
    setSatellitesVisible(e.target.checked);
  });
  document.getElementById("chkHorizonSatelliteOrbits")?.addEventListener("change", (e) => {
    setSatelliteOrbitsVisible(e.target.checked);
  });
  const cbSatLbl = document.getElementById("chkHorizonSatelliteLabels");
  if (cbSatLbl) {
    cbSatLbl.checked = showSatelliteLabels;
    cbSatLbl.addEventListener("change", (e) => setSatelliteLabelsVisible(e.target.checked));
  }

  Object.keys(satelliteGroupState).forEach(gk => {
    if (gk === "custom") return;
    const el = document.getElementById(`chkSatGrp_${gk}`);
    if (!el) return;
    el.checked = Boolean(satelliteGroupState[gk]);
    el.addEventListener("change", (e) => setSatelliteGroupEnabled(gk, e.target.checked));
  });

  document.getElementById("btnRefreshSatelliteTles")?.addEventListener("click", () => {
    refreshAllActiveSatelliteTles();
  });

  initSatellites3D();
  updateSatellitesStatusUi();
}
