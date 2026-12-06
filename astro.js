/* =========================================================================
   astro.js — מצב גלובלי, נוסחאות NASA J2000/GMST ומנוע ההלכה (עיתים לבינה)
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

// שליפת גובה מעל פני הים (במטרים) לכל נ.צ. בעולם דרך Open-Meteo (חינמי וללא מפתח)
function fetchElevationForLocation(locKey) {
  const loc = LOCATIONS[locKey];
  if (!loc) return;
  if (typeof loc.elevation === "number" && locKey !== "custom_pin") return;

  const url = `https://api.open-meteo.com/v1/elevation?latitude=${loc.lat.toFixed(4)}&longitude=${loc.lon.toFixed(4)}`;
  fetch(url)
    .then(res => res.json())
    .then(data => {
      if (data && Array.isArray(data.elevation) && typeof data.elevation[0] === "number") {
        loc.elevation = Math.max(0, Math.round(data.elevation[0]));
        if (typeof updateHalachicTable === "function") updateHalachicTable();
      }
    })
    .catch(() => {
      if (typeof loc.elevation !== "number") loc.elevation = 0;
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
   חישובי שמש וזמני היום בהלכה (שיטת עיתים לבינה)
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

function getHalachicTimes() {
  const loc = LOCATIONS[activeLocationKey];
  const doy = getDayOfYear(activeDate);
  const effectiveTz = getLocationTimezone(activeLocationKey, activeDate);
  const { dec, eot } = getNASA_SunDeclinationAndEoT(activeDate, 720, effectiveTz);

  const chatzot = 720 - eot - (loc.lon - effectiveTz * 15) * 4;
  const sunrise = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833, true, effectiveTz);
  const sunset = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833, false, effectiveTz);
  const elevationMeters = Math.max(0, Number(loc.elevation) || 0);
  const elevDipDeg = (useElevationForSunriseSunset && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;
  const displaySunrise = elevDipDeg > 0
    ? calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833 - elevDipDeg, true, effectiveTz)
    : sunrise;
  const displaySunset = elevDipDeg > 0
    ? calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833 - elevDipDeg, false, effectiveTz)
    : sunset;

  const alot16 = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -16.1, true, effectiveTz);
  const alot72min = sunrise - 72;
  const misheyakir11_5 = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -11.5, true, effectiveTz);
  const tzait8_5 = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -8.5, false, effectiveTz);
  const tzaitRT = sunset + 72;

  const dayGra = sunset - sunrise;
  const shaaGra = dayGra / 12;
  const dayMga = (sunset + 72) - alot72min;
  const shaaMga = dayMga / 12;

  const shemaGra = sunrise + shaaGra * 3;
  const shemaMga = alot72min + shaaMga * 3;
  const tefillahGra = sunrise + shaaGra * 4;
  const minchaGedola = chatzot + (shaaGra * 0.5);
  const minchaKetana = sunrise + (shaaGra * 9.5);
  const plagHaMincha = sunrise + (shaaGra * 10.75);

  let elevTimes = null;
  if (elevDipDeg > 0 && displaySunrise !== null && displaySunset !== null) {
    const elevShaaGra = (displaySunset - displaySunrise) / 12;
    const elevAlot72 = displaySunrise - 72;
    const elevShaaMga = ((displaySunset + 72) - elevAlot72) / 12;

    elevTimes = {
      alot72min: elevAlot72,
      shemaMga: elevAlot72 + elevShaaMga * 3,
      shemaGra: displaySunrise + elevShaaGra * 3,
      tefillahGra: displaySunrise + elevShaaGra * 4,
      minchaGedola: chatzot + (elevShaaGra * 0.5),
      minchaKetana: displaySunrise + (elevShaaGra * 9.5),
      plagHaMincha: displaySunrise + (elevShaaGra * 10.75),
      tzaitRT: displaySunset + 72
    };
  }

  const maxAlt = 90 - loc.lat + dec;

  const { moonAge, moonFraction, moonPhaseLabel } = getNASA_MoonPhaseData(activeDate, activeMinuteOfDay, effectiveTz);

  return {
    doy, dec, eot, chatzot, sunrise, sunset,
    displaySunrise, displaySunset, elevationMeters, elevTimes,
    alot16, alot72min, misheyakir11_5, tzait8_5, tzaitRT,
    dayGra, shaaGra, shaaMga, shemaGra, shemaMga, tefillahGra,
    minchaGedola, minchaKetana, plagHaMincha, maxAlt,
    moonAge, moonFraction, moonPhaseLabel, effectiveTz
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

// חישוב זמני שבת הקרובה (הדלקת נרות בשישי + צאת שבת 8.5° ור"ת) לפי העיר הנוכחית
function getUpcomingShabbatTimes(baseDate) {
  const loc = LOCATIONS[activeLocationKey];
  if (!loc) return null;

  const daysUntilShabbat = (6 - baseDate.getDay() + 7) % 7;
  const shabbatDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysUntilShabbat);
  const fridayDate = new Date(shabbatDate.getFullYear(), shabbatDate.getMonth(), shabbatDate.getDate() - 1);

  const friTz = getLocationTimezone(activeLocationKey, fridayDate);
  const shabTz = getLocationTimezone(activeLocationKey, shabbatDate);

  const friSolar = getNASA_SunDeclinationAndEoT(fridayDate, 720, friTz);
  const shabSolar = getNASA_SunDeclinationAndEoT(shabbatDate, 720, shabTz);

  const elevationMeters = Math.max(0, Number(loc.elevation) || 0);
  const elevDipDeg = (useElevationForSunriseSunset && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;

  const friSunset = calculateTimeForAltitude(loc.lat, loc.lon, friSolar.dec, friSolar.eot, -0.833 - elevDipDeg, false, friTz);
  const shabSunset = calculateTimeForAltitude(loc.lat, loc.lon, shabSolar.dec, shabSolar.eot, -0.833 - elevDipDeg, false, shabTz);
  const shabTzait8_5 = calculateTimeForAltitude(loc.lat, loc.lon, shabSolar.dec, shabSolar.eot, -8.5, false, shabTz);
  const shabTzaitRT = shabSunset !== null ? shabSunset + 72 : null;

  // מנהג הדלקת נרות: 40 דק' בירושלים, 20 דק' בשאר הארץ, 18 דק' בחו"ל
  const israelKeys = ["jerusalem", "bneibrak", "modiinilit", "haifa", "beersheba", "safed", "beitar", "tel_aviv", "eilat"];
  let candleOffset = 18;
  if (activeLocationKey === "jerusalem") candleOffset = 40;
  else if (israelKeys.includes(activeLocationKey)) candleOffset = 20;

  const candleLighting = friSunset !== null ? friSunset - candleOffset : null;

  return {
    fridayDate,
    shabbatDate,
    candleOffset,
    candleLighting,
    shabTzait8_5,
    shabTzaitRT
  };
}

// סימולטור ראיית הלבנה החדשה (קידוש החודש) לפי קריטריון עודה (Odeh) ולפי המיקום הפעיל
function calculateCrescentVisibility(astroNewMoonUtcMs) {
  const loc = LOCATIONS[activeLocationKey];
  if (!loc || !astroNewMoonUtcMs) return null;

  const baseTz = getLocationTimezone(activeLocationKey, new Date(astroNewMoonUtcMs));
  const nmLocal = new Date(astroNewMoonUtcMs + baseTz * 3600000);
  const startDate = new Date(nmLocal.getUTCFullYear(), nmLocal.getUTCMonth(), nmLocal.getUTCDate());

  const elevationMeters = Math.max(0, Number(loc.elevation) || 0);
  const elevDipDeg = (useElevationForSunriseSunset && elevationMeters > 0)
    ? 0.0353 * Math.sqrt(elevationMeters)
    : 0;

  const evenings = [];

  for (let dOffset = 0; dOffset <= 3 && evenings.length < 2; dOffset++) {
    const candDate = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + dOffset);
    const tz = getLocationTimezone(activeLocationKey, candDate);
    const solar = getNASA_SunDeclinationAndEoT(candDate, 1080, tz);
    const sunsetMin = calculateTimeForAltitude(loc.lat, loc.lon, solar.dec, solar.eot, -0.833 - elevDipDeg, false, tz);
    if (sunsetMin === null) continue;

    const sunsetUtcMs = Date.UTC(candDate.getFullYear(), candDate.getMonth(), candDate.getDate(), 0, 0, 0) + (sunsetMin - tz * 60) * 60000;
    if (sunsetUtcMs <= astroNewMoonUtcMs) continue; // המולד עוד לא התרחש עד השקיעה

    const ageHours = (sunsetUtcMs - astroNewMoonUtcMs) / 3600000;
    const sunAtSunset = calculateAltitudeAndAzimuth(loc.lat, loc.lon, solar.dec, solar.eot, sunsetMin, tz);
    const moonAtSunset = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, candDate, sunsetMin, tz);

    // הפרש זוויתי (ARCL) בין הירח לשמש בשקיעה
    const sAlt = sunAtSunset.altitude * DEG_TO_RAD;
    const mAlt = moonAtSunset.altitude * DEG_TO_RAD;
    const dAz = (moonAtSunset.azimuth - sunAtSunset.azimuth) * DEG_TO_RAD;
    const cosArc = Math.sin(sAlt) * Math.sin(mAlt) + Math.cos(sAlt) * Math.cos(mAlt) * Math.cos(dAz);
    const arclDeg = Math.acos(Math.max(-1, Math.min(1, cosArc))) * RAD_TO_DEG;

    // חישוב זמן שהייה (Lag Time) בדקות מהשקיעה ועד שקיעת הירח
    let lagMinutes = 0;
    if (moonAtSunset.altitude > 0) {
      let prevAlt = moonAtSunset.altitude;
      for (let dt = 2; dt <= 180; dt += 2) {
        const mc = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, candDate, sunsetMin + dt, tz);
        if (mc.altitude <= 0) {
          const frac = prevAlt / (prevAlt - mc.altitude);
          lagMinutes = (dt - 2) + frac * 2;
          break;
        }
        prevAlt = mc.altitude;
        lagMinutes = dt;
      }
    }

    // חישוב קריטריון עודה (Odeh) ברגע הצפייה המיטבי (שקיעה + 4/9 מזמן השהייה)
    const bestMin = sunsetMin + (4 / 9) * lagMinutes;
    const sunBest = calculateAltitudeAndAzimuth(loc.lat, loc.lon, solar.dec, solar.eot, bestMin, tz);
    const moonBest = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, candDate, bestMin, tz);
    const arcvBest = moonBest.altitude - sunBest.altitude;
    const widthArcmin = 15.5 * (1 - Math.cos(arclDeg * DEG_TO_RAD));
    const V = arcvBest - (-0.1018 * widthArcmin ** 3 + 0.7319 * widthArcmin ** 2 - 6.3226 * widthArcmin + 7.1651);

    let status = "not_visible";
    let statusLabel = "לא ניתן לראייה";
    let badgeClass = "bg-rose-950 text-rose-300 border border-rose-600/50";

    if (moonAtSunset.altitude > 0 && lagMinutes > 0) {
      if (V >= 5.65) {
        status = "visible";
        statusLabel = "נראה בעין";
        badgeClass = "bg-emerald-950 text-emerald-300 border border-emerald-600/50";
      } else if (V >= 2.0) {
        status = "marginal";
        statusLabel = "גבולי (ראות מצוינת)";
        badgeClass = "bg-amber-950 text-amber-300 border border-amber-600/50";
      } else if (V >= -0.96) {
        status = "optical";
        statusLabel = "בטלסקופ בלבד";
        badgeClass = "bg-orange-950 text-orange-300 border border-orange-600/50";
      }
    }

    // רגע צפייה מומלץ למבט אופק 3D (כ-15 דק' אחרי השקיעה, או מוקדם יותר אם הירח שוקע לפני)
    const viewOffset = lagMinutes > 0 ? Math.min(15, Math.max(4, lagMinutes * 0.45)) : 10;
    const viewMin = sunsetMin + viewOffset;
    const moonAtView = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, candDate, viewMin, tz);

    evenings.push({
      date: candDate,
      sunsetMin,
      viewMin,
      ageHours,
      moonAltAtSunset: moonAtSunset.altitude,
      arclDeg,
      lagMinutes,
      status,
      statusLabel,
      badgeClass,
      moonViewAz: moonAtView.azimuth,
      moonViewAlt: moonAtView.altitude
    });
  }

  return evenings;
}