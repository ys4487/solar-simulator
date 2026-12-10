/* =========================================================================
   rambam-kh.js — מודול "הלכות קידוש החודש לרמב״ם" (פרקים י״ב–י״ז)
   • חישוב אסטרונומי מלא מן ה"עיקר" (ליל חמישי ג׳ בניסן ד׳תתקל״ח / 22.3.1178 יוליאני)
   • שלבי פרק י״ז: אורך ראשון, אורך שני ורוחב שני (שינוי מראה), אורך שלישי (נליזת מעגל),
     אורך רביעי (מנת המזל), קשת הראייה והכרעה לפי גבולי הראייה (הלכות ג׳–ד׳, י״ב)
   • השוואה חיה מול האסטרונומיה המודרנית (VSOP87/ELP2000) וקריטריוני Odeh ו-Yallop
   ========================================================================= */

const RAMBAM_SIGNS_HEB = [
  "טלה", "שור", "תאומים", "סרטן", "אריה", "בתולה",
  "מאזניים", "עקרב", "קשת", "גדי", "דלי", "דגים"
];

function rkhDms(d, m = 0, s = 0) {
  return d + m / 60.0 + s / 3600.0;
}

function rkhNorm360(x) {
  return ((x % 360.0) + 360.0) % 360.0;
}

function rkhFmtDM(deg, showSign = false) {
  const sign = deg < 0 ? "-" : (showSign ? "+" : "");
  const totMin = Math.round(Math.abs(deg) * 60.0);
  const d = Math.floor(totMin / 60);
  const m = totMin % 60;
  return `${sign}${d}° ${String(m).padStart(2, "0")}'`;
}

function rkhFmtSignPos(deg) {
  const n = rkhNorm360(deg);
  const idx = Math.floor(n / 30.0) % 12;
  const inSign = n - idx * 30.0;
  const totMin = Math.round(inSign * 60.0);
  let d = Math.floor(totMin / 60);
  let m = totMin % 60;
  let sIdx = idx;
  if (d >= 30) { d = 0; sIdx = (sIdx + 1) % 12; }
  return `${d}° ${String(m).padStart(2, "0")}' במזל ${RAMBAM_SIGNS_HEB[sIdx]}`;
}

function rkhInterp(tbl, x) {
  if (x <= tbl[0][0]) return tbl[0][1];
  const last = tbl[tbl.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 0; i < tbl.length - 1; i++) {
    const [x0, y0] = tbl[i];
    const [x1, y1] = tbl[i + 1];
    if (x >= x0 && x <= x1) {
      return y0 + (y1 - y0) * ((x - x0) / (x1 - x0));
    }
  }
  return last[1];
}

// המרת תאריך גרגוריאני או יוליאני למספר יום יוליאני (JDN)
function rkhGregToJdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}

function rkhJulianToJdn(y, m, d) {
  let yy = y, mm = m;
  if (mm <= 2) { yy -= 1; mm += 12; }
  return Math.floor(365.25 * (yy + 4716)) + Math.floor(30.6001 * (mm + 1)) + d - 1524;
}

// יום העיקר של הרמב״ם: מוצאי רביעי (ליל חמישי) ג׳ בניסן ד׳תתקל״ח = 22 במרץ 1178 (יוליאני)
const RAMBAM_EPOCH_JDN = rkhJulianToJdn(1178, 3, 22); // 2151403

// קבועי פרק י״ב (השמש)
const RKH_SUN_MEAN_EPOCH   = rkhDms(7, 3, 32);
const RKH_SUN_MEAN_DAILY   = rkhDms(0, 59, 8.33);
const RKH_SUN_APOGEE_EPOCH = rkhDms(86, 45, 8);
const RKH_SUN_APOGEE_DAILY = rkhDms(0, 0, 0.15);

// פרק י״ג הלכה ד׳ — מנת המסלול לשמש
const RKH_SUN_EQ_TABLE = [
  [0,  rkhDms(0, 0)],
  [10, rkhDms(0, 20)],
  [20, rkhDms(0, 40)],
  [30, rkhDms(0, 58)],
  [40, rkhDms(1, 15)],
  [50, rkhDms(1, 29)],
  [60, rkhDms(1, 41)],
  [70, rkhDms(1, 51)],
  [80, rkhDms(1, 57)],
  [90, rkhDms(1, 59)]
];

// קבועי פרק י״ד (הירח)
const RKH_MOON_MEAN_EPOCH = rkhDms(31, 14, 43);
const RKH_MOON_MEAN_DAILY = rkhDms(13, 10, 35.03);
const RKH_MOON_ANOM_EPOCH = rkhDms(84, 28, 42);
const RKH_MOON_ANOM_DAILY = rkhDms(13, 3, 53.97);

