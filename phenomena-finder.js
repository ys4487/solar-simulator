/* =========================================================================
   phenomena-finder.js — מאתר תופעות שמיים קרובות ("מה קורה החודש?")
   • התקבצויות: ירח–כוכבי לכת, כוכב לכת–כוכב לכת, ירח–כוכבי אקליפטיקה בהירים וכימה
   • ניגודים של כוכבי לכת חיצוניים, מירב ריחוק של כוכב חמה ונוגה ושיא בהירות נוגה
   • מעברי צל של ירחי צדק הגליליאניים (איו, אירופה, גנימד, קליסטו) עם זיהוי נראות לילית
   • שיאי מטרות מטאורים עיקריים ואירועי סופר-מון (ירח מלא בפריגיאה)
   ========================================================================= */

const phenomenaScanCache = new Map();
let phenomenaSpanDays = 30;      // 30 | 90 | 365
let phenomenaFilterCat = "all";  // "all" | "conjunction" | "planetary" | "jup_shadow" | "sky"
let phenomenaUiInitialized = false;
let lastPhenomenaRenderedKey = "";

const PHEN_PLANETS_META = {
  Mercury: { id: "mercury", heb: "כוכב חמה", icon: "☿" },
  Venus:   { id: "venus",   heb: "נוגה",     icon: "♀" },
  Mars:    { id: "mars",    heb: "מאדים",    icon: "♂" },
  Jupiter: { id: "jupiter", heb: "צדק",      icon: "♃" },
  Saturn:  { id: "saturn",  heb: "שבתאי",    icon: "♄" },
  Uranus:  { id: "uranus",  heb: "אורנוס",   icon: "♅" },
  Neptune: { id: "neptune", heb: "נפטון",    icon: "♆" }
};

// כוכבי אקליפטיקה בולטים (J2000) לזיהוי התקבצויות מרשימות עם הירח
const PHEN_ECLIPTIC_STARS = [
  { id: "pleiades",  heb: "צביר כימה (M45)", raDeg: 56.75,   decDeg: 24.12 },
  { id: "aldebaran", heb: "אלדברן",          raDeg: 68.9801, decDeg: 16.5093 },
  { id: "regulus",   heb: "רגולוס",          raDeg: 152.093, decDeg: 11.9672 },
  { id: "spica",     heb: "ספיקה",           raDeg: 201.298, decDeg: -11.1614 },
  { id: "antares",   heb: "אנטארס",          raDeg: 247.352, decDeg: -26.4320 }
];

const PHEN_JUP_MOONS = [
  { key: "io",       heb: "איו" },
  { key: "europa",   heb: "אירופה" },
  { key: "ganymede", heb: "גנימד" },
  { key: "callisto", heb: "קליסטו" }
];

function phenGetUnitGeoVec(bodyName, utcMs) {
  const t = Astronomy.MakeTime(new Date(utcMs));
  const v = Astronomy.GeoVector(bodyName, t, true);
  const len = Math.max(1e-12, Math.hypot(v.x, v.y, v.z));
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function phenStarUnitVec(raDeg, decDeg) {
  const ra = raDeg * DEG_TO_RAD;
  const dec = decDeg * DEG_TO_RAD;
  return {
    x: Math.cos(dec) * Math.cos(ra),
    y: Math.cos(dec) * Math.sin(ra),
    z: Math.sin(dec)
  };
}

function phenAngleDeg(u, v) {
  const d = Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y + u.z * v.z));
  return Math.acos(d) * RAD_TO_DEG;
}

// חיפוש מינימום מקומי בשיטת חתך הזהב (Golden Section Search)
function phenRefineMinimum(fn, aMs, bMs, tolMs = 60000) {
  const phi = 0.6180339887498949;
  let a = aMs, b = bMs;
  let c = b - (b - a) * phi;
  let d = a + (b - a) * phi;
  let fc = fn(c), fd = fn(d);
  for (let iter = 0; iter < 18 && (b - a) > tolMs; iter++) {
    if (fc < fd) {
      b = d; d = c; fd = fc;
      c = b - (b - a) * phi;
      fc = fn(c);
    } else {
      a = c; c = d; fc = fd;
      d = a + (b - a) * phi;
      fd = fn(d);
    }
  }
  const mid = 0.5 * (a + b);
  return { ms: mid, val: fn(mid) };
}

