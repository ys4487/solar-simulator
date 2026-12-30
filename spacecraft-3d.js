/* =========================================================================
   spacecraft-3d.js — חלליות היסטוריות ופעילות במערכת השמש ב-3D
   • וויאג׳ר 1 (Voyager 1) — מעבר צדק ושבתאי → חלל בין-כוכבי (~172 AU)
   • וויאג׳ר 2 (Voyager 2) — הסיור הגדול (צדק, שבתאי, אורנוס, נפטון) → חלל בין-כוכבי (~144 AU)
   • ניו הורייזונס (New Horizons) — צדק, פלוטו-כארון וארוקות׳ → חגורת קויפר (~66 AU)
   • פארקר סולאר פרוב (Parker Solar Probe) — צלילות לעטרת השמש (9.86 R☉, ~192 ק״מ/שנ׳)
   • טלסקופ החלל ג׳יימס ווב (JWST) — מסלול הילה סביב נקודת לגראנז׳ L2 (1.5M ק״מ מכדוה״א)
   • ג׳ונו (Juno) — מסלול קוטבי אליפטי סביב כוכב הלכת צדק
   ========================================================================= */

const SC_AU_KM = 149597870.7;
const SC_J2000_JD = 2451545.0;

let showSpacecraft3D = true;
let showSpacecraftOrbits3D = false;
let spacecraftRootGroup = null;
let spacecraftList = [];
let spacecraftInitialized = false;
let spacecraftLastScaleMode = null;
let spacecraftGlowTexture = null;
let spacecraftUiInitialized = false;
let lastSpacecraftPanelKey = "";

function scDateToJd(y, m, d, h = 0) {
  return (Date.UTC(y, m - 1, d, h, 0, 0) / 86400000.0) + 2440587.5;
}

function scEclSphToThree(rAU, lonDeg, latDeg) {
  const lon = lonDeg * DEG_TO_RAD;
  const lat = latDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    rAU * Math.cos(lat) * Math.cos(lon),
    rAU * Math.sin(lat),
    -rAU * Math.cos(lat) * Math.sin(lon)
  );
}

function scThreeToEclSph(v) {
  const r = Math.max(1e-9, v.length());
  const latDeg = Math.asin(Math.max(-1, Math.min(1, v.y / r))) * RAD_TO_DEG;
  const lonDeg = ((Math.atan2(-v.z, v.x) * RAD_TO_DEG) % 360 + 360) % 360;
  return { r, lonDeg, latDeg };
}

function scHelioBodyAtJd(bodyName, jd) {
  const utcD = new Date((jd - 2440587.5) * 86400000.0);
  if (typeof Astronomy !== "undefined" && typeof Astronomy.HelioVector === "function" && typeof astroEqjToThreeEcliptic === "function") {
    try {
      return astroEqjToThreeEcliptic(Astronomy.HelioVector(bodyName, utcD));
    } catch (e) {}
  }
  const pMap = {
    Earth:   { a: 1.0,    L0: 100.46, n: 0.98560767 },
    Jupiter: { a: 5.204,  L0: 34.35,  n: 0.08309121 },
    Saturn:  { a: 9.582,  L0: 50.08,  n: 0.03345965 },
    Uranus:  { a: 19.218, L0: 314.06, n: 0.01173129 },
    Neptune: { a: 30.110, L0: 304.35, n: 0.00598103 },
    Pluto:   { a: 39.48,  L0: 238.93, n: 0.003978 }
  };
  const cfg = pMap[bodyName] || pMap.Earth;
  const lon = ((cfg.L0 + cfg.n * (jd - SC_J2000_JD)) % 360 + 360) % 360;
  return scEclSphToThree(cfg.a, lon, 0);
}

function scPolarArcLerp(p0, p1, f) {
  const s0 = scThreeToEclSph(p0);
  const s1 = scThreeToEclSph(p1);
  let dLon = ((s1.lonDeg - s0.lonDeg) % 360 + 360) % 360;
  if (dLon > 320) dLon -= 360;
  const t = Math.max(0, Math.min(1, f));
  const r = s0.r + (s1.r - s0.r) * Math.pow(t, 0.88);
  const lon = s0.lonDeg + dLon * t;
  const lat = s0.latDeg + (s1.latDeg - s0.latDeg) * t;
  return scEclSphToThree(r, lon, lat);
}