// פרק ט״ו הלכה ו׳ — מנת המסלול הנכון לירח
const RKH_MOON_EQ_TABLE = [
  [0,   rkhDms(0, 0)],
  [10,  rkhDms(0, 50)],
  [20,  rkhDms(1, 38)],
  [30,  rkhDms(2, 24)],
  [40,  rkhDms(3, 6)],
  [50,  rkhDms(3, 44)],
  [60,  rkhDms(4, 16)],
  [70,  rkhDms(4, 41)],
  [80,  rkhDms(5, 0)],
  [90,  rkhDms(5, 5)],
  [100, rkhDms(5, 8)],
  [110, rkhDms(4, 59)],
  [120, rkhDms(4, 40)],
  [130, rkhDms(4, 11)],
  [140, rkhDms(3, 33)],
  [150, rkhDms(2, 48)],
  [160, rkhDms(1, 56)],
  [170, rkhDms(0, 59)],
  [180, rkhDms(0, 0)]
];

// קבועי פרק ט״ז (ראש התלי ורוחב הירח)
const RKH_HEAD_MEAN_EPOCH = rkhDms(180, 57, 28);
const RKH_HEAD_MEAN_DAILY = rkhDms(0, 3, 10.63);
const RKH_MOON_LAT_TABLE = [
  [0,  rkhDms(0, 0)],
  [10, rkhDms(0, 52)],
  [20, rkhDms(1, 43)],
  [30, rkhDms(2, 30)],
  [40, rkhDms(3, 13)],
  [50, rkhDms(3, 50)],
  [60, rkhDms(4, 20)],
  [70, rkhDms(4, 42)],
  [80, rkhDms(4, 55)],
  [90, rkhDms(5, 0)]
];

// פרק י״ז הלכות ה׳ ו-ח׳ — שינוי מראה האורך והרוחב לפי המזל (בדקות קשת)
const RKH_PARALLAX_LON_MIN = [59, 60, 58, 43, 43, 37, 34, 34, 36, 44, 53, 58];
const RKH_PARALLAX_LAT_MIN = [ 9, 10, 16, 27, 38, 44, 46, 45, 44, 36, 24, 12];

// פרק י״ז הלכה י״ב — מנת המזל (שינוי האופק של ארץ ישראל / ירושלים)
const RKH_GEO_FRAC_BY_SIGN = [
  +1 / 6, // טלה
  +1 / 5, // שור
  +1 / 6, // תאומים
   0.0,   // סרטן
  -1 / 5, // אריה
  -1 / 3, // בתולה
  -1 / 3, // מאזניים
  -1 / 5, // עקרב
   0.0,   // קשת
  +1 / 6, // גדי
  +1 / 5, // דלי
  +1 / 6  // דגים
];
const RKH_GEO_FRAC_LABEL = ["+ששית", "+חמישית", "+ששית", "0", "-חמישית", "-שליש", "-שליש", "-חמישית", "0", "+ששית", "+חמישית", "+ששית"];

// פרק י״ד הלכות ה׳–ו׳ — תיקון אמצע הירח לשעת הראייה לפי מזל השמש
function rkhSightTimeCorr(sunTrueDeg) {
  const s = rkhNorm360(sunTrueDeg);
  if (s >= 345 || s < 15) return 0.0;
  if (s < 60)  return rkhDms(0, 15);
  if (s < 120) return rkhDms(0, 30);
  if (s < 165) return rkhDms(0, 15);
  if (s < 195) return 0.0;
  if (s < 240) return -rkhDms(0, 15);
  if (s < 300) return -rkhDms(0, 30);
  return -rkhDms(0, 15);
}

// פרק ט״ו הלכות ב׳–ג׳ — תוספת המרחק הכפול למסלול האמצעי
function rkhDoubleElongCorr(doubleElongDeg) {
  const d = rkhNorm360(doubleElongDeg);
  if (d <= 5)  return 0.0;
  if (d <= 11) return 1.0;
  if (d <= 18) return 2.0;
  if (d <= 24) return 3.0;
  if (d <= 31) return 4.0;
  if (d <= 38) return 5.0;
  if (d <= 45) return 6.0;
  if (d <= 51) return 7.0;
  if (d <= 59) return 8.0;
  if (d <= 63) return 9.0;
  // מעבר ל-63° (עבור תאריכים רחוקים מהמולד): נוסחת המשך רציפה
  return 10.5 * Math.sin(d * DEG_TO_RAD);
}

// פרק י״ז הלכה י׳ — חלק נליזת המעגל לפי מקום הירח האמיתי
function rkhCurvatureInfo(moonTrueDeg) {
  const m = rkhNorm360(moonTrueDeg) % 180.0;
  if (m < 20)  return { frac: 2 / 5,  label: "שני חומשים" };
  if (m < 40)  return { frac: 1 / 3,  label: "שליש" };
  if (m < 50)  return { frac: 1 / 4,  label: "רביע" };
  if (m < 60)  return { frac: 1 / 5,  label: "חומש" };
  if (m < 70)  return { frac: 1 / 6,  label: "ששית" };
  if (m < 80)  return { frac: 1 / 12, label: "אחד מי״ב" };
  if (m < 85)  return { frac: 1 / 24, label: "אחד מכ״ד" };
  if (m < 95)  return { frac: 0,      label: "0" };
  if (m < 100) return { frac: 1 / 24, label: "אחד מכ״ד" };
  if (m < 110) return { frac: 1 / 12, label: "אחד מי״ב" };
  if (m < 120) return { frac: 1 / 6,  label: "ששית" };
  if (m < 130) return { frac: 1 / 5,  label: "חומש" };
  if (m < 140) return { frac: 1 / 4,  label: "רביע" };
  if (m < 160) return { frac: 1 / 3,  label: "שליש" };
  return { frac: 2 / 5, label: "שני חומשים" };
}

