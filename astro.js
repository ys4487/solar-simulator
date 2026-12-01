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

function calculateDeclination(dayOfYear) {
  return 23.44 * Math.sin(DEG_TO_RAD * ((360 / 365) * (dayOfYear - 81)));
}

function calculateEquationOfTime(dayOfYear) {
  const B = (360 / 365) * (dayOfYear - 81) * DEG_TO_RAD;
  return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
}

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
  const azFromNorth = (azDeg + 180) % 360;

  return { altitude: altDeg, azimuth: azFromNorth };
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

function getHalachicTimes() {
  const loc = LOCATIONS[activeLocationKey];
  const doy = getDayOfYear(activeDate);
  const effectiveTz = getLocationTimezone(activeLocationKey, activeDate);
  const { dec, eot } = getNASA_SunDeclinationAndEoT(activeDate, 720, effectiveTz);

  const chatzot = 720 - eot - (loc.lon - effectiveTz * 15) * 4;
  const sunrise = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833, true, effectiveTz);
  const sunset = calculateTimeForAltitude(loc.lat, loc.lon, dec, eot, -0.833, false, effectiveTz);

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

  const maxAlt = 90 - loc.lat + dec;

  const refNewMoon = new Date(2024, 0, 11, 11, 57);
  const daysSinceNew = (activeDate - refNewMoon) / (1000 * 60 * 60 * 24);
  const moonAge = (daysSinceNew % 29.53 + 29.53) % 29.53;
  const moonFraction = 0.5 * (1 - Math.cos((moonAge / 29.53) * 2 * Math.PI));

  return {
    doy, dec, eot, chatzot, sunrise, sunset,
    alot16, alot72min, misheyakir11_5, tzait8_5, tzaitRT,
    dayGra, shaaGra, shaaMga, shemaGra, shemaMga, tefillahGra,
    minchaGedola, minchaKetana, plagHaMincha, maxAlt,
    moonAge, moonFraction, effectiveTz
  };
}

// מציאת הרגע המדויק של המולד האסטרונומי (כשהירח והשמש באותו אורך אקליפטי — 0°)
function findAstronomicalNewMoon(approxUtcMs) {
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