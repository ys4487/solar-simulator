/* =========================================================================
   astro.js — מצב גלובלי, נוסחאות NASA J2000/GMST ומנוע זמני היום בהלכה
   ========================================================================= */

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

const LOCATIONS = {
  jerusalem: { name: "ירושלים", lat: 31.7767, lon: 35.2345, tz: 2, elevation: 754 },
  bneibrak: { name: "בני ברק / תל אביב", lat: 32.0833, lon: 34.8333, tz: 2, elevation: 25 },
  modiinilit: { name: "מודיעין עילית", lat: 31.9322, lon: 35.0425, tz: 2, elevation: 320 },
  haifa: { name: "חיפה", lat: 32.7940, lon: 34.9896, tz: 2, elevation: 150 },
  beersheba: { name: "באר שבע", lat: 31.2518, lon: 34.7913, tz: 2, elevation: 260 },
  safed: { name: "צפת", lat: 32.9646, lon: 35.4960, tz: 2, elevation: 850 },
  beitar: { name: "ביתר עילית", lat: 31.6989, lon: 35.1158, tz: 2, elevation: 880 },
  uman: { name: "אומן, אוקראינה", lat: 48.7484, lon: 30.2218, tz: 2, elevation: 210 },
  newyork: { name: "ניו יורק", lat: 40.7128, lon: -74.0060, tz: -5, elevation: 10 }
};

let activeLocationKey = "bneibrak";
let activeDate = new Date();
let activeMinuteOfDay = (activeDate.getHours() * 60) + activeDate.getMinutes() + (activeDate.getSeconds() / 60);
let activeView = "solar";
let isPlaying = true;
let playTimer = null;
let autoDayProgression = true;
let isRealTimeClock = true;
let simSpeedMultiplier = 1;
let useElevationForSunriseSunset = false;
let horizonCalcMode = "sea"; // "sea" (מישורי) | "elev" (גובה אסטרונומי) | "topo" (הרים) | "custom" (מותאם אישית)
let observerHeightAboveGroundM = 0; // גובה נוסף מעל פני הקרקע (קומה / גג, במטרים)
let useCustomWeatherRefraction = false;
let weatherTempC = 15.0;
let weatherPressureHpa = 1013.25;
let weatherFetchStatus = "idle"; // "idle" | "loading" | "ready" | "error"
let customHorizonAnglesMap = {}; // { [locKey]: { eastDeg, westDeg } }

try {
  const savedObsH = parseFloat(localStorage.getItem("solarSimObsHeightM"));
  if (!isNaN(savedObsH) && savedObsH >= 0 && savedObsH <= 500) observerHeightAboveGroundM = savedObsH;
  const savedWx = JSON.parse(localStorage.getItem("solarSimWeatherRefr") || "null");
  if (savedWx && typeof savedWx === "object") {
    useCustomWeatherRefraction = Boolean(savedWx.enabled);
    if (typeof savedWx.tempC === "number" && !isNaN(savedWx.tempC)) weatherTempC = savedWx.tempC;
    if (typeof savedWx.pressureHpa === "number" && !isNaN(savedWx.pressureHpa)) weatherPressureHpa = savedWx.pressureHpa;
  }
  const savedCustomH = JSON.parse(localStorage.getItem("solarSimCustomHorizonAngles") || "null");
  if (savedCustomH && typeof savedCustomH === "object") customHorizonAnglesMap = savedCustomH;
} catch (e) {}

function getWeatherRefractionFactor() {
  if (!useCustomWeatherRefraction) return 1.0;
  const p = Math.max(500, Math.min(1100, Number(weatherPressureHpa) || 1013.25));
  const t = Math.max(-50, Math.min(60, Number(weatherTempC) || 15.0));
  return (p / 1013.25) * (288.15 / (273.15 + t));
}

function getStandardHorizonSunAltDeg() {
  return -(0.266667 + 0.566667 * getWeatherRefractionFactor());
}

function setObserverHeightAboveGround(meters) {
  const clean = Math.max(0, Math.min(500, Math.round(Number(meters) || 0)));
  observerHeightAboveGroundM = clean;
  try { localStorage.setItem("solarSimObsHeightM", String(clean)); } catch (e) {}
  dailySolarZmanimCache.clear();
  shabbatTimesCache.clear();
}

function setWeatherRefractionSettings(enabled, tempC, pressureHpa) {
  useCustomWeatherRefraction = Boolean(enabled);
  if (typeof tempC === "number" && !isNaN(tempC)) weatherTempC = Math.max(-50, Math.min(60, tempC));
  if (typeof pressureHpa === "number" && !isNaN(pressureHpa)) weatherPressureHpa = Math.max(500, Math.min(1100, pressureHpa));
  try {
    localStorage.setItem("solarSimWeatherRefr", JSON.stringify({
      enabled: useCustomWeatherRefraction,
      tempC: weatherTempC,
      pressureHpa: weatherPressureHpa
    }));
  } catch (e) {}
  dailySolarZmanimCache.clear();
  shabbatTimesCache.clear();
}

function fetchLiveWeatherForLocation(locKey) {
  const loc = LOCATIONS[locKey];
  if (!loc) return Promise.reject(new Error("Missing location"));
  weatherFetchStatus = "loading";
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat.toFixed(4)}&longitude=${loc.lon.toFixed(4)}&current=temperature_2m,surface_pressure`;
  return fetch(url)
    .then(res => {
      if (!res.ok) throw new Error("Weather API error");
      return res.json();
    })
    .then(data => {
      const cur = data && data.current;
      if (!cur || typeof cur.temperature_2m !== "number" || typeof cur.surface_pressure !== "number") {
        throw new Error("Invalid weather payload");
      }
      weatherFetchStatus = "ready";
      setWeatherRefractionSettings(true, Number(cur.temperature_2m.toFixed(1)), Math.round(cur.surface_pressure));
      if (typeof updateHalachicTable === "function") updateHalachicTable();
      return { tempC: weatherTempC, pressureHpa: weatherPressureHpa };
    })
    .catch(err => {
      weatherFetchStatus = "error";
      if (typeof updateHalachicTable === "function") updateHalachicTable();
      throw err;
    });
}

function getCustomHorizonForLoc(locKey) {
  const entry = customHorizonAnglesMap[locKey] || customHorizonAnglesMap._default || { eastDeg: 0, westDeg: 0 };
  const eastDeg = typeof entry.eastDeg === "number" && !isNaN(entry.eastDeg) ? entry.eastDeg : 0;
  const westDeg = typeof entry.westDeg === "number" && !isNaN(entry.westDeg) ? entry.westDeg : 0;
  return { eastDeg, westDeg };
}

function setCustomHorizonForLoc(locKey, eastDeg, westDeg) {
  const e = Math.max(-3.0, Math.min(35.0, Number(eastDeg) || 0));
  const w = Math.max(-3.0, Math.min(35.0, Number(westDeg) || 0));
  customHorizonAnglesMap[locKey] = { eastDeg: Number(e.toFixed(2)), westDeg: Number(w.toFixed(2)) };
  customHorizonAnglesMap._default = { eastDeg: Number(e.toFixed(2)), westDeg: Number(w.toFixed(2)) };
  try {
    localStorage.setItem("solarSimCustomHorizonAngles", JSON.stringify(customHorizonAnglesMap));
  } catch (err) {}
  dailySolarZmanimCache.clear();
  shabbatTimesCache.clear();
}

function getCustomTargetGeomAltDeg(appDeg) {
  const refr = getSunRefractionAtLimbDeg(appDeg);
  return appDeg - refr - TOPO_SUN_SEMIDIAM_DEG;
}

// מטמון קבוע (localStorage) לגבהי ערים ופרופילי הרים DEM — לעבודה 100% אופליין
const ELEV_STORAGE_KEY = "solarSimElevCacheV1";
const TOPO_STORAGE_KEY = "solarSimTopoCacheV1";
let persistentElevCache = {};
try {
  const rawE = JSON.parse(localStorage.getItem(ELEV_STORAGE_KEY) || "null");
  if (rawE && typeof rawE === "object") persistentElevCache = rawE;
} catch (e) {}

function savePersistentElev(lat, lon, elevM) {
  const k = `${Number(lat).toFixed(3)}_${Number(lon).toFixed(3)}`;
  persistentElevCache[k] = Math.round(elevM);
  try {
    const keys = Object.keys(persistentElevCache);
    if (keys.length > 160) delete persistentElevCache[keys[0]];
    localStorage.setItem(ELEV_STORAGE_KEY, JSON.stringify(persistentElevCache));
  } catch (e) {}
}

function getPersistentElev(lat, lon) {
  const k = `${Number(lat).toFixed(3)}_${Number(lon).toFixed(3)}`;
  return typeof persistentElevCache[k] === "number" ? persistentElevCache[k] : null;
}

// שליפת גובה מעל פני הים (במטרים, כולל מקומות מתחת לפני הים) — עם מטמון קבוע וגיבוי אופליין
function fetchElevationForLocation(locKey) {
  const loc = LOCATIONS[locKey];
  if (!loc) return;
  if (typeof loc.elevation === "number" && locKey !== "custom_pin") return;

  const cachedElev = getPersistentElev(loc.lat, loc.lon);
  if (cachedElev !== null) {
    loc.elevation = cachedElev;
    if (typeof updateHalachicTable === "function") updateHalachicTable();
    return;
  }

  const url = `https://api.open-meteo.com/v1/elevation?latitude=${loc.lat.toFixed(4)}&longitude=${loc.lon.toFixed(4)}`;
  fetch(url)
    .then(res => res.json())
    .then(data => {
      if (data && Array.isArray(data.elevation) && typeof data.elevation[0] === "number") {
        loc.elevation = Math.round(data.elevation[0]);
        savePersistentElev(loc.lat, loc.lon, loc.elevation);
        if (typeof updateHalachicTable === "function") updateHalachicTable();
      }
    })
    .catch(() => {
      if (typeof loc.elevation !== "number") {
        const nearElev = (typeof findNearestOfflineCityElevation === "function")
          ? findNearestOfflineCityElevation(loc.lat, loc.lon)
          : null;
        loc.elevation = nearElev !== null ? nearElev : 0;
      }
    });
}

// בדיקה דינמית של שעון קיץ בישראל
function isIsraelDaylightSaving(date) {
  const year = date.getFullYear();
  const lastDayMarch = new Date(year, 2, 31);
  const sundayMarch = 31 - lastDayMarch.getDay();
  const fridayMarch = sundayMarch - 2;
  const dstStart = new Date(year, 2, fridayMarch, 2, 0, 0);

  const lastDayOct = new Date(year, 9, 31);
  const sundayOct = 31 - lastDayOct.getDay();
  const dstEnd = new Date(year, 9, sundayOct, 2, 0, 0);

  return date >= dstStart && date < dstEnd;
}

// חישוב הפרש שעות מדויק מ-UTC (כולל שעון קיץ/חורף וחצאי שעות) לפי שם אזור זמן רשמי
function getIanaOffsetHours(ianaTz, date) {
  try {
    const probeDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0));
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: ianaTz,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(probeDate);

    const map = {};
    parts.forEach(p => { if (p.type !== "literal") map[p.type] = parseInt(p.value, 10); });
    const localAsUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour, map.minute, map.second);
    return (localAsUtc - probeDate.getTime()) / 3600000;
  } catch (e) {
    return null;
  }
}

function getLocationTimezone(locKey, date) {
  const loc = LOCATIONS[locKey];
  if (!loc) return 2;

  // 1. חישוב אוטומטי מדויק לכל נ.צ. בעולם (גבולות פוליטיים + שעון קיץ/חורף)
  if (typeof tzlookup === "function") {
    try {
      const ianaTz = tzlookup(loc.lat, loc.lon);
      const offset = getIanaOffsetHours(ianaTz, date);
      if (offset !== null && !isNaN(offset)) return offset;
    } catch (e) {
      // במקרה של שגיאה נעבור לגיבוי למטה
    }
  }

  // 2. גיבוי למצב אופליין (אם הספרייה לא נטענה)
  const israelKeys = ["jerusalem", "bneibrak", "modiinilit", "haifa", "beersheba", "safed", "beitar", "tel_aviv", "eilat"];
  if (israelKeys.includes(locKey)) {
    return isIsraelDaylightSaving(date) ? 3 : 2;
  }
  return loc.tz;
}