// הערכת נראות מקומית בעיר הפעילה ברגע utcMs עבור גוף או קואורדינטות J2000
function phenEvalLocalVisibility(utcMs, bodyName, starRaDec, loc) {
  if (!loc || typeof Astronomy === "undefined") {
    return { altDeg: null, sunAltDeg: null, isVisibleNight: false, isAboveHorizon: false };
  }
  const observer = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));
  const t = Astronomy.MakeTime(new Date(utcMs));
  const sEq = Astronomy.Equator("Sun", t, observer, true, true);
  const sHor = Astronomy.Horizon(t, observer, sEq.ra, sEq.dec, "normal");

  let altDeg = -90;
  if (bodyName) {
    const eq = Astronomy.Equator(bodyName, t, observer, true, true);
    const hor = Astronomy.Horizon(t, observer, eq.ra, eq.dec, "normal");
    altDeg = hor.altitude;
  } else if (starRaDec) {
    const u = phenStarUnitVec(starRaDec.raDeg, starRaDec.decDeg);
    const vEqd = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(t), new Astronomy.Vector(u.x, u.y, u.z, t));
    const sp = Astronomy.SphereFromVector(vEqd);
    const hor = Astronomy.Horizon(t, observer, sp.lon / 15.0, sp.lat, "normal");
    altDeg = hor.altitude;
  }

  return {
    altDeg,
    sunAltDeg: sHor.altitude,
    isAboveHorizon: altDeg > 2.0,
    isVisibleNight: altDeg > 5.0 && sHor.altitude < -4.0
  };
}

// 1. סריקת התקבצויות: ירח–כוכב לכת, כוכב לכת–כוכב לכת, ירח–כוכב אקליפטיקה בהיר
function scanConjunctionPhenomena(startMs, endMs, loc) {
  const events = [];
  const stepMoonMs = 4 * 3600000;   // 4 שעות
  const stepPlanMs = 12 * 3600000;  // 12 שעות

  const moonPlanets = ["Venus", "Mars", "Jupiter", "Saturn", "Mercury"];
  const moonSamples = [];
  for (let ms = startMs; ms <= endMs; ms += stepMoonMs) {
    moonSamples.push({ ms, u: phenGetUnitGeoVec("Moon", ms) });
  }

  // א. ירח וכוכבי לכת
  moonPlanets.forEach(pName => {
    const seps = moonSamples.map(s => phenAngleDeg(s.u, phenGetUnitGeoVec(pName, s.ms)));
    for (let i = 1; i < seps.length - 1; i++) {
      if (seps[i] <= seps[i - 1] && seps[i] <= seps[i + 1] && seps[i] <= 6.2) {
        const ref = phenRefineMinimum(
          (tMs) => phenAngleDeg(phenGetUnitGeoVec("Moon", tMs), phenGetUnitGeoVec(pName, tMs)),
          moonSamples[i - 1].ms,
          moonSamples[i + 1].ms,
          60000
        );
        if (ref.val > 5.5) continue;
        const elong = Astronomy.Elongation(pName, new Date(ref.ms)).elongation;
        if (elong < 12.0) continue;

        const meta = PHEN_PLANETS_META[pName];
        const vis = phenEvalLocalVisibility(ref.ms, pName, null, loc);
        events.push({
          id: `conj_moon_${pName}_${Math.round(ref.ms / 3600000)}`,
          cat: "conjunction",
          subCat: "moon_planet",
          utcMs: ref.ms,
          icon: "🌙",
          title: `התקבצות הירח ו${meta.heb}`,
          badge: `הפרדה ${ref.val.toFixed(1)}°`,
          detail: `הירח חולף במרחק זוויתי של ${ref.val.toFixed(2)}° מ${meta.heb} (ריחוק מהשמש ${Math.round(elong)}°).`,
          targetType: "planet",
          targetId: meta.id,
          idealFovDeg: Math.max(4.5, Math.min(20, ref.val * 3.4 + 3.0)),
          vis
        });
      }
    }
  });

  // ב. ירח וכוכבי אקליפטיקה בהירים + כימה
  PHEN_ECLIPTIC_STARS.forEach(st => {
    const sUnit = phenStarUnitVec(st.raDeg, st.decDeg);
    const seps = moonSamples.map(s => phenAngleDeg(s.u, sUnit));
    for (let i = 1; i < seps.length - 1; i++) {
      if (seps[i] <= seps[i - 1] && seps[i] <= seps[i + 1] && seps[i] <= 4.2) {
        const ref = phenRefineMinimum(
          (tMs) => phenAngleDeg(phenGetUnitGeoVec("Moon", tMs), sUnit),
          moonSamples[i - 1].ms,
          moonSamples[i + 1].ms,
          60000
        );
        if (ref.val > 3.5) continue;
        const moonElong = Astronomy.Elongation("Moon", new Date(ref.ms)).elongation;
        if (moonElong < 15.0) continue;

        const vis = phenEvalLocalVisibility(ref.ms, "Moon", null, loc);
        events.push({
          id: `conj_moon_${st.id}_${Math.round(ref.ms / 3600000)}`,
          cat: "conjunction",
          subCat: "moon_star",
          utcMs: ref.ms,
          icon: "✨",
          title: `התקבצות הירח ו${st.heb}`,
          badge: `הפרדה ${ref.val.toFixed(1)}°`,
          detail: `מעבר קרוב של הירח ליד ${st.heb} במרחק ${ref.val.toFixed(2)}°.`,
          targetType: "moon",
          targetId: "moon",
          idealFovDeg: Math.max(4.5, Math.min(18, ref.val * 3.5 + 3.5)),
          vis
        });
      }
    }
  });

  // ג. שני כוכבי לכת
  const pList = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const pSeries = {};
  const pTimes = [];
  for (let ms = startMs; ms <= endMs; ms += stepPlanMs) pTimes.push(ms);
  pList.forEach(pName => {
    pSeries[pName] = pTimes.map(ms => phenGetUnitGeoVec(pName, ms));
  });

  for (let a = 0; a < pList.length; a++) {
    for (let b = a + 1; b < pList.length; b++) {
      const pA = pList[a], pB = pList[b];
      const seps = pTimes.map((_, idx) => phenAngleDeg(pSeries[pA][idx], pSeries[pB][idx]));
      for (let i = 1; i < seps.length - 1; i++) {
        if (seps[i] <= seps[i - 1] && seps[i] <= seps[i + 1] && seps[i] <= 5.2) {
          const ref = phenRefineMinimum(
            (tMs) => phenAngleDeg(phenGetUnitGeoVec(pA, tMs), phenGetUnitGeoVec(pB, tMs)),
            pTimes[i - 1],
            pTimes[i + 1],
            300000
          );
          if (ref.val > 4.5) continue;
          const elongA = Astronomy.Elongation(pA, new Date(ref.ms)).elongation;
          if (elongA < 10.0) continue;

          const mA = PHEN_PLANETS_META[pA], mB = PHEN_PLANETS_META[pB];
          const vis = phenEvalLocalVisibility(ref.ms, pA, null, loc);
          events.push({
            id: `conj_${pA}_${pB}_${Math.round(ref.ms / 86400000)}`,
            cat: "conjunction",
            subCat: "planet_planet",
            utcMs: ref.ms,
            icon: "🪐",
            title: `התקבצות ${mA.heb} ו${mB.heb}`,
            badge: `הפרדה ${ref.val.toFixed(2)}°`,
            detail: `${mA.heb} ו${mB.heb} נפגשים בשמיים במרחק ${ref.val.toFixed(2)}° בלבד (ריחוק מהשמש ${Math.round(elongA)}°).`,
            targetType: "planet",
            targetId: mA.id,
            idealFovDeg: Math.max(3.5, Math.min(18, ref.val * 3.8 + 2.5)),
            vis
          });
        }
      }
    }
  }

  return events;
}

// 2. סריקת ניגודים, מירב ריחוק ושיא בהירות נוגה
function scanPlanetaryMilestones(startMs, endMs, loc) {
  const events = [];
  const startDate = new Date(startMs);

  // א. ניגודים של כוכבי הלכת החיצוניים
  ["Mars", "Jupiter", "Saturn", "Uranus", "Neptune"].forEach(pName => {
    try {
      const opp = Astronomy.SearchRelativeLongitude(pName, 0, startDate);
      if (opp && opp.date) {
        const ms = opp.date.getTime();
        if (ms >= startMs && ms <= endMs) {
          const meta = PHEN_PLANETS_META[pName];
          const illum = Astronomy.Illumination(pName, opp);
          const geo = Astronomy.GeoVector(pName, opp, true);
          const distAU = Math.hypot(geo.x, geo.y, geo.z);
          const vis = phenEvalLocalVisibility(ms, pName, null, loc);
          events.push({
            id: `opp_${pName}_${Math.round(ms / 86400000)}`,
            cat: "planetary",
            utcMs: ms,
            icon: "🔭",
            title: `${meta.heb} בניגוד (Opposition)`,
            badge: `בהירות ${illum.mag.toFixed(1)}`,
            detail: `${meta.heb} בקרבה שנתית מרבית לכדוה״א (${distAU.toFixed(2)} AU) — זורח בשקיעה ונראה כל הלילה.`,
            targetType: "planet",
            targetId: meta.id,
            idealFovDeg: pName === "Jupiter" ? 0.045 : (pName === "Saturn" ? 0.025 : 0.05),
            vis
          });
        }
      }
    } catch (e) {}
  });

  // ב. מירב ריחוק מהשמש (כוכב חמה ונוגה)
  ["Mercury", "Venus"].forEach(pName => {
    let cursor = new Date(startMs);
    for (let guard = 0; guard < 8; guard++) {
      try {
        const el = Astronomy.SearchMaxElongation(pName, cursor);
        if (!el || !el.time || !el.time.date) break;
        const ms = el.time.date.getTime();
        if (ms > endMs) break;
        if (ms >= startMs) {
          const meta = PHEN_PLANETS_META[pName];
          const isEvening = el.visibility === "evening";
          const skySide = isEvening ? "שמי ערב (מערב)" : "שמי בוקר (מזרח)";
          const illum = Astronomy.Illumination(pName, el.time);
          const vis = phenEvalLocalVisibility(ms, pName, null, loc);
          events.push({
            id: `elong_${pName}_${Math.round(ms / 86400000)}`,
            cat: "planetary",
            utcMs: ms,
            icon: isEvening ? "🌇" : "🌅",
            title: `מירב ריחוק ל${meta.heb} (${el.elongation.toFixed(1)}°)`,
            badge: skySide,
            detail: `הזדמנות הצפייה הטובה ביותר ב${meta.heb} ב${skySide} • בהירות ${illum.mag.toFixed(1)}.`,
            targetType: "planet",
            targetId: meta.id,
            idealFovDeg: 18,
            vis
          });
        }
        cursor = new Date(ms + 25 * 86400000);
      } catch (e) {
        break;
      }
    }
  });

  // ג. שיא בהירות של נוגה
  try {
    const peakV = Astronomy.SearchPeakMagnitude("Venus", startDate);
    if (peakV && peakV.time && peakV.time.date) {
      const ms = peakV.time.date.getTime();
      if (ms >= startMs && ms <= endMs) {
        const vis = phenEvalLocalVisibility(ms, "Venus", null, loc);
        events.push({
          id: `peak_venus_${Math.round(ms / 86400000)}`,
          cat: "planetary",
          utcMs: ms,
          icon: "💎",
          title: "נוגה בשיא בהירותה",
          badge: `בהירות ${peakV.mag.toFixed(2)}`,
          detail: `נוגה מגיעה לעוצמת האור המרבית שלה בשמיים (${peakV.mag.toFixed(2)}) — חרמש גדול ובוהק בטלסקופ.`,
          targetType: "planet",
          targetId: "venus",
          idealFovDeg: 0.04,
          vis
        });
      }
    }
  } catch (e) {}

  return events;
}

// 3. סריקת מעברי צל של 4 ירחי צדק הגליליאניים (איו, אירופה, גנימד, קליסטו)
function scanJupiterShadowTransits(startMs, endMs, loc) {
  if (typeof Astronomy.JupiterMoons !== "function") return [];

  // תמיד מוגבל לכל היותר ל-30 יום קרובים כדי לשמור על מהירות גבוהה ורשימה ממוקדת
  const jupEndMs = Math.min(endMs, startMs + 30 * 86400000);
  const R_JUP_AU = 71492.0 / 149597870.7; // 0.00047789 AU

  // בדיקה ראשונית אם צדק בכלל רחוק מהשמש בתקופה זו (אילונגציה > 18°)
  const midElong = Astronomy.Elongation("Jupiter", new Date(0.5 * (startMs + jupEndMs))).elongation;
  if (midElong < 16.0) return [];

  const evalMoonShadowDist = (utcMs, moonKey) => {
    const tNow = Astronomy.MakeTime(new Date(utcMs));
    const jHelio = Astronomy.HelioVector("Jupiter", tNow);
    const jLen = Math.max(1e-9, Math.hypot(jHelio.x, jHelio.y, jHelio.z));
    // יחידת כיוון מצדק אל השמש
    const sx = -jHelio.x / jLen, sy = -jHelio.y / jLen, sz = -jHelio.z / jLen;

    const jGeo = Astronomy.GeoVector("Jupiter", tNow, true);
    const distEJ = Math.hypot(jGeo.x, jGeo.y, jGeo.z);
    const lightMs = distEJ * 499.004784 * 1000.0;
    const jm = Astronomy.JupiterMoons(new Date(utcMs - lightMs));
    const m = jm && jm[moonKey];
    if (!m) return { proj: -1, rPerp: 999 };

    const proj = m.x * sx + m.y * sy + m.z * sz;
    const rx = m.x - proj * sx;
    const ry = m.y - proj * sy;
    const rz = m.z - proj * sz;
    return { proj, rPerp: Math.hypot(rx, ry, rz) };
  };

  // סריקה כל 30 דקות (עד 1,440 דגימות — כ-4 מ״ש)
  const stepMs = 30 * 60000;
  const times = [];
  const samples = { io: [], europa: [], ganymede: [], callisto: [] };

  for (let ms = startMs; ms <= jupEndMs; ms += stepMs) {
    const tNow = Astronomy.MakeTime(new Date(ms));
    const jHelio = Astronomy.HelioVector("Jupiter", tNow);
    const jLen = Math.max(1e-9, Math.hypot(jHelio.x, jHelio.y, jHelio.z));
    const sx = -jHelio.x / jLen, sy = -jHelio.y / jLen, sz = -jHelio.z / jLen;

    const jGeo = Astronomy.GeoVector("Jupiter", tNow, true);
    const lightMs = Math.hypot(jGeo.x, jGeo.y, jGeo.z) * 499.004784 * 1000.0;
    const jm = Astronomy.JupiterMoons(new Date(ms - lightMs));

    times.push(ms);
    for (let k = 0; k < PHEN_JUP_MOONS.length; k++) {
      const mk = PHEN_JUP_MOONS[k].key;
      const m = jm && jm[mk];
      if (!m) {
        samples[mk].push({ proj: -1, rPerp: 999 });
      } else {
        const proj = m.x * sx + m.y * sy + m.z * sz;
        const rPerp = Math.hypot(m.x - proj * sx, m.y - proj * sy, m.z - proj * sz);
        samples[mk].push({ proj, rPerp });
      }
    }
  }

  const allTransits = [];
  PHEN_JUP_MOONS.forEach(mObj => {
    const arr = samples[mObj.key];
    for (let i = 1; i < arr.length - 1; i++) {
      if (arr[i].proj > 0 && arr[i].rPerp <= arr[i - 1].rPerp && arr[i].rPerp <= arr[i + 1].rPerp && arr[i].rPerp < R_JUP_AU * 1.12) {
        const ref = phenRefineMinimum(
          (tMs) => {
            const d = evalMoonShadowDist(tMs, mObj.key);
            return d.proj > 0 ? d.rPerp : (R_JUP_AU * 10 + d.rPerp);
          },
          times[i - 1],
          times[i + 1],
          60000
        );
        const checkMid = evalMoonShadowDist(ref.ms, mObj.key);
        if (checkMid.proj <= 0 || checkMid.rPerp >= R_JUP_AU * 0.985) continue;

        // הערכת משך מעבר הצל (סריקה עדינה קדימה ואחורה מרגע האמצע)
        let ingressMs = ref.ms, egressMs = ref.ms;
        for (let dt = 5; dt <= 180; dt += 5) {
          if (evalMoonShadowDist(ref.ms - dt * 60000, mObj.key).rPerp < R_JUP_AU) ingressMs = ref.ms - dt * 60000;
          else break;
        }
        for (let dt = 5; dt <= 180; dt += 5) {
          if (evalMoonShadowDist(ref.ms + dt * 60000, mObj.key).rPerp < R_JUP_AU) egressMs = ref.ms + dt * 60000;
          else break;
        }
        const durMin = Math.max(20, Math.round((egressMs - ingressMs) / 60000));
        const durH = Math.floor(durMin / 60), durM = durMin % 60;
        const durText = durH > 0 ? `${durH} ש׳ ${String(durM).padStart(2, "0")} דק׳` : `${durM} דק׳`;

        const vis = phenEvalLocalVisibility(ref.ms, "Jupiter", null, loc);
        allTransits.push({
          id: `jup_sh_${mObj.key}_${Math.round(ref.ms / 3600000)}`,
          cat: "jup_shadow",
          utcMs: ref.ms,
          icon: "⚫",
          title: `מעבר צל של ${mObj.heb} על פני צדק`,
          badge: `משך ~${durText}`,
          detail: `צילו השחור של ${mObj.heb} חוצה את ענני צדק (שלא בניגוד, הירח עצמו נראה בצד בעוד צילו מוטל במרכז צדק).`,
          targetType: "planet",
          targetId: "jupiter",
          idealFovDeg: 0.022,
          vis
        });
      }
    }
  });

  // תעדוף מעברים הנראים בלילה מעיר המשתמש (ואם אין, שמירת הקרובים ביותר)
  allTransits.sort((a, b) => a.utcMs - b.utcMs);
  const nightVisible = allTransits.filter(e => e.vis && e.vis.isVisibleNight);
  if (nightVisible.length >= 6) return nightVisible.slice(0, 12);
  const picked = [...nightVisible];
  for (let i = 0; i < allTransits.length && picked.length < 8; i++) {
    if (!picked.includes(allTransits[i])) picked.push(allTransits[i]);
  }
  return picked;
}