const SPACECRAFT_CATALOG = [
  {
    id: "voyager1",
    heb: "וויאג׳ר 1",
    eng: "Voyager 1",
    agency: "NASA / JPL",
    icon: "🛰️",
    color: 0x38bdf8,
    accentHex: "#38bdf8",
    modelType: "dish",
    launchJd: scDateToJd(1977, 9, 5, 12),
    launchHeb: "5 בספטמבר 1977",
    kind: "escape",
    anchors: [
      { jd: scDateToJd(1977, 9, 5, 12),   body: "Earth",   label: "שיגור" },
      { jd: scDateToJd(1979, 3, 5, 12),   body: "Jupiter", label: "יעף צדק" },
      { jd: scDateToJd(1980, 11, 12, 23), body: "Saturn",  label: "יעף שבתאי וטיטאן" }
    ],
    escapeRefJd: scDateToJd(2012, 8, 25, 0),
    escapeRefAu: 121.6,
    escapeAuPerYear: 3.571,
    escapeLonDeg: 254.9,
    escapeLatDeg: 34.9,
    heliopauseJd: scDateToJd(2012, 8, 25, 0),
    milestones: "צדק (1979) ← שבתאי (1980) ← הליופאוזה (2012)",
    note: "העצם מעשה ידי אדם הרחוק ביותר מכדור הארץ — משדרת נתונים מהחלל הבין-כוכבי"
  },
  {
    id: "voyager2",
    heb: "וויאג׳ר 2",
    eng: "Voyager 2",
    agency: "NASA / JPL",
    icon: "🛰️",
    color: 0x22d3ee,
    accentHex: "#22d3ee",
    modelType: "dish",
    launchJd: scDateToJd(1977, 8, 20, 14),
    launchHeb: "20 באוגוסט 1977",
    kind: "escape",
    anchors: [
      { jd: scDateToJd(1977, 8, 20, 14), body: "Earth",   label: "שיגור" },
      { jd: scDateToJd(1979, 7, 9, 22),  body: "Jupiter", label: "יעף צדק" },
      { jd: scDateToJd(1981, 8, 26, 3),  body: "Saturn",  label: "יעף שבתאי" },
      { jd: scDateToJd(1986, 1, 24, 18), body: "Uranus",  label: "יעף אורנוס" },
      { jd: scDateToJd(1989, 8, 25, 4),  body: "Neptune", label: "יעף נפטון וטריטון" }
    ],
    escapeRefJd: scDateToJd(2018, 11, 5, 0),
    escapeRefAu: 119.0,
    escapeAuPerYear: 3.24,
    escapeLonDeg: 289.2,
    escapeLatDeg: -48.0,
    heliopauseJd: scDateToJd(2018, 11, 5, 0),
    milestones: "צדק (1979) ← שבתאי (1981) ← אורנוס (1986) ← נפטון (1989)",
    note: "החללית היחידה בהיסטוריה שביקרה בכל ארבעת ענקי הגז והקרח (הסיור הגדול)"
  },
  {
    id: "newhorizons",
    heb: "ניו הורייזונס",
    eng: "New Horizons",
    agency: "NASA / JHUAPL",
    icon: "🛰️",
    color: 0xa855f7,
    accentHex: "#c084fc",
    modelType: "dish",
    launchJd: scDateToJd(2006, 1, 19, 19),
    launchHeb: "19 בינואר 2006",
    kind: "escape",
    anchors: [
      { jd: scDateToJd(2006, 1, 19, 19), body: "Earth",   label: "שיגור" },
      { jd: scDateToJd(2007, 2, 28, 5),  body: "Jupiter", label: "יעף צדק" },
      { jd: scDateToJd(2015, 7, 14, 12), body: "Pluto",   label: "יעף פלוטו וכארון" },
      { jd: scDateToJd(2019, 1, 1, 5),   sph: { r: 43.25, lon: 291.7, lat: 2.1 }, label: "יעף ארוקות׳ (KBO)" }
    ],
    escapeRefJd: scDateToJd(2019, 1, 1, 5),
    escapeRefAu: 43.25,
    escapeAuPerYear: 2.87,
    escapeLonDeg: 292.0,
    escapeLatDeg: 2.0,
    milestones: "צדק (2007) ← פלוטו (2015) ← ארוקות׳ (2019) ← חגורת קויפר",
    note: "חשפה לראשונה את פני השטח של פלוטו וכארון וחוקרת את מעמקי חגורת קויפר"
  },
  {
    id: "parker",
    heb: "פארקר סולאר פרוב",
    eng: "Parker Solar Probe",
    agency: "NASA / JHUAPL",
    icon: "☀️",
    color: 0xf97316,
    accentHex: "#fb923c",
    modelType: "parker",
    launchJd: scDateToJd(2018, 8, 12, 7),
    launchHeb: "12 באוגוסט 2018",
    kind: "parker",
    finalEpochTpJd: scDateToJd(2024, 12, 24, 12),
    finalPeriodDays: 88.43,
    finalQ: 0.0459,
    finalA: 0.3880,
    incDeg: 3.4,
    omegaNodeDeg: 280.0,
    argPeriDeg: 184.0,
    milestones: "7 יעפי נוגה (2018–2024) ← צלילת שיא לעטרת השמש (24.12.2024)",
    note: "העצם המהיר ביותר שבנה האדם (~192 ק״מ/שנ׳ בפריהליון) — נוגעת ישירות בעטרת השמש"
  },
  {
    id: "jwst",
    heb: "ג׳יימס ווב (JWST)",
    eng: "James Webb Space Telescope",
    agency: "NASA / ESA / CSA",
    icon: "🔭",
    color: 0xfbbf24,
    accentHex: "#fbbf24",
    modelType: "jwst",
    launchJd: scDateToJd(2021, 12, 25, 12),
    arrivalJd: scDateToJd(2022, 1, 24, 19),
    launchHeb: "25 בדצמבר 2021",
    kind: "l2",
    milestones: "שיגור (25.12.2021) ← הגעה לנקודת L2 (24.01.2022)",
    note: "טלסקופ האינפרה-אדום הגדול בחלל; מקיף את נקודת לגראנז׳ L2 במרחק 1.5 מיליון ק״מ מכדוה״א"
  },
  {
    id: "juno",
    heb: "ג׳ונו (Juno)",
    eng: "Juno",
    agency: "NASA / JPL",
    icon: "🪐",
    color: 0x34d399,
    accentHex: "#34d399",
    modelType: "juno",
    launchJd: scDateToJd(2011, 8, 5, 16),
    earthFlybyJd: scDateToJd(2013, 10, 9, 19),
    arrivalJd: scDateToJd(2016, 7, 4, 4),
    launchHeb: "5 באוגוסט 2011",
    kind: "jupiter_orbiter",
    milestones: "שיגור (2011) ← מקלעת כדוה״א (2013) ← כניסה למסלול סביב צדק (4.7.2016)",
    note: "חוקרת את ליבת צדק, סופות הקטבים וירחי גלילאו ממסלול קוטבי אליפטי"
  }
];

const SPACECRAFT_MILESTONE_JUMPS = {
  voyager1_saturn:    { scId: "voyager1",    y: 1980, m: 11, d: 12, h: 23, realScale: false },
  voyager2_neptune:   { scId: "voyager2",    y: 1989, m: 8,  d: 25, h: 4,  realScale: false },
  newhorizons_pluto:  { scId: "newhorizons", y: 2015, m: 7,  d: 14, h: 12, realScale: false },
  parker_perihelion:  { scId: "parker",      y: 2024, m: 12, d: 24, h: 12, realScale: true  },
  jwst_now:           { scId: "jwst",        useNow: true,                 realScale: false },
  juno_now:           { scId: "juno",        useNow: true,                 realScale: false }
};

function scResolveAnchorPos(anchor) {
  if (anchor.sph) return scEclSphToThree(anchor.sph.r, anchor.sph.lon, anchor.sph.lat);
  if (!anchor._cachedVec) {
    anchor._cachedVec = scHelioBodyAtJd(anchor.body, anchor.jd);
  }
  return anchor._cachedVec.clone();
}

function computeSpacecraftState(sc, jd) {
  if (jd < sc.launchJd) {
    return { active: false, posAU: null, speedKmS: 0, phaseHeb: `טרם שוגרה (שיגור: ${sc.launchHeb})` };
  }

  if (sc.kind === "escape") {
    const anchors = sc.anchors;
    const lastA = anchors[anchors.length - 1];

    if (jd <= lastA.jd) {
      for (let i = 0; i < anchors.length - 1; i++) {
        if (jd >= anchors[i].jd && jd <= anchors[i + 1].jd) {
          const f = (jd - anchors[i].jd) / Math.max(1e-6, anchors[i + 1].jd - anchors[i].jd);
          const p0 = scResolveAnchorPos(anchors[i]);
          const p1 = scResolveAnchorPos(anchors[i + 1]);
          const posAU = scPolarArcLerp(p0, p1, f);
          const posNext = scPolarArcLerp(p0, p1, Math.min(1, f + 0.005));
          const dtSec = Math.max(1, (anchors[i + 1].jd - anchors[i].jd) * 0.005 * 86400);
          const speedKmS = (posNext.distanceTo(posAU) * SC_AU_KM) / dtSec;
          return {
            active: true,
            posAU,
            speedKmS,
            phaseHeb: `בדרך ל${anchors[i + 1].label}`
          };
        }
      }
    }

    const pLast = scResolveAnchorPos(lastA);
    const pRef = scEclSphToThree(sc.escapeRefAu, sc.escapeLonDeg, sc.escapeLatDeg);
    const escapeDir = scEclSphToThree(1.0, sc.escapeLonDeg, sc.escapeLatDeg).normalize();
    let posAU;
    if (sc.escapeRefJd > lastA.jd && jd < sc.escapeRefJd) {
      const f = (jd - lastA.jd) / Math.max(1e-6, sc.escapeRefJd - lastA.jd);
      posAU = pLast.clone().lerp(pRef, f);
    } else {
      const yearsAfterRef = (jd - sc.escapeRefJd) / 365.25;
      posAU = pRef.clone().addScaledVector(escapeDir, yearsAfterRef * sc.escapeAuPerYear);
    }
    const speedKmS = (sc.escapeAuPerYear * SC_AU_KM) / (365.25 * 86400);
    let phaseHeb = "טיסה בחגורת קויפר";
    if (sc.heliopauseJd) {
      phaseHeb = jd >= sc.heliopauseJd ? "בחלל הבין-כוכבי (מחוץ להליוספירה)" : "בדרכה לגבול ההליוספירה";
    }
    return { active: true, posAU, speedKmS, phaseHeb };
  }

  if (sc.kind === "parker") {
    const finalStartJd = scDateToJd(2024, 11, 6, 0);
    let a = sc.finalA;
    let q = sc.finalQ;
    let period = sc.finalPeriodDays;

    if (jd < finalStartJd) {
      const prog = Math.max(0, Math.min(1, (jd - sc.launchJd) / (finalStartJd - sc.launchJd)));
      q = 0.166 - (0.166 - sc.finalQ) * prog;
      const Q = 0.94 - (0.94 - 0.730) * prog;
      a = 0.5 * (q + Q);
      period = Math.pow(a, 1.5) * 365.256;
    }
    const e = Math.max(0.05, Math.min(0.95, 1.0 - q / a));
    const nRadPerDay = (2.0 * Math.PI) / period;
    const M = ((jd - sc.finalEpochTpJd) * nRadPerDay) % (2.0 * Math.PI);
    let E = M + e * Math.sin(M);
    for (let it = 0; it < 10; it++) {
      const dE = (E - e * Math.sin(E) - M) / Math.max(1e-6, 1.0 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-10) break;
    }
    const nu = 2.0 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E * 0.5), Math.sqrt(Math.max(1e-9, 1 - e)) * Math.cos(E * 0.5));
    const r = a * (1.0 - e * Math.cos(E));

    const inc = sc.incDeg * DEG_TO_RAD;
    const om = sc.omegaNodeDeg * DEG_TO_RAD;
    const u = sc.argPeriDeg * DEG_TO_RAD + nu;
    const posAU = new THREE.Vector3(
      r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(inc)),
      r * (Math.sin(u) * Math.sin(inc)),
      -r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(inc))
    );
    const speedKmS = 29.7847 * Math.sqrt(Math.max(0.01, (2.0 / r) - (1.0 / a)));
    const phaseHeb = r < 0.12 ? "🔥 צלילה קרובה לעטרת השמש!" : (r < 0.35 ? "מאיצה לעבר השמש" : "מסלול הליוצנטרי (88 יום)");
    return { active: true, posAU, speedKmS, phaseHeb };
  }

  if (sc.kind === "l2") {
    const earthAU = scHelioBodyAtJd("Earth", jd);
    const radialOut = earthAU.clone().normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const tang = up.clone().cross(radialOut).normalize();

    const transitFrac = Math.min(1.0, Math.max(0.0, (jd - sc.launchJd) / Math.max(1, sc.arrivalJd - sc.launchJd)));
    const l2DistAU = 0.01003 * transitFrac;
    const haloAngle = ((jd - sc.arrivalJd) / 180.0) * Math.PI * 2.0;
    const haloScale = transitFrac;
    const haloOffsetAU = tang.clone().multiplyScalar(Math.cos(haloAngle) * 0.0052 * haloScale)
      .addScaledVector(up, Math.sin(haloAngle) * 0.0025 * haloScale)
      .addScaledVector(radialOut, Math.sin(haloAngle) * 0.0016 * haloScale);

    const posAU = earthAU.clone().addScaledVector(radialOut, l2DistAU).add(haloOffsetAU);
    return {
      active: true,
      posAU,
      earthRelAU: posAU.clone().sub(earthAU),
      speedKmS: 30.08,
      phaseHeb: jd < sc.arrivalJd ? "בדרכו לנקודת L2" : "מסלול הילה סביב נקודת L2"
    };
  }

  if (sc.kind === "jupiter_orbiter") {
    if (jd < sc.arrivalJd) {
      const p0 = scHelioBodyAtJd("Earth", sc.launchJd);
      const pMid = scHelioBodyAtJd("Earth", sc.earthFlybyJd);
      const pJ = scHelioBodyAtJd("Jupiter", sc.arrivalJd);
      let posAU;
      if (jd <= sc.earthFlybyJd) {
        const f = (jd - sc.launchJd) / Math.max(1, sc.earthFlybyJd - sc.launchJd);
        const bulge = Math.sin(f * Math.PI) * 1.15;
        const base = scPolarArcLerp(p0, pMid, f);
        posAU = base.multiplyScalar(1.0 + bulge);
      } else {
        const f = (jd - sc.earthFlybyJd) / Math.max(1, sc.arrivalJd - sc.earthFlybyJd);
        posAU = scPolarArcLerp(pMid, pJ, f);
      }
      return { active: true, posAU, speedKmS: 17.5, phaseHeb: "שיוט בין-פלנטרי אל צדק" };
    }

    const jupAU = scHelioBodyAtJd("Jupiter", jd);
    const periodDays = 33.0;
    const e = 0.94;
    const aRj = 19.2;
    const M = (((jd - sc.arrivalJd) / periodDays) * Math.PI * 2.0) % (Math.PI * 2.0);
    let E = M + e * Math.sin(M);
    for (let it = 0; it < 10; it++) {
      const dE = (E - e * Math.sin(E) - M) / Math.max(1e-5, 1.0 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-8) break;
    }
    const rRj = aRj * (1.0 - e * Math.cos(E));
    const nu = 2.0 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E * 0.5), Math.sqrt(Math.max(1e-9, 1 - e)) * Math.cos(E * 0.5));
    const rJupAU = 69911.0 / SC_AU_KM;
    const relRj = new THREE.Vector3(Math.cos(nu) * rRj * 0.35, Math.sin(nu) * rRj, Math.cos(nu) * rRj * 0.93);
    const posAU = jupAU.clone().addScaledVector(relRj, rJupAU);
    const speedKmS = 13.07 + Math.sqrt(Math.max(0, 126686534.0 * (2.0 / (rRj * 69911.0) - 1.0 / (aRj * 69911.0))));
    return {
      active: true,
      posAU,
      jupRelRj: relRj,
      speedKmS,
      phaseHeb: rRj < 3.5 ? "🔥 צלילת פריג׳וב צמודה לענני צדק!" : "מסלול קוטבי סביב צדק (33 יום)"
    };
  }

  return { active: false, posAU: null, speedKmS: 0, phaseHeb: "" };
}