// =========================================================================
// מנוע החישוב המלא של הרמב״ם (פרקים י״ב–י״ז) עבור מספר ימים מן העיקר
// =========================================================================
function computeRambamKiddushHaChodesh(daysFromEpoch) {
  // 1. פרקים י״ב–י״ג: השמש
  const sunMean = rkhNorm360(RKH_SUN_MEAN_EPOCH + RKH_SUN_MEAN_DAILY * daysFromEpoch);
  const sunApogee = rkhNorm360(RKH_SUN_APOGEE_EPOCH + RKH_SUN_APOGEE_DAILY * daysFromEpoch);
  const sunAnom = rkhNorm360(sunMean - sunApogee);
  let sunEq;
  if (sunAnom <= 90)       sunEq = -rkhInterp(RKH_SUN_EQ_TABLE, sunAnom);
  else if (sunAnom <= 180) sunEq = -rkhInterp(RKH_SUN_EQ_TABLE, 180.0 - sunAnom);
  else if (sunAnom <= 270) sunEq = +rkhInterp(RKH_SUN_EQ_TABLE, sunAnom - 180.0);
  else                     sunEq = +rkhInterp(RKH_SUN_EQ_TABLE, 360.0 - sunAnom);
  const sunTrue = rkhNorm360(sunMean + sunEq);

  // 2. פרקים י״ד–ט״ו: הירח
  const moonMeanRaw = rkhNorm360(RKH_MOON_MEAN_EPOCH + RKH_MOON_MEAN_DAILY * daysFromEpoch);
  const moonAnomMean = rkhNorm360(RKH_MOON_ANOM_EPOCH + RKH_MOON_ANOM_DAILY * daysFromEpoch);
  const sightCorr = rkhSightTimeCorr(sunTrue);
  const moonMean = rkhNorm360(moonMeanRaw + sightCorr);

  const meanElong = rkhNorm360(moonMean - sunMean);
  const doubleElong = rkhNorm360(2.0 * meanElong);
  const anomCorr = rkhDoubleElongCorr(doubleElong);
  const moonAnomCorr = rkhNorm360(moonAnomMean + anomCorr);

  const moonEq = (moonAnomCorr <= 180.0)
    ? -rkhInterp(RKH_MOON_EQ_TABLE, moonAnomCorr)
    : +rkhInterp(RKH_MOON_EQ_TABLE, 360.0 - moonAnomCorr);
  const moonTrue = rkhNorm360(moonMean + moonEq);

  // 3. פרק ט״ז: ראש התלי ורוחב הירח
  const headMean = rkhNorm360(RKH_HEAD_MEAN_EPOCH + RKH_HEAD_MEAN_DAILY * daysFromEpoch);
  const headTrue = rkhNorm360(360.0 - headMean);
  const argLat = rkhNorm360(moonTrue - headTrue);
  const isNorth = argLat < 180.0;
  let latAngle = isNorth ? argLat : (argLat - 180.0);
  if (latAngle > 90.0) latAngle = 180.0 - latAngle;
  const lat1 = rkhInterp(RKH_MOON_LAT_TABLE, latAngle);

  // 4. פרק י״ז: שלבי חישוב הראייה צעד-אחר-צעד
  let lon1 = rkhNorm360(moonTrue - sunTrue);
  if (lon1 > 180.0) lon1 -= 360.0;

  const moonSignIdx = Math.floor(moonTrue / 30.0) % 12;
  const parallaxLon = RKH_PARALLAX_LON_MIN[moonSignIdx] / 60.0;
  const parallaxLat = RKH_PARALLAX_LAT_MIN[moonSignIdx] / 60.0;

  const lon2 = lon1 - parallaxLon;
  let lat2, lat2North;
  if (isNorth) {
    const diff = lat1 - parallaxLat;
    lat2North = diff >= 0;
    lat2 = Math.abs(diff);
  } else {
    lat2North = false;
    lat2 = lat1 + parallaxLat;
  }

  const curvInfo = rkhCurvatureInfo(moonTrue);
  const curvVal = lat2 * curvInfo.frac;
  const inCapToGem = (moonTrue >= 270.0 || moonTrue < 90.0);
  const curvSign = inCapToGem ? (lat2North ? -1 : +1) : (lat2North ? +1 : -1);
  const lon3 = lon2 + curvSign * curvVal;

  const geoFrac = RKH_GEO_FRAC_BY_SIGN[moonSignIdx];
  const geoAdj = lon3 * geoFrac;
  const lon4 = lon3 + geoAdj;

  const landHeight = (2.0 / 3.0) * lat1;
  const landHeightSigned = isNorth ? +landHeight : -landHeight;
  const arcOfVision = lon4 + landHeightSigned;
  const sumArcAndLon1 = arcOfVision + lon1;

  // 5. הכרעה לפי גבולי הראייה (פרק י״ז הלכות ג׳–ד׳, י״ב)
  let verdict = "not_visible"; // "visible" | "marginal" | "not_visible"
  let verdictHeb = "לא ייראה";
  let ruleExplanation = "";
  let minLon1Required = null;

  if (lon1 <= 0) {
    verdict = "not_visible";
    verdictHeb = "טרם נולד / מאחורי השמש";
    ruleExplanation = `אורך ראשון שלילי (${rkhFmtDM(lon1)}) — הירח שוקע לפני השמש.`;
  } else if (lon1 <= 9.0) {
    verdict = "not_visible";
    verdictHeb = "לא ייראה כלל (≤ 9°)";
    ruleExplanation = `הלכה ג׳: אורך ראשון (${rkhFmtDM(lon1)}) הוא 9° או פחות — אין צורך להמשיך, לא ייראה כלל.`;
  } else if (lon1 > 24.0) {
    verdict = "visible";
    verdictHeb = "ייראה בוודאי (> 24°)";
    ruleExplanation = `הלכה ג׳: אורך ראשון (${rkhFmtDM(lon1)}) גדול מ-24° — ייראה בוודאי בכל ארץ ישראל.`;
  } else if (arcOfVision <= 9.0) {
    verdict = "not_visible";
    verdictHeb = "לא ייראה (קשת ≤ 9°)";
    ruleExplanation = `הלכה ד׳: קשת הראייה (${rkhFmtDM(arcOfVision)}) היא 9° או פחות — לא ייראה כלל.`;
  } else if (arcOfVision > 14.0) {
    verdict = "visible";
    verdictHeb = "ייראה בוודאי (קשת > 14°)";
    ruleExplanation = `הלכה ד׳: קשת הראייה (${rkhFmtDM(arcOfVision)}) גדולה מ-14° — ייראה בוודאי ללא צורך בבדיקת אורך ראשון.`;
  } else {
    // גבולי הביניים (9° < קשת הראייה <= 14°): לכל מדרגה נדרש אורך ראשון מזערי
    if (arcOfVision <= 10.0)      minLon1Required = 13.0;
    else if (arcOfVision <= 11.0) minLon1Required = 12.0;
    else if (arcOfVision <= 12.0) minLon1Required = 11.0;
    else if (arcOfVision <= 13.0) minLon1Required = 10.0;
    else                          minLon1Required = 9.0;

    const marginDeg = lon1 - minLon1Required;
    if (marginDeg >= 0.35) {
      verdict = "visible";
      verdictHeb = "ייראה בוודאי";
      ruleExplanation = `הלכה ד׳: קשת הראייה ${rkhFmtDM(arcOfVision)} (גבול אורך ראשון ≥ ${minLon1Required}°) ואורך ראשון ${rkhFmtDM(lon1)} — עובר את הגבול (+${rkhFmtDM(marginDeg)}).`;
    } else if (marginDeg >= -0.35) {
      verdict = "marginal";
      verdictHeb = marginDeg >= 0 ? "ייראה (גבולי)" : "גבולי (מעט מתחת לגבול)";
      ruleExplanation = `הלכה ד׳: סמוך מאוד לגבול הראייה (נדרש אורך ראשון ≥ ${minLon1Required}°, בפועל ${rkhFmtDM(lon1)}; סכום קשת+אורך1 = ${rkhFmtDM(sumArcAndLon1)}).`;
    } else {
      verdict = "not_visible";
      verdictHeb = "לא ייראה";
      ruleExplanation = `הלכה ד׳: קשת הראייה ${rkhFmtDM(arcOfVision)} דורשת אורך ראשון ≥ ${minLon1Required}°, אך בפועל ${rkhFmtDM(lon1)} — לא ייראה.`;
    }
  }

  return {
    daysFromEpoch,
    sunMean, sunApogee, sunAnom, sunEq, sunTrue,
    moonMeanRaw, sightCorr, moonMean, moonAnomMean, meanElong, doubleElong, anomCorr, moonAnomCorr, moonEq, moonTrue,
    headMean, headTrue, argLat, isNorth, lat1,
    lon1, moonSignIdx, moonSignHeb: RAMBAM_SIGNS_HEB[moonSignIdx],
    parallaxLon, parallaxLat, lon2, lat2, lat2North,
    curvFracLabel: curvInfo.label, curvVal, curvSign, lon3,
    geoFrac, geoFracLabel: RKH_GEO_FRAC_LABEL[moonSignIdx], geoAdj, lon4,
    landHeight, landHeightSigned, arcOfVision, sumArcAndLon1,
    minLon1Required, verdict, verdictHeb, ruleExplanation
  };
}