// 4. שיאי מטרות מטאורים עיקריים + סופר-מון / פריגיאת ירח
function scanSkyAndMoonEvents(startMs, endMs, loc) {
  const events = [];
  const spanDays = Math.max(1, (endMs - startMs) / 86400000);
  const startDate = new Date(startMs);

  // א. שיאי מטרות מטאורים עיקריים (ZHR >= 15) דרך אורך השמש האקליפטי
  if (typeof StellariumMeteors !== "undefined" && Array.isArray(StellariumMeteors.SHOWERS) && typeof Astronomy.SearchSunLongitude === "function") {
    StellariumMeteors.SHOWERS.forEach(sh => {
      if (sh.isAnthelion) return;
      let peakZhr = sh.zhr > 0 ? sh.zhr : 0;
      if (peakZhr === 0 && sh.var) {
        const nums = sh.var.match(/\d+/g);
        if (nums && nums.length) peakZhr = Math.max(...nums.map(Number));
      }
      if (peakZhr < 15) return;

      try {
        const hit = Astronomy.SearchSunLongitude(sh.peak, startDate, Math.min(370, spanDays + 1));
        if (hit && hit.date) {
          const ms = hit.date.getTime();
          if (ms >= startMs && ms <= endMs) {
            const vis = phenEvalLocalVisibility(ms, null, { raDeg: sh.ra, decDeg: sh.dec }, loc);
            const moonIllum = Astronomy.Illumination("Moon", hit);
            const moonPct = Math.round(moonIllum.phase_fraction * 100);
            events.push({
              id: `meteor_${sh.id}_${Math.round(ms / 86400000)}`,
              cat: "sky",
              utcMs: ms,
              icon: "🌠",
              title: `שיא מטר ${sh.heb}`,
              badge: `עד ~${peakZhr} מטאורים/ש׳`,
              detail: `שיא הפעילות השנתי של מטר ${sh.heb} (מקור: ${sh.parent}) • הארת הירח: ${moonPct}%.`,
              targetType: "meteor",
              targetId: sh.id,
              raDeg: sh.ra,
              decDeg: sh.dec,
              idealFovDeg: 55,
              vis
            });
          }
        }
      } catch (e) {}
    });
  }

  // ב. סופר-מון (ירח מלא בפריגיאה) או פריגיאת ירח קרובה במיוחד
  if (typeof Astronomy.SearchLunarApsis === "function") {
    try {
      let apsis = Astronomy.SearchLunarApsis(startDate);
      let guard = 0;
      while (apsis && apsis.time && apsis.time.date && apsis.time.date.getTime() <= endMs && guard < 30) {
        const ms = apsis.time.date.getTime();
        if (ms >= startMs && apsis.kind === 0) { // 0 = Perigee (פריגיאה)
          const phaseDeg = Astronomy.MoonPhase(apsis.time);
          const distFromFull = Math.abs(phaseDeg - 180);
          const distFromNew = Math.min(phaseDeg, 360 - phaseDeg);
          const distKm = Math.round(apsis.dist_km);

          if (distFromFull <= 22) {
            // איתור רגע הירח המלא המדויק הסמוך לפריגיאה
            const fullRes = Astronomy.SearchMoonPhase(180, new Date(ms - 2.5 * 86400000), 5);
            const evMs = (fullRes && fullRes.date) ? fullRes.date.getTime() : ms;
            if (evMs >= startMs && evMs <= endMs) {
              const vis = phenEvalLocalVisibility(evMs, "Moon", null, loc);
              events.push({
                id: `supermoon_${Math.round(evMs / 86400000)}`,
                cat: "sky",
                utcMs: evMs,
                icon: "🌕",
                title: "סופר-מון (ירח מלא בפריגיאה)",
                badge: `${distKm.toLocaleString()} ק״מ`,
                detail: `ירח מלא בסמיכות לנקודה הקרובה ביותר לכדוה״א — נראה גדול ובהיר מהרגיל.`,
                targetType: "moon",
                targetId: "moon",
                idealFovDeg: 2.2,
                vis
              });
            }
          } else if (spanDays <= 45 && distFromNew > 20) {
            const vis = phenEvalLocalVisibility(ms, "Moon", null, loc);
            events.push({
              id: `perigee_${Math.round(ms / 86400000)}`,
              cat: "sky",
              utcMs: ms,
              icon: "🌙",
              title: "הירח בפריגיאה (שיא קרבה חודשי)",
              badge: `${distKm.toLocaleString()} ק״מ`,
              detail: `הירח מגיע למרחק המינימלי שלו מכדור הארץ במחזור הנוכחי (${distKm.toLocaleString()} ק״מ).`,
              targetType: "moon",
              targetId: "moon",
              idealFovDeg: 2.2,
              vis
            });
          }
        }
        apsis = Astronomy.NextLunarApsis(apsis);
        guard++;
      }
    } catch (e) {}
  }

  return events;
}