function mapSpacecraftToScene3D(sc, state, realScale) {
  if (!state || !state.active || !state.posAU) return null;

  if (realScale) {
    return state.posAU.clone().multiplyScalar(72.0);
  }

  if (sc.kind === "l2") {
    const earthObj = threePlanets.find(p => p.data.isEarth);
    if (earthObj) {
      const ePos = earthObj.group.position;
      const outDir = ePos.clone().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const tang = up.clone().cross(outDir).normalize();
      const rel = state.earthRelAU || new THREE.Vector3();
      const haloSide = rel.dot(tang) / 0.0052;
      const haloUp = rel.dot(up) / 0.0025;
      return ePos.clone()
        .addScaledVector(outDir, 12.2)
        .addScaledVector(tang, haloSide * 1.6)
        .addScaledVector(up, haloUp * 1.1);
    }
  }

  if (sc.kind === "jupiter_orbiter" && state.jupRelRj) {
    const jupObj = threePlanets.find(p => p.data.id === "jupiter");
    if (jupObj) {
      const rJ = jupObj.data.radius || 6.8;
      const scaled = state.jupRelRj.clone().multiplyScalar(rJ * 0.14);
      if (scaled.length() < rJ * 1.24) scaled.setLength(rJ * 1.24);
      return jupObj.group.position.clone().add(scaled);
    }
  }

  const rAU = state.posAU.length();
  let dispR = typeof mapHelioAuToDisplayRadius === "function"
    ? mapHelioAuToDisplayRadius(rAU)
    : (rAU * 72.0);
  if (sc.kind === "parker") {
    dispR = Math.max(17.2, dispR);
  }
  return state.posAU.clone().normalize().multiplyScalar(dispR);
}

function createSpacecraftGlowTexture() {
  if (spacecraftGlowTexture) return spacecraftGlowTexture;
  const c = document.createElement("canvas");
  c.width = 64; c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255,255,255,1.0)");
  g.addColorStop(0.25, "rgba(255,255,255,0.75)");
  g.addColorStop(0.6, "rgba(255,255,255,0.18)");
  g.addColorStop(1.0, "rgba(255,255,255,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  spacecraftGlowTexture = new THREE.CanvasTexture(c);
  spacecraftGlowTexture.needsUpdate = true;
  return spacecraftGlowTexture;
}