// החלפת עיר תוך שמירה על אותו רגע אמיתי בעולם (השעון והתאריך מתעדכנים לשעה המקומית)
function changeActiveLocation(newLocKey) {
  if (!LOCATIONS[newLocKey]) return;

  const oldTz = getLocationTimezone(activeLocationKey, activeDate);
  activeLocationKey = newLocKey;
  const newTz = getLocationTimezone(activeLocationKey, activeDate);

  const diffMinutes = (newTz - oldTz) * 60;
  activeMinuteOfDay += diffMinutes;

  while (activeMinuteOfDay < 0) {
    activeMinuteOfDay += 1440;
    activeDate.setDate(activeDate.getDate() - 1);
  }
  while (activeMinuteOfDay >= 1440) {
    activeMinuteOfDay -= 1440;
    activeDate.setDate(activeDate.getDate() + 1);
  }
}

function getDayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date - start + (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60 * 1000;
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor(diff / oneDay);
}

/* =========================================================================
   NASA J2000 / IAU-82 — מערכת ייחוס אסטרונומית אחידה
   ========================================================================= */

// המרת התאריך והשעה המקומית לימים יוליאניים מ-J2000.0 (בזמן UTC מדויק)
function getUtcJulianData(date, minuteOfDay, tz) {
  const currentUtcMs = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0, 0, 0
  ) + ((minuteOfDay - (tz * 60)) * 60 * 1000);

  const jd = (currentUtcMs / 86400000.0) + 2440587.5;
  const daysFromJ2000 = jd - 2451545.0;
  const T = daysFromJ2000 / 36525.0; // מאות יוליאניות מ-J2000.0
  return { jd, daysFromJ2000, T };
}

// זמן כוכבים גריניץ' (GMST / IAU-82) ברדיאנים
function getNASA_GMST(daysFromJ2000) {
  const gmstDeg = ((280.46061837 + 360.98564736629 * daysFromJ2000) % 360 + 360) % 360;
  return gmstDeg * DEG_TO_RAD;
}

// אורך השמש האקליפטי האמיתי וזווית המסלול של כדור הארץ (J2000)
function getNASA_SunOrbit(T) {
  const earthMeanAnomaly = ((357.5291092 + 35999.0502909 * T) % 360 + 360) * DEG_TO_RAD;
  const earthEquationOfCenterRad = (
    (1.914602 - 0.004817 * T) * Math.sin(earthMeanAnomaly) +
    0.019993 * Math.sin(2 * earthMeanAnomaly)
  ) * DEG_TO_RAD;

  const sunMeanLongDeg = ((280.46646 + 36000.76983 * T) % 360 + 360) % 360;
  const sunTrueLongRad = (((sunMeanLongDeg * DEG_TO_RAD) + earthEquationOfCenterRad) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const earthOrbitalAngle = (sunTrueLongRad + Math.PI) % (Math.PI * 2);

  return { sunTrueLongRad, earthOrbitalAngle, earthMeanAnomaly, earthEquationOfCenterRad };
}

/* =========================================================================
   חישובי שמש וזמני היום בהלכה (שיטות הפוסקים ומעלות עומק השמש)
   ========================================================================= */

function calculateAltitudeAndAzimuth(lat, lon, declination, eot, minuteOfDay, tz) {
  const solarNoon = 720 - eot - (lon - tz * 15) * 4;
  const hourAngleDeg = (minuteOfDay - solarNoon) / 4;

  const latRad = lat * DEG_TO_RAD;
  const decRad = declination * DEG_TO_RAD;
  const haRad = hourAngleDeg * DEG_TO_RAD;

  const sinAlt = Math.sin(latRad) * Math.sin(decRad) +
                 Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const altDeg = altRad * RAD_TO_DEG;

  const cosAz = (Math.sin(decRad) - Math.sin(latRad) * Math.sin(altRad)) /
                (Math.cos(latRad) * Math.cos(altRad));
  let azDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) * RAD_TO_DEG;
  if (Math.sin(haRad) > 0) azDeg = 360 - azDeg;
  return { altitude: altDeg, azimuth: azDeg };
}

function calculateTimeForAltitude(lat, lon, declination, eot, targetAltDeg, isMorning, tz) {
  const latRad = lat * DEG_TO_RAD;
  const decRad = declination * DEG_TO_RAD;
  const targetRad = targetAltDeg * DEG_TO_RAD;

  const cosHA = (Math.sin(targetRad) - Math.sin(latRad) * Math.sin(decRad)) /
                (Math.cos(latRad) * Math.cos(decRad));
  if (cosHA > 1 || cosHA < -1) return null;

  const haDeg = Math.acos(cosHA) * RAD_TO_DEG;
  const deltaMinutes = (haDeg / 15) * 60;
  const solarNoon = 720 - eot - (lon - tz * 15) * 4;

  return isMorning ? (solarNoon - deltaMinutes) : (solarNoon + deltaMinutes);
}

function formatTime(totalMinutes, showSecs = false) {
  if (totalMinutes === null || isNaN(totalMinutes)) return "--:--";
  let m = (totalMinutes % 1440 + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(Math.floor(m % 60)).padStart(2, '0');
  const ss = String(Math.floor((m * 60) % 60)).padStart(2, '0');
  return showSecs ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

// עיצוב זמן הלכתי מדויק לשנייה הקרובה (מעוגל ללא חיתוך)
function formatZmanTime(totalMinutes) {
  if (totalMinutes === null || isNaN(totalMinutes)) return "--:--:--";
  let totalSec = Math.round(totalMinutes * 60);
  totalSec = ((totalSec % 86400) + 86400) % 86400;
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function getNASA_SunDeclinationAndEoT(date, minuteOfDay, tz) {
  const { T } = getUtcJulianData(date, minuteOfDay, tz);
  const { sunTrueLongRad } = getNASA_SunOrbit(T);
  const eps = (23.439291 - 0.0130042 * T) * DEG_TO_RAD;

  // נטיית השמש המדויקת (Declination)
  const sinDec = Math.sin(eps) * Math.sin(sunTrueLongRad);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec))) * RAD_TO_DEG;

  // עלייה ישרה (Right Ascension) ומשוואת הזמן (EoT בדקות)
  const raRad = Math.atan2(Math.cos(eps) * Math.sin(sunTrueLongRad), Math.cos(sunTrueLongRad));
  const raDeg = ((raRad * RAD_TO_DEG) % 360 + 360) % 360;
  const sunMeanLongDeg = ((280.46646 + 36000.76983 * T) % 360 + 360) % 360;

  let eotDeg = sunMeanLongDeg - raDeg;
  if (eotDeg > 180) eotDeg -= 360;
  if (eotDeg < -180) eotDeg += 360;
  const eot = eotDeg * 4;

  return { dec, eot };
}

// חישוב מדויק של מופע הירח, אחוז ההארה וגיל הירח (בימים מאז המולד האסטרונומי)
function getNASA_MoonPhaseData(date, minuteOfDay, tz) {
  const { jd, T } = getUtcJulianData(date, minuteOfDay, tz);
  const currentUtcMs = (jd - 2440587.5) * 86400000.0;

  let elongationDeg, moonFraction;

  if (typeof Astronomy !== "undefined") {
    const utcDate = new Date(currentUtcMs);
    elongationDeg = Astronomy.MoonPhase(utcDate);
    moonFraction = Astronomy.Illumination("Moon", utcDate).phase_fraction;
  } else {
    const D = ((297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) % 360 + 360) % 360;
    const M = ((357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) % 360 + 360) % 360;
    const Mprime = ((134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) % 360 + 360) % 360;
    const F = ((93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) % 360 + 360) % 360;

    const D_rad = D * DEG_TO_RAD;
    const M_rad = M * DEG_TO_RAD;
    const Mp_rad = Mprime * DEG_TO_RAD;
    const F_rad = F * DEG_TO_RAD;

    const moonLongCorrectionDeg =
      6.288774 * Math.sin(Mp_rad) +
      1.274027 * Math.sin(2 * D_rad - Mp_rad) +
      0.658309 * Math.sin(2 * D_rad) +
      0.213618 * Math.sin(2 * Mp_rad) -
      0.185116 * Math.sin(M_rad) -
      0.114332 * Math.sin(2 * F_rad) +
      0.058793 * Math.sin(2 * D_rad - 2 * Mp_rad) +
      0.057066 * Math.sin(2 * D_rad - M_rad - Mp_rad) +
      0.053322 * Math.sin(2 * D_rad + Mp_rad);

    const sunEquationOfCenter = (1.914602 - 0.004817 * T) * Math.sin(M_rad) + 0.019993 * Math.sin(2 * M_rad);
    elongationDeg = ((D + moonLongCorrectionDeg - sunEquationOfCenter) % 360 + 360) % 360;
    moonFraction = 0.5 * (1 - Math.cos(elongationDeg * DEG_TO_RAD));
  }

  const isWaxing = elongationDeg < 180;

  // חישוב גיל הירח המדויק בימים מאז המולד האסטרונומי האחרון
  const approxPrevNewMoonMs = currentUtcMs - (elongationDeg / 360) * 29.530588853 * 86400000;
  const exactPrevNewMoonMs = findAstronomicalNewMoon(approxPrevNewMoonMs);
  let moonAge = (currentUtcMs - exactPrevNewMoonMs) / 86400000;
  if (moonAge < 0 || moonAge > 29.7) {
    moonAge = (elongationDeg / 360) * 29.530588853;
  }

  let moonPhaseLabel = isWaxing ? "מתמלא" : "מתמעט";
  if (elongationDeg < 8 || elongationDeg > 352) moonPhaseLabel = "מולד";
  else if (Math.abs(elongationDeg - 180) < 8) moonPhaseLabel = "ירח מלא";

  return { moonAge, moonFraction, moonPhaseLabel, elongationDeg, isWaxing };
}

// מטמון זמני שמש יומיים (מחושב פעם אחת ביום/עיר — דיוק לשנייה ללא עומס על קצב הפריימים)
const dailySolarZmanimCache = new Map();
const shabbatTimesCache = new Map();

// חישוב חצות היום המדויק (מעבר השמש במרידיאן) + נטיית השמש, משוואת הזמן וגובה שיא
function findExactSolarNoonData(date, lat, lon, tz) {
  const localMidnightUtcMs = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0) - tz * 3600000;
  const approxNoonMin = 720 - (lon - tz * 15) * 4;

  if (typeof Astronomy !== "undefined" && typeof Astronomy.SearchHourAngle === "function") {
    try {
      const observer = new Astronomy.Observer(lat, lon, 0);
      const searchStart = new Date(localMidnightUtcMs + (approxNoonMin - 240) * 60000);
      const tr = Astronomy.SearchHourAngle("Sun", observer, 0, searchStart, +1);
      if (tr && tr.time && tr.time.date) {
        const chatzot = (tr.time.date.getTime() - localMidnightUtcMs) / 60000.0;
        const eq = Astronomy.Equator("Sun", tr.time, observer, true, true);
        const dec = eq ? eq.dec : getNASA_SunDeclinationAndEoT(date, chatzot, tz).dec;
        const eot = approxNoonMin - chatzot;
        const maxAlt = (tr.hor && typeof tr.hor.altitude === "number")
          ? tr.hor.altitude
          : (90 - Math.abs(lat - dec));
        return { chatzot, dec, eot, maxAlt, localMidnightUtcMs };
      }
    } catch (e) {}
  }

  // גיבוי איטרטיבי מדויק למצב אופליין
  let t = 720;
  let dec = 0, eot = 0;
  for (let i = 0; i < 3; i++) {
    const s = getNASA_SunDeclinationAndEoT(date, t, tz);
    dec = s.dec;
    eot = s.eot;
    t = approxNoonMin - eot;
  }
  const maxAlt = 90 - Math.abs(lat - dec);
  return { chatzot: t, dec, eot, maxAlt, localMidnightUtcMs };
}