function getPhenomenaForWindow(baseDate, spanDays, locKey) {
  if (typeof Astronomy === "undefined") return [];
  const loc = LOCATIONS[locKey] || LOCATIONS.jerusalem;
  const y = baseDate.getFullYear(), m = baseDate.getMonth(), d = baseDate.getDate();
  const tz = getLocationTimezone(locKey, baseDate);
  const startMs = Date.UTC(y, m, d, 0, 0, 0) - tz * 3600000;
  const endMs = startMs + spanDays * 86400000;

  const cacheKey = `${y}-${m}-${d}_${spanDays}_${locKey}_${loc.lat.toFixed(3)}_${loc.lon.toFixed(3)}`;
  const hit = phenomenaScanCache.get(cacheKey);
  if (hit) return hit;

  const all = [
    ...scanConjunctionPhenomena(startMs, endMs, loc),
    ...scanPlanetaryMilestones(startMs, endMs, loc),
    ...scanJupiterShadowTransits(startMs, endMs, loc),
    ...scanSkyAndMoonEvents(startMs, endMs, loc)
  ];
  all.sort((a, b) => a.utcMs - b.utcMs);

  if (phenomenaScanCache.size > 30) phenomenaScanCache.clear();
  phenomenaScanCache.set(cacheKey, all);
  return all;
}