function buildStylizedSpacecraftModel(sc) {
  const root = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.72, roughness: 0.28, emissive: 0x451a03, emissiveIntensity: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.15, roughness: 0.55, emissive: 0x334155, emissiveIntensity: 0.28 });
  const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.55, roughness: 0.25, emissive: 0x1e3a8a, emissiveIntensity: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.6 });

  if (sc.modelType === "jwst") {
    const shieldGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.09, 4);
    shieldGeo.scale(1.35, 1.0, 0.85);
    const shield = new THREE.Mesh(shieldGeo, new THREE.MeshStandardMaterial({ color: 0xc4b5fd, metalness: 0.78, roughness: 0.22, emissive: 0x3b0764, emissiveIntensity: 0.25 }));
    root.add(shield);
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.12, 6), goldMat);
    mirror.rotation.x = Math.PI / 2;
    mirror.position.set(0, 0.45, 0);
    root.add(mirror);
  } else if (sc.modelType === "juno") {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.34, 6), goldMat);
    root.add(hub);
    for (let k = 0; k < 3; k++) {
      const ang = (k * 120) * DEG_TO_RAD;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.28), solarMat);
      wing.position.set(Math.cos(ang) * 0.92, 0, Math.sin(ang) * 0.92);
      wing.rotation.y = -ang;
      root.add(wing);
    }
  } else if (sc.modelType === "parker") {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 6), whiteMat);
    shield.rotation.z = Math.PI / 2;
    shield.position.set(0.32, 0, 0);
    root.add(shield);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.65, 6), goldMat);
    body.rotation.z = Math.PI / 2;
    body.position.set(-0.12, 0, 0);
    root.add(body);
  } else {
    const dish = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.32, 20, 1, true), whiteMat);
    dish.material.side = THREE.DoubleSide;
    dish.rotation.x = Math.PI;
    dish.position.set(0, 0.22, 0);
    root.add(dish);
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 10), goldMat);
    bus.position.set(0, -0.10, 0);
    root.add(bus);
    const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8), darkMat);
    rtg.rotation.z = Math.PI / 2;
    rtg.position.set(0.68, -0.10, 0);
    root.add(rtg);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 6), whiteMat);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(-0.92, -0.05, 0);
    root.add(boom);
  }

  return root;
}

function buildSpacecraftOrbitLine(sc, currentJd, realScale) {
  const pts = [];
  if (sc.kind === "escape") {
    const tStart = sc.launchJd;
    const tEnd = Math.max(currentJd + 365.25 * 4, scDateToJd(2030, 1, 1));
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const t = tStart + Math.pow(f, 1.65) * (tEnd - tStart);
      const st = computeSpacecraftState(sc, t);
      const v = mapSpacecraftToScene3D(sc, st, realScale);
      if (v) pts.push(v);
    }
  } else if (sc.kind === "parker") {
    const baseJd = Math.max(sc.launchJd + 1, currentJd);
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const t = baseJd - 44.2 + (i / steps) * 88.43;
      const st = computeSpacecraftState(sc, t);
      const v = mapSpacecraftToScene3D(sc, st, realScale);
      if (v) pts.push(v);
    }
  } else if (sc.kind === "l2") {
    const baseJd = Math.max(sc.arrivalJd, currentJd);
    const earthObj = threePlanets.find(p => p.data.isEarth);
    if (earthObj) {
      const ePos = realScale ? scHelioBodyAtJd("Earth", baseJd).multiplyScalar(72.0) : earthObj.group.position.clone();
      const outDir = ePos.clone().normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const tang = up.clone().cross(outDir).normalize();
      const l2Dist = realScale ? (0.01003 * 72.0) : 12.2;
      const rY = realScale ? (0.0052 * 72.0) : 1.6;
      const rZ = realScale ? (0.0025 * 72.0) : 1.1;
      const rX = realScale ? (0.0016 * 72.0) : 0.45;
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(
          ePos.clone()
            .addScaledVector(outDir, l2Dist + Math.sin(a) * rX)
            .addScaledVector(tang, Math.cos(a) * rY)
            .addScaledVector(up, Math.sin(a) * rZ)
        );
      }
    }
  } else if (sc.kind === "jupiter_orbiter") {
    if (currentJd >= sc.arrivalJd) {
      const jupObj = threePlanets.find(p => p.data.id === "jupiter");
      if (jupObj) {
        for (let i = 0; i <= 72; i++) {
          const t = currentJd + (i / 72) * 33.0;
          const st = computeSpacecraftState(sc, t);
          if (st.jupRelRj) {
            const jPos = realScale ? scHelioBodyAtJd("Jupiter", currentJd).multiplyScalar(72.0) : jupObj.group.position.clone();
            const rJ = realScale ? (69911.0 * SPACE_UNITS_PER_KM) : (jupObj.data.radius || 6.8);
            const mult = realScale ? rJ : (rJ * 0.14);
            const off = st.jupRelRj.clone().multiplyScalar(mult);
            if (!realScale && off.length() < rJ * 1.24) off.setLength(rJ * 1.24);
            pts.push(jPos.add(off));
          }
        }
      }
    } else if (currentJd >= sc.launchJd) {
      for (let i = 0; i <= 80; i++) {
        const t = sc.launchJd + (i / 80) * (sc.arrivalJd - sc.launchJd);
        const st = computeSpacecraftState(sc, t);
        const v = mapSpacecraftToScene3D(sc, st, realScale);
        if (v) pts.push(v);
      }
    }
  }
  return new THREE.BufferGeometry().setFromPoints(pts.length >= 2 ? pts : [new THREE.Vector3(), new THREE.Vector3()]);
}

