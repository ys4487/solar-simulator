/* =========================================================================
   rambam-kh.js — מנוע "הלכות קידוש החודש לרמב״ם" המלא (פ״א–ב׳, פ״ו–ח׳, פי״ב–י״ט)
   • לשונית 1 — ראייה ועדים (פי״ב–י״ט): חישוב מן העיקר (1178), 5 שלבי פי״ז,
     השוואה חיה לעודה/יאלופ, וכרטיס אימות עדים וצורת הסהר (פ״ב ופי״ח–י״ט) עם SVG
   • לשונית 2 — שיעור ההתכסות (פ״א ופי״ח): לבנה ישנה במזרח ← מולד ← חדשה במערב
   • לשונית 3 — דחיות וקביעות השנה (פ״ו–ח׳): מולד תשרי, 4 הדחיות, מחזור 19 שנה וקביעות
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

function rkhLtr(text, extraClass = "") {
  const cls = extraClass ? `inline-block font-sci-fi ${extraClass}` : "inline-block font-sci-fi";
  return `<span dir="ltr" style="unicode-bidi:isolate" class="${cls}">${text}</span>`;
}

function rkhFmtDMHtml(deg, showSign = false, extraClass = "") {
  return rkhLtr(rkhFmtDM(deg, showSign), extraClass);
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

function rkhFmtSignPosHtml(deg) {
  const n = rkhNorm360(deg);
  const idx = Math.floor(n / 30.0) % 12;
  const inSign = n - idx * 30.0;
  const totMin = Math.round(inSign * 60.0);
  let d = Math.floor(totMin / 60);
  let m = totMin % 60;
  let sIdx = idx;
  if (d >= 30) { d = 0; sIdx = (sIdx + 1) % 12; }
  return `${rkhLtr(`${d}° ${String(m).padStart(2, "0")}'`)} במזל ${RAMBAM_SIGNS_HEB[sIdx]}`;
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
const RKH_GEO_FRAC_LABEL = ["תוספת ששית", "תוספת חמישית", "תוספת ששית", "ללא תיקון", "הפחתת חמישית", "הפחתת שליש", "הפחתת שליש", "הפחתת חמישית", "ללא תיקון", "תוספת ששית", "תוספת חמישית", "תוספת ששית"];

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
    ruleExplanation = `אורך ראשון שלילי (${rkhFmtDMHtml(lon1)}) — הירח שוקע לפני השמש.`;
  } else if (lon1 <= 9.0) {
    verdict = "not_visible";
    verdictHeb = "לא ייראה כלל (עד 9°)";
    ruleExplanation = `הלכה ג׳: אורך ראשון (${rkhFmtDMHtml(lon1)}) הוא ${rkhLtr("9°")} או פחות — אין צורך להמשיך, לא ייראה כלל.`;
  } else if (lon1 > 24.0) {
    verdict = "visible";
    verdictHeb = "ייראה בוודאי (מעל 24°)";
    ruleExplanation = `הלכה ג׳: אורך ראשון (${rkhFmtDMHtml(lon1)}) גדול מ-${rkhLtr("24°")} — ייראה בוודאי בכל ארץ ישראל.`;
  } else if (arcOfVision <= 9.0) {
    verdict = "not_visible";
    verdictHeb = "לא ייראה (קשת עד 9°)";
    ruleExplanation = `הלכה ד׳: קשת הראייה (${rkhFmtDMHtml(arcOfVision)}) היא ${rkhLtr("9°")} או פחות — לא ייראה כלל.`;
  } else if (arcOfVision > 14.0) {
    verdict = "visible";
    verdictHeb = "ייראה בוודאי (קשת מעל 14°)";
    ruleExplanation = `הלכה ד׳: קשת הראייה (${rkhFmtDMHtml(arcOfVision)}) גדולה מ-${rkhLtr("14°")} — ייראה בוודאי ללא צורך בבדיקת אורך ראשון.`;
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
      ruleExplanation = `הלכה ד׳: קשת הראייה ${rkhFmtDMHtml(arcOfVision)} (נדרש אורך ראשון של לפחות ${rkhLtr(`${minLon1Required}°`)}) ואורך ראשון ${rkhFmtDMHtml(lon1)} — עובר את הגבול (${rkhFmtDMHtml(marginDeg, true)}).`;
    } else if (marginDeg >= -0.35) {
      verdict = "marginal";
      verdictHeb = marginDeg >= 0 ? "ייראה (גבולי)" : "גבולי (מעט מתחת לגבול)";
      ruleExplanation = `הלכה ד׳: סמוך מאוד לגבול הראייה (נדרש אורך ראשון של לפחות ${rkhLtr(`${minLon1Required}°`)}, בפועל ${rkhFmtDMHtml(lon1)}; צירוף קשת ואורך ראשון: ${rkhFmtDMHtml(sumArcAndLon1)}).`;
    } else {
      verdict = "not_visible";
      verdictHeb = "לא ייראה";
      ruleExplanation = `הלכה ד׳: קשת הראייה ${rkhFmtDMHtml(arcOfVision)} דורשת אורך ראשון של לפחות ${rkhLtr(`${minLon1Required}°`)}, אך בפועל ${rkhFmtDMHtml(lon1)} — לא ייראה.`;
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

  // חישוב Odeh ו-Yallop ונתוני כיוון/נטיית הסהר (פ״ב ופי״ט) עבור ירושלים באותו ערב
  let modernCrescent = null;
  if (typeof getCrescentSunMoonGeometry === "function") {
    const locDt = utcMsToLocationDateAndMin(sunsetUtcMs, "jerusalem");
    const sunsetMin = locDt.minuteOfDay;
    const gSet = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunsetMin, tz);
    if (gSet && gSet.moonTopoAlt > -0.833) {
      const gStep = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunsetMin + 10, tz);
      const drop = Math.max(0.03, (gSet.moonTopoAlt - gStep.moonTopoAlt) / 10.0);
      let lagMin = Math.max(2, Math.min(180, (gSet.moonTopoAlt + 0.833) / drop));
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
        moonViewAz: gBest.moonTopoAz,
        moonViewAlt: gBest.moonTopoAlt,
        sunViewAz: gBest.sunTopoAz,
        sunViewAlt: gBest.sunTopoAlt,
        dazDeg: gBest.dazDeg,
        arcvDeg: gBest.arcvTopoDeg,
        arclDeg: gBest.arclTopoDeg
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
        moonViewAz: gSet ? gSet.moonTopoAz : 270,
        moonViewAlt: gSet ? gSet.moonTopoAlt : -2,
        sunViewAz: gSet ? gSet.sunTopoAz : 270,
        sunViewAlt: gSet ? gSet.sunTopoAlt : -0.8,
        dazDeg: gSet ? gSet.dazDeg : 0,
        arcvDeg: gSet ? gSet.arcvTopoDeg : -2,
        arclDeg: gSet ? gSet.arclTopoDeg : 0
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
// 1. אימות עדים וצורת הסהר (פרק ב׳ ופרקים י״ח–י״ט)
// =========================================================================
function computeRambamWitnessInfo(r, mod, isExample1178) {
  let dazDeg = 0; // חיובי = צפון לחמה (מימין במערב), שלילי = דרום לחמה (משמאל במערב)
  let arcvDeg = Math.max(0.5, r.arcOfVision);
  let moonAbove = r.lon1 > 0 && r.arcOfVision > 0;
  let sourceNote = "חישוב אופק ירושלים (פרק י״ט)";

  if (mod && mod.modernCrescent) {
    const mc = mod.modernCrescent;
    dazDeg = typeof mc.dazDeg === "number" ? mc.dazDeg : 0;
    arcvDeg = typeof mc.arcvDeg === "number" ? mc.arcvDeg : arcvDeg;
    moonAbove = mc.lagMin > 0;
  } else {
    // חישוב גאומטרי טהור מנתוני הרמב״ם (לדוגמת ב׳ אייר 1178 או מצב אופליין)
    // שיפוע גלגל המזלות במערב ירושלים (58.2 מעלות עם תנודה של 23.4 מעלות לפי העונה)
    const eclTiltDeg = 58.2 + 23.4 * Math.cos(r.moonTrue * DEG_TO_RAD);
    const latSigned = r.lat2North ? r.lat2 : -r.lat2;
    const cosT = Math.cos(eclTiltDeg * DEG_TO_RAD);
    const sinT = Math.sin(eclTiltDeg * DEG_TO_RAD);
    dazDeg = -r.lon2 * cosT + latSigned * sinT;
    sourceNote = isExample1178 ? "גאומטריית הרמב״ם (ב׳ אייר ד׳תתקל״ח)" : "גאומטריית הרמב״ם (אופליין)";
  }

  // כיוון מיקום הירח ביחס לשמש על האופק המערבי (פ״ב ה״ד, פי״ט ה״ד–ו׳)
  let posRelSunHeb = "כמעט בדיוק מעל החמה (נטייה זניחה)";
  let posShort = "מעל החמה";
  if (dazDeg > 2.2) {
    posRelSunHeb = `מצפון לחמה (מימין לשמש במערב בכ-${rkhLtr(`${Math.abs(dazDeg).toFixed(1)}°`)})`;
    posShort = "צפון לחמה";
  } else if (dazDeg < -2.2) {
    posRelSunHeb = `מדרום לחמה (משמאל לשמש במערב בכ-${rkhLtr(`${Math.abs(dazDeg).toFixed(1)}°`)})`;
    posShort = "דרום לחמה";
  }

  // חישוב זווית הנטייה המדויקת של הקשת המוארת ושל הקרניים/הפגימה (פי״ט ה״ז–י״א)
  const sunDx = -dazDeg;
  const sunDy = Math.max(0.5, arcvDeg);
  const brightLimbRotDeg = Math.atan2(sunDy, sunDx) * RAD_TO_DEG; // 90 = בטן מוארת ישר למטה ("כמין סירה")
  const tiltFromVerticalDeg = brightLimbRotDeg - 90.0;

  let hornTiltHeb = "שוכב כמין סירה — הקרניים פונות ישר כלפי מעלה (פגימה למעלה)";
  if (tiltFromVerticalDeg > 14) {
    hornTiltHeb = `הקרניים נוטות מעלה-צפונה (ימינה, כ-${rkhLtr(`${Math.round(Math.abs(tiltFromVerticalDeg))}°`)})`;
  } else if (tiltFromVerticalDeg < -14) {
    hornTiltHeb = `הקרניים נוטות מעלה-דרומה (שמאלה, כ-${rkhLtr(`${Math.round(Math.abs(tiltFromVerticalDeg))}°`)})`;
  }

  // הכרעת אימות עדים לפי פרק י״ח ה״ט ופרק ב׳ ה״ד
  let witnessRuleHeb = "";
  let witnessBadgeCls = "";
  if (r.verdict === "not_visible" || !moonAbove) {
    witnessBadgeCls = "bg-rose-950/75 text-rose-200 border-rose-500/45";
    witnessRuleHeb = "פי״ח ה״ט: לפי החשבון אי אפשר שייראה הערב — אם יבואו עדים ויעידו שראוהו, בידוע שהם עדי שקר או שדמו ענן לירח, ואין מקדשין על פיהם.";
  } else if (r.verdict === "marginal") {
    witnessBadgeCls = "bg-amber-950/75 text-amber-200 border-amber-500/45";
    witnessRuleHeb = "פ״ב ה״ד: מקרה גבולי — בית הדין חוקר את העדים בקפדנות על הגובה, כיוון הצפון/דרום ונטיית הקרניים; אם דבריהם תואמים לחשבון — מקבלים עדותם.";
  } else {
    witnessBadgeCls = "bg-emerald-950/75 text-emerald-200 border-emerald-500/45";
    witnessRuleHeb = "פ״ב ה״ד ופי״ט: הירח ראוי להיראות — עדים נאמנים צריכים לתאר סהר דק במערב אחרי השקיעה בהתאמה למיקום ולנטיית הקרניים שכאן (עדות על ראייה במזרח בבוקר ובמערב באותו ערב פסולה — פ״ב ה״ו).";
  }

  // איור SVG קומפקטי (88x88, dir="ltr") הממחיש במבט מערבה את זווית הסהר האמיתית
  const svgHtml = `
    <svg viewBox="0 0 88 88" dir="ltr" class="w-[78px] h-[78px] shrink-0 rounded-lg border border-slate-700/90 bg-[#050b1c]" role="img" aria-label="איור זווית נטיית הסהר בשמי המערב">
      <defs>
        <linearGradient id="rkhWitSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#071026" />
          <stop offset="68%" stop-color="#192a4d" />
          <stop offset="88%" stop-color="#8c421a" />
          <stop offset="100%" stop-color="#091020" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="88" height="72" fill="url(#rkhWitSky)" />
      <rect x="0" y="72" width="88" height="16" fill="#040814" />
      <line x1="4" y1="72" x2="84" y2="72" stroke="#38bdf8" stroke-width="1" stroke-opacity="0.7" />
      <text x="11" y="83" fill="#94a3b8" font-size="8.5" font-weight="700" text-anchor="middle">ד׳</text>
      <text x="44" y="83" fill="#fbbf24" font-size="8.5" font-weight="700" text-anchor="middle">מערב</text>
      <text x="77" y="83" fill="#94a3b8" font-size="8.5" font-weight="700" text-anchor="middle">צ׳</text>
      <g transform="translate(44, 35)">
        <circle cx="0" cy="0" r="18" fill="#0f172a" stroke="#475569" stroke-width="0.9" />
        <path d="M 0 -18 A 18 18 0 0 1 0 18 A 13.8 18 0 0 0 0 -18 Z" fill="#fef08a" transform="rotate(${brightLimbRotDeg.toFixed(1)})" />
      </g>
    </svg>
  `;

  return {
    dazDeg,
    arcvDeg,
    posRelSunHeb,
    posShort,
    hornTiltHeb,
    witnessRuleHeb,
    witnessBadgeCls,
    sourceNote,
    svgHtml
  };
}

// =========================================================================
// 2. לשונית "התכסות הירח (כ״ד שעות)" — לבנה ישנה במזרח ← מולד ← חדשה במערב
// =========================================================================
const rkhConcealmentCache = new Map();

function evalJerusalemTwilightCrescent(dateObj, isMorning) {
  if (typeof Astronomy === "undefined" || typeof getCrescentSunMoonGeometry !== "function") return null;
  const jlm = LOCATIONS.jerusalem || { lat: 31.7767, lon: 35.2345 };
  const tz = getLocationTimezone("jerusalem", dateObj);
  const obs = new Astronomy.Observer(jlm.lat, jlm.lon, 0);
  const y = dateObj.getFullYear(), m = dateObj.getMonth(), d = dateObj.getDate();
  const localMidUtcMs = Date.UTC(y, m, d, 0, 0, 0) - tz * 3600000;
  const searchStart = new Date(localMidUtcMs + (isMorning ? 3 : 12) * 3600000);

  let sunEventUtcMs = null;
  try {
    const res = Astronomy.SearchRiseSet("Sun", obs, isMorning ? +1 : -1, searchStart, 0.75);
    if (res && res.date) sunEventUtcMs = res.date.getTime();
  } catch (e) {}
  if (sunEventUtcMs === null) return null;

  const sunEventMin = (sunEventUtcMs - localMidUtcMs) / 60000.0;
  const gEdge = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunEventMin, tz);
  if (!gEdge || gEdge.moonTopoAlt <= -0.5) {
    return { visibleNaked: false, visibleOptical: false, odehV: -99, lagMin: 0, sunEventUtcMs };
  }

  // חישוב זמן שהייה (Lead בבוקר לפני הנץ / Lag בערב אחרי שקיעה)
  const stepSign = isMorning ? -10 : +10;
  const gStep = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, sunEventMin + stepSign, tz);
  const rate = Math.max(0.03, (gEdge.moonTopoAlt - gStep.moonTopoAlt) / 10.0);
  const lagMin = Math.max(2, Math.min(180, (gEdge.moonTopoAlt + 0.833) / rate));

  // רגע הצפייה המיטבי: 4/9 מזמן השהייה (לפני הנץ בבוקר, אחרי השקיעה בערב)
  const bestMin = isMorning ? (sunEventMin - (4.0 / 9.0) * lagMin) : (sunEventMin + (4.0 / 9.0) * lagMin);
  const bestUtcMs = localMidUtcMs + bestMin * 60000.0;
  const gBest = getCrescentSunMoonGeometry(jlm.lat, jlm.lon, 0, dateObj, bestMin, tz);
  const wO = gBest.sdTopoArcmin * (1 - Math.cos(gBest.arclTopoDeg * DEG_TO_RAD));
  const odehV = gBest.arcvTopoDeg - (-0.1018 * (wO ** 3) + 0.7319 * (wO ** 2) - 6.3226 * wO + 7.1651);

  return {
    dateObj: new Date(y, m, d),
    sunEventMin,
    sunEventUtcMs,
    bestMin,
    bestUtcMs,
    lagMin,
    odehV,
    visibleNaked: odehV >= 2.0,
    visibleOptical: odehV >= -0.96,
    odehZone: odehV >= 5.65 ? "A" : (odehV >= 2.0 ? "B" : (odehV >= -0.96 ? "C" : "D")),
    moonAz: gBest.moonTopoAz,
    moonAlt: gBest.moonTopoAlt,
    arclDeg: gBest.arclTopoDeg,
    arcvDeg: gBest.arcvTopoDeg
  };
}

// מציאת המולד האסטרונומי הקרב (החודש העברי הבא — תואם 100% לכרטיס "מולד הלבנה" במערכת)
const RKH_HEB_MONTH_NAMES_REG = {
  7: "תשרי", 8: "חשוון", 9: "כסלו", 10: "טבת", 11: "שבט", 12: "אדר",
  1: "ניסן", 2: "אייר", 3: "סיוון", 4: "תמוז", 5: "אב", 6: "אלול"
};
const RKH_HEB_MONTH_NAMES_LEAP = {
  7: "תשרי", 8: "חשוון", 9: "כסלו", 10: "טבת", 11: "שבט", 12: "אדר א׳", 13: "אדר ב׳",
  1: "ניסן", 2: "אייר", 3: "סיוון", 4: "תמוז", 5: "אב", 6: "אלול"
};

function getRambamUpcomingNewMoon(refDate) {
  const dRef = refDate || (typeof activeDate !== "undefined" ? activeDate : new Date());
  const minNow = typeof activeMinuteOfDay === "number" ? activeMinuteOfDay : 720;
  const curTz = (typeof getLocationTimezone === "function" && typeof activeLocationKey !== "undefined")
    ? getLocationTimezone(activeLocationKey, dRef)
    : 2;
  const currentUtcMs = Date.UTC(dRef.getFullYear(), dRef.getMonth(), dRef.getDate(), 0, 0, 0) + (minNow - curTz * 60) * 60000;

  // 1. התאמה מלאה לחודש העברי הבא בדיוק כמו בכרטיס "מולד הלבנה" (hebrew-ui.js)
  if (window.hebcal && window.hebcal.HDate && window.hebcal.Molad) {
    try {
      const { HDate, Molad } = window.hebcal;
      const hd = new HDate(dRef);
      const hYear = hd.getFullYear();
      const hMonth = hd.getMonth();

      const computeMoladUtc = (y, m) => {
        const molad = new Molad(y, m);
        const dow = molad.getDow();
        const mHour = molad.getHour();
        const mMin = molad.getMinutes();
        const mChalakim = molad.getChalakim();
        const rcDate = new HDate(1, m, y).greg();
        let bestDelta = 0;
        for (const d of [0, -1, 1, -2, 2, -3, 3]) {
          if (((rcDate.getDay() + d) % 7 + 7) % 7 === dow) {
            bestDelta = d;
            break;
          }
        }
        const moladJmtDate = new Date(rcDate.getFullYear(), rcDate.getMonth(), rcDate.getDate() + bestDelta);
        const jmtMinutes = mHour * 60 + mMin + (mChalakim / 18.0);
        const moladUtcMs = Date.UTC(moladJmtDate.getFullYear(), moladJmtDate.getMonth(), moladJmtDate.getDate(), 0, 0, 0) + (jmtMinutes - 141) * 60000;
        return { y, m, moladUtcMs };
      };

      let targetInfo = computeMoladUtc(hYear, hMonth);
      if (targetInfo.moladUtcMs < currentUtcMs) {
        const nextMonthHd = new HDate(HDate.daysInMonth(hMonth, hYear), hMonth, hYear).next();
        targetInfo = computeMoladUtc(nextMonthHd.getFullYear(), nextMonthHd.getMonth());
      }

      const monthMap = HDate.isLeapYear(targetInfo.y) ? RKH_HEB_MONTH_NAMES_LEAP : RKH_HEB_MONTH_NAMES_REG;
      const monthName = monthMap[targetInfo.m] || "";

      let nmUtcMs = null;
      if (typeof findAstronomicalNewMoon === "function") {
        nmUtcMs = findAstronomicalNewMoon(targetInfo.moladUtcMs);
      } else if (typeof Astronomy !== "undefined") {
        const nm = Astronomy.SearchMoonPhase(0, new Date(targetInfo.moladUtcMs - 3 * 86400000), 10);
        if (nm && nm.date) nmUtcMs = nm.date.getTime();
      }

      if (nmUtcMs !== null && !isNaN(nmUtcMs)) {
        return { nmUtcMs, monthName, hYear: targetInfo.y, hMonth: targetInfo.m };
      }
    } catch (e) {}
  }

  // 2. גיבוי אסטרונומי טהור: תמיד המולד האסטרונומי הקרב קדימה מהרגע הנוכחי
  if (typeof Astronomy !== "undefined") {
    try {
      const nm = Astronomy.SearchMoonPhase(0, new Date(currentUtcMs), 35);
      if (nm && nm.date) return { nmUtcMs: nm.date.getTime(), monthName: "" };
    } catch (e) {}
  }
  return null;
}

function computeMoonConcealmentCycle(refDate) {
  if (typeof Astronomy === "undefined") return null;
  const up = getRambamUpcomingNewMoon(refDate);
  if (!up || !up.nmUtcMs) return null;

  const nmUtcMs = up.nmUtcMs;
  const monthName = up.monthName || "";
  const cacheKey = `${Math.round(nmUtcMs / 600000)}_${monthName}`;
  if (rkhConcealmentCache.has(cacheKey)) return rkhConcealmentCache.get(cacheKey);
  if (rkhConcealmentCache.size > 40) rkhConcealmentCache.clear();

  const nmLoc = utcMsToLocationDateAndMin(nmUtcMs, "jerusalem");
  const nmLocalDate = new Date(nmLoc.date.getTime());

  // 1. חיפוש ראייה אחרונה של הלבנה הישנה במזרח (לפני המולד)
  let oldMoonNaked = null;
  let oldMoonOpt = null;
  for (let dOff = 0; dOff >= -4; dOff--) {
    const cand = new Date(nmLocalDate.getFullYear(), nmLocalDate.getMonth(), nmLocalDate.getDate() + dOff);
    const ev = evalJerusalemTwilightCrescent(cand, true);
    if (!ev || ev.sunEventUtcMs >= nmUtcMs) continue;
    if (!oldMoonOpt && ev.visibleOptical) oldMoonOpt = ev;
    if (ev.visibleNaked) {
      oldMoonNaked = ev;
      break;
    }
  }

  // 2. חיפוש ראייה ראשונה של הלבנה החדשה במערב (אחרי המולד)
  let newMoonNaked = null;
  let newMoonOpt = null;
  for (let dOff = 0; dOff <= 4; dOff++) {
    const cand = new Date(nmLocalDate.getFullYear(), nmLocalDate.getMonth(), nmLocalDate.getDate() + dOff);
    const ev = evalJerusalemTwilightCrescent(cand, false);
    if (!ev || ev.sunEventUtcMs <= nmUtcMs) continue;
    if (!newMoonOpt && ev.visibleOptical) newMoonOpt = ev;
    if (ev.visibleNaked) {
      newMoonNaked = ev;
      break;
    }
  }

  const oldPick = oldMoonNaked || oldMoonOpt;
  const newPick = newMoonNaked || newMoonOpt;
  const beforeHours = oldPick ? Math.max(0, (nmUtcMs - oldPick.bestUtcMs) / 3600000.0) : null;
  const afterHours = newPick ? Math.max(0, (newPick.bestUtcMs - nmUtcMs) / 3600000.0) : null;
  const totalHours = (beforeHours !== null && afterHours !== null) ? (beforeHours + afterHours) : null;

  const res = {
    nmUtcMs,
    monthName,
    nmLoc,
    oldPick,
    newPick,
    oldIsOpticalOnly: Boolean(!oldMoonNaked && oldMoonOpt),
    newIsOpticalOnly: Boolean(!newMoonNaked && newMoonOpt),
    beforeHours,
    afterHours,
    totalHours
  };
  rkhConcealmentCache.set(cacheKey, res);
  return res;
}

// =========================================================================
// 3. לשונית "ארבע הדחיות וקביעות השנה (פרקים ו׳–ח׳)" — חישוב מדויק מבהר״ד
// =========================================================================
const RKH_CHALAKIM_DAY = 25920;
const RKH_MONTH_CHALAKIM = 765433;      // 29 יום, 12 שעות, 793 חלקים
const RKH_BEHARAD_CHALAKIM = 31524;     // יום ב׳ (1), 5 שעות, 204 חלקים
const RKH_LEAP_POSITIONS = [3, 6, 8, 11, 14, 17, 19]; // גוחאדז״ט
const RKH_DOW_HEB = ["ראשון (א׳)", "שני (ב׳)", "שלישי (ג׳)", "רביעי (ד׳)", "חמישי (ה׳)", "שישי (ו׳)", "שבת (ז׳)"];
const RKH_DOW_SHORT = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "שבת"];
const RKH_DOW_LETTER = ["א", "ב", "ג", "ד", "ה", "ו", "ז"];

function rkhIsLeapHebrewYear(hy) {
  const pos = (((hy - 1) % 19) + 19) % 19 + 1;
  return RKH_LEAP_POSITIONS.includes(pos);
}

function rkhComputeRoshHashanah(hy) {
  const monthsElapsed = Math.floor((235 * hy - 234) / 19);
  const totalCh = RKH_BEHARAD_CHALAKIM + monthsElapsed * RKH_MONTH_CHALAKIM;
  const dayNum = Math.floor(totalCh / RKH_CHALAKIM_DAY);
  const remCh = totalCh - dayNum * RKH_CHALAKIM_DAY;
  const hours = Math.floor(remCh / 1080);
  const chalakim = remCh % 1080;
  const moladDow = ((dayNum % 7) + 7) % 7; // 0=א .. 6=שבת

  const isLeap = rkhIsLeapHebrewYear(hy);
  const prevLeap = hy > 1 ? rkhIsLeapHebrewYear(hy - 1) : false;
  const cyclePos = (((hy - 1) % 19) + 19) % 19 + 1;

  // בדיקת 4 הדחיות של הרמב״ם (פרק ז׳)
  let rhDay = dayNum;
  const flags = {
    zaken: false,
    adu: false,
    aduAfterZaken: false,
    gatarad: false,
    betutakpat: false
  };
  const reasons = [];

  if (hours >= 18) {
    flags.zaken = true;
    rhDay += 1;
    reasons.push("דחיית מולד זקן (מולד מ-18 שעות ומעלה — חצות היום)");
    const afterZakenDow = ((rhDay % 7) + 7) % 7;
    if (afterZakenDow === 0 || afterZakenDow === 3 || afterZakenDow === 5) {
      flags.adu = true;
      flags.aduAfterZaken = true;
      rhDay += 1;
      reasons.push("דחיית לא אד״ו ראש (לאחר דחיית זקן)");
    }
  } else if (!isLeap && moladDow === 2 && (hours > 9 || (hours === 9 && chalakim >= 204))) {
    flags.gatarad = true;
    rhDay += 2; // ג׳ -> ה׳
    reasons.push("דחיית גטר״ד (שנה פשוטה, יום ג׳ מ-9 שעות ו-204 חלקים ומעלה ← חמישי)");
  } else if (prevLeap && moladDow === 1 && (hours > 15 || (hours === 15 && chalakim >= 589))) {
    flags.betutakpat = true;
    rhDay += 1; // ב׳ -> ג׳
    reasons.push("דחיית בט״ו תקפ״ט (מוצאי מעוברת, יום ב׳ מ-15 שעות ו-589 חלקים ומעלה ← שלישי)");
  } else if (moladDow === 0 || moladDow === 3 || moladDow === 5) {
    flags.adu = true;
    rhDay += 1;
    reasons.push(`דחיית לא אד״ו ראש (מולד ביום ${RKH_DOW_SHORT[moladDow]} ← נדחה ליום ${RKH_DOW_SHORT[(moladDow + 1) % 7]})`);
  }

  // המרת שעת המולד ההלכתית (שמתחילה ב-18:00) לשעון JMT ירושלמי קריא
  const clockTotalMin = Math.round(((hours + 18) % 24) * 60 + chalakim / 18.0) % 1440;
  const clockH = Math.floor(clockTotalMin / 60);
  const clockM = clockTotalMin % 60;
  const clockStr = `${String(clockH).padStart(2, "0")}:${String(clockM).padStart(2, "0")}`;
  const periodStr = hours < 12 ? "בלילה/לפנות בוקר" : (hours < 18 ? "בבוקר" : "אחר חצות היום");

  return {
    hy,
    moladDow,
    hours,
    chalakim,
    clockStr,
    periodStr,
    dayNum,
    rhDay,
    rhDow: ((rhDay % 7) + 7) % 7,
    postponeDays: rhDay - dayNum,
    isLeap,
    prevLeap,
    cyclePos,
    cycleNum: Math.floor((hy - 1) / 19) + 1,
    flags,
    reasons
  };
}

function computeRambamYearCalendar(hy) {
  const cur = rkhComputeRoshHashanah(hy);
  const nxt = rkhComputeRoshHashanah(hy + 1);
  const yearLength = nxt.rhDay - cur.rhDay;
  const rem = yearLength % 10; // 3=חסרה, 4=כסדרה, 5=שלמה
  const kindMap = {
    3: { let: "ח", name: "חסרה", cheshvan: 29, kislev: 29 },
    4: { let: "כ", name: "כסדרה", cheshvan: 29, kislev: 30 },
    5: { let: "ש", name: "שלמה", cheshvan: 30, kislev: 30 }
  };
  const kind = kindMap[rem] || kindMap[4];
  const pesachDow = ((nxt.rhDow - 2) % 7 + 7) % 7;
  const keviyah = `${RKH_DOW_LETTER[cur.rhDow]}${kind.let}״${RKH_DOW_LETTER[pesachDow]}`;

  return {
    hy,
    cur,
    nxt,
    yearLength,
    kind,
    pesachDow,
    keviyah
  };
}

// =========================================================================
// ממשק אקורדיון "📜 הלכות קידוש החודש לרמב״ם" (3 לשוניות) בלוח הבקרה
// =========================================================================
let rambamKhTab = "sighting";   // "sighting" | "concealment" | "calendar"
let rambamKhMode = "ev1";       // "ev1" | "ev2" | "active" | "ex1178"
let rambamCalYearOverride = null;
let rambamKhUiInitialized = false;
let lastRambamKhRenderKey = "";
let lastRambamJumpTarget = null;
let lastRambamOldJump = null;
let lastRambamNewJump = null;

function jumpToJerusalemMoonHorizon(targetDate, targetMin, idealFov = 8.0) {
  if (!targetDate) return;
  if (typeof changeActiveLocation === "function") changeActiveLocation("jerusalem");
  else activeLocationKey = "jerusalem";

  const locSelect = document.getElementById("selectLocation");
  if (locSelect) locSelect.value = "jerusalem";

  activeDate = new Date(targetDate.getTime());
  activeMinuteOfDay = ((targetMin % 1440) + 1440) % 1440;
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
      focusAndZoomGroundTarget(idealFov);
    }
    if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
  }
  if (typeof updateHalachicTable === "function") updateHalachicTable();
}

function getActiveHebrewYearForRambam() {
  if (window.hebcal && window.hebcal.HDate) {
    try { return new window.hebcal.HDate(activeDate).getFullYear(); } catch (e) {}
  }
  return activeDate.getFullYear() + (activeDate.getMonth() >= 8 ? 3761 : 3760);
}

function fmtHebrewYearLabel(hy) {
  if (window.hebcal && typeof window.hebcal.gematriya === "function") {
    try { return `${window.hebcal.gematriya(hy)} (${hy})`; } catch (e) {}
  }
  return String(hy);
}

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
    try {
      const up = getRambamUpcomingNewMoon(activeDate);
      if (up && up.nmUtcMs) {
        const jlm = LOCATIONS.jerusalem || { lat: 31.7767, lon: 35.2345 };
        const obs = new Astronomy.Observer(jlm.lat, jlm.lon, 0);
        const nmDt = new Date(up.nmUtcMs);
        const firstSunset = Astronomy.SearchRiseSet("Sun", obs, -1, nmDt, 1.2);
        const baseUtcMs = (firstSunset && firstSunset.date) ? firstSunset.date.getTime() : (nmDt.getTime() + 12 * 3600000);
        const offsetDays = rambamKhMode === "ev2" ? 1 : 0;
        const locDt = utcMsToLocationDateAndMin(baseUtcMs + offsetDays * 86400000, "jerusalem");
        targetDate = new Date(locDt.date.getTime());
        const mPrefix = up.monthName ? `לקראת ${up.monthName} • ` : "";
        modeLabel = rambamKhMode === "ev1"
          ? `${mPrefix}ערב ראשון אחר המולד (ירושלים)`
          : `${mPrefix}ערב שני אחר המולד (ירושלים)`;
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

function syncRambamTabsUI() {
  document.querySelectorAll(".rambam-tab-btn").forEach(btn => {
    const on = (btn.dataset.rtab === rambamKhTab);
    btn.classList.toggle("bg-amber-600", on);
    btn.classList.toggle("text-white", on);
    btn.classList.toggle("font-bold", on);
    btn.classList.toggle("text-slate-300", !on);
    btn.classList.toggle("font-semibold", !on);
  });
  const modeBar = document.getElementById("rambamSightingModeBar");
  if (modeBar) modeBar.classList.toggle("hidden", rambamKhTab !== "sighting");
}

function renderRambamSightingTab(bodyEl, target, r) {
  const mod = computeModernComparisonAtEvening(target.dateObj, target.isExample1178);
  const wit = computeRambamWitnessInfo(r, mod, target.isExample1178);

  lastRambamJumpTarget = (mod && target.dateObj)
    ? {
      date: target.dateObj,
      viewMin: mod.modernCrescent ? mod.modernCrescent.bestMin : 1100
    }
    : null;

  const stepRow = (name, ref, valHtml, hl = false) => `
    <tr class="${hl ? "bg-amber-950/25 text-amber-100" : "text-slate-300"}">
      <td class="py-1 px-1.5 font-semibold">${name}</td>
      <td class="py-1 px-1 text-[9px] text-slate-400">${ref}</td>
      <td class="py-1 px-1.5 text-left ${hl ? "text-amber-300 font-bold" : "text-slate-100"} whitespace-nowrap">${valHtml}</td>
    </tr>
  `;

  const verdictBoxCls = r.verdict === "visible"
    ? "bg-emerald-950/40 border-emerald-500/45 text-emerald-200"
    : (r.verdict === "marginal"
      ? "bg-amber-950/40 border-amber-500/45 text-amber-200"
      : "bg-rose-950/40 border-rose-500/45 text-rose-200");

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
            <div>📜 <strong class="text-amber-300">פסק הרמב״ם:</strong> ${r.verdictHeb} (קשת ${rkhFmtDMHtml(r.arcOfVision, false, "text-amber-200")}, אורך א׳ ${rkhFmtDMHtml(r.lon1, false, "text-amber-200")})</div>
            <div>🔭 <strong class="text-sky-300">עודה (Odeh):</strong> ${mc.odehLabel}${mc.odehV > -50 ? ` ${rkhLtr(`(V=${mc.odehV >= 0 ? "+" : ""}${mc.odehV.toFixed(2)})`, "text-slate-400")}` : ""}</div>
            <div>📐 <strong class="text-indigo-300">יאלופ (Yallop):</strong> ${mc.yallopLabel}${mc.yallopQ > -50 ? ` ${rkhLtr(`(q=${mc.yallopQ >= 0 ? "+" : ""}${mc.yallopQ.toFixed(3)})`, "text-slate-400")}` : ""}</div>
          </div>
        ` : ""}
        <div class="pt-1 border-t border-slate-800 text-[9px] text-slate-400 leading-relaxed">
          סטייה מצטברת מלוחות הרמב״ם (1178) לעומת VSOP87/ELP2000:
          שמש ${rkhLtr(fmtDelta(dSunMin), "text-slate-200")} •
          ירח ${rkhLtr(fmtDelta(dMoonMin), "text-slate-200")} •
          רוחב ירח ${rkhLtr(fmtDelta(dLatMin), "text-slate-200")}
        </div>
      </div>
    `;
  } else if (target.isExample1178) {
    compareHtml = `
      <div class="p-2 rounded-lg bg-amber-950/25 border border-amber-500/30 text-[10px] text-amber-200 leading-relaxed">
        📚 <strong>דוגמת הרמב״ם המקורית (כ״ט ימים מן העיקר):</strong>
        בפרק י״ז הלכות י״ג–י״ד מחשב הרמב״ם לליל ערב שבת ב׳ באייר ד׳תתקל״ח — אורך ראשון ${rkhLtr("11° 27'")}, אורך שני ${rkhLtr("10° 27'")}, אורך שלישי ${rkhLtr("11° 28'")}, אורך רביעי ${rkhLtr("13° 46'")} וקשת הראייה ${rkhLtr("11° 11'")} (ייראה בוודאי).
      </div>
    `;
  }

  const witnessHtml = `
    <div class="p-2 rounded-lg bg-slate-950/85 border border-amber-500/35 space-y-1.5 text-[10px]">
      <div class="flex items-center justify-between gap-1">
        <span class="font-bold text-amber-300">⚖️ אימות עדים וצורת הסהר (פ״ב ופי״ח–י״ט)</span>
        <span class="text-[9px] text-slate-400">${wit.sourceNote}</span>
      </div>
      <div class="flex items-center gap-2.5">
        ${wit.svgHtml}
        <div class="flex-1 min-w-0 space-y-1 text-slate-300 leading-snug">
          <div><strong class="text-sky-300">לצפונה או לדרומה של חמה:</strong> ${wit.posRelSunHeb}</div>
          <div><strong class="text-amber-200">נטיית הקרניים (פגימה):</strong> ${wit.hornTiltHeb}</div>
          <div><strong class="text-emerald-300">גובה משוער מעל השמש:</strong> ${rkhFmtDMHtml(wit.arcvDeg, false, "text-slate-100")}</div>
        </div>
      </div>
      <div class="p-1.5 rounded border ${wit.witnessBadgeCls} text-[9.5px] leading-relaxed">
        ${wit.witnessRuleHeb}
      </div>
    </div>
  `;

  bodyEl.innerHTML = `
    <div class="text-[10px] text-slate-300 font-semibold">${target.titleHeb} <span class="text-slate-500">(ימים מן העיקר: ${rkhLtr(target.daysFromEpoch.toLocaleString())})</span></div>

    <div class="p-2 rounded-lg border ${verdictBoxCls} text-[10px] space-y-0.5 leading-relaxed">
      <div class="font-bold text-[11px]">⚖️ הכרעת הרמב״ם: ${r.verdictHeb}</div>
      <div>${r.ruleExplanation}</div>
    </div>

    ${witnessHtml}

    <!-- שלבי פרקים י״ב–ט״ז (מיקום השמש, הירח ורוחב הירח) -->
    <div class="rounded-lg bg-slate-950/75 border border-slate-800/90 overflow-hidden">
      <div class="px-2 py-1 bg-slate-900/90 border-b border-slate-800 text-[10px] font-bold text-sky-300">פרקים י״ב–ט״ז: מקומות השמש, הירח והראש</div>
      <table class="w-full text-right text-[10px] divide-y divide-slate-800/60">
        <tbody>
          ${stepRow("מקום השמש האמיתי", "פי״ג", rkhFmtSignPosHtml(r.sunTrue), false)}
          ${stepRow("מקום הירח האמיתי", "פט״ו", rkhFmtSignPosHtml(r.moonTrue), false)}
          ${stepRow("מקום הראש האמיתי", "פט״ז", rkhFmtSignPosHtml(r.headTrue), false)}
          ${stepRow("רוחב ראשון (רוחב הירח)", "פט״ז י״א", `${rkhFmtDMHtml(r.lat1)} ${r.isNorth ? "צפוני" : "דרומי"}`, false)}
        </tbody>
      </table>
    </div>

    <!-- שלבי פרק י״ז צעד-אחר-צעד -->
    <div class="rounded-lg bg-slate-950/75 border border-slate-800/90 overflow-hidden">
      <div class="px-2 py-1 bg-slate-900/90 border-b border-slate-800 text-[10px] font-bold text-amber-300">פרק י״ז: חישוב קשת הראייה (שלב אחר שלב)</div>
      <table class="w-full text-right text-[10px] divide-y divide-slate-800/60">
        <tbody>
          ${stepRow("אורך ראשון", "י״ז א׳", rkhFmtDMHtml(r.lon1), true)}
          ${stepRow("אורך שני (בניכוי שינוי מראה)", `${rkhLtr(`-${Math.round(r.parallaxLon * 60)}'`)} (${r.moonSignHeb})`, rkhFmtDMHtml(r.lon2), false)}
          ${stepRow("רוחב שני (שינוי מראה הרוחב)", `${rkhLtr(`${r.isNorth ? "-" : "+"}${Math.round(r.parallaxLat * 60)}'`)}`, `${rkhFmtDMHtml(r.lat2)} ${r.lat2North ? "צ׳" : "ד׳"}`, false)}
          ${stepRow("אורך שלישי (נליזת מעגל)", r.curvFracLabel === "0" ? "ללא תיקון" : `${r.curvSign >= 0 ? "תוספת" : "הפחתת"} ${r.curvFracLabel}`, rkhFmtDMHtml(r.lon3), false)}
          ${stepRow("אורך רביעי (מנת המזל)", `${r.geoFracLabel} (${r.moonSignHeb})`, rkhFmtDMHtml(r.lon4), false)}
          ${stepRow("גובה המדינה (⅔ רוחב ראשון)", r.isNorth ? `צפוני (${rkhLtr("+")})` : `דרומי (${rkhLtr("-")})`, rkhFmtDMHtml(r.landHeightSigned, true), false)}
          ${stepRow("קשת הראייה", "י״ז י״א", rkhFmtDMHtml(r.arcOfVision), true)}
          ${stepRow("צירוף קשת + אורך ראשון", "י״ז ג׳–ד׳", rkhFmtDMHtml(r.sumArcAndLon1), false)}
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
    if (lastRambamJumpTarget) {
      jumpToJerusalemMoonHorizon(lastRambamJumpTarget.date, lastRambamJumpTarget.viewMin, 8.0);
    }
  });
}

function renderRambamConcealmentTab(bodyEl) {
  const cyc = computeMoonConcealmentCycle(activeDate);
  if (!cyc) {
    bodyEl.innerHTML = `<div class="p-2.5 rounded-lg bg-slate-950/80 border border-slate-800 text-[10px] text-slate-400 text-center">מנוע האסטרונומיה נדרש לחישוב שיעור ההתכסות המדויק.</div>`;
    return;
  }

  lastRambamOldJump = cyc.oldPick ? { date: cyc.oldPick.dateObj, viewMin: cyc.oldPick.bestMin } : null;
  lastRambamNewJump = cyc.newPick ? { date: cyc.newPick.dateObj, viewMin: cyc.newPick.bestMin } : null;

  const fmtDateShort = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const fmtHebShort = (d) => {
    if (window.hebcal && window.hebcal.HDate) {
      try { return new window.hebcal.HDate(d).renderGematriya(true); } catch (e) {}
    }
    return "";
  };
  const fmtHM = (m) => (typeof formatTime === "function" ? formatTime(m, false) : "--:--");
  const fmtH = (h) => (h !== null ? `${rkhLtr(h.toFixed(1), "font-bold")} ש׳` : "—");

  const bPct = (cyc.totalHours && cyc.beforeHours !== null)
    ? Math.max(15, Math.min(85, Math.round((cyc.beforeHours / cyc.totalHours) * 100)))
    : 45;
  const aPct = 100 - bPct;

  bodyEl.innerHTML = `
    <div class="p-2 rounded-lg bg-slate-950/85 border border-indigo-500/35 space-y-1.5 text-[10px] leading-relaxed">
      <div class="font-bold text-indigo-300 text-[11px]">🌑 שיעור ההתכסות — לבנה ישנה מול חדשה (פ״א ה״ג ופי״ח)</div>
      <div class="text-slate-300">
        כלל הגמרא (ר״ה כ׳ ע״ב) והרמב״ם: סביב המולד הירח „מכוסה” ואינו נראה <strong>לפחות כ״ד שעות</strong> (כ-6 שעות לפני המולד כישנה ו-18 שעות לאחריו כחדשה), ובפועל בישראל משך ההיעלמות נע בין ${rkhLtr("28–55")} שעות לפי מהירות הירח והעונה.
      </div>
    </div>

    <!-- ציר זמן חזותי של ההיעלמות סביב המולד -->
    <div class="p-2.5 rounded-lg bg-slate-950/85 border border-slate-800 space-y-2 text-[10px]">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-amber-300">⏱️ משך ההתכסות ${cyc.monthName ? `לקראת מולד ${cyc.monthName}` : "לקראת המולד הקרב"} (ירושלים):</span>
        <span class="px-2 py-0.5 rounded bg-indigo-950/90 border border-indigo-500/40 text-indigo-200 font-bold">
          סה״כ ${fmtH(cyc.totalHours)}
        </span>
      </div>

      <div class="w-full h-5 rounded-full bg-slate-900 border border-slate-700/80 overflow-hidden flex text-[9px] font-bold">
        <div class="h-full bg-gradient-to-l from-amber-600/80 to-indigo-800/90 flex items-center justify-center text-amber-100 px-1 truncate" style="width:${bPct}%" title="זמן התכסות לפני המולד (ישנה)">
          לפני: ${cyc.beforeHours !== null ? `${cyc.beforeHours.toFixed(1)}ש׳` : "—"}
        </div>
        <div class="w-1 h-full bg-rose-400 shrink-0" title="רגע המולד האסטרונומי"></div>
        <div class="h-full bg-gradient-to-l from-sky-700/85 to-indigo-800/90 flex items-center justify-center text-sky-100 px-1 truncate" style="width:${aPct}%" title="זמן התכסות אחרי המולד (חדשה)">
          אחרי: ${cyc.afterHours !== null ? `${cyc.afterHours.toFixed(1)}ש׳` : "—"}
        </div>
      </div>

      <div class="grid grid-cols-3 gap-1.5 text-center text-[9.5px]">
        <div class="p-1.5 rounded bg-slate-900/90 border border-amber-500/30">
          <div class="font-bold text-amber-300">🌅 ישנה אחרונה</div>
          <div class="text-slate-200 mt-0.5">${cyc.oldPick ? `${rkhLtr(fmtDateShort(cyc.oldPick.dateObj))}` : "—"}</div>
          <div class="text-slate-400">${cyc.oldPick ? `מזרח ${rkhLtr(fmtHM(cyc.oldPick.bestMin))}` : ""}</div>
          ${cyc.oldPick ? `<div class="text-[8.5px] text-amber-200/85">${cyc.oldIsOpticalOnly ? "באופטיקה (C)" : `בעין (${cyc.oldPick.odehZone})`} • לפני ${rkhLtr(cyc.beforeHours.toFixed(1))} ש׳</div>` : ""}
        </div>

        <div class="p-1.5 rounded bg-slate-900/90 border border-rose-500/35">
          <div class="font-bold text-rose-300">🌑 מולד אמיתי</div>
          <div class="text-slate-200 mt-0.5">${rkhLtr(fmtDateShort(cyc.nmLoc.date))}</div>
          <div class="text-slate-300">${rkhLtr(fmtHM(cyc.nmLoc.minuteOfDay))}</div>
          <div class="text-[8.5px] text-slate-400 truncate">${fmtHebShort(cyc.nmLoc.date)}</div>
        </div>

        <div class="p-1.5 rounded bg-slate-900/90 border border-sky-500/30">
          <div class="font-bold text-sky-300">🌇 חדשה ראשונה</div>
          <div class="text-slate-200 mt-0.5">${cyc.newPick ? `${rkhLtr(fmtDateShort(cyc.newPick.dateObj))}` : "—"}</div>
          <div class="text-slate-400">${cyc.newPick ? `מערב ${rkhLtr(fmtHM(cyc.newPick.bestMin))}` : ""}</div>
          ${cyc.newPick ? `<div class="text-[8.5px] text-sky-200/85">${cyc.newIsOpticalOnly ? "באופטיקה (C)" : `בעין (${cyc.newPick.odehZone})`} • אחרי ${rkhLtr(cyc.afterHours.toFixed(1))} ש׳</div>` : ""}
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
      ${lastRambamOldJump ? `
        <button id="btnJumpRambamOldMoon" type="button" class="px-2.5 py-1.5 rounded-lg bg-amber-950/55 hover:bg-amber-900/70 border border-amber-500/35 text-amber-200 hover:text-white text-[10px] font-semibold transition flex items-center justify-between gap-1 cursor-pointer">
          <span>🌅 צפה בישנה במזרח (3D)</span>
          <span class="text-amber-400">↵</span>
        </button>
      ` : ""}
      ${lastRambamNewJump ? `
        <button id="btnJumpRambamNewMoon" type="button" class="px-2.5 py-1.5 rounded-lg bg-sky-950/55 hover:bg-sky-900/70 border border-sky-500/35 text-sky-200 hover:text-white text-[10px] font-semibold transition flex items-center justify-between gap-1 cursor-pointer">
          <span>🌇 צפה בחדשה במערב (3D)</span>
          <span class="text-sky-400">↵</span>
        </button>
      ` : ""}
    </div>
  `;

  bodyEl.querySelector("#btnJumpRambamOldMoon")?.addEventListener("click", () => {
    if (lastRambamOldJump) jumpToJerusalemMoonHorizon(lastRambamOldJump.date, lastRambamOldJump.viewMin, 9.0);
  });
  bodyEl.querySelector("#btnJumpRambamNewMoon")?.addEventListener("click", () => {
    if (lastRambamNewJump) jumpToJerusalemMoonHorizon(lastRambamNewJump.date, lastRambamNewJump.viewMin, 9.0);
  });
}

function renderRambamCalendarTab(bodyEl) {
  const activeHy = getActiveHebrewYearForRambam();
  const hy = rambamCalYearOverride !== null ? rambamCalYearOverride : activeHy;
  const cal = computeRambamYearCalendar(hy);
  const c = cal.cur;
  const n = cal.nxt;

  const dechiyaRow = (name, rule, active) => `
    <tr class="${active ? "bg-amber-950/35 text-amber-100" : "text-slate-400"}">
      <td class="py-1 px-1.5 font-bold ${active ? "text-amber-300" : "text-slate-300"} whitespace-nowrap">${name}</td>
      <td class="py-1 px-1 text-[9.5px]">${rule}</td>
      <td class="py-1 px-1.5 text-left whitespace-nowrap">
        ${active
          ? `<span class="px-1.5 py-0.5 rounded bg-amber-600/85 text-slate-950 font-bold text-[9px]">✓ הופעלה</span>`
          : `<span class="text-[9px] text-slate-500">לא חלה</span>`}
      </td>
    </tr>
  `;

  const fmtMoladFull = (mObj) => {
    const hWord = mObj.hours === 1 ? "שעה" : "שעות";
    const cWord = mObj.chalakim === 1 ? "חלק" : "חלקים";
    return `יום ${RKH_DOW_SHORT[mObj.moladDow]}, ${rkhLtr(String(mObj.hours), "text-sky-200 font-bold")} ${hWord} ו-${rkhLtr(String(mObj.chalakim), "text-sky-200 font-bold")} ${cWord} <span class="text-slate-400">(שעון י-ם ${rkhLtr(mObj.clockStr)} ${mObj.periodStr})</span>`;
  };

  const keviyahExplain = `ר״ה ביום ${RKH_DOW_LETTER[c.rhDow]}׳ • השנה ${cal.kind.name} (${cal.kind.let}׳) • פסח ביום ${RKH_DOW_LETTER[cal.pesachDow]}׳`;

  const isOnActiveYr = (hy === activeHy);
  const isOnGataradEx = (hy === 5789);
  const isOnBetuEx = (hy === 5766);

  const activeBtnCls = isOnActiveYr
    ? "bg-sky-600 text-white border-sky-400 font-bold"
    : "bg-slate-900 hover:bg-sky-950 border-sky-500/50 text-sky-300 font-semibold";
  const gataradBtnCls = isOnGataradEx
    ? "bg-amber-600 text-white border-amber-400 font-bold"
    : "bg-slate-900 hover:bg-amber-950 border-slate-700 text-amber-200";
  const betuBtnCls = isOnBetuEx
    ? "bg-purple-600 text-white border-purple-400 font-bold"
    : "bg-slate-900 hover:bg-purple-950 border-slate-700 text-purple-200";

  bodyEl.innerHTML = `
    <!-- שורת בחירת שנה עברית + דוגמאות נדירות של גטר״ד ובט״ו תקפ״ט -->
    <div class="flex flex-wrap items-center justify-between gap-1.5 bg-slate-950/85 p-1.5 rounded-lg border border-slate-800">
      <div class="flex items-center gap-1">
        <button id="btnRkhCalPrevYr" type="button" class="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold cursor-pointer" title="שנה קודמת">▶</button>
        <span class="px-2 py-0.5 rounded bg-slate-900 border border-amber-500/40 text-amber-300 font-bold text-[11px]">שנת ${fmtHebrewYearLabel(hy)}</span>
        <button id="btnRkhCalNextYr" type="button" class="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold cursor-pointer" title="שנה הבאה">◀</button>
      </div>
      <div class="flex items-center gap-1 text-[9.5px]">
        <button type="button" class="rkh-cal-preset px-1.5 py-0.5 rounded border transition cursor-pointer ${activeBtnCls}" data-yr="active" title="${isOnActiveYr ? "מוצגת כעת השנה העברית הפעילה בסימולטור" : "חזור לשנה העברית הפעילה בסימולטור"}">${isOnActiveYr ? "שנה פעילה" : "↺ לפעילה"}</button>
        <button type="button" class="rkh-cal-preset px-1.5 py-0.5 rounded border transition cursor-pointer ${gataradBtnCls}" data-yr="5789" title="דוגמה לשנת דחיית גטר״ד">תשפ״ט (גטר״ד)</button>
        <button type="button" class="rkh-cal-preset px-1.5 py-0.5 rounded border transition cursor-pointer ${betuBtnCls}" data-yr="5766" title="דוגמה נדירה לשנת דחיית בט״ו תקפ״ט">תשס״ו (בט״ו)</button>
      </div>
    </div>

    <!-- כרטיס תעודת זהות וקביעות השנה -->
    <div class="p-2.5 rounded-lg bg-slate-950/85 border border-emerald-500/35 space-y-1.5 text-[10px]">
      <div class="flex items-center justify-between gap-2">
        <span class="font-bold text-emerald-300 text-[11px]">📅 קביעות השנה: <span class="text-amber-300 text-xs">${cal.keviyah}</span></span>
        <span class="px-1.5 py-0.5 rounded ${c.isLeap ? "bg-purple-950 text-purple-200 border border-purple-500/40" : "bg-sky-950 text-sky-200 border border-sky-500/40"} font-bold text-[9.5px]">
          ${c.isLeap ? "מעוברת (13 חודשים)" : "פשוטה (12 חודשים)"} • ${rkhLtr(`${c.cyclePos}/19`)}
        </span>
      </div>
      <div class="text-slate-300">${keviyahExplain}</div>
      <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-800/80 text-[10px]">
        <div><span class="text-slate-400">אורך השנה:</span> <strong class="text-white">${rkhLtr(String(cal.yearLength))} ימים (${cal.kind.name})</strong></div>
        <div><span class="text-slate-400">חשוון / כסלו:</span> <strong class="text-slate-200">${rkhLtr(`${cal.kind.cheshvan}`)} / ${rkhLtr(`${cal.kind.kislev}`)} יום</strong></div>
        <div><span class="text-slate-400">א׳ ראש השנה:</span> <strong class="text-amber-300">יום ${RKH_DOW_HEB[c.rhDow]}</strong></div>
        <div><span class="text-slate-400">א׳ פסח:</span> <strong class="text-sky-300">יום ${RKH_DOW_HEB[cal.pesachDow]}</strong></div>
      </div>
      <div class="text-[9.5px] text-slate-400 pt-1 border-t border-slate-800/80">
        מחזור העיבור ה-${rkhLtr(String(c.cycleNum))} (שנות עיבור <strong>גוחאדז״ט</strong>: ${rkhLtr("3, 6, 8, 11, 14, 17, 19")}).
      </div>
    </div>

    <!-- מולד תשרי ובדיקת 4 הדחיות (פרק ז׳) -->
    <div class="rounded-lg bg-slate-950/80 border border-slate-800 overflow-hidden text-[10px]">
      <div class="px-2 py-1.5 bg-slate-900/90 border-b border-slate-800 space-y-0.5">
        <div class="font-bold text-amber-300">⚖️ מולד תשרי ובדיקת ארבע הדחיות (רמב״ם פרק ז׳)</div>
        <div class="text-[9.5px] text-slate-200">מולד תשרי ${fmtHebrewYearLabel(hy)}: ${fmtMoladFull(c)}</div>
        <div class="text-[9px] text-slate-400">מולד תשרי ${fmtHebrewYearLabel(hy + 1)}: ${fmtMoladFull(n)} ← ר״ה יום ${RKH_DOW_SHORT[n.rhDow]}</div>
      </div>
      <table class="w-full text-right divide-y divide-slate-800/60">
        <tbody>
          ${dechiyaRow("1. מולד זקן", "מולד מ-18 שעות ומעלה (חצות היום) — נדחה ביום", c.flags.zaken)}
          ${dechiyaRow("2. לא אד״ו ראש", "ר״ה אינו חל בא׳, ד׳ או ו׳ — נדחה ביום", c.flags.adu)}
          ${dechiyaRow("3. גטר״ד", `פשוטה, יום ג׳ מ-${rkhLtr("9")} שעות ו-${rkhLtr("204")} חלקים ומעלה — נדחה לה׳`, c.flags.gatarad)}
          ${dechiyaRow("4. בט״ו תקפ״ט", `מוצאי מעוברת, יום ב׳ מ-${rkhLtr("15")} שעות ו-${rkhLtr("589")} חלקים ומעלה — נדחה לג׳`, c.flags.betutakpat)}
        </tbody>
      </table>
      <div class="px-2 py-1.5 bg-slate-900/60 border-t border-slate-800 text-[9.5px] ${c.postponeDays > 0 ? "text-amber-200" : "text-emerald-300"}">
        ${c.postponeDays > 0
          ? `📌 <strong>סיכום הדחייה:</strong> ראש השנה נדחה ב-${c.postponeDays === 1 ? "יום אחד" : "יומיים"} (מיום ${RKH_DOW_SHORT[c.moladDow]} ליום ${RKH_DOW_SHORT[c.rhDow]}) — ${c.reasons.join(" + ")}.`
          : `✓ <strong>ללא דחייה:</strong> ראש השנה נקבע ביום המולד עצמו (יום ${RKH_DOW_SHORT[c.rhDow]}).`}
      </div>
    </div>

    ${window.hebcal && window.hebcal.HDate ? `
      <button id="btnJumpRkhRoshHashanah" type="button" class="w-full text-right px-2.5 py-1.5 rounded-lg bg-emerald-950/55 hover:bg-emerald-900/70 border border-emerald-500/35 text-emerald-200 hover:text-white text-[10px] font-semibold transition flex items-center justify-between gap-2 cursor-pointer">
        <span>🎺 קפוץ לא׳ בתשרי ${fmtHebrewYearLabel(hy)} (ראש השנה)</span>
        <span class="text-emerald-400 whitespace-nowrap">קפוץ ↵</span>
      </button>
    ` : ""}
  `;

  bodyEl.querySelector("#btnRkhCalPrevYr")?.addEventListener("click", () => {
    rambamCalYearOverride = Math.max(1, hy - 1);
    renderRambamKhPanel(true);
  });
  bodyEl.querySelector("#btnRkhCalNextYr")?.addEventListener("click", () => {
    rambamCalYearOverride = Math.min(9999, hy + 1);
    renderRambamKhPanel(true);
  });
  bodyEl.querySelectorAll(".rkh-cal-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.yr;
      rambamCalYearOverride = (v === "active") ? null : parseInt(v, 10);
      renderRambamKhPanel(true);
    });
  });
  bodyEl.querySelector("#btnJumpRkhRoshHashanah")?.addEventListener("click", () => {
    if (!window.hebcal || !window.hebcal.HDate) return;
    try {
      const g = new window.hebcal.HDate(1, 7, hy).greg();
      activeDate = new Date(g.getFullYear(), g.getMonth(), g.getDate());
      activeMinuteOfDay = 9 * 60;
      if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
      if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
        textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
      }
      if (typeof updateDateDisplay === "function") updateDateDisplay();
      if (typeof refreshActiveView === "function") refreshActiveView();
      if (typeof updateHalachicTable === "function") updateHalachicTable();
    } catch (e) {}
  });
}

function renderRambamKhPanel(force = false) {
  const acc = document.getElementById("rambamKhAccordion");
  const badgeEl = document.getElementById("rambamKhBadge");
  const bodyEl = document.getElementById("rambamKhBody");
  if (!bodyEl) return;

  syncRambamTabsUI();

  const target = resolveRambamTargetEvening();
  const calYrSig = rambamCalYearOverride !== null ? rambamCalYearOverride : getActiveHebrewYearForRambam();
  const upSig = (rambamKhTab === "concealment") ? (getRambamUpcomingNewMoon(activeDate)?.nmUtcMs || 0) : 0;
  const key = `${rambamKhTab}_${rambamKhMode}_${target.daysFromEpoch}_${calYrSig}_${upSig}_${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}`;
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

  if (rambamKhTab === "concealment") {
    renderRambamConcealmentTab(bodyEl);
  } else if (rambamKhTab === "calendar") {
    renderRambamCalendarTab(bodyEl);
  } else {
    renderRambamSightingTab(bodyEl, target, r);
  }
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

  document.querySelectorAll(".rambam-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      rambamKhTab = btn.dataset.rtab || "sighting";
      if (rambamKhTab === "calendar") rambamCalYearOverride = null;
      syncRambamTabsUI();
      renderRambamKhPanel(true);
    });
  });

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

  syncRambamTabsUI();
  renderRambamKhPanel(false);
}