// =========================================================================
// 5. קפיצה חכמה מהתופעה לתצוגה האופטימלית (מבט אופק עם זום מותאם או חלל 3D)
// =========================================================================
function jumpToPhenomenonEvent(ev) {
  if (!ev) return;

  const locDt = utcMsToLocationDateAndMin(ev.utcMs, activeLocationKey);
  activeDate = new Date(locDt.date.getTime());
  activeMinuteOfDay = locDt.minuteOfDay;
  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  // מיקוד על העצם המתאים: אם מעל האופק בעירך -> מבט אופק 3D עם זום מותאם; אחרת -> מבט חלל 3D ממוקד על העצם
  const openInHorizon = Boolean(ev.vis && ev.vis.isAboveHorizon);

  if (typeof toggleDrawer === "function") toggleDrawer(false);

  if (openInHorizon) {
    if (typeof switchView === "function") switchView("horizon");
    if (typeof refreshActiveView === "function") refreshActiveView();

    if (isGroundMode) {
      let trackedMesh = null;
      let selObj = null;

      if (ev.targetType === "moon" && threeMoonMesh) {
        trackedMesh = threeMoonMesh;
      } else if (ev.targetType === "planet") {
        const pObj = threePlanets.find(p => p.data.id === ev.targetId);
        if (pObj) trackedMesh = pObj.mesh;
      } else if (ev.targetType === "meteor" && typeof meteorRadiantObjects !== "undefined") {
        if (typeof setMeteorShowersVisible === "function") setMeteorShowersVisible(true);
        const cbM = document.getElementById("chkMeteorShowers");
        if (cbM) cbM.checked = true;
        selObj = meteorRadiantObjects.find(r => r.meteorData && r.meteorData.id === ev.targetId) || null;
      }

      if (trackedMesh) {
        groundTrackedTarget = trackedMesh;
        groundSelectedStar = null;
        groundTargetDir = null;
        isGroundLockActive = true;
      } else if (selObj) {
        groundSelectedStar = selObj;
        groundTrackedTarget = null;
        groundTargetDir = null;
        isGroundLockActive = true;
      }

      if (typeof ev.idealFovDeg === "number" && ev.idealFovDeg > 0) {
        if (typeof focusAndZoomGroundTarget === "function") {
          focusAndZoomGroundTarget(ev.idealFovDeg);
        } else {
          isAutoZoomTransition = true;
          groundTargetFov = Math.max(0.008, Math.min(typeof getMaxHorizonFov === "function" ? getMaxHorizonFov() : 58, ev.idealFovDeg));
        }
      }
      if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    }
  } else {
    if (typeof switchView === "function" && activeView !== "solar") switchView("solar");
    if (typeof refreshActiveView === "function") refreshActiveView();

    let focusMesh = null;
    if (ev.targetType === "moon" && threeMoonMesh) focusMesh = threeMoonMesh;
    else if (ev.targetType === "planet") {
      const pObj = threePlanets.find(p => p.data.id === ev.targetId);
      if (pObj) focusMesh = pObj.mesh;
    }
    if (focusMesh && typeof focusOnObject === "function") {
      focusOnObject(focusMesh);
    }
  }

  if (typeof updateHalachicTable === "function") updateHalachicTable();
}