function initSpacecraft3D() {
  if (spacecraftInitialized || !threeScene) return;
  spacecraftInitialized = true;

  spacecraftRootGroup = new THREE.Group();
  threeScene.add(spacecraftRootGroup);

  const glowTex = createSpacecraftGlowTexture();

  SPACECRAFT_CATALOG.forEach(sc => {
    const grp = new THREE.Group();
    spacecraftRootGroup.add(grp);

    const model = buildStylizedSpacecraftModel(sc);
    grp.add(model);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 10, 10),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    hitSphere.userData = {
      id: sc.id,
      name: `${sc.heb} (${sc.eng})`,
      icon: sc.icon,
      radius: 1.5,
      radiusKm: 300,
      isSpacecraft: true,
      spacecraftId: sc.id
    };
    grp.add(hitSphere);

    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: sc.color,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(5.0, 5.0, 1);
    glowSprite.userData = {
      targetMesh: hitSphere,
      name: `${sc.heb} (${sc.eng})`,
      icon: sc.icon,
      isSpacecraft: true,
      spacecraftId: sc.id
    };
    grp.add(glowSprite);

    const label = createHebrewLabelSprite(`${sc.icon} ${sc.heb}`, "", true, sc.accentHex);
    label.position.set(0, 3.2, 0);
    label.scale.set(14, 3.6, 1);
    label.visible = false;
    label.userData.targetMesh = hitSphere;
    grp.add(label);

    const orbitMat = new THREE.LineBasicMaterial({
      color: sc.color,
      transparent: true,
      opacity: 0.52
    });
    const orbitLine = new THREE.Line(new THREE.BufferGeometry(), orbitMat);
    spacecraftRootGroup.add(orbitLine);

    const pickObj = {
      name: `${sc.icon} ${sc.heb} (${sc.eng})`,
      shortLabel: sc.heb,
      isSpacecraft: true,
      scData: sc,
      mesh: hitSphere,
      raDeg: 0,
      decDeg: 0,
      rAU: 0,
      deltaAU: 0,
      speedKmS: 0,
      phaseHeb: "",
      activeNow: false
    };

    spacecraftList.push({
      data: sc,
      group: grp,
      model,
      hitSphere,
      glowSprite,
      label,
      orbitLine,
      pickObj,
      lastOrbitJd: null
    });
  });

  applySpacecraftVisibility();
}

function setSpacecraftVisible(visible) {
  showSpacecraft3D = Boolean(visible);
  applySpacecraftVisibility();
}

function setSpacecraftOrbitsVisible(visible) {
  showSpacecraftOrbits3D = Boolean(visible);
  if (showSpacecraftOrbits3D) {
    spacecraftList.forEach(item => { item.lastOrbitJd = null; });
  }
  applySpacecraftVisibility();
}

function applySpacecraftVisibility() {
  if (!spacecraftRootGroup) return;
  const inSpace = !isGroundMode && showSpacecraft3D;
  // בדיוק כמו שאר כוכבי הלכת והגופים הקטנים: בתצוגה נוחה התוויות הקבועות כבויות (מופיעות רק בריחוף), ובמצב AU הן מוצגות
  const showPermanentLabels = isRealScaleSpace && !isGroundMode;
  spacecraftRootGroup.visible = inSpace;

  spacecraftList.forEach(item => {
    const active = item.pickObj.activeNow;
    item.group.visible = inSpace && active;
    item.orbitLine.visible = inSpace && active && showSpacecraftOrbits3D;
    if (item.label) {
      item.label.visible = inSpace && active && showPermanentLabels;
    }
  });
}

function getSpacecraftHostGapUnits(item) {
  const sc = item.data;
  if (!sc) return Infinity;
  if (sc.kind === "l2") {
    const eObj = threePlanets.find(p => p.data.isEarth);
    if (eObj) return item.group.position.distanceTo(eObj.group.position);
  } else if (sc.kind === "jupiter_orbiter") {
    const jObj = threePlanets.find(p => p.data.id === "jupiter");
    if (jObj) return item.group.position.distanceTo(jObj.group.position);
  } else if (sc.kind === "parker") {
    return item.group.position.length();
  }
  return Infinity;
}

function getSpacecraftInteractiveMeshes() {
  const out = [];
  if (!showSpacecraft3D || isGroundMode) return out;
  for (let i = 0; i < spacecraftList.length; i++) {
    const it = spacecraftList[i];
    if (!it.group.visible) continue;
    const isFocused = (typeof focusedTarget !== "undefined" && focusedTarget === it.hitSphere);
    if (it._farSuppressed && !isFocused) continue;
    out.push(it.hitSphere);
    if (it.glowSprite && it.glowSprite.visible) out.push(it.glowSprite);
    if (it.label && it.label.visible) out.push(it.label);
  }
  return out;
}