// חישוב מדויק לשנייה של רגע חציית גובה גיאומטרי מוגדר של מרכז השמש
function findExactSunAltitudeTime(date, lat, lon, tz, targetAltDeg, isMorning, noonData) {
  const localMidnightUtcMs = noonData
    ? noonData.localMidnightUtcMs
    : (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0) - tz * 3600000);
  const chatzotMin = noonData ? noonData.chatzot : (720 - (lon - tz * 15) * 4);

  if (typeof Astronomy !== "undefined" && typeof Astronomy.SearchAltitude === "function") {
    try {
      const observer = new Astronomy.Observer(lat, lon, 0);
      const chatzotUtcMs = localMidnightUtcMs + chatzotMin * 60000;
      const startDate = new Date(isMorning ? (chatzotUtcMs - 12 * 3600000) : chatzotUtcMs);
      const res = Astronomy.SearchAltitude("Sun", observer, isMorning ? +1 : -1, startDate, 0.52, targetAltDeg);
      if (res && res.date) {
        return (res.date.getTime() - localMidnightUtcMs) / 60000.0;
      }
      return null;
    } catch (e) {}
  }

  // גיבוי איטרטיבי למצב אופליין: עדכון נטייה ומשוואת הזמן ברגע האירוע עצמו (3 איטרציות)
  let s0 = getNASA_SunDeclinationAndEoT(date, chatzotMin, tz);
  let t = calculateTimeForAltitude(lat, lon, s0.dec, s0.eot, targetAltDeg, isMorning, tz);
  if (t === null) return null;
  for (let i = 0; i < 3; i++) {
    const s = getNASA_SunDeclinationAndEoT(date, t, tz);
    const nextT = calculateTimeForAltitude(lat, lon, s.dec, s.eot, targetAltDeg, isMorning, tz);
    if (nextT === null) return null;
    t = nextT;
  }
  return t;
}

/* =========================================================================
   מנוע הנץ ושקיעה נראים טופוגרפית (פרופיל הרים אמיתי לאורך אזימוט השמש)
   • דוגם 28 מרחקים (0.25–165 ק״מ) לכל כיוון בקריאה מאוחדת אחת ל-Open-Meteo Elevation
   • משקלל עקמומיות כדור הארץ + שבירה יבשתית (k=0.13) + שבירה אסטרונומית לפי גובה הרכס
   • מבצע עידון אזימוט אוטומטי אם הרכס החוסם תלול (> 1.5°) עקב תנועת השמש האלכסונית
   ========================================================================= */
// 39 דגימות מדורגות (צפיפות גבוהה ב-50 מ׳–5.5 ק״מ הקרובים + רכסים רחוקים עד 165 ק״מ — 79 נ״צ בבקשה אחת)
const TOPO_SAMPLE_DIST_KM = [
  0.05, 0.1, 0.16, 0.25, 0.35, 0.5, 0.7, 0.95, 1.25, 1.6, 2.0, 2.5, 3.1, 3.8, 4.6, 5.5,
  6.6, 7.9, 9.4, 11.2, 13.3, 15.8, 18.7, 22.0, 26.0, 30.5, 35.5,
  41.0, 47.0, 54.0, 62.0, 71.0, 81.0, 92.0, 104.0, 117.0, 132.0, 148.0, 165.0
];
const TOPO_EARTH_RADIUS_M = 6371000.0;
const TOPO_TERR_REFR_K = 0.13;
const TOPO_SUN_SEMIDIAM_DEG = 0.266667;
const TOPO_BENNETT_NORM = 0.566667 / (1.0 / Math.tan((7.31 / 4.4) * DEG_TO_RAD) / 60.0);

const topoHorizonCache = new Map();

function hydrateTopoCacheFromStorage() {
  try {
    const raw = JSON.parse(localStorage.getItem(TOPO_STORAGE_KEY) || "null");
    if (!raw || typeof raw !== "object") return;
    Object.keys(raw).forEach(k => {
      const it = raw[k];
      if (!it || typeof it.h0Raw !== "number") return;
      topoHorizonCache.set(k, {
        status: "ready",
        h0Raw: it.h0Raw,
        obsElevDem: Math.round(it.h0Raw),
        riseRawElevs: Array.isArray(it.r) ? it.r : null,
        setRawElevs: Array.isArray(it.s) ? it.s : null,
        rise: null,
        set: null,
        azRise: it.azR,
        azSet: it.azS
      });
    });
  } catch (e) {}
}

function saveTopoEntryToStorage(key, entry) {
  if (!entry || entry.status !== "ready" || typeof entry.h0Raw !== "number") return;
  try {
    let store = {};
    try { store = JSON.parse(localStorage.getItem(TOPO_STORAGE_KEY) || "{}") || {}; } catch (e) {}
    const roundArr = (arr) => Array.isArray(arr) ? arr.map(v => (typeof v === "number" && !isNaN(v) ? Math.round(v) : 0)) : null;
    store[key] = {
      h0Raw: Math.round(entry.h0Raw),
      r: roundArr(entry.riseRawElevs),
      s: roundArr(entry.setRawElevs),
      azR: typeof entry.azRise === "number" ? Number(entry.azRise.toFixed(1)) : null,
      azS: typeof entry.azSet === "number" ? Number(entry.azSet.toFixed(1)) : null,
      ts: Date.now()
    };
    const keys = Object.keys(store);
    if (keys.length > 35) {
      keys.sort((a, b) => (store[a].ts || 0) - (store[b].ts || 0));
      while (keys.length > 35) { delete store[keys.shift()]; }
    }
    localStorage.setItem(TOPO_STORAGE_KEY, JSON.stringify(store));
  } catch (e) {}
}

function getOfflineStorageStats() {
  let topoCount = 0;
  topoHorizonCache.forEach(v => { if (v && v.status === "ready") topoCount++; });
  const elevCount = Object.keys(persistentElevCache).length;
  const builtInCities = (typeof OFFLINE_CITIES_DB !== "undefined" && Array.isArray(OFFLINE_CITIES_DB)) ? OFFLINE_CITIES_DB.length : 9;
  return { topoCount, elevCount, builtInCities };
}

function clearPersistentAstroCaches() {
  topoHorizonCache.clear();
  persistentElevCache = {};
  dailySolarZmanimCache.clear();
  shabbatTimesCache.clear();
  try {
    localStorage.removeItem(TOPO_STORAGE_KEY);
    localStorage.removeItem(ELEV_STORAGE_KEY);
  } catch (e) {}
}

hydrateTopoCacheFromStorage();

function destinationLatLon(latDeg, lonDeg, bearingDeg, distKm) {
  const d = distKm / 6371.0;
  const brng = bearingDeg * DEG_TO_RAD;
  const lat1 = latDeg * DEG_TO_RAD;
  const lon1 = lonDeg * DEG_TO_RAD;
  const sinLat2 = Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const y = Math.sin(brng) * Math.sin(d) * Math.cos(lat1);
  const x = Math.cos(d) - Math.sin(lat1) * Math.sin(lat2);
  const lon2 = lon1 + Math.atan2(y, x);
  const lon2Deg = ((lon2 * RAD_TO_DEG + 540.0) % 360.0) - 180.0;
  return { lat: lat2 * RAD_TO_DEG, lon: lon2Deg };
}

// שבירה אטמוספרית לקצה העליון של השמש בגובה נראה hAppDeg (כולל תיקון טמפ׳ ולחץ אטמוספרי)
function getSunRefractionAtLimbDeg(hAppDeg) {
  const wxFactor = getWeatherRefractionFactor();
  if (hAppDeg >= 0) {
    const rArcmin = 1.0 / Math.tan((hAppDeg + 7.31 / (hAppDeg + 4.4)) * DEG_TO_RAD);
    return Math.max(0, (rArcmin / 60.0) * TOPO_BENNETT_NORM * wxFactor);
  }
  return (0.566667 + 0.18 * Math.abs(hAppDeg)) * wxFactor;
}

// אזימוט השמש המדויק ברגע מקומי נתון (בדקות מחצות)
function getSunAzimuthAtMinute(lat, lon, date, minuteOfDay, tz) {
  if (minuteOfDay === null || isNaN(minuteOfDay)) return null;
  if (typeof Astronomy !== "undefined") {
    try {
      const { jd } = getUtcJulianData(date, minuteOfDay, tz);
      const utcDate = new Date((jd - 2440587.5) * 86400000.0);
      const observer = new Astronomy.Observer(lat, lon, 0);
      const eq = Astronomy.Equator("Sun", utcDate, observer, true, true);
      const hor = Astronomy.Horizon(utcDate, observer, eq.ra, eq.dec);
      return hor.azimuth;
    } catch (e) {}
  }
  const s = getNASA_SunDeclinationAndEoT(date, minuteOfDay, tz);
  return calculateAltitudeAndAzimuth(lat, lon, s.dec, s.eot, minuteOfDay, tz).azimuth;
}

// הערכת זווית החסימה המקסימלית + סדרת חתך ההרים המלאה לציור תרשים ויזואלי
function evaluateTopoRayProfile(h0, elevArray, extraObsHeightM = observerHeightAboveGroundM) {
  const hObs = h0 + 2.0 + Math.max(0, Number(extraObsHeightM) || 0); // גובה עין (2 מ׳) + קומה/גג
  const kEff = Math.max(0.06, Math.min(0.22, TOPO_TERR_REFR_K * getWeatherRefractionFactor()));
  let maxAppDeg = -90.0;
  let blockingDistKm = 0;
  let blockingElevM = h0;
  const points = [];

  for (let i = 0; i < TOPO_SAMPLE_DIST_KM.length && i < elevArray.length; i++) {
    const hI = typeof elevArray[i] === "number" && !isNaN(elevArray[i]) ? elevArray[i] : 0;
    const distKm = TOPO_SAMPLE_DIST_KM[i];
    const dM = distKm * 1000.0;
    const slope = (hI - hObs) / dM - (dM * (1.0 - kEff)) / (2.0 * TOPO_EARTH_RADIUS_M);
    const appDeg = Math.atan(slope) * RAD_TO_DEG;
    points.push({ distKm, elevM: Math.round(hI), appDeg });
    if (appDeg > maxAppDeg) {
      maxAppDeg = appDeg;
      blockingDistKm = distKm;
      blockingElevM = Math.round(hI);
    }
  }

  if (maxAppDeg < -10.0) {
    maxAppDeg = hObs > 0 ? -0.02994 * Math.sqrt(hObs) : 0;
  }

  const refrDeg = getSunRefractionAtLimbDeg(maxAppDeg);
  const targetGeomAltDeg = maxAppDeg - refrDeg - TOPO_SUN_SEMIDIAM_DEG;
  const isOpenSea = blockingElevM <= 2 && maxAppDeg <= -0.02;

  return {
    maxAppDeg,
    blockingDistKm,
    blockingElevM,
    targetGeomAltDeg,
    isOpenSea,
    hObsM: Math.round(hObs),
    points
  };
}

function getEvaluatedTopoProfile(rawEntry) {
  if (!rawEntry || rawEntry.status !== "ready") return null;
  const h0 = typeof rawEntry.h0Raw === "number" ? rawEntry.h0Raw : (rawEntry.obsElevDem || 0);
  const rise = rawEntry.riseRawElevs ? evaluateTopoRayProfile(h0, rawEntry.riseRawElevs, observerHeightAboveGroundM) : rawEntry.rise;
  const set = rawEntry.setRawElevs ? evaluateTopoRayProfile(h0, rawEntry.setRawElevs, observerHeightAboveGroundM) : rawEntry.set;
  return {
    status: "ready",
    obsElevDem: Math.round(h0),
    hObsTotalM: Math.round(h0 + observerHeightAboveGroundM),
    azRise: rawEntry.azRise,
    azSet: rawEntry.azSet,
    rise,
    set
  };
}