// השוואת מיקומי השמש והירח של הרמב״ם מול האסטרונומיה המודרנית (VSOP87/ELP2000) ברגע שעת הראייה בירושלים
function computeModernComparisonAtEvening(dateObj, isExample1178 = false) {
  if (isExample1178 || typeof Astronomy === "undefined") return null;

  const jlm = LOCATIONS.jerusalem || { lat: 31.7767, lon: 35.2345, tz: 2, elevation: 754 };
  const tz = getLocationTimezone("jerusalem", dateObj);
  const obs = new Astronomy.Observer(jlm.lat, jlm.lon, 0);

  // איתור השקיעה בירושלים באותו יום + 20 דקות ("שעת הראייה" של הרמב״ם)
  const y = dateObj.getFullYear(), m = dateObj.getMonth(), d = dateObj.getDate();
  const noonUtc = new Date(Date.UTC(y, m, d, 12, 0, 0) - tz * 3600000);
  let sunsetUtcMs = Date.UTC(y, m, d, 18, 0, 0) - tz * 3600000;
  try {
    const setRes = Astronomy.SearchRiseSet("Sun", obs, -1, noonUtc, 1.0);
    if (setRes && setRes.date) sunsetUtcMs = setRes.date.getTime();
  } catch (e) {}

  const sightUtcDate = new Date(sunsetUtcMs + 20 * 60000);
  const tSight = Astronomy.MakeTime(sightUtcDate);
  const sunEcl = Astronomy.SunPosition(tSight);
  const moonEcl = Astronomy.EclipticGeoMoon(tSight);

  // חישוב Odeh ו-Yallop מדויקים עבור ירושלים באותו ערב
  let modernCrescent = null;
  if (typeof getCrescentSunMoonGeometry === "function") {
    const locDt = utcMsToLocationDateAndMin(sunsetUtcMs, "jerusalem");
    const sunsetMin = locDt.minuteOfDay;
    const gSet = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunsetMin, tz);
    if (gSet && gSet.moonAltTopoDeg > -0.833) {
      const gStep = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunsetMin + 10, tz);
      const drop = Math.max(0.03, (gSet.moonAltTopoDeg - gStep.moonAltTopoDeg) / 10.0);
      let lagMin = Math.max(2, Math.min(180, (gSet.moonAltTopoDeg + 0.833) / drop));
      const bestMin = sunsetMin + (4.0 / 9.0) * lagMin;
      const gBest = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, bestMin, tz);
      const wO = gBest.sdTopoArcmin * (1 - Math.cos(gBest.arclTopoDeg * DEG_TO_RAD));
      const odehV = gBest.arcvTopoDeg - (-0.1018 * (wO ** 3) + 0.7319 * (wO ** 2) - 6.3226 * wO + 7.1651);
      const wY = gBest.sdTopoArcmin * (1 - Math.cos(gBest.arclGeoDeg * DEG_TO_RAD));
      const yallopQ = (gBest.arcvGeoDeg - (11.8371 - 6.3226 * wY + 0.7319 * (wY ** 2) - 0.1018 * (wY ** 3))) / 10.0;

      const odehVisible = odehV >= 2.0;
      const odehLabel = odehV >= 5.65 ? "נראה בקלות בעין (A)" : (odehV >= 2.0 ? "נראה בעין בתנאים מצוינים (B)" : (odehV >= -0.96 ? "במשקפת/טלסקופ בלבד (C)" : "אינו נראה (D)"));
      const yallopLabel = yallopQ > 0.216 ? "נראה בקלות (A)" : (yallopQ > -0.014 ? "תנאים מושלמים (B)" : (yallopQ > -0.232 ? "עזר אופטי (C–D)" : "אינו נראה (E–F)"));

      modernCrescent = {
        sunsetMin,
        bestMin,
        lagMin,
        odehV,
        odehVisible,
        odehLabel,
        yallopQ,
        yallopLabel,
        moonViewAz: gBest.moonAzDeg,
        moonViewAlt: gBest.moonAltTopoDeg
      };
    } else {
      modernCrescent = {
        sunsetMin,
        bestMin: sunsetMin + 15,
        lagMin: 0,
        odehV: -99,
        odehVisible: false,
        odehLabel: "הירח שוקע לפני השמש",
        yallopQ: -99,
        yallopLabel: "אינו נראה",
        moonViewAz: gSet ? gSet.moonAzDeg : 270,
        moonViewAlt: 6
      };
    }
  }

  return {
    sunLonDeg: sunEcl.elon,
    moonLonDeg: moonEcl.lon,
    moonLatDeg: moonEcl.lat,
    modernCrescent,
    sightUtcMs: sightUtcDate.getTime()
  };
}