function updateSpacecraftLabelSizes(applyConstantPixelSize, camPos, tanHalfFov, viewportH) {
  if (!spacecraftInitialized || isGroundMode || !showSpacecraft3D) return;
  spacecraftList.forEach(item => {
    if (!item.group.visible) return;
    const sc = item.data;
    const dist = Math.max(0.001, camPos.distanceTo(item.group.position));
    const isFocused = (typeof focusedTarget !== "undefined" && focusedTarget === item.hitSphere);
    const isPlanetBound = (sc.kind === "l2" || sc.kind === "jupiter_orbiter");
    const hostGap = getSpacecraftHostGapUnits(item);

    if (isRealScaleSpace) {
      // במצב AU: חלליות צמודות-פלנטה (JWST ליד כדוה״א, ג׳ונו ליד צדק) מוסתרות ממבט רחוק
      // ונחשפות אוטומטית כשמתקרבים לכוכב-האם — כך שלעולם לא יכסו את כדור הארץ או יחסמו לחיצה עליו!
      const revealDist = isPlanetBound ? Math.max(6.0, hostGap * 16.0) : Infinity;
      const farSuppressed = isPlanetBound && !isFocused && dist > revealDist;
      item._farSuppressed = farSuppressed;

      if (farSuppressed) {
        item.model.visible = false;
        item.glowSprite.visible = false;
        if (item.label) item.label.visible = false;
        item.hitSphere.scale.setScalar(0.0001);
        return;
      }

      // מודל תלת-ממדי מוצג רק מקרוב ומוגבל בחדות כדי שלא יעלה על כוכב הלכת הסמוך
      const showModelDist = isPlanetBound ? Math.max(1.8, hostGap * 3.8) : 14.0;
      const showModel = isFocused || dist < showModelDist;
      const maxSafeModel = Number.isFinite(hostGap) ? Math.max(0.0025, hostGap * 0.14) : 0.45;
      const modelScale = Math.max(0.0025, Math.min(maxSafeModel, dist * 0.010));
      item.model.visible = showModel;
      item.model.scale.setScalar(modelScale);

      // הגבלת כדור הלחיצה השקוף (רדיוס בסיס 1.5) לפחות מ-30% מהמרחק לכוכב-האם
      const rawHitScale = Math.max(modelScale * 1.15, dist * 0.011);
      const maxSafeHitScale = Number.isFinite(hostGap) ? Math.max(0.003, (hostGap * 0.28) / 1.5) : rawHitScale;
      item.hitSphere.scale.setScalar(Math.min(rawHitScale, maxSafeHitScale));

      const glowSz = Math.min(dist * 0.016, Number.isFinite(hostGap) ? hostGap * 0.34 : dist * 0.016);
      item.glowSprite.visible = !showModel || dist > modelScale * 18;
      item.glowSprite.scale.set(glowSz, glowSz, 1);

      if (item.label) {
        const showLbl = isFocused || !isPlanetBound || dist <= hostGap * 12.0;
        item.label.visible = showLbl;
        if (showLbl) {
          const offset = (showModel ? modelScale * 1.2 : 0) + 2 * dist * tanHalfFov * (20 / viewportH);
          item.label.position.set(0, offset, 0);
          applyConstantPixelSize(item.label, 15);
        }
      }
    } else {
      // תצוגה נוחה: משחזר מודל והילה ומגביל את hitSphere שלא ישתלט על כדור הארץ
      item._farSuppressed = false;
      item.model.visible = true;
      item.glowSprite.visible = true;
      const modelScale = Math.max(0.65, Math.min(2.0, dist * 0.013));
      item.model.scale.setScalar(modelScale);
      const rawHit = Math.max(modelScale * 1.15, dist * 0.012);
      const maxSafeHit = (isPlanetBound && Number.isFinite(hostGap)) ? Math.max(0.9, (hostGap * 0.32) / 1.5) : rawHit;
      item.hitSphere.scale.setScalar(Math.min(rawHit, maxSafeHit));

      const glowSz = dist * 0.020;
      item.glowSprite.scale.set(glowSz, glowSz, 1);

      if (item.label && item.label.visible) {
        const offset = modelScale * 1.2 + 2 * dist * tanHalfFov * (20 / viewportH);
        item.label.position.set(0, offset, 0);
        applyConstantPixelSize(item.label, 15);
      }
    }
  });
}

function updateSpacecraft3D(jd, earthHelioAU) {
  if (!spacecraftInitialized) initSpacecraft3D();
  if (!spacecraftList.length) return;

  const scaleChanged = spacecraftLastScaleMode !== isRealScaleSpace;
  spacecraftLastScaleMode = isRealScaleSpace;

  spacecraftList.forEach(item => {
    const sc = item.data;
    const st = computeSpacecraftState(sc, jd);
    item.pickObj.activeNow = Boolean(st.active);
    item.pickObj.phaseHeb = st.phaseHeb || "";
    item.pickObj.speedKmS = st.speedKmS || 0;

    if (!st.active || !st.posAU) {
      item.group.visible = false;
      item.orbitLine.visible = false;
      return;
    }

    const rAU = st.posAU.length();
    const deltaAU = earthHelioAU ? st.posAU.distanceTo(earthHelioAU) : rAU;
    item.pickObj.rAU = rAU;
    item.pickObj.deltaAU = deltaAU;

    if (earthHelioAU && typeof Astronomy !== "undefined") {
      const geo = st.posAU.clone().sub(earthHelioAU).normalize();
      const eps = 23.4392911 * DEG_TO_RAD;
      const vx = geo.x, vy = -geo.z, vz = geo.y;
      const eqY = vy * Math.cos(eps) - vz * Math.sin(eps);
      const eqZ = vy * Math.sin(eps) + vz * Math.cos(eps);
      const raDeg = ((Math.atan2(eqY, vx) * RAD_TO_DEG) % 360 + 360) % 360;
      const decDeg = Math.asin(Math.max(-1, Math.min(1, eqZ))) * RAD_TO_DEG;
      item.pickObj.raDeg = raDeg;
      item.pickObj.decDeg = decDeg;
    }

    if (!isGroundMode && showSpacecraft3D) {
      const pos3D = mapSpacecraftToScene3D(sc, st, isRealScaleSpace);
      if (pos3D) {
        item.group.position.copy(pos3D);
        if (sc.modelType === "parker") {
          item.model.lookAt(0, 0, 0);
          item.model.rotateY(-Math.PI / 2);
        } else if (sc.modelType === "dish") {
          item.model.lookAt(0, 0, 0);
          item.model.rotateX(Math.PI / 2);
        }
      }

      const needRebuild = scaleChanged || item.lastOrbitJd === null ||
        ((sc.kind === "l2" || sc.kind === "jupiter_orbiter") && Math.abs(jd - item.lastOrbitJd) > 0.02) ||
        (sc.kind === "parker" && Math.abs(jd - item.lastOrbitJd) > 15) ||
        (sc.kind === "escape" && Math.abs(jd - item.lastOrbitJd) > 180);

      if (needRebuild && showSpacecraftOrbits3D) {
        item.lastOrbitJd = jd;
        const newGeo = buildSpacecraftOrbitLine(sc, jd, isRealScaleSpace);
        if (item.orbitLine.geometry) item.orbitLine.geometry.dispose();
        item.orbitLine.geometry = newGeo;
      }
    }
  });

  applySpacecraftVisibility();
  updateSpacecraftDrawerList(false);
}