function getTopoHorizonCacheKey(loc, azRiseDeg, azSetDeg) {
  const rBucket = azRiseDeg !== null && !isNaN(azRiseDeg) ? Math.round(azRiseDeg) : -1;
  const sBucket = azSetDeg !== null && !isNaN(azSetDeg) ? Math.round(azSetDeg) : -1;
  return `${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}_${rBucket}_${sBucket}`;
}

function fetchTopoElevationsBatch(lat, lon, azRiseDeg, azSetDeg) {
  const lats = [lat.toFixed(5)];
  const lons = [lon.toFixed(5)];

  const hasRise = azRiseDeg !== null && !isNaN(azRiseDeg);
  const hasSet = azSetDeg !== null && !isNaN(azSetDeg);

  if (hasRise) {
    for (let i = 0; i < TOPO_SAMPLE_DIST_KM.length; i++) {
      const pt = destinationLatLon(lat, lon, azRiseDeg, TOPO_SAMPLE_DIST_KM[i]);
      lats.push(pt.lat.toFixed(5));
      lons.push(pt.lon.toFixed(5));
    }
  }
  if (hasSet) {
    for (let i = 0; i < TOPO_SAMPLE_DIST_KM.length; i++) {
      const pt = destinationLatLon(lat, lon, azSetDeg, TOPO_SAMPLE_DIST_KM[i]);
      lats.push(pt.lat.toFixed(5));
      lons.push(pt.lon.toFixed(5));
    }
  }

  const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats.join(",")}&longitude=${lons.join(",")}`;
  return fetch(url)
    .then(res => {
      if (!res.ok) throw new Error("Elevation API error");
      return res.json();
    })
    .then(data => {
      if (!data || !Array.isArray(data.elevation) || data.elevation.length < 2) {
        throw new Error("Invalid elevation response");
      }
      const arr = data.elevation;
      const h0 = typeof arr[0] === "number" ? arr[0] : 0;
      const n = TOPO_SAMPLE_DIST_KM.length;
      let offset = 1;
      const riseElevs = hasRise ? arr.slice(offset, offset + n) : null;
      if (hasRise) offset += n;
      const setElevs = hasSet ? arr.slice(offset, offset + n) : null;
      return {
        h0Raw: h0,
        obsElevDem: Math.round(h0),
        riseRawElevs: riseElevs,
        setRawElevs: setElevs,
        rise: riseElevs ? evaluateTopoRayProfile(h0, riseElevs) : null,
        set: setElevs ? evaluateTopoRayProfile(h0, setElevs) : null
      };
    });
}

function fetchTopographicHorizonProfile(locKey, date) {
  const loc = LOCATIONS[locKey];
  if (!loc) return;

  const tz = getLocationTimezone(locKey, date);
  const noonData = findExactSolarNoonData(date, loc.lat, loc.lon, tz);
  const sunrise = findExactSunAltitudeTime(date, loc.lat, loc.lon, tz, -0.833333, true, noonData);
  const sunset = findExactSunAltitudeTime(date, loc.lat, loc.lon, tz, -0.833333, false, noonData);
  const azRise = getSunAzimuthAtMinute(loc.lat, loc.lon, date, sunrise, tz);
  const azSet = getSunAzimuthAtMinute(loc.lat, loc.lon, date, sunset, tz);
  if (azRise === null && azSet === null) return;

  const key = getTopoHorizonCacheKey(loc, azRise, azSet);
  const existing = topoHorizonCache.get(key);
  if (existing && (existing.status === "loading" || existing.status === "ready")) return;

  if (topoHorizonCache.size > 120) topoHorizonCache.clear();
  topoHorizonCache.set(key, { status: "loading", azRise, azSet });

  fetchTopoElevationsBatch(loc.lat, loc.lon, azRise, azSet)
    .then(firstPass => {
      // עידון אוטומטי לאזימוט המוסט במקרה של רכס תלול (> 1.5°) שבו השמש זזה הצידה בזמן העלייה/הירידה
      let azRise2 = azRise;
      let azSet2 = azSet;
      let needRefine = false;

      if (firstPass.rise && firstPass.rise.maxAppDeg > 1.5) {
        const tR2 = findExactSunAltitudeTime(date, loc.lat, loc.lon, tz, firstPass.rise.targetGeomAltDeg, true, noonData);
        const aR2 = getSunAzimuthAtMinute(loc.lat, loc.lon, date, tR2, tz);
        if (aR2 !== null && Math.abs(aR2 - azRise) > 1.2) {
          azRise2 = aR2;
          needRefine = true;
        }
      }
      if (firstPass.set && firstPass.set.maxAppDeg > 1.5) {
        const tS2 = findExactSunAltitudeTime(date, loc.lat, loc.lon, tz, firstPass.set.targetGeomAltDeg, false, noonData);
        const aS2 = getSunAzimuthAtMinute(loc.lat, loc.lon, date, tS2, tz);
        if (aS2 !== null && Math.abs(aS2 - azSet) > 1.2) {
          azSet2 = aS2;
          needRefine = true;
        }
      }

      if (!needRefine) {
        return { ...firstPass, azRise, azSet };
      }

      return fetchTopoElevationsBatch(loc.lat, loc.lon, azRise2, azSet2)
        .then(refined => ({
          h0Raw: refined.h0Raw,
          obsElevDem: refined.obsElevDem,
          riseRawElevs: refined.riseRawElevs || firstPass.riseRawElevs,
          setRawElevs: refined.setRawElevs || firstPass.setRawElevs,
          rise: refined.rise || firstPass.rise,
          set: refined.set || firstPass.set,
          azRise: azRise2,
          azSet: azSet2
        }))
        .catch(() => ({ ...firstPass, azRise, azSet }));
    })
    .then(finalProfile => {
      const readyObj = {
        status: "ready",
        h0Raw: finalProfile.h0Raw,
        obsElevDem: finalProfile.obsElevDem,
        riseRawElevs: finalProfile.riseRawElevs,
        setRawElevs: finalProfile.setRawElevs,
        rise: finalProfile.rise,
        set: finalProfile.set,
        azRise: finalProfile.azRise,
        azSet: finalProfile.azSet
      };
      topoHorizonCache.set(key, readyObj);
      saveTopoEntryToStorage(key, readyObj);
      if (typeof updateHalachicTable === "function") updateHalachicTable();
      if (typeof updateOfflineStatusUI === "function") updateOfflineStatusUI();
    })
    .catch(() => {
      topoHorizonCache.set(key, { status: "error", azRise, azSet });
      if (typeof updateHalachicTable === "function") updateHalachicTable();
    });
}

function getCachedDailySolarZmanim(locKey, loc, date, effectiveTz, hMode) {
  const mode = (hMode === "topo" || hMode === "elev" || hMode === "custom") ? hMode : "sea";
  const baseElevationMeters = Number(loc.elevation) || 0;
  const extraObsH = Math.max(0, Number(observerHeightAboveGroundM) || 0);
  const elevationMeters = Math.max(0, baseElevationMeters + extraObsH);
  const wxFactor = getWeatherRefractionFactor();
  const hasAstro = typeof Astronomy !== "undefined" && typeof Astronomy.SearchAltitude === "function" ? 1 : 0;

  let topoRawEntry = null;
  let topoEntry = null;
  let topoStatus = "off";
  let topoCacheSig = "none";
  let customAngles = null;

  const noonData = findExactSolarNoonData(date, loc.lat, loc.lon, effectiveTz);
  const SEA_LEVEL_SUN_ALT = getStandardHorizonSunAltDeg(); // -0.833333° בתנאים תקניים (ומתוקן כשמזג אוויר פעיל)

  let preSunrise = null, preSunset = null;
  if (mode === "topo" || mode === "custom") {
    preSunrise = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT, true, noonData);
    preSunset = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT, false, noonData);
    const azR = getSunAzimuthAtMinute(loc.lat, loc.lon, date, preSunrise, effectiveTz);
    const azS = getSunAzimuthAtMinute(loc.lat, loc.lon, date, preSunset, effectiveTz);
    const tKey = getTopoHorizonCacheKey(loc, azR, azS);
    topoRawEntry = topoHorizonCache.get(tKey) || null;
    if (topoRawEntry && topoRawEntry.status === "ready") {
      topoEntry = getEvaluatedTopoProfile(topoRawEntry);
    }
    if (mode === "topo") {
      topoStatus = topoRawEntry ? topoRawEntry.status : "missing";
      topoCacheSig = `${tKey}_${topoStatus}`;
    } else {
      customAngles = getCustomHorizonForLoc(locKey);
      topoStatus = "custom";
      topoCacheSig = `cust_${customAngles.eastDeg.toFixed(2)}_${customAngles.westDeg.toFixed(2)}_${topoEntry ? 1 : 0}`;
    }
  }

  const cacheKey = `${locKey}_${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}_${date.getFullYear()}-${date.getMonth()}-${date.getDate()}_${effectiveTz}_${mode}_${elevationMeters}_${extraObsH}_${wxFactor.toFixed(4)}_${hasAstro}_${topoCacheSig}`;
  const hit = dailySolarZmanimCache.get(cacheKey);
  if (hit) return hit;

  if (dailySolarZmanimCache.size > 400) dailySolarZmanimCache.clear();

  const { chatzot, dec, eot, maxAlt } = noonData;
  const sunrise = preSunrise !== null ? preSunrise : findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT, true, noonData);
  const sunset = preSunset !== null ? preSunset : findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT, false, noonData);

  const elevDipDeg = (mode !== "sea" && mode !== "custom" && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;

  let displaySunrise = sunrise;
  let displaySunset = sunset;
  let usingTopoNow = false;
  let usingCustomNow = false;

  if (mode === "custom" && customAngles) {
    usingCustomNow = true;
    displaySunrise = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, getCustomTargetGeomAltDeg(customAngles.eastDeg), true, noonData);
    displaySunset = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, getCustomTargetGeomAltDeg(customAngles.westDeg), false, noonData);
  } else if (mode === "topo" && topoEntry && topoEntry.status === "ready") {
    usingTopoNow = true;
    displaySunrise = topoEntry.rise
      ? findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, topoEntry.rise.targetGeomAltDeg, true, noonData)
      : sunrise;
    displaySunset = topoEntry.set
      ? findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, topoEntry.set.targetGeomAltDeg, false, noonData)
      : sunset;
  } else if (elevDipDeg > 0) {
    displaySunrise = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT - elevDipDeg, true, noonData);
    displaySunset = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, SEA_LEVEL_SUN_ALT - elevDipDeg, false, noonData);
  }

  const alot19_8 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -19.8, true, noonData);
  const alot16 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -16.1, true, noonData);
  const alot16_9 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -16.9, true, noonData);
  const misheyakir11_5 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -11.5, true, noonData);
  const misheyakir11_0 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -11.0, true, noonData);
  const misheyakir10_2 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -10.2, true, noonData);
  const baalHatanyaSunrise = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -1.583, true, noonData);
  const baalHatanyaSunset = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -1.583, false, noonData);
  const tzait6_0 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -6.0, false, noonData);
  const tzait8_5 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -8.5, false, noonData);
  const tzait9_28 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -9.28, false, noonData);
  const tzait16_1 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -16.1, false, noonData);
  const tzait19_8 = findExactSunAltitudeTime(date, loc.lat, loc.lon, effectiveTz, -19.8, false, noonData);

  const alot72min = sunrise !== null ? sunrise - 72 : null;
  const alot90min = sunrise !== null ? sunrise - 90 : null;
  const tzaitRT = sunset !== null ? sunset + 72 : null;

  // 1. שיטת הגר״א (מהנץ החמה עד שקיעת החמה)
  const hasDay = sunrise !== null && sunset !== null;
  const dayGra = hasDay ? (sunset - sunrise) : null;
  const shaaGra = hasDay ? (dayGra / 12) : null;
  const shemaGra = hasDay ? (sunrise + shaaGra * 3) : null;
  const tefillahGra = hasDay ? (sunrise + shaaGra * 4) : null;
  const achilatChametzGra = tefillahGra;
  const biurChametzGra = hasDay ? (sunrise + shaaGra * 5) : null;
  const minchaGedola = hasDay ? (chatzot + (shaaGra * 0.5)) : null;
  const minchaKetana = hasDay ? (sunrise + (shaaGra * 9.5)) : null;
  const plagHaMincha = hasDay ? (sunrise + (shaaGra * 10.75)) : null;

  // 2. שיטת מגן אברהם — 72 דקות לפני הנץ ועד 72 דקות אחר שקיעה (+ חישוב מעלות 16.1°)
  const dayMga = hasDay ? ((sunset + 72) - alot72min) : null;
  const shaaMga = hasDay ? (dayMga / 12) : null;
  const shemaMga = hasDay ? (alot72min + shaaMga * 3) : null;
  const tefillahMga = hasDay ? (alot72min + shaaMga * 4) : null;
  const achilatChametzMga = tefillahMga;
  const biurChametzMga = hasDay ? (alot72min + shaaMga * 5) : null;
  const minchaGedolaMga = hasDay ? Math.max(chatzot + 30, chatzot + (shaaMga * 0.5)) : null;
  const minchaKetanaMga = hasDay ? (alot72min + (shaaMga * 9.5)) : null;
  const plagHaMinchaMga = hasDay ? (alot72min + (shaaMga * 10.75)) : null;

  const hasMga16 = alot16 !== null && tzait16_1 !== null;
  const shaaMga16 = hasMga16 ? ((tzait16_1 - alot16) / 12) : null;
  const shemaMga16 = hasMga16 ? (alot16 + shaaMga16 * 3) : null;
  const tefillahMga16 = hasMga16 ? (alot16 + shaaMga16 * 4) : null;
  const achilatChametzMga16 = tefillahMga16;
  const biurChametzMga16 = hasMga16 ? (alot16 + shaaMga16 * 5) : null;
  const minchaGedolaMga16 = hasMga16 ? Math.max(chatzot + 30, chatzot + (shaaMga16 * 0.5)) : null;
  const minchaKetanaMga16 = hasMga16 ? (alot16 + (shaaMga16 * 9.5)) : null;
  const plagHaMinchaMga16 = hasMga16 ? (alot16 + (shaaMga16 * 10.75)) : null;

  const hasMga19_8 = alot19_8 !== null && tzait19_8 !== null;
  const shaaMga19_8 = hasMga19_8 ? ((tzait19_8 - alot19_8) / 12) : null;
  const shemaMga19_8 = hasMga19_8 ? (alot19_8 + shaaMga19_8 * 3) : null;

  // 3. שיטת בעל התניא (שולחן ערוך הרב — מהנץ האמיתי 1.583°- עד שקיעה אמיתית 1.583°-)
  const hasBht = baalHatanyaSunrise !== null && baalHatanyaSunset !== null;
  const dayBht = hasBht ? (baalHatanyaSunset - baalHatanyaSunrise) : null;
  const shaaBht = hasBht ? (dayBht / 12) : null;
  const shemaBht = hasBht ? (baalHatanyaSunrise + shaaBht * 3) : null;
  const tefillahBht = hasBht ? (baalHatanyaSunrise + shaaBht * 4) : null;
  const achilatChametzBht = tefillahBht;
  const biurChametzBht = hasBht ? (baalHatanyaSunrise + shaaBht * 5) : null;
  const minchaGedolaBht = hasBht ? Math.max(chatzot + 30, chatzot + (shaaBht * 0.5)) : null;
  const minchaKetanaBht = hasBht ? (baalHatanyaSunrise + (shaaBht * 9.5)) : null;
  const plagHaMinchaBht = hasBht ? (baalHatanyaSunrise + (shaaBht * 10.75)) : null;

  let elevTimes = null;
  const hasSecondaryTimes = (usingCustomNow || usingTopoNow || elevDipDeg > 0) && displaySunrise !== null && displaySunset !== null;
  if (hasSecondaryTimes) {
    const elevShaaGra = (displaySunset - displaySunrise) / 12;
    const elevAlot72 = displaySunrise - 72;
    const elevShaaMga = ((displaySunset + 72) - elevAlot72) / 12;

    elevTimes = {
      alot72min: elevAlot72,
      shemaMga: elevAlot72 + elevShaaMga * 3,
      tefillahMga: elevAlot72 + elevShaaMga * 4,
      achilatChametzMga: elevAlot72 + elevShaaMga * 4,
      biurChametzMga: elevAlot72 + elevShaaMga * 5,
      minchaGedolaMga: Math.max(chatzot + 30, chatzot + (elevShaaMga * 0.5)),
      minchaKetanaMga: elevAlot72 + (elevShaaMga * 9.5),
      plagHaMinchaMga: elevAlot72 + (elevShaaMga * 10.75),
      shemaGra: displaySunrise + elevShaaGra * 3,
      tefillahGra: displaySunrise + elevShaaGra * 4,
      achilatChametzGra: displaySunrise + elevShaaGra * 4,
      biurChametzGra: displaySunrise + elevShaaGra * 5,
      minchaGedola: chatzot + (elevShaaGra * 0.5),
      minchaKetana: displaySunrise + (elevShaaGra * 9.5),
      plagHaMincha: displaySunrise + (elevShaaGra * 10.75),
      tzaitRT: displaySunset + 72
    };
  }

  const res = {
    dec, eot, chatzot, sunrise, sunset,
    displaySunrise, displaySunset, elevationMeters, elevTimes,
    horizonMode: mode,
    topoStatus,
    topoProfile: usingTopoNow ? topoEntry : null,
    topoRefProfile: topoEntry,
    customHorizonAngles: usingCustomNow ? customAngles : null,
    weatherRefrFactor: wxFactor,
    alot19_8, alot16, alot16_9, alot72min, alot90min,
    misheyakir11_5, misheyakir11_0, misheyakir10_2,
    baalHatanyaSunrise, baalHatanyaSunset,
    tzait6_0, tzait8_5, tzait9_28, tzait16_1, tzait19_8, tzaitRT,
    dayGra, shaaGra, shemaGra, tefillahGra, achilatChametzGra, biurChametzGra,
    minchaGedola, minchaKetana, plagHaMincha,
    dayMga, shaaMga, shemaMga, tefillahMga, achilatChametzMga, biurChametzMga,
    minchaGedolaMga, minchaKetanaMga, plagHaMinchaMga,
    shaaMga16, shemaMga16, tefillahMga16, achilatChametzMga16, biurChametzMga16,
    minchaGedolaMga16, minchaKetanaMga16, plagHaMinchaMga16,
    shaaMga19_8, shemaMga19_8,
    dayBht, shaaBht, shemaBht, tefillahBht, achilatChametzBht, biurChametzBht,
    minchaGedolaBht, minchaKetanaBht, plagHaMinchaBht,
    maxAlt
  };
  dailySolarZmanimCache.set(cacheKey, res);
  return res;
}

function getHalachicTimes() {
  const loc = LOCATIONS[activeLocationKey];
  const doy = getDayOfYear(activeDate);
  const effectiveTz = getLocationTimezone(activeLocationKey, activeDate);
  const solar = getCachedDailySolarZmanim(activeLocationKey, loc, activeDate, effectiveTz, horizonCalcMode);
  const { moonAge, moonFraction, moonPhaseLabel } = getNASA_MoonPhaseData(activeDate, activeMinuteOfDay, effectiveTz);

  return {
    doy,
    ...solar,
    moonAge,
    moonFraction,
    moonPhaseLabel,
    effectiveTz
  };
}

// מציאת הרגע המדויק של המולד האסטרונומי (כשהירח והשמש באותו אורך אקליפטי — 0°)
function findAstronomicalNewMoon(approxUtcMs) {
  if (typeof Astronomy !== "undefined") {
    const startSearch = new Date(approxUtcMs - 3 * 86400000);
    const res = Astronomy.SearchMoonPhase(0, startSearch, 6);
    if (res && res.date) return res.date.getTime();
  }
  let jd = (approxUtcMs / 86400000.0) + 2440587.5;

  for (let i = 0; i < 6; i++) {
    const T = (jd - 2451545.0) / 36525.0;
    const D = ((297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) % 360 + 360) % 360;
    const M = ((357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) % 360 + 360) % 360;
    const Mprime = ((134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) % 360 + 360) % 360;
    const F = ((93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) % 360 + 360) % 360;

    const D_rad = D * DEG_TO_RAD;
    const M_rad = M * DEG_TO_RAD;
    const Mp_rad = Mprime * DEG_TO_RAD;
    const F_rad = F * DEG_TO_RAD;

    const moonLongCorrectionDeg =
      6.288774 * Math.sin(Mp_rad) +
      1.274027 * Math.sin(2 * D_rad - Mp_rad) +
      0.658309 * Math.sin(2 * D_rad) +
      0.213618 * Math.sin(2 * Mp_rad) -
      0.185116 * Math.sin(M_rad) -
      0.114332 * Math.sin(2 * F_rad) +
      0.058793 * Math.sin(2 * D_rad - 2 * Mp_rad) +
      0.057066 * Math.sin(2 * D_rad - M_rad - Mp_rad) +
      0.053322 * Math.sin(2 * D_rad + Mp_rad);

    const sunEquationOfCenter = (1.914602 - 0.004817 * T) * Math.sin(M_rad) + 0.019993 * Math.sin(2 * M_rad);
    const trueElongDeg = ((D + moonLongCorrectionDeg - sunEquationOfCenter) % 360 + 360) % 360;

    // המרה לטווח [-180, +180] ותיקון הזמן עד שהזווית היא 0.000°
    const signedElong = ((trueElongDeg + 180) % 360 + 360) % 360 - 180;
    jd -= signedElong / 12.190749;
  }

  return (jd - 2440587.5) * 86400000.0; // מחזיר זמן מדויק ב-UTC (מילישניות)
}

// חישוב כיוון התפילה לירושלים (הכותל המערבי) ומרחק בק"מ לפי נוסחת המעגל הגדול (Great Circle)
function calculateJerusalemDirection(latDeg, lonDeg) {
  const KOTEL_LAT = 31.7781;
  const KOTEL_LON = 35.2354;

  const lat1 = latDeg * DEG_TO_RAD;
  const lon1 = lonDeg * DEG_TO_RAD;
  const lat2 = KOTEL_LAT * DEG_TO_RAD;
  const lon2 = KOTEL_LON * DEG_TO_RAD;
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;

  // מרחק אווירי בק"מ (Haversine)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  if (distanceKm < 15) {
    return { isInJerusalem: true, bearing: null, distanceKm };
  }

  // זווית כיוון מהצפון (0° צפון, 90° מזרח, 180° דרום, 270° מערב)
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const bearing = ((Math.atan2(y, x) * RAD_TO_DEG) % 360 + 360) % 360;

  return { isInJerusalem: false, bearing, distanceKm };
}

// חישוב גובה ואזימוט מדויקים של הירח בשמיים (Meeus + GMST + תיקון פרלקסה)
function calculateMoonAltitudeAndAzimuth(latDeg, lonDeg, date, minuteOfDay, tz) {
  const { jd, daysFromJ2000, T } = getUtcJulianData(date, minuteOfDay, tz);

  if (typeof Astronomy !== "undefined") {
    const utcDate = new Date((jd - 2440587.5) * 86400000.0);
    const observer = new Astronomy.Observer(latDeg, lonDeg, 0);
    const eq = Astronomy.Equator("Moon", utcDate, observer, true, true);
    const hor = Astronomy.Horizon(utcDate, observer, eq.ra, eq.dec);
    return { altitude: hor.altitude, azimuth: hor.azimuth };
  }

  const Lprime = ((218.3164477 + 481267.88123421 * T) % 360 + 360) % 360;
  const D = ((297.8501921 + 445267.1114034 * T) % 360 + 360) % 360;
  const M = ((357.5291092 + 35999.0502909 * T) % 360 + 360) % 360;
  const Mprime = ((134.9633964 + 477198.8675055 * T) % 360 + 360) % 360;
  const F = ((93.2720950 + 483202.0175233 * T) % 360 + 360) % 360;

  const D_rad = D * DEG_TO_RAD;
  const M_rad = M * DEG_TO_RAD;
  const Mp_rad = Mprime * DEG_TO_RAD;
  const F_rad = F * DEG_TO_RAD;

  const lonCorr =
    6.288774 * Math.sin(Mp_rad) +
    1.274027 * Math.sin(2 * D_rad - Mp_rad) +
    0.658309 * Math.sin(2 * D_rad) +
    0.213618 * Math.sin(2 * Mp_rad) -
    0.185116 * Math.sin(M_rad) -
    0.114332 * Math.sin(2 * F_rad);

  const latMoonDeg =
    5.128122 * Math.sin(F_rad) +
    0.280602 * Math.sin(Mp_rad + F_rad) +
    0.277693 * Math.sin(Mp_rad - F_rad) +
    0.173237 * Math.sin(2 * D_rad - F_rad);

  const lamRad = (Lprime + lonCorr) * DEG_TO_RAD;
  const betRad = latMoonDeg * DEG_TO_RAD;
  const epsRad = (23.439291 - 0.0130042 * T) * DEG_TO_RAD;

  // המרה מאקליפטי למשווני (RA / Dec)
  const sinDec = Math.sin(betRad) * Math.cos(epsRad) + Math.cos(betRad) * Math.sin(epsRad) * Math.sin(lamRad);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));
  const raRad = Math.atan2(
    Math.sin(lamRad) * Math.cos(epsRad) - Math.tan(betRad) * Math.sin(epsRad),
    Math.cos(lamRad)
  );

  // זמן כוכבים מקומי (LST) וזווית שעה (HA)
  const lstRad = getNASA_GMST(daysFromJ2000) + (lonDeg * DEG_TO_RAD);
  const haRad = lstRad - raRad;
  const latRad = latDeg * DEG_TO_RAD;

  const sinAlt = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  // תיקון פרלקסה אופקית של הירח (~0.95° באופק)
  const altDeg = (altRad * RAD_TO_DEG) - (0.95 * Math.cos(altRad));

  const azRad = Math.atan2(
    -Math.sin(haRad) * Math.cos(decRad),
    Math.sin(decRad) * Math.cos(latRad) - Math.cos(decRad) * Math.sin(latRad) * Math.cos(haRad)
  );
  const azDeg = ((azRad * RAD_TO_DEG) % 360 + 360) % 360;

  return { altitude: altDeg, azimuth: azDeg };
}

// חישוב זמני שבת הקרובה (הדלקת נרות בשישי + צאת שבת 8.5° ור"ת) בדיוק לשנייה לפי העיר הנוכחית
function getUpcomingShabbatTimes(baseDate) {
  const loc = LOCATIONS[activeLocationKey];
  if (!loc) return null;

  const daysUntilShabbat = (6 - baseDate.getDay() + 7) % 7;
  const shabbatDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysUntilShabbat);
  const fridayDate = new Date(shabbatDate.getFullYear(), shabbatDate.getMonth(), shabbatDate.getDate() - 1);

  const elevationMeters = Math.max(0, (Number(loc.elevation) || 0) + Math.max(0, Number(observerHeightAboveGroundM) || 0));
  const wxFactor = getWeatherRefractionFactor();
  const hasAstro = typeof Astronomy !== "undefined" && typeof Astronomy.SearchAltitude === "function" ? 1 : 0;
  const friTz = getLocationTimezone(activeLocationKey, fridayDate);
  const shabTz = getLocationTimezone(activeLocationKey, shabbatDate);

  const friNoon = findExactSolarNoonData(fridayDate, loc.lat, loc.lon, friTz);
  const shabNoon = findExactSolarNoonData(shabbatDate, loc.lat, loc.lon, shabTz);
  const SEA_LEVEL_SUN_ALT = getStandardHorizonSunAltDeg();

  let topoSetTarget = null;
  let topoSig = "off";
  if (horizonCalcMode === "custom") {
    const ch = getCustomHorizonForLoc(activeLocationKey);
    topoSetTarget = getCustomTargetGeomAltDeg(ch.westDeg);
    topoSig = `cust_${ch.westDeg.toFixed(2)}`;
  } else if (horizonCalcMode === "topo") {
    const seaFriRise = findExactSunAltitudeTime(fridayDate, loc.lat, loc.lon, friTz, SEA_LEVEL_SUN_ALT, true, friNoon);
    const seaFriSet = findExactSunAltitudeTime(fridayDate, loc.lat, loc.lon, friTz, SEA_LEVEL_SUN_ALT, false, friNoon);
    const azR = getSunAzimuthAtMinute(loc.lat, loc.lon, fridayDate, seaFriRise, friTz);
    const azS = getSunAzimuthAtMinute(loc.lat, loc.lon, fridayDate, seaFriSet, friTz);
    const tRaw = topoHorizonCache.get(getTopoHorizonCacheKey(loc, azR, azS));
    const tEntry = getEvaluatedTopoProfile(tRaw);
    if (tEntry && tEntry.set) {
      topoSetTarget = tEntry.set.targetGeomAltDeg;
      topoSig = topoSetTarget.toFixed(3);
    }
  }

  const cacheKey = `${activeLocationKey}_${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}_${shabbatDate.getFullYear()}-${shabbatDate.getMonth()}-${shabbatDate.getDate()}_${horizonCalcMode}_${elevationMeters}_${wxFactor.toFixed(4)}_${hasAstro}_${topoSig}`;
  const cached = shabbatTimesCache.get(cacheKey);
  if (cached) return cached;
  if (shabbatTimesCache.size > 200) shabbatTimesCache.clear();

  const elevDipDeg = (horizonCalcMode !== "sea" && horizonCalcMode !== "custom" && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;
  const effSetAlt = topoSetTarget !== null ? topoSetTarget : (SEA_LEVEL_SUN_ALT - elevDipDeg);

  const friSunset = findExactSunAltitudeTime(fridayDate, loc.lat, loc.lon, friTz, effSetAlt, false, friNoon);
  const shabSunset = findExactSunAltitudeTime(shabbatDate, loc.lat, loc.lon, shabTz, effSetAlt, false, shabNoon);
  const shabTzait8_5 = findExactSunAltitudeTime(shabbatDate, loc.lat, loc.lon, shabTz, -8.5, false, shabNoon);
  const shabTzaitRT = shabSunset !== null ? shabSunset + 72 : null;

  // מנהג הדלקת נרות: 40 דק' בירושלים, 20 דק' בשאר הארץ, 18 דק' בחו"ל
  const israelKeys = ["jerusalem", "bneibrak", "modiinilit", "haifa", "beersheba", "safed", "beitar", "tel_aviv", "eilat"];
  let candleOffset = 18;
  if (activeLocationKey === "jerusalem") candleOffset = 40;
  else if (israelKeys.includes(activeLocationKey)) candleOffset = 20;

  const candleLighting = friSunset !== null ? friSunset - candleOffset : null;

  const res = {
    fridayDate,
    shabbatDate,
    candleOffset,
    candleLighting,
    shabTzait8_5,
    shabTzaitRT
  };
  shabbatTimesCache.set(cacheKey, res);
  return res;
}

const crescentVisibilityCache = new Map();

// דגימת נתוני שמש וירח מלאים (טופוצנטרי + גאוצנטרי ללא שבירה + רדיוס זוויתי טופוצנטרי SD') ברגע נתון
function getCrescentSunMoonGeometry(lat, lon, elevMeters, date, minuteOfDay, tz) {
  const { jd, T } = getUtcJulianData(date, minuteOfDay, tz);
  const utcMs = (jd - 2440587.5) * 86400000.0;
  const AU_KM = 149597870.7;
  const MOON_RADIUS_KM = 1737.4;

  if (typeof Astronomy !== "undefined") {
    const utcDate = new Date(utcMs);
    const tAstro = Astronomy.MakeTime(utcDate);
    const observer = new Astronomy.Observer(lat, lon, elevMeters);

    // קואורדינטות טופוצנטריות (ממקום הצופה) ללא שבירה אטמוספרית
    const sunTopoEq = Astronomy.Equator("Sun", tAstro, observer, true, true);
    const moonTopoEq = Astronomy.Equator("Moon", tAstro, observer, true, true);
    const sunTopoHor = Astronomy.Horizon(tAstro, observer, sunTopoEq.ra, sunTopoEq.dec);
    const moonTopoHor = Astronomy.Horizon(tAstro, observer, moonTopoEq.ra, moonTopoEq.dec);

    const topoDistKm = Math.max(300000, moonTopoEq.dist * AU_KM);
    const sdTopoArcmin = Math.asin(Math.min(1, MOON_RADIUS_KM / topoDistKm)) * RAD_TO_DEG * 60.0;

    // הפרש זוויתי טופוצנטרי (ARCL) בין הירח לשמש
    const sAltR = sunTopoHor.altitude * DEG_TO_RAD;
    const mAltR = moonTopoHor.altitude * DEG_TO_RAD;
    const dAzR = (moonTopoHor.azimuth - sunTopoHor.azimuth) * DEG_TO_RAD;
    const cosArclTopo = Math.sin(sAltR) * Math.sin(mAltR) + Math.cos(sAltR) * Math.cos(mAltR) * Math.cos(dAzR);
    const arclTopoDeg = Math.acos(Math.max(-1, Math.min(1, cosArclTopo))) * RAD_TO_DEG;

    // קואורדינטות גאוצנטריות (ממרכז כדוה"א) ללא שבירה — נדרשות למדד Yallop (1997)
    const rotEqd = Astronomy.Rotation_EQJ_EQD(tAstro);
    const sunGeoVecD = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Sun", tAstro, true));
    const moonGeoVecD = Astronomy.RotateVector(rotEqd, Astronomy.GeoVector("Moon", tAstro, true));
    const sunGeoSph = Astronomy.SphereFromVector(sunGeoVecD);
    const moonGeoSph = Astronomy.SphereFromVector(moonGeoVecD);
    const sunGeoHor = Astronomy.Horizon(tAstro, observer, sunGeoSph.lon / 15.0, sunGeoSph.lat);
    const moonGeoHor = Astronomy.Horizon(tAstro, observer, moonGeoSph.lon / 15.0, moonGeoSph.lat);

    const sGeoLen = Math.max(1e-12, Math.hypot(sunGeoVecD.x, sunGeoVecD.y, sunGeoVecD.z));
    const mGeoLen = Math.max(1e-12, Math.hypot(moonGeoVecD.x, moonGeoVecD.y, moonGeoVecD.z));
    const cosArclGeo = (sunGeoVecD.x * moonGeoVecD.x + sunGeoVecD.y * moonGeoVecD.y + sunGeoVecD.z * moonGeoVecD.z) / (sGeoLen * mGeoLen);
    const arclGeoDeg = Math.acos(Math.max(-1, Math.min(1, cosArclGeo))) * RAD_TO_DEG;

    const dazDeg = ((moonTopoHor.azimuth - sunTopoHor.azimuth + 540) % 360) - 180;

    return {
      sunTopoAlt: sunTopoHor.altitude,
      sunTopoAz: sunTopoHor.azimuth,
      moonTopoAlt: moonTopoHor.altitude,
      moonTopoAz: moonTopoHor.azimuth,
      arcvTopoDeg: moonTopoHor.altitude - sunTopoHor.altitude,
      arclTopoDeg,
      arcvGeoDeg: moonGeoHor.altitude - sunGeoHor.altitude,
      arclGeoDeg,
      dazDeg,
      sdTopoArcmin,
      topoDistKm
    };
  }

  // גיבוי אנליטי מדויק למצב אופליין (כולל מרחק ירח רגעי ורדיוס זוויתי טופוצנטרי)
  const solar = getNASA_SunDeclinationAndEoT(date, minuteOfDay, tz);
  const sunTopo = calculateAltitudeAndAzimuth(lat, lon, solar.dec, solar.eot, minuteOfDay, tz);
  const moonTopo = calculateMoonAltitudeAndAzimuth(lat, lon, date, minuteOfDay, tz);

  const D_rad = (((297.8501921 + 445267.1114034 * T) % 360 + 360) % 360) * DEG_TO_RAD;
  const Mp_rad = (((134.9633964 + 477198.8675055 * T) % 360 + 360) % 360) * DEG_TO_RAD;
  const geoDistKm = 385000.56 - 20905.355 * Math.cos(Mp_rad) - 3699.111 * Math.cos(2 * D_rad - Mp_rad)
    - 2955.968 * Math.cos(2 * D_rad) - 569.925 * Math.cos(2 * Mp_rad);
  const sinPi = 6378.14 / geoDistKm;
  const mAltRad = moonTopo.altitude * DEG_TO_RAD;
  const sdGeoArcmin = Math.asin(Math.min(1, MOON_RADIUS_KM / geoDistKm)) * RAD_TO_DEG * 60.0;
  const sdTopoArcmin = sdGeoArcmin * (1.0 + sinPi * Math.sin(mAltRad));
  const topoDistKm = geoDistKm / (1.0 + sinPi * Math.sin(mAltRad));

  const sAltRad = sunTopo.altitude * DEG_TO_RAD;
  const dAzRad = (moonTopo.azimuth - sunTopo.azimuth) * DEG_TO_RAD;
  const cosArcl = Math.sin(sAltRad) * Math.sin(mAltRad) + Math.cos(sAltRad) * Math.cos(mAltRad) * Math.cos(dAzRad);
  const arclTopoDeg = Math.acos(Math.max(-1, Math.min(1, cosArcl))) * RAD_TO_DEG;

  const moonGeoAlt = moonTopo.altitude + (Math.asin(sinPi) * RAD_TO_DEG) * Math.cos(mAltRad);
  const mGeoRad = moonGeoAlt * DEG_TO_RAD;
  const cosArclGeo = Math.sin(sAltRad) * Math.sin(mGeoRad) + Math.cos(sAltRad) * Math.cos(mGeoRad) * Math.cos(dAzRad);
  const arclGeoDeg = Math.acos(Math.max(-1, Math.min(1, cosArclGeo))) * RAD_TO_DEG;
  const dazDeg = ((moonTopo.azimuth - sunTopo.azimuth + 540) % 360) - 180;

  return {
    sunTopoAlt: sunTopo.altitude,
    sunTopoAz: sunTopo.azimuth,
    moonTopoAlt: moonTopo.altitude,
    moonTopoAz: moonTopo.azimuth,
    arcvTopoDeg: moonTopo.altitude - sunTopo.altitude,
    arclTopoDeg,
    arcvGeoDeg: moonGeoAlt - sunTopo.altitude,
    arclGeoDeg,
    dazDeg,
    sdTopoArcmin,
    topoDistKm
  };
}

// סימולטור ראיית הלבנה החדשה (קידוש החודש) לפי שני הקריטריונים: Odeh (2004) ו-Yallop (1997)
function calculateCrescentVisibility(astroNewMoonUtcMs) {
  const loc = LOCATIONS[activeLocationKey];
  if (!loc || !astroNewMoonUtcMs) return null;

  const elevationMeters = Math.max(0, Number(loc.elevation) || 0);
  const hasAstro = typeof Astronomy !== "undefined" ? 1 : 0;
  const cacheKey = `${activeLocationKey}_${loc.lat.toFixed(4)}_${loc.lon.toFixed(4)}_${elevationMeters}_${useElevationForSunriseSunset ? 1 : 0}_${Math.round(astroNewMoonUtcMs / 60000)}_${hasAstro}`;
  const cached = crescentVisibilityCache.get(cacheKey);
  if (cached) return cached;
  if (crescentVisibilityCache.size > 180) crescentVisibilityCache.clear();

  const baseTz = getLocationTimezone(activeLocationKey, new Date(astroNewMoonUtcMs));
  const nmLocal = new Date(astroNewMoonUtcMs + baseTz * 3600000);
  const startDate = new Date(nmLocal.getUTCFullYear(), nmLocal.getUTCMonth(), nmLocal.getUTCDate());

  const elevDipDeg = (useElevationForSunriseSunset && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;
  const obsElevForMoon = useElevationForSunriseSunset ? elevationMeters : 0;

  const evenings = [];

  for (let dOffset = 0; dOffset <= 3 && evenings.length < 2; dOffset++) {
    const candDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + dOffset);
    const tz = getLocationTimezone(activeLocationKey, candDate);
    const noonC = findExactSolarNoonData(candDate, loc.lat, loc.lon, tz);
    const sunsetMin = findExactSunAltitudeTime(candDate, loc.lat, loc.lon, tz, -0.833333 - elevDipDeg, false, noonC);
    if (sunsetMin === null) continue;

    const localMidnightUtcMs = Date.UTC(candDate.getFullYear(), candDate.getMonth(), candDate.getDate(), 0, 0, 0) - tz * 3600000;
    const sunsetUtcMs = localMidnightUtcMs + sunsetMin * 60000;
    if (sunsetUtcMs <= astroNewMoonUtcMs) continue; // המולד עוד לא התרחש עד השקיעה

    const ageHours = (sunsetUtcMs - astroNewMoonUtcMs) / 3600000;
    const geomSunset = getCrescentSunMoonGeometry(loc.lat, loc.lon, obsElevForMoon, candDate, sunsetMin, tz);

    // חישוב זמן שהייה מדויק (Lag Time) מהשקיעה ועד שקיעת הירח
    let lagMinutes = 0;
    const moonAboveAtSunset = geomSunset.moonTopoAlt > -0.25;
    if (moonAboveAtSunset) {
      let exactLagFound = false;
      if (typeof Astronomy !== "undefined" && typeof Astronomy.SearchRiseSet === "function") {
        try {
          const observer = new Astronomy.Observer(loc.lat, loc.lon, obsElevForMoon);
          const mSet = Astronomy.SearchRiseSet("Moon", observer, -1, new Date(sunsetUtcMs), 0.35);
          if (mSet && mSet.date) {
            const diffMin = (mSet.date.getTime() - sunsetUtcMs) / 60000.0;
            if (diffMin > 0 && diffMin <= 360) {
              lagMinutes = diffMin;
              exactLagFound = true;
            }
          }
        } catch (e) {}
      }
      if (!exactLagFound && geomSunset.moonTopoAlt > 0) {
        let prevAlt = geomSunset.moonTopoAlt;
        for (let dt = 2; dt <= 180; dt += 2) {
          const mc = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, candDate, sunsetMin + dt, tz);
          if (mc.altitude <= 0) {
            const frac = prevAlt / Math.max(1e-6, prevAlt - mc.altitude);
            lagMinutes = (dt - 2) + frac * 2;
            break;
          }
          prevAlt = mc.altitude;
          lagMinutes = dt;
        }
      }
    }

    // רגע הצפייה המיטבי: T_b = T_sunset + (4/9) * Lag
    const bestMin = sunsetMin + (4 / 9) * lagMinutes;
    const geomBest = getCrescentSunMoonGeometry(loc.lat, loc.lon, obsElevForMoon, candDate, bestMin, tz);

    // 1. קריטריון Odeh (2004): ARCV, ARCL ורוחב סהר W' טופוצנטריים ברגע T_b עם SD' המדויק
    const wOdehArcmin = geomBest.sdTopoArcmin * (1.0 - Math.cos(geomBest.arclTopoDeg * DEG_TO_RAD));
    const arcvMinOdeh = -0.1018 * (wOdehArcmin ** 3) + 0.7319 * (wOdehArcmin ** 2) - 6.3226 * wOdehArcmin + 7.1651;
    const odehV = geomBest.arcvTopoDeg - arcvMinOdeh;

    let odehZone = "D";
    let status = "not_visible";
    let statusLabel = "לא ניתן לראייה";
    let badgeClass = "bg-rose-950 text-rose-300 border border-rose-600/50";

    if (moonAboveAtSunset && lagMinutes > 0) {
      if (odehV >= 5.65) {
        odehZone = "A";
        status = "visible";
        statusLabel = "נראה בעין";
        badgeClass = "bg-emerald-950 text-emerald-300 border border-emerald-600/50";
      } else if (odehV >= 2.0) {
        odehZone = "B";
        status = "marginal";
        statusLabel = "גבולי (ראות מצוינת)";
        badgeClass = "bg-amber-950 text-amber-300 border border-amber-600/50";
      } else if (odehV >= -0.96) {
        odehZone = "C";
        status = "optical";
        statusLabel = "בטלסקופ בלבד";
        badgeClass = "bg-orange-950 text-orange-300 border border-orange-600/50";
      }
    }

    // 2. קריטריון Yallop (1997): ARCV ו-ARCL גאוצנטריים עם SD' טופוצנטרי ברגע T_b (אזורים A–F)
    const wYallopArcmin = geomBest.sdTopoArcmin * (1.0 - Math.cos(geomBest.arclGeoDeg * DEG_TO_RAD));
    const arcvMinYallop = 11.8371 - 6.3226 * wYallopArcmin + 0.7319 * (wYallopArcmin ** 2) - 0.1018 * (wYallopArcmin ** 3);
    const yallopQ = (geomBest.arcvGeoDeg - arcvMinYallop) / 10.0;

    let yallopZone = "F";
    let yallopLabel = "שקע לפני השמש";
    if (moonAboveAtSunset && lagMinutes > 0) {
      if (yallopQ > 0.216) {
        yallopZone = "A";
        yallopLabel = "נראה בקלות בעין";
      } else if (yallopQ > -0.014) {
        yallopZone = "B";
        yallopLabel = "נראה בתנאים טובים";
      } else if (yallopQ > -0.160) {
        yallopZone = "C";
        yallopLabel = "איתור באופטיקה ואז בעין";
      } else if (yallopQ > -0.232) {
        yallopZone = "D";
        yallopLabel = "משקפת / טלסקופ בלבד";
      } else {
        yallopZone = "E";
        yallopLabel = "בלתי נראה";
      }
    }

    // רגע צפייה מומלץ למבט אופק 3D (ברגע T_b או לכל היותר 22 דק' אחרי השקיעה)
    const viewOffset = lagMinutes > 0 ? Math.min(22, Math.max(4, (4 / 9) * lagMinutes)) : 10;
    const viewMin = sunsetMin + viewOffset;
    const geomView = getCrescentSunMoonGeometry(loc.lat, loc.lon, obsElevForMoon, candDate, viewMin, tz);

    evenings.push({
      date: candDate,
      sunsetMin,
      bestMin,
      viewMin,
      ageHours,
      moonAltAtSunset: geomSunset.moonTopoAlt,
      arclDeg: geomBest.arclTopoDeg,
      arcvDeg: geomBest.arcvTopoDeg,
      dazDeg: Math.abs(geomBest.dazDeg),
      sdTopoArcmin: geomBest.sdTopoArcmin,
      widthArcmin: wOdehArcmin,
      odehV,
      odehZone,
      yallopQ,
      yallopZone,
      yallopLabel,
      lagMinutes,
      status,
      statusLabel,
      badgeClass,
      moonViewAz: geomView.moonTopoAz,
      moonViewAlt: geomView.moonTopoAlt
    });
  }

  crescentVisibilityCache.set(cacheKey, evenings);
  return evenings;
}

/* =========================================================================
   מנוע ארבע התקופות המדויקות (אסטרונומית, שמואל ורב אדא) + מחזור החמה (ברכת החמה)
   ========================================================================= */
const astronomicalSeasonsCache = new Map();

// המרת חותמת UTC לזמן מקומי מדויק של העיר הפעילה (כולל שעון קיץ/חורף בתאריך היעד)
function utcMsToLocationDateAndMin(utcMs, locKey) {
  const probe = new Date(utcMs);
  let tz = getLocationTimezone(locKey, probe);
  let local = new Date(utcMs + tz * 3600000);
  const dCheck = new Date(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const tz2 = getLocationTimezone(locKey, dCheck);
  if (tz2 !== tz) {
    tz = tz2;
    local = new Date(utcMs + tz * 3600000);
  }
  const dateObj = new Date(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const minuteOfDay = local.getUTCHours() * 60 + local.getUTCMinutes() + local.getUTCSeconds() / 60;
  return { date: dateObj, minuteOfDay, tz };
}

// גיבוי אנליטי (Meeus) לשוויונות והיפוכים למצב אופליין (דיוק ~דקה)
function computeMeeusSeasonUtcMs(year, seasonIdx) {
  const Y = (year - 2000.0) / 1000.0;
  const Y2 = Y * Y, Y3 = Y2 * Y, Y4 = Y3 * Y;
  let jde0;
  if (seasonIdx === 0) jde0 = 2451623.80984 + 365242.37404 * Y + 0.05169 * Y2 - 0.00411 * Y3 - 0.00057 * Y4;
  else if (seasonIdx === 1) jde0 = 2451716.56767 + 365241.62603 * Y + 0.00325 * Y2 + 0.00888 * Y3 - 0.00030 * Y4;
  else if (seasonIdx === 2) jde0 = 2451810.21715 + 365242.01767 * Y - 0.11575 * Y2 + 0.00337 * Y3 + 0.00078 * Y4;
  else jde0 = 2451900.05952 + 365242.74049 * Y - 0.06223 * Y2 - 0.00823 * Y3 + 0.00032 * Y4;

  const T = (jde0 - 2451545.0) / 36525.0;
  const W = 35999.373 * T - 2.47;
  const dL = 1.0 + 0.0334 * Math.cos(W * DEG_TO_RAD) + 0.0007 * Math.cos(2 * W * DEG_TO_RAD);
  const terms = [
    [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186],
    [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
    [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
    [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
    [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417],
    [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029],
    [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756],
    [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]
  ];
  let S = 0;
  for (let i = 0; i < terms.length; i++) {
    S += terms[i][0] * Math.cos((terms[i][1] + terms[i][2] * T) * DEG_TO_RAD);
  }
  const jde = jde0 + (0.00001 * S) / dL;
  const jdUtc = jde - 69.2 / 86400.0;
  return (jdUtc - 2440587.5) * 86400000.0;
}

// שליפת 4 התקופות האסטרונומיות המדויקות (במילישניות UTC) עבור שנה לועזית
function getAstronomicalSeasonsForYear(gregYear) {
  const hasAstro = typeof Astronomy !== "undefined" && typeof Astronomy.Seasons === "function" ? 1 : 0;
  const key = `${gregYear}_${hasAstro}`;
  const hit = astronomicalSeasonsCache.get(key);
  if (hit) return hit;
  if (astronomicalSeasonsCache.size > 150) astronomicalSeasonsCache.clear();

  let res = null;
  if (hasAstro) {
    try {
      const s = Astronomy.Seasons(gregYear);
      if (s && s.mar_equinox && s.jun_solstice && s.sep_equinox && s.dec_solstice) {
        res = {
          nissan: s.mar_equinox.date.getTime(),
          tammuz: s.jun_solstice.date.getTime(),
          tishrei: s.sep_equinox.date.getTime(),
          tevet: s.dec_solstice.date.getTime()
        };
      }
    } catch (e) {}
  }

  if (!res) {
    res = {
      nissan: computeMeeusSeasonUtcMs(gregYear, 0),
      tammuz: computeMeeusSeasonUtcMs(gregYear, 1),
      tishrei: computeMeeusSeasonUtcMs(gregYear, 2),
      tevet: computeMeeusSeasonUtcMs(gregYear, 3)
    };
  }
  astronomicalSeasonsCache.set(key, res);
  return res;
}

// חישוב 4 התקופות (תשרי, טבת, ניסן, תמוז) של השנה העברית hYear בשלוש השיטות:
// 1. אסטרונומית מדויקת לדקה (שוויון/היפוך אמיתי)
// 2. תקופת שמואל (שנה = 365.25 ימים; ניסן שנה א׳ = 7י 9ש 642ח לפני מולד ניסן שנה א׳)
// 3. תקופת רב אדא (שנה = 235/19 חודשי לבנה = 365י 5ש 997ח 48ר; ניסן שנה א׳ = 9ש 642ח לפני מולד ניסן שנה א׳)
function getAllTekufotForHebrewYear(hYear) {
  const CHALAKIM_PER_DAY = 25920.0;
  const MONTH_DAYS = 765433.0 / CHALAKIM_PER_DAY;
  const JD_JMT_MOLAD_TOHU = 347997.25 + (5 * 1080 + 204) / CHALAKIM_PER_DAY;
  const JD_JMT_MOLAD_NISSAN_1 = JD_JMT_MOLAD_TOHU + 6 * MONTH_DAYS;

  const JD_JMT_SHMUEL_NISSAN_1 = JD_JMT_MOLAD_NISSAN_1 - (7.0 + (9 * 1080 + 642) / CHALAKIM_PER_DAY);
  const JD_JMT_RAVADA_NISSAN_1 = JD_JMT_MOLAD_NISSAN_1 - ((9 * 1080 + 642) / CHALAKIM_PER_DAY);

  const SHMUEL_YEAR_DAYS = 365.25;
  const SHMUEL_Q_DAYS = SHMUEL_YEAR_DAYS / 4.0; // 91 יום, 7 שעות ו-30 דקות
  const RAVADA_YEAR_DAYS = (235.0 / 19.0) * MONTH_DAYS;
  const RAVADA_Q_DAYS = RAVADA_YEAR_DAYS / 4.0; // 91 יום, 7 שעות, 519 חלקים ו-31 רגעים

  // המרה מזמן שמש ממוצע ירושלים (JMT = UTC + 141 דק׳) למילישניות UTC
  const jmtJdToUtcMs = (jdJmt) => (jdJmt - 2440587.5) * 86400000.0 - 141 * 60000.0;
  const fmtJmtClock = (jdJmt) => {
    const fracDay = ((jdJmt + 0.5) % 1 + 1) % 1;
    const totalMin = Math.round(fracDay * 1440) % 1440;
    return `${String(Math.floor(totalMin / 60)).padStart(2, "0")}:${String(totalMin % 60).padStart(2, "0")}`;
  };

  // תקופות תשרי וטבת שייכות לתחילת השנה העברית (hYear - 3761), וניסן ותמוז למחציתה השנייה (hYear - 3760)
  const gStart = hYear - 3761;
  const gEnd = hYear - 3760;
  const astroStart = getAstronomicalSeasonsForYear(gStart);
  const astroEnd = getAstronomicalSeasonsForYear(gEnd);

  const shmuelNissanJd = JD_JMT_SHMUEL_NISSAN_1 + (hYear - 1) * SHMUEL_YEAR_DAYS;
  const ravAdaNissanJd = JD_JMT_RAVADA_NISSAN_1 + (hYear - 1) * RAVADA_YEAR_DAYS;

  const shmuelJds = {
    tishrei: shmuelNissanJd - 2 * SHMUEL_Q_DAYS,
    tevet:   shmuelNissanJd - 1 * SHMUEL_Q_DAYS,
    nissan:  shmuelNissanJd,
    tammuz:  shmuelNissanJd + 1 * SHMUEL_Q_DAYS
  };
  const ravAdaJds = {
    tishrei: ravAdaNissanJd - 2 * RAVADA_Q_DAYS,
    tevet:   ravAdaNissanJd - 1 * RAVADA_Q_DAYS,
    nissan:  ravAdaNissanJd,
    tammuz:  ravAdaNissanJd + 1 * RAVADA_Q_DAYS
  };

  return {
    hYear,
    astro: {
      tishrei: { utcMs: astroStart.tishrei },
      tevet:   { utcMs: astroStart.tevet },
      nissan:  { utcMs: astroEnd.nissan },
      tammuz:  { utcMs: astroEnd.tammuz }
    },
    shmuel: {
      tishrei: { utcMs: jmtJdToUtcMs(shmuelJds.tishrei), jmtTime: fmtJmtClock(shmuelJds.tishrei) },
      tevet:   { utcMs: jmtJdToUtcMs(shmuelJds.tevet),   jmtTime: fmtJmtClock(shmuelJds.tevet) },
      nissan:  { utcMs: jmtJdToUtcMs(shmuelJds.nissan),  jmtTime: fmtJmtClock(shmuelJds.nissan) },
      tammuz:  { utcMs: jmtJdToUtcMs(shmuelJds.tammuz),  jmtTime: fmtJmtClock(shmuelJds.tammuz) }
    },
    ravAda: {
      tishrei: { utcMs: jmtJdToUtcMs(ravAdaJds.tishrei), jmtTime: fmtJmtClock(ravAdaJds.tishrei) },
      tevet:   { utcMs: jmtJdToUtcMs(ravAdaJds.tevet),   jmtTime: fmtJmtClock(ravAdaJds.tevet) },
      nissan:  { utcMs: jmtJdToUtcMs(ravAdaJds.nissan),  jmtTime: fmtJmtClock(ravAdaJds.nissan) },
      tammuz:  { utcMs: jmtJdToUtcMs(ravAdaJds.tammuz),  jmtTime: fmtJmtClock(ravAdaJds.tammuz) }
    }
  };
}

// חישוב מחזור החמה (28 שנים לפי תקופת שמואל) ומועד ברכת החמה הקרוב
function getBirkatHaChamaInfo(refDate, hYear, locKey) {
  const cycleNum = Math.floor((hYear - 1) / 28) + 1;
  const yearInCycle = ((hYear - 1) % 28) + 1; // 1..28

  // שנה א׳ למחזור הקרוב: אם אנחנו בשנה 1 ועדיין לפני בוקר ברכת החמה — השנה הזו; אחרת המחזור הבא
  const curCycleStartHYear = (cycleNum - 1) * 28 + 1;
  const curCycleTekufah = getAllTekufotForHebrewYear(curCycleStartHYear).shmuel.nissan.utcMs;
  // ברכת החמה נאמרת ביום רביעי בבוקר (12 שעות אחרי התקופה של ליל רביעי 18:00 JMT)
  const curBlessingMorningUtcMs = curCycleTekufah + 12 * 3600000;

  const refUtcMs = Date.UTC(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 12, 0, 0);
  let nextHYear = curCycleStartHYear;
  let nextTekufahUtcMs = curCycleTekufah;
  if (refUtcMs > curBlessingMorningUtcMs + 12 * 3600000) {
    nextHYear = curCycleStartHYear + 28;
    nextTekufahUtcMs = getAllTekufotForHebrewYear(nextHYear).shmuel.nissan.utcMs;
  }

  const nextMorningUtcMs = nextTekufahUtcMs + 12 * 3600000;
  const locMorning = utcMsToLocationDateAndMin(nextMorningUtcMs, locKey);
  const blessingDate = locMorning.date;

  // חישוב שעת הנץ החמה ביום ברכת החמה לצורך קפיצה ישירה לבוקר הברכה
  const loc = LOCATIONS[locKey] || LOCATIONS.jerusalem;
  const bTz = getLocationTimezone(locKey, blessingDate);
  const bNoon = findExactSolarNoonData(blessingDate, loc.lat, loc.lon, bTz);
  const bSunrise = findExactSunAltitudeTime(blessingDate, loc.lat, loc.lon, bTz, -0.833333, true, bNoon);

  const daysUntil = Math.round((Date.UTC(blessingDate.getFullYear(), blessingDate.getMonth(), blessingDate.getDate()) -
    Date.UTC(refDate.getFullYear(), refDate.getMonth(), refDate.getDate())) / 86400000);

  return {
    cycleNum,
    yearInCycle,
    nextHYear,
    blessingDate,
    blessingSunriseMin: bSunrise !== null ? bSunrise : 390,
    tekufahUtcMs: nextTekufahUtcMs,
    daysUntil,
    isToday: daysUntil === 0
  };
}