// =========================================================================
// 6. רינדור וניהול ממשק "מה קורה החודש?" בתוך לוח הבקרה
// =========================================================================
function renderPhenomenaList(force = false) {
  const acc = document.getElementById("phenomenaAccordion");
  const listEl = document.getElementById("phenomenaListContainer");
  const badgeEl = document.getElementById("phenomenaCountBadge");
  if (!listEl) return;

  // חישוב עצלן: לא מריץ סריקה כל עוד האקורדיון סגור (אפס השפעה על זמן עליית האתר)
  if (!force && acc && !acc.open) return;

  if (typeof Astronomy === "undefined") {
    listEl.innerHTML = `<div class="text-[11px] text-amber-300 text-center py-3">מנוע החישוב האסטרונומי אינו זמין במצב אופליין.</div>`;
    return;
  }

  const key = `${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${phenomenaSpanDays}_${phenomenaFilterCat}_${activeLocationKey}`;
  if (!force && key === lastPhenomenaRenderedKey) return;
  lastPhenomenaRenderedKey = key;

  const events = getPhenomenaForWindow(activeDate, phenomenaSpanDays, activeLocationKey);
  const filtered = events.filter(ev => phenomenaFilterCat === "all" || ev.cat === phenomenaFilterCat);

  if (badgeEl) {
    badgeEl.textContent = `${filtered.length} תופעות`;
  }

  if (!filtered.length) {
    listEl.innerHTML = `<div class="text-[11px] text-slate-400 text-center py-3">לא נמצאו תופעות בקטגוריה זו בטווח ${phenomenaSpanDays} הימים הקרובים — נסה להרחיב ל-90 יום או שנה.</div>`;
    return;
  }

  const monthsHeb = [
    "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
    "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
  ];
  const loc = LOCATIONS[activeLocationKey];
  const locName = loc ? loc.name : "עירך";

  listEl.innerHTML = "";
  const frag = document.createDocumentFragment();

  filtered.forEach(ev => {
    const locDt = utcMsToLocationDateAndMin(ev.utcMs, activeLocationKey);
    const dStr = `${locDt.date.getDate()} ב${monthsHeb[locDt.date.getMonth()]}`;
    const ySuffix = locDt.date.getFullYear() !== activeDate.getFullYear() ? ` ${locDt.date.getFullYear()}` : "";
    let hebStr = "";
    if (window.hebcal && window.hebcal.HDate) {
      try { hebStr = new window.hebcal.HDate(locDt.date).renderGematriya(true); } catch (e) {}
    }

    let visBadge = "";
    if (ev.vis) {
      if (ev.vis.isVisibleNight) {
        visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-500/45 whitespace-nowrap">✓ נראה בלילה ב${locName}</span>`;
      } else if (ev.vis.isAboveHorizon) {
        visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-sky-950/80 text-sky-300 border border-sky-500/35 whitespace-nowrap">מעל האופק (${Math.round(ev.vis.altDeg)}°)</span>`;
      } else {
        visBadge = `<span class="px-1.5 py-0.5 rounded text-[9px] bg-slate-900 text-slate-500 border border-slate-800 whitespace-nowrap">מתחת לאופק בשיא</span>`;
      }
    }

    const catStyle = ev.cat === "jup_shadow"
      ? "border-amber-500/35 hover:bg-amber-950/45"
      : (ev.cat === "planetary"
        ? "border-sky-500/35 hover:bg-sky-950/45"
        : (ev.cat === "sky"
          ? "border-purple-500/35 hover:bg-purple-950/45"
          : "border-emerald-500/30 hover:bg-emerald-950/40"));

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `w-full text-right p-2 rounded-lg bg-slate-950/75 border ${catStyle} transition cursor-pointer space-y-1`;
    btn.innerHTML = `
      <div class="flex items-center justify-between gap-1.5">
        <span class="text-[11px] font-bold text-slate-100 truncate">${ev.icon} ${ev.title}</span>
        <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-900 text-amber-300 border border-slate-700/80 whitespace-nowrap shrink-0">${ev.badge}</span>
      </div>
      <div class="text-[10px] text-slate-400 leading-snug">${ev.detail}</div>
      <div class="flex flex-wrap items-center justify-between gap-1 pt-0.5 text-[10px]">
        <span class="text-slate-300">${dStr}${ySuffix}${hebStr ? ` (${hebStr})` : ""} • <span dir="ltr" class="font-sci-fi text-sky-300">${formatTime(locDt.minuteOfDay, false)}</span></span>
        ${visBadge}
      </div>
    `;
    btn.addEventListener("click", () => jumpToPhenomenonEvent(ev));
    frag.appendChild(btn);
  });

  listEl.appendChild(frag);
}

function initPhenomenaUI() {
  if (phenomenaUiInitialized) return;
  const acc = document.getElementById("phenomenaAccordion");
  if (!acc) return;
  phenomenaUiInitialized = true;

  acc.addEventListener("toggle", () => {
    if (acc.open) renderPhenomenaList(false);
  });

  document.querySelectorAll(".phenomena-span-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      phenomenaSpanDays = parseInt(btn.dataset.days, 10) || 30;
      document.querySelectorAll(".phenomena-span-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-amber-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderPhenomenaList(true);
    });
  });

  document.querySelectorAll(".phenomena-cat-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      phenomenaFilterCat = btn.dataset.cat || "all";
      document.querySelectorAll(".phenomena-cat-btn").forEach(b => {
        const on = (b === btn);
        b.classList.toggle("bg-sky-600", on);
        b.classList.toggle("text-white", on);
        b.classList.toggle("font-bold", on);
        b.classList.toggle("text-slate-300", !on);
        b.classList.toggle("font-semibold", !on);
      });
      renderPhenomenaList(true);
    });
  });
}