function focusSpacecraftById(scId, options = {}) {
  if (!spacecraftInitialized) initSpacecraft3D();
  const item = spacecraftList.find(x => x.data.id === scId);
  if (!item) return;

  if (options.useNow) {
    activeDate = new Date();
    activeMinuteOfDay = activeDate.getHours() * 60 + activeDate.getMinutes() + activeDate.getSeconds() / 60;
  } else if (typeof options.y === "number") {
    activeDate = new Date(options.y, (options.m || 1) - 1, options.d || 1);
    const tz = getLocationTimezone(activeLocationKey, activeDate);
    let localMin = (options.h || 12) * 60 + tz * 60;
    while (localMin < 0) { localMin += 1440; activeDate.setDate(activeDate.getDate() - 1); }
    while (localMin >= 1440) { localMin -= 1440; activeDate.setDate(activeDate.getDate() + 1); }
    activeMinuteOfDay = localMin;
  } else if (!item.pickObj.activeNow) {
    activeDate = new Date();
    activeMinuteOfDay = activeDate.getHours() * 60 + activeDate.getMinutes();
  }

  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  setSpacecraftVisible(true);
  const cbSc = document.getElementById("chkSpaceSpacecraft");
  if (cbSc) cbSc.checked = true;

  if (typeof switchView === "function" && activeView !== "solar") {
    switchView("solar");
  }
  if (typeof options.realScale === "boolean" && isRealScaleSpace !== options.realScale && typeof toggleRealScaleSpace === "function") {
    toggleRealScaleSpace();
  }

  if (typeof toggleDrawer === "function") toggleDrawer(false);
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  if (item.hitSphere && typeof focusOnObject === "function") {
    focusOnObject(item.hitSphere);
    if (typeof toggleAstroInfoPanel === "function") toggleAstroInfoPanel(true);
  }
}

function fmtSpacecraftLightTime(distAU) {
  const sec = distAU * 499.004784;
  if (sec < 60) return `${sec.toFixed(1)} שנ׳`;
  if (sec < 3600) return `${Math.floor(sec / 60)} דק׳ ${Math.round(sec % 60)} שנ׳`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h} ש׳ ${String(m).padStart(2, "0")} דק׳`;
}

function updateSpacecraftDrawerList(force = false) {
  const acc = document.getElementById("spacecraftAccordion");
  const container = document.getElementById("spacecraftListContainer");
  if (!container) return;
  if (!force && acc && !acc.open) return;

  const key = `${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}_${Math.floor(activeMinuteOfDay / 30)}`;
  if (!force && key === lastSpacecraftPanelKey) return;
  lastSpacecraftPanelKey = key;

  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const earthAU = scHelioBodyAtJd("Earth", jd);

  container.innerHTML = "";
  const frag = document.createDocumentFragment();

  SPACECRAFT_CATALOG.forEach(sc => {
    const st = computeSpacecraftState(sc, jd);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "w-full text-right p-2 rounded-lg bg-slate-950/75 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/45 transition cursor-pointer space-y-1";

    let statsHtml;
    if (st.active && st.posAU) {
      const rAU = st.posAU.length();
      const deltaAU = st.posAU.distanceTo(earthAU);
      const distText = rAU < 0.25
        ? `${(rAU * SC_AU_KM / 1e6).toFixed(1)}M ק״מ מהשמש (${rAU.toFixed(3)} AU)`
        : (sc.kind === "l2"
          ? `${Math.round(deltaAU * SC_AU_KM / 1e3).toLocaleString()} אלף ק״מ מכדוה״א`
          : `${rAU.toFixed(1)} AU מהשמש`);
      const lightStr = fmtSpacecraftLightTime(deltaAU);
      statsHtml = `
        <div class="flex flex-wrap items-center justify-between gap-1 text-[10px]">
          <span class="text-sky-300 font-semibold">${st.phaseHeb}</span>
          <span dir="ltr" class="font-sci-fi text-amber-300">${distText}</span>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-1 text-[9px] text-slate-400">
          <span>⚡ מהירות: <span dir="ltr" class="font-sci-fi text-slate-200">${st.speedKmS.toFixed(1)} km/s</span></span>
          <span>📡 זמן אות מכדוה״א: <span class="text-emerald-300">${lightStr}</span></span>
        </div>`;
    } else {
      statsHtml = `<div class="text-[10px] text-slate-500">${st.phaseHeb} — לחץ לקפיצה להיום</div>`;
    }

    btn.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold text-slate-100">${sc.icon} ${sc.heb} <span class="text-[10px] text-slate-400 font-normal">(${sc.eng})</span></span>
        <span class="text-[9px] text-sky-400 whitespace-nowrap">התמקד ↵</span>
      </div>
      ${statsHtml}
    `;
    btn.addEventListener("click", () => focusSpacecraftById(sc.id));
    frag.appendChild(btn);
  });

  container.appendChild(frag);
}

function initSpacecraftUI() {
  if (spacecraftUiInitialized) return;
  spacecraftUiInitialized = true;

  const acc = document.getElementById("spacecraftAccordion");
  if (acc) {
    acc.addEventListener("toggle", () => {
      if (acc.open) updateSpacecraftDrawerList(true);
    });
  }

  document.getElementById("chkSpaceSpacecraft")?.addEventListener("change", (e) => {
    setSpacecraftVisible(e.target.checked);
  });
  document.getElementById("chkSpaceSpacecraftOrbits")?.addEventListener("change", (e) => {
    setSpacecraftOrbitsVisible(e.target.checked);
  });

  document.querySelectorAll(".spacecraft-event-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const cfg = SPACECRAFT_MILESTONE_JUMPS[btn.dataset.scevent];
      if (cfg) focusSpacecraftById(cfg.scId, cfg);
    });
  });
}