// =========================================================================
// ממשק אקורדיון "📜 קידוש החודש לרמב״ם (פרק י״ז)" בלוח הבקרה
// =========================================================================
let rambamKhMode = "ev1"; // "ev1" | "ev2" | "active" | "ex1178"
let rambamKhUiInitialized = false;
let lastRambamKhRenderKey = "";
let lastRambamJumpTarget = null;

function resolveRambamTargetEvening() {
  if (rambamKhMode === "ex1178") {
    return {
      isExample1178: true,
      daysFromEpoch: 29,
      dateObj: null,
      titleHeb: "ליל ערב שבת, ב׳ באייר ד׳תתקל״ח (דוגמת הרמב״ם בפרק י״ז)"
    };
  }

  let targetDate = new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate());
  let modeLabel = "ערב התאריך הפעיל";

  if ((rambamKhMode === "ev1" || rambamKhMode === "ev2") && typeof Astronomy !== "undefined") {
    const noonUtc = new Date(Date.UTC(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate(), 12, 0, 0));
    try {
      const nm = Astronomy.SearchMoonPhase(0, new Date(noonUtc.getTime() - 2.5 * 86400000), 35);
      if (nm && nm.date) {
        // מציאת הערב הראשון בירושלים שלאחר רגע המולד האסטרונומי
        const jlm = LOCATIONS.jerusalem || { lat: 31.7767, lon: 35.2345 };
        const obs = new Astronomy.Observer(jlm.lat, jlm.lon, 0);
        const nmDt = nm.date;
        const firstSunset = Astronomy.SearchRiseSet("Sun", obs, -1, nmDt, 1.2);
        const baseUtcMs = (firstSunset && firstSunset.date) ? firstSunset.date.getTime() : (nmDt.getTime() + 12 * 3600000);
        const offsetDays = rambamKhMode === "ev2" ? 1 : 0;
        const locDt = utcMsToLocationDateAndMin(baseUtcMs + offsetDays * 86400000, "jerusalem");
        targetDate = new Date(locDt.date.getTime());
        modeLabel = rambamKhMode === "ev1" ? "ערב ראשון אחר המולד (ירושלים)" : "ערב שני אחר המולד (ירושלים)";
      }
    } catch (e) {}
  }

  const jdn = rkhGregToJdn(targetDate.getFullYear(), targetDate.getMonth() + 1, targetDate.getDate());
  const daysFromEpoch = jdn - RAMBAM_EPOCH_JDN;

  const monthsHeb = [
    "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
    "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
  ];
  let hebEvening = "";
  if (window.hebcal && window.hebcal.HDate) {
    try { hebEvening = ` • אור ל${new window.hebcal.HDate(targetDate).next().renderGematriya(true)}`; } catch (e) {}
  }

  return {
    isExample1178: false,
    daysFromEpoch,
    dateObj: targetDate,
    titleHeb: `${modeLabel}: ${targetDate.getDate()} ב${monthsHeb[targetDate.getMonth()]} ${targetDate.getFullYear()}${hebEvening}`
  };
}

function renderRambamKhPanel(force = false) {
  const acc = document.getElementById("rambamKhAccordion");
  const badgeEl = document.getElementById("rambamKhBadge");
  const bodyEl = document.getElementById("rambamKhBody");
  if (!bodyEl) return;

  const target = resolveRambamTargetEvening();
  const key = `${rambamKhMode}_${target.daysFromEpoch}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}`;
  if (!force && acc && !acc.open && key === lastRambamKhRenderKey) return;

  const r = computeRambamKiddushHaChodesh(target.daysFromEpoch);

  if (badgeEl) {
    badgeEl.textContent = r.verdictHeb;
    badgeEl.className = r.verdict === "visible"
      ? "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/90 text-emerald-300 border border-emerald-500/45"
      : (r.verdict === "marginal"
        ? "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-950/90 text-amber-300 border border-amber-500/45"
        : "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-950/90 text-rose-300 border border-rose-500/45");
  }

  if (!force && acc && !acc.open) return;
  if (!force && key === lastRambamKhRenderKey) return;
  lastRambamKhRenderKey = key;

  const mod = computeModernComparisonAtEvening(target.dateObj, target.isExample1178);
  lastRambamJumpTarget = (mod && target.dateObj)
    ? {
      date: target.dateObj,
      viewMin: mod.modernCrescent ? mod.modernCrescent.bestMin : 1100,
      az: mod.modernCrescent ? mod.modernCrescent.moonViewAz : 270,
      alt: mod.modernCrescent ? Math.max(5, mod.modernCrescent.moonViewAlt) : 8
    }
    : null;

  const stepRow = (name, ref, val, hl = false) => `
    <tr class="${hl ? "bg-amber-950/25 text-amber-100" : "text-slate-300"}">
      <td class="py-1 px-1.5 font-semibold">${name}</td>
      <td class="py-1 px-1 text-[9px] text-slate-500">${ref}</td>
      <td dir="ltr" class="py-1 px-1.5 text-left font-sci-fi ${hl ? "text-amber-300 font-bold" : "text-slate-100"} whitespace-nowrap">${val}</td>
    </tr>
  `;

  const verdictBoxCls = r.verdict === "visible"
    ? "bg-emerald-950/40 border-emerald-500/45 text-emerald-200"
    : (r.verdict === "marginal"
      ? "bg-amber-950/40 border-amber-500/45 text-amber-200"
      : "bg-rose-950/40 border-rose-500/45 text-rose-200");

  // השוואת מקומות השמש והירח והכרעת עודה/יאלופ מול הרמב״ם
  let compareHtml = "";
  if (mod) {
    const wrapDiffMin = (a, b) => {
      let d = ((a - b + 540) % 360) - 180;
      return Math.round(d * 60);
    };
    const dSunMin = wrapDiffMin(r.sunTrue, mod.sunLonDeg);
    const dMoonMin = wrapDiffMin(r.moonTrue, mod.moonLonDeg);
    const rLatSigned = r.isNorth ? r.lat1 : -r.lat1;
    const dLatMin = Math.round((rLatSigned - mod.moonLatDeg) * 60);
    const fmtDelta = (m) => `${m >= 0 ? "+" : ""}${m}'`;

    const mc = mod.modernCrescent;
    let agreeBadge = "";
    if (mc) {
      const rVis = r.verdict === "visible";
      const mVis = mc.odehVisible;
      if (rVis === mVis && r.verdict !== "marginal") {
        agreeBadge = `<span class="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold">✓ התאמה מלאה</span>`;
      } else {
        agreeBadge = `<span class="px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-500/40 text-[9px] font-bold">⚖️ מקרה גבול / פער</span>`;
      }
    }

    compareHtml = `
      <div class="p-2 rounded-lg bg-slate-950/85 border border-sky-500/30 space-y-1.5 text-[10px]">
        <div class="flex items-center justify-between gap-1">
          <span class="font-bold text-sky-300">🔬 השוואת הרמב״ם מול עודה/יאלופ ואסטרונומיה מודרנית (ירושלים)</span>
          ${agreeBadge}
        </div>
        ${mc ? `
          <div class="grid grid-cols-1 gap-0.5 text-slate-300">
            <div>📜 <strong class="text-amber-300">פסק הרמב״ם:</strong> ${r.verdictHeb} (קשת ${rkhFmtDM(r.arcOfVision)}, אורך א׳ ${rkhFmtDM(r.lon1)})</div>
            <div>🔭 <strong class="text-sky-300">עודה (Odeh):</strong> ${mc.odehLabel}${mc.odehV > -50 ? ` <span dir="ltr" class="font-sci-fi text-slate-400">(V=${mc.odehV >= 0 ? "+" : ""}${mc.odehV.toFixed(2)})</span>` : ""}</div>
            <div>📐 <strong class="text-indigo-300">יאלופ (Yallop):</strong> ${mc.yallopLabel}${mc.yallopQ > -50 ? ` <span dir="ltr" class="font-sci-fi text-slate-400">(q=${mc.yallopQ >= 0 ? "+" : ""}${mc.yallopQ.toFixed(3)})</span>` : ""}</div>
          </div>
        ` : ""}
        <div class="pt-1 border-t border-slate-800 text-[9px] text-slate-400 leading-relaxed">
          סטייה מצטברת מלוחות הרמב״ם (1178) לעומת VSOP87/ELP2000:
          שמש <span dir="ltr" class="font-sci-fi text-slate-200">${fmtDelta(dSunMin)}</span> •
          ירח <span dir="ltr" class="font-sci-fi text-slate-200">${fmtDelta(dMoonMin)}</span> •
          רוחב ירח <span dir="ltr" class="font-sci-fi text-slate-200">${fmtDelta(dLatMin)}</span>
        </div>
      </div>
    `;
  } else if (target.isExample1178) {
    compareHtml = `
      <div class="p-2 rounded-lg bg-amber-950/25 border border-amber-500/30 text-[10px] text-amber-200 leading-relaxed">
        📚 <strong>דוגמת הרמב״ם המקורית (כ״ט ימים מן העיקר):</strong>
        בפרק י״ז הלכות י״ג–י״ד מחשב הרמב״ם לליל ערב שבת ב׳ באייר ד׳תתקל״ח — אורך ראשון 11°27′, אורך שני 10°27′, אורך שלישי 11°28′, אורך רביעי 13°46′ וקשת הראייה 11°11′ (ייראה בוודאי).
      </div>
    `;
  }

  bodyEl.innerHTML = `
    <div class="text-[10px] text-slate-300 font-semibold">${target.titleHeb} <span class="text-slate-500">(ימים מן העיקר: <span dir="ltr" class="font-sci-fi">${target.daysFromEpoch.toLocaleString()}</span>)</span></div>

    <div class="p-2 rounded-lg border ${verdictBoxCls} text-[10px] space-y-0.5 leading-relaxed">
      <div class="font-bold text-[11px]">⚖️ הכרעת הרמב״ם: ${r.verdictHeb}</div>
      <div>${r.ruleExplanation}</div>
    </div>

    <!-- שלבי פרקים י״ב–ט״ז (מיקום השמש, הירח ורוחב הירח) -->
    <div class="rounded-lg bg-slate-950/75 border border-slate-800/90 overflow-hidden">
      <div class="px-2 py-1 bg-slate-900/90 border-b border-slate-800 text-[10px] font-bold text-sky-300">פרקים י״ב–ט״ז: מקומות השמש, הירח והראש</div>
      <table class="w-full text-right text-[10px] divide-y divide-slate-800/60">
        <tbody>
          ${stepRow("מקום השמש האמיתי", "פי״ג", rkhFmtSignPos(r.sunTrue), false)}
          ${stepRow("מקום הירח האמיתי", "פט״ו", rkhFmtSignPos(r.moonTrue), false)}
          ${stepRow("מקום הראש האמיתי", "פט״ז", rkhFmtSignPos(r.headTrue), false)}
          ${stepRow("רוחב ראשון (רוחב הירח)", "פט״ז י״א", `${rkhFmtDM(r.lat1)} ${r.isNorth ? "צפוני" : "דרומי"}`, false)}
        </tbody>
      </table>
    </div>

    <!-- שלבי פרק י״ז צעד-אחר-צעד -->
    <div class="rounded-lg bg-slate-950/75 border border-slate-800/90 overflow-hidden">
      <div class="px-2 py-1 bg-slate-900/90 border-b border-slate-800 text-[10px] font-bold text-amber-300">פרק י״ז: חישוב קשת הראייה (שלב אחר שלב)</div>
      <table class="w-full text-right text-[10px] divide-y divide-slate-800/60">
        <tbody>
          ${stepRow("אורך ראשון", "י״ז א׳", rkhFmtDM(r.lon1), true)}
          ${stepRow("אורך שני (בניכוי שינוי מראה)", `-${Math.round(r.parallaxLon * 60)}' (${r.moonSignHeb})`, rkhFmtDM(r.lon2), false)}
          ${stepRow("רוחב שני (שינוי מראה הרוחב)", `±${Math.round(r.parallaxLat * 60)}'`, `${rkhFmtDM(r.lat2)} ${r.lat2North ? "צ׳" : "ד׳"}`, false)}
          ${stepRow("אורך שלישי (נליזת מעגל)", `${r.curvSign >= 0 ? "+" : "-"}${r.curvFracLabel}`, rkhFmtDM(r.lon3), false)}
          ${stepRow("אורך רביעי (מנת המזל)", `${r.geoFracLabel} (${r.moonSignHeb})`, rkhFmtDM(r.lon4), false)}
          ${stepRow("גובה המדינה (⅔ רוחב ראשון)", r.isNorth ? "צפוני (+)" : "דרומי (-)", rkhFmtDM(r.landHeightSigned, true), false)}
          ${stepRow("קשת הראייה", "י״ז י״א", rkhFmtDM(r.arcOfVision), true)}
          ${stepRow("צירוף קשת + אורך ראשון", "י״ז ג׳–ד׳", rkhFmtDM(r.sumArcAndLon1), false)}
        </tbody>
      </table>
    </div>

    ${compareHtml}

    ${lastRambamJumpTarget ? `
      <button id="btnJumpRambamHorizon" type="button" class="w-full text-right px-2.5 py-1.5 rounded-lg bg-amber-950/55 hover:bg-amber-900/65 border border-amber-500/35 text-amber-200 hover:text-white text-[10px] font-semibold transition flex items-center justify-between gap-2 cursor-pointer">
        <span>🌅 צפה בסהר בשעת הראייה בירושלים (מבט אופק 3D)</span>
        <span class="text-amber-400 whitespace-nowrap">צפה ↵</span>
      </button>
    ` : ""}
  `;

  bodyEl.querySelector("#btnJumpRambamHorizon")?.addEventListener("click", () => {
    if (!lastRambamJumpTarget) return;
    if (typeof changeActiveLocation === "function") changeActiveLocation("jerusalem");
    else activeLocationKey = "jerusalem";

    const locSelect = document.getElementById("selectLocation");
    if (locSelect) locSelect.value = "jerusalem";

    activeDate = new Date(lastRambamJumpTarget.date.getTime());
    activeMinuteOfDay = lastRambamJumpTarget.viewMin;
    if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
    if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
      textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
    }
    if (typeof updateDateDisplay === "function") updateDateDisplay();
    if (typeof toggleDrawer === "function") toggleDrawer(false);
    if (typeof switchView === "function") switchView("horizon");
    if (typeof refreshActiveView === "function") refreshActiveView();

    if (isGroundMode && threeMoonMesh) {
      groundTrackedTarget = threeMoonMesh;
      groundSelectedStar = null;
      groundTargetDir = null;
      isGroundLockActive = true;
      if (typeof focusAndZoomGroundTarget === "function") {
        focusAndZoomGroundTarget(8.0);
      }
      if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    }
    if (typeof updateHalachicTable === "function") updateHalachicTable();
  });
}

function initRambamKhUI() {
  if (rambamKhUiInitialized) return;
  rambamKhUiInitialized = true;

  const acc = document.getElementById("rambamKhAccordion");
  if (acc) {
    acc.addEventListener("toggle", () => {
      if (acc.open) renderRambamKhPanel(true);
    });
  }

  document.querySelectorAll(".rambam-mode-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      rambamKhMode = btn.dataset.mode || "ev1";
      document.querySelectorAll(".rambam-mode-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-amber-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderRambamKhPanel(true);
    });
  });

  renderRambamKhPanel(false);
}
