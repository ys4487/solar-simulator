/* =========================================================================
   minor-bodies.js — כוכבי לכת ננסיים (פלוטו+כארון, קרס, אריס, האומיה, מאקה-מאקה),
   אסטרואידים מפורסמים (וסטה, פאלאס, יונו, אפופיס) ושביטים (האלי, אנקה, 67P,
   הייל-בופ, ניאווייז, צוצ׳ינשאן-אטלס) עם זנבות יונים ואבק פיזיקליים בזמן אמת
   ========================================================================= */

const MINOR_AU_KM = 149597870.7;
const MINOR_K_GAUSS = 0.01720209895;

const minorBodyCategoryState = {
  dwarf: true,
  asteroid: true,
  comet: true
};
let showMinorOrbits = false;

let minorBodiesRootGroup = null;
let minorBodiesList = [];
let minorBodiesInitialized = false;
let minorLastOrbitScaleMode = null;
let minorGlowTexture = null;
let cometComaTexture = null;
let cometIonTailTexture = null;
let cometDustTailTexture = null;

// קטלוג מלא של 15 גופים קטנים (5 ננסיים, 4 אסטרואידים, 6 שביטים) + כארון של פלוטו
const MINOR_BODIES_DATA = [
  // --- 5 כוכבי לכת ננסיים רשמיים (IAU) ---
  {
    id: "pluto", category: "dwarf", useAstroPluto: true,
    heb: "פלוטו", eng: "134340 Pluto", typeLabel: "כוכב לכת ננסי (חגורת קויפר)",
    q: 29.6583, e: 0.24881, inc: 17.16, Omega: 110.299, omega: 113.834, Tp: 2447775.0,
    radiusKm: 1188.3, displayRadius: 1.45, H: -0.70, G: 0.15, color: 0xe6c7a8,
    tex: "pluto.png", poleRA: 132.993, poleDec: -6.163, W0: 302.695, Wdot: -56.3625225,
    discovery: "1930 (קלייד טומבו)", note: "כוכב הלכת הננסי הגדול והמוכר בחגורת קויפר; מלווה בירח הענק כארון"
  },
  {
    id: "ceres", category: "dwarf",
    heb: "קרס", eng: "1 Ceres", typeLabel: "כוכב לכת ננסי (חגורת האסטרואידים)",
    q: 2.5577, e: 0.07582, inc: 10.593, Omega: 80.305, omega: 73.597, Tp: 2458239.5,
    radiusKm: 469.7, displayRadius: 1.05, H: 3.34, G: 0.12, color: 0xb8b2a8,
    tex: "ceres.png", Wdot: 952.15,
    discovery: "1801 (ג׳וזפה פיאצי)", note: "הגוף הגדול ביותר בחגורת האסטרואידים שבין מאדים לצדק"
  },
  {
    id: "haumea", category: "dwarf",
    heb: "האומיה", eng: "136108 Haumea", typeLabel: "כוכב לכת ננסי (חגורת קויפר)",
    q: 34.647, e: 0.19642, inc: 28.214, Omega: 122.167, omega: 239.041, Tp: 2499824.5,
    radiusKm: 780.0, displayRadius: 1.15, squash: [1.38, 0.72, 1.0], H: 0.23, G: 0.15, color: 0xe2e8f0,
    Wdot: 2206.0,
    discovery: "2004", note: "בעל צורה אליפסואידית מוארכת עקב סיבוב עצמי מהיר במיוחד (3.9 שעות)"
  },
  {
    id: "makemake", category: "dwarf",
    heb: "מאקה-מאקה", eng: "136472 Makemake", typeLabel: "כוכב לכת ננסי (חגורת קויפר)",
    q: 38.105, e: 0.16126, inc: 28.984, Omega: 79.620, omega: 294.834, Tp: 2497080.5,
    radiusKm: 715.0, displayRadius: 1.12, H: -0.20, G: 0.15, color: 0xd9a17c,
    Wdot: 378.0,
    discovery: "2005 (מייק בראון ועמיתיו)", note: "אחד הגופים הבהירים בחגורת קויפר, בעל פני שטח קפואים אדמדמים"
  },
  {
    id: "eris", category: "dwarf",
    heb: "אריס", eng: "136199 Eris", typeLabel: "כוכב לכת ננסי (הדיסקה המפוזרת)",
    q: 38.271, e: 0.43607, inc: 44.040, Omega: 35.951, omega: 151.639, Tp: 2544432.5,
    radiusKm: 1163.0, displayRadius: 1.38, H: -1.17, G: 0.15, color: 0xf1f5f9,
    Wdot: 334.0,
    discovery: "2005 (מייק בראון ועמיתיו)", note: "המסיבי ביותר מבין כוכבי הלכת הננסיים; גילויו הוביל להגדרת IAU ב-2006"
  },

  // --- 4 אסטרואידים מפורסמים ---
  {
    id: "vesta", category: "asteroid",
    heb: "וסטה", eng: "4 Vesta", typeLabel: "אסטרואיד ראשי (חגורת האסטרואידים)",
    q: 2.1520, e: 0.08874, inc: 7.142, Omega: 103.851, omega: 151.198, Tp: 2459684.5,
    radiusKm: 262.7, displayRadius: 0.88, H: 3.20, G: 0.32, color: 0xd6d3cd,
    tex: "vesta.png", Wdot: 1617.3,
    discovery: "1807 (היינריך אולברס)", note: "האסטרואיד הבהיר ביותר בשמיים — לעיתים נראה בעין בלתי מזוינת"
  },
  {
    id: "pallas", category: "asteroid",
    heb: "פאלאס", eng: "2 Pallas", typeLabel: "אסטרואיד ראשי (חגורת האסטרואידים)",
    q: 2.1338, e: 0.23054, inc: 34.837, Omega: 173.080, omega: 310.049, Tp: 2459929.5,
    radiusKm: 256.0, displayRadius: 0.85, H: 4.13, G: 0.11, color: 0xa8b0ba,
    Wdot: 1105.0,
    discovery: "1802 (היינריך אולברס)", note: "האסטרואיד השני שהתגלה; נע במסלול נטוי במיוחד של 34.8°"
  },
  {
    id: "juno", category: "asteroid",
    heb: "יונו", eng: "3 Juno", typeLabel: "אסטרואיד ראשי (חגורת האסטרואידים)",
    q: 1.9850, e: 0.25631, inc: 12.982, Omega: 169.851, omega: 248.100, Tp: 2459822.5,
    radiusKm: 123.3, displayRadius: 0.78, H: 5.33, G: 0.32, color: 0xc8beb0,
    Wdot: 1198.0,
    discovery: "1804 (קרל הרדינג)", note: "אחד מארבעת האסטרואידים הגדולים הראשונים שהתגלו"
  },
  {
    id: "apophis", category: "asteroid",
    heb: "אפופיס", eng: "99942 Apophis", typeLabel: "אסטרואיד קרוב-ארץ (NEA / אטן)",
    q: 0.746072, e: 0.1911953, inc: 3.33137, Omega: 204.4460, omega: 126.4019, Tp: 2462337.44195,
    radiusKm: 0.185, displayRadius: 0.68, H: 19.7, G: 0.15, color: 0xfb923c,
    Wdot: 280.0,
    discovery: "2004", note: "יחלוף ב-13 באפריל 2029 במרחק של ~31,600 ק״מ מפני כדוה״א (קרוב מלווייני תקשורת!)"
  },

  // --- 6 שביטים מפורסמים ---
  {
    id: "halley", category: "comet",
    heb: "שביט האלי", eng: "1P/Halley", typeLabel: "שביט מחזורי (מסלול הפוך)",
    q: 0.587104, e: 0.967123, inc: 162.2393, Omega: 58.8601, omega: 111.8466, Tp: 2446470.9589,
    radiusKm: 5.5, displayRadius: 0.82, m0: 4.0, nMag: 4.0, color: 0x67e8f9,
    tailScale: 1.15, discovery: "מתועד מ-240 לפנה״ס (אדמונד האלי, 1705)",
    note: "השביט המפורסם בהיסטוריה (מחזור ~75.5 שנים; מקור מטרות האוריונידים והאטא אקווארידים). שיא הבא: יולי 2061"
  },
  {
    id: "encke", category: "comet",
    heb: "שביט אנקה", eng: "2P/Encke", typeLabel: "שביט מחזורי קצר-טווח",
    q: 0.3360, e: 0.8483, inc: 11.781, Omega: 334.568, omega: 186.544, Tp: 2460240.0,
    radiusKm: 2.4, displayRadius: 0.72, m0: 10.5, nMag: 5.0, color: 0x7dd3fc,
    tailScale: 0.65, discovery: "1786 (פייר משן / יוהאן אנקה)",
    note: "בעל זמן ההקפה הקצר ביותר מבין השביטים המוכרים (3.3 שנים); מקור מטרות הטאורידים"
  },
  {
    id: "churyumov", category: "comet",
    heb: "שביט 67P (צ׳וריומוב-גרסימנקו)", eng: "67P/Churyumov-Gerasimenko", typeLabel: "שביט ממשפחת צדק",
    q: 1.2105, e: 0.64983, inc: 3.8719, Omega: 36.332, omega: 22.144, Tp: 2459521.48,
    radiusKm: 2.0, displayRadius: 0.72, m0: 10.2, nMag: 5.5, color: 0x93c5fd,
    tailScale: 0.55, discovery: "1969",
    note: "היעד של משימת רוזטה והנחתת פילאה — הנחיתה הראשונה בהיסטוריה על גרעין שביט"
  },
  {
    id: "halebopp", category: "comet",
    heb: "שביט הייל-בופ", eng: "C/1995 O1 (Hale-Bopp)", typeLabel: "שביט גדול ארוך-טווח",
    q: 0.914135, e: 0.995086, inc: 89.4298, Omega: 282.4707, omega: 130.5886, Tp: 2450539.637,
    radiusKm: 30.0, displayRadius: 0.95, m0: -0.8, nMag: 3.2, color: 0x38bdf8,
    tailScale: 1.65, discovery: "1995 (אלן הייל ותומאס בופ)",
    note: "השביט הגדול של 1997 — נצפה בעין בלתי מזוינת במשך שיא של 18 חודשים רצופים"
  },
  {
    id: "neowise", category: "comet",
    heb: "שביט ניאווייז", eng: "C/2020 F3 (NEOWISE)", typeLabel: "שביט גדול ארוך-טווח",
    q: 0.29468, e: 0.99919, inc: 128.937, Omega: 61.010, omega: 37.279, Tp: 2459034.18,
    radiusKm: 2.5, displayRadius: 0.80, m0: 6.2, nMag: 3.8, color: 0x60a5fa,
    tailScale: 1.25, discovery: "מרץ 2020 (טלסקופ NEOWISE)",
    note: "השביט המרהיב של קיץ 2020 — נצפה היטב בעין גם מישראל בחודש יולי 2020"
  },
  {
    id: "tsuchinshan", category: "comet",
    heb: "שביט צוצ׳ינשאן-אטלס", eng: "C/2023 A3 (Tsuchinshan-ATLAS)", typeLabel: "שביט מענן אורט (מסלול היפרבולי)",
    q: 0.39140, e: 1.00010, inc: 139.110, Omega: 21.559, omega: 308.493, Tp: 2460581.24,
    radiusKm: 1.5, displayRadius: 0.80, m0: 4.5, nMag: 3.6, color: 0x22d3ee,
    tailScale: 1.45, discovery: "ינואר 2023",
    note: "השביט הבהיר של אוקטובר 2024 עם זנב אבק ארוך וברור שנראה בשמי המערב אחרי השקיעה"
  }
];

// אירועי שמיים נדירים לקפיצה מהירה מלוח הבקרה
const MINOR_BODY_EVENTS = {
  halley_1986:      { bodyId: "halley",      y: 1986, m: 4,  d: 11, utcMin: 120,  label: "שביט האלי 1986" },
  halley_2061:      { bodyId: "halley",      y: 2061, m: 7,  d: 28, utcMin: 1170, label: "שביט האלי 2061" },
  halebopp_1997:    { bodyId: "halebopp",    y: 1997, m: 4,  d: 1,  utcMin: 1110, label: "שביט הייל-בופ 1997" },
  neowise_2020:     { bodyId: "neowise",     y: 2020, m: 7,  d: 21, utcMin: 1140, label: "שביט ניאווייז 2020" },
  tsuchinshan_2024: { bodyId: "tsuchinshan", y: 2024, m: 10, d: 14, utcMin: 1020, label: "צוצ׳ינשאן-אטלס 2024" },
  apophis_2029:     { bodyId: "apophis",     y: 2029, m: 4,  d: 13, utcMin: 1306, label: "מעבר אפופיס 2029" }
};

// מיפוי רציף של מרחק הליוצנטרי (AU) לרדיוס התצוגה הנוחה (תואם במדויק לטבעות כוכבי הלכת)
const SPACE_RADIAL_KNOTS = [
  [0.0, 0.0],
  [0.387098, 38.0],
  [0.723332, 52.0],
  [1.000001, 72.0],
  [1.523679, 94.0],
  [5.2044,   135.0],
  [9.5826,   180.0],
  [19.2184,  220.0],
  [30.1104,  260.0],
  [39.48,    290.0],
  [55.0,     322.0],
  [80.0,     348.0],
  [120.0,    366.0]
];

function mapHelioAuToDisplayRadius(rAU) {
  if (rAU <= 0) return 0;
  for (let i = 1; i < SPACE_RADIAL_KNOTS.length; i++) {
    const [a0, d0] = SPACE_RADIAL_KNOTS[i - 1];
    const [a1, d1] = SPACE_RADIAL_KNOTS[i];
    if (rAU <= a1) {
      const t = (rAU - a0) / Math.max(1e-9, a1 - a0);
      return d0 + t * (d1 - d0);
    }
  }
  const last = SPACE_RADIAL_KNOTS[SPACE_RADIAL_KNOTS.length - 1];
  return Math.min(376, last[1] + Math.log10(rAU / last[0]) * 18.0);
}

// פותר קפלר אוניברסלי לכל סוגי המסלולים: אליפטי (e<1), פרבולי (e≈1) והיפרבולי (e>1)
// מחזיר מיקום ומהירות במערכת Three.js אקליפטית J2000 (יחידות AU ו-AU/יום)
function solveMinorBodyHelioPosVel(b, jd) {
  const dt = jd - b.Tp;
  const q = b.q;
  const e = b.e;
  const inc = b.inc * DEG_TO_RAD;
  const om = b.Omega * DEG_TO_RAD;
  const w = b.omega * DEG_TO_RAD;

  let xOrb, yOrb, vxOrb, vyOrb, r;

  if (Math.abs(1.0 - e) < 1e-7) {
    // משוואת בארקר למסלול פרבולי
    const W = (3.0 * MINOR_K_GAUSS * dt) / (Math.SQRT2 * Math.pow(q, 1.5));
    const y = Math.cbrt(W + Math.sqrt(W * W + 1.0));
    const D = y - 1.0 / y;
    xOrb = q * (1.0 - D * D);
    yOrb = 2.0 * q * D;
    r = q * (1.0 + D * D);
    const vFac = (MINOR_K_GAUSS * Math.sqrt(2.0 * q)) / Math.max(1e-9, r);
    vxOrb = -vFac * D;
    vyOrb = vFac;
  } else if (e < 1.0) {
    // פותר האלי תחום בסוגריים [0, π] — מתכנס תמיד ב-100% גם למסלולים כמעט-פרבוליים (כגון ניאווייז e=0.99919)
    const a = q / (1.0 - e);
    const n = MINOR_K_GAUSS / Math.pow(a, 1.5);
    let M = (n * dt) % (Math.PI * 2);
    if (M > Math.PI) M -= Math.PI * 2;
    if (M < -Math.PI) M += Math.PI * 2;
    const sgn = M < 0 ? -1.0 : 1.0;
    const Ma = Math.abs(M);
    let lo = 0.0, hi = Math.PI;
    let E = (e > 0.8 && Ma < 0.25)
      ? Math.min(Math.PI, Math.cbrt(6.0 * Ma))
      : Math.min(Math.PI, Ma + 0.85 * e);
    for (let iter = 0; iter < 32; iter++) {
      const sE = Math.sin(E), cE = Math.cos(E);
      const f = E - e * sE - Ma;
      if (Math.abs(f) < 1e-13) break;
      if (f < 0) lo = E;
      else hi = E;
      const fp = 1.0 - e * cE;
      const fpp = e * sE;
      const hDenom = fp - 0.5 * f * fpp / Math.max(1e-12, fp);
      const cand = Math.abs(hDenom) > 1e-12 ? (E - f / hDenom) : 0.5 * (lo + hi);
      E = (cand > lo && cand < hi) ? cand : 0.5 * (lo + hi);
    }
    E *= sgn;
    const cE = Math.cos(E), sE = Math.sin(E);
    const sq = Math.sqrt(Math.max(0, 1.0 - e * e));
    xOrb = a * (cE - e);
    yOrb = a * sq * sE;
    r = a * (1.0 - e * cE);
    const denom = Math.max(1e-9, 1.0 - e * cE);
    vxOrb = (-a * n * sE) / denom;
    vyOrb = (a * n * sq * cE) / denom;
  } else {
    // מסלול היפרבולי תחום בסוגריים (כגון C/2023 A3 צוצ׳ינשאן-אטלס)
    const a = q / (e - 1.0);
    const n = MINOR_K_GAUSS / Math.pow(a, 1.5);
    const M = n * dt;
    const sgn = M < 0 ? -1.0 : 1.0;
    const Ma = Math.abs(M);
    let H = 0.0;
    if (Ma >= 1e-14) {
      if (e < 1.1 && Ma < 0.5) H = Math.cbrt((6.0 * Ma) / e);
      else if (Ma < 40.0) H = Math.asinh(Ma / e);
      else H = Math.log((2.0 * Ma) / e);
      let lo = 0.0;
      let hi = Math.max(H * 2.0 + 1.0, Math.asinh(Ma / e) + 1.0);
      while (e * Math.sinh(hi) - hi - Ma < 0 && hi < 500) hi *= 2.0;
      const tol = 1e-12 * Math.max(1.0, Ma);
      for (let iter = 0; iter < 40; iter++) {
        const sH = Math.sinh(H), cH = Math.cosh(H);
        const f = e * sH - H - Ma;
        if (Math.abs(f) < tol) break;
        if (f < 0) lo = H;
        else hi = H;
        const fp = e * cH - 1.0;
        const fpp = e * sH;
        const hDenom = fp - 0.5 * f * fpp / Math.max(1e-12, fp);
        const cand = Math.abs(hDenom) > 1e-12 ? (H - f / hDenom) : 0.5 * (lo + hi);
        H = (cand > lo && cand < hi) ? cand : 0.5 * (lo + hi);
      }
      H *= sgn;
    }
    const sH = Math.sinh(H), cH = Math.cosh(H);
    const sq = Math.sqrt(Math.max(0, e * e - 1.0));
    xOrb = a * (e - cH);
    yOrb = a * sq * sH;
    r = a * (e * cH - 1.0);
    const denom = Math.max(1e-9, e * cH - 1.0);
    vxOrb = (-a * n * sH) / denom;
    vyOrb = (a * n * sq * cH) / denom;
  }

  const cO = Math.cos(om), sO = Math.sin(om);
  const cw = Math.cos(w), sw = Math.sin(w);
  const ci = Math.cos(inc), si = Math.sin(inc);

  const Px = cO * cw - sO * sw * ci;
  const Py = sO * cw + cO * sw * ci;
  const Pz = sw * si;
  const Qx = -cO * sw - sO * cw * ci;
  const Qy = -sO * sw + cO * cw * ci;
  const Qz = cw * si;

  // המרה מאקליפטי J2000 (x, y, z) ל-Three.js (x, z, -y)
  const ex = Px * xOrb + Qx * yOrb;
  const ey = Py * xOrb + Qy * yOrb;
  const ez = Pz * xOrb + Qz * yOrb;
  const vex = Px * vxOrb + Qx * vyOrb;
  const vey = Py * vxOrb + Qy * vyOrb;
  const vez = Pz * vxOrb + Qz * vyOrb;

  return {
    pos: new THREE.Vector3(ex, ez, -ey),
    vel: new THREE.Vector3(vex, vez, -vey),
    rAU: Math.max(0.01, r)
  };
}

function getMinorBodyOrbitPeriodYears(b) {
  if (b.e >= 0.9999) return null;
  const a = b.q / (1.0 - b.e);
  return Math.pow(a, 1.5);
}

function computeMinorBodyVisualMag(b, rAU, deltaAU, phaseAngleRad) {
  const safeR = Math.max(0.05, rAU);
  const safeD = Math.max(0.0001, deltaAU);
  if (b.category === "comet") {
    return (b.m0 || 8.0) + 5.0 * Math.log10(safeD) + 2.5 * (b.nMag || 4.0) * Math.log10(safeR);
  }
  // נוסחת H-G סטנדרטית של IAU לכוכבי לכת ננסיים ואסטרואידים
  const halfA = Math.max(0.0001, Math.min(Math.PI * 0.49, phaseAngleRad * 0.5));
  const tanH = Math.tan(halfA);
  const phi1 = Math.exp(-3.33 * Math.pow(tanH, 0.63));
  const phi2 = Math.exp(-1.87 * Math.pow(tanH, 1.22));
  const G = typeof b.G === "number" ? b.G : 0.15;
  const phaseTerm = -2.5 * Math.log10(Math.max(1e-4, (1 - G) * phi1 + G * phi2));
  return (b.H || 8.0) + 5.0 * Math.log10(safeR * safeD) + phaseTerm;
}

function createMinorGlowTexture() {
  if (minorGlowTexture) return minorGlowTexture;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.25, "rgba(240, 248, 255, 0.85)");
  g.addColorStop(0.55, "rgba(180, 220, 255, 0.22)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  minorGlowTexture = new THREE.CanvasTexture(c);
  minorGlowTexture.needsUpdate = true;
  return minorGlowTexture;
}

function createCometComaTexture() {
  if (cometComaTexture) return cometComaTexture;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.16, "rgba(215, 252, 255, 0.90)");
  g.addColorStop(0.42, "rgba(96, 225, 245, 0.38)");
  g.addColorStop(0.75, "rgba(56, 189, 248, 0.10)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cometComaTexture = new THREE.CanvasTexture(c);
  cometComaTexture.needsUpdate = true;
  return cometComaTexture;
}

function createCometTailTexture(isIon) {
  if (isIon && cometIonTailTexture) return cometIonTailTexture;
  if (!isIon && cometDustTailTexture) return cometDustTailTexture;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");

  // זנב מתרחב ודוהה בהדרגה מהגרעין (x=0) אל קצה הזנב (x=256)
  for (let x = 0; x < 256; x++) {
    const t = x / 255;
    const halfH = isIon ? (6 + t * 34) : (10 + t * 52);
    const fadeLong = Math.pow(1.0 - t, isIon ? 1.55 : 1.75) * Math.min(1.0, t * 14.0 + 0.35);
    const g = ctx.createLinearGradient(0, 64 - halfH, 0, 64 + halfH);
    const col = isIon ? "85, 205, 255" : "255, 242, 210";
    g.addColorStop(0.0, `rgba(${col}, 0)`);
    g.addColorStop(0.28, `rgba(${col}, ${(fadeLong * 0.32).toFixed(3)})`);
    g.addColorStop(0.50, `rgba(${col}, ${(fadeLong * (isIon ? 0.88 : 0.72)).toFixed(3)})`);
    g.addColorStop(0.72, `rgba(${col}, ${(fadeLong * 0.32).toFixed(3)})`);
    g.addColorStop(1.0, `rgba(${col}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 64 - halfH, 1.5, halfH * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  if (isIon) cometIonTailTexture = tex;
  else cometDustTailTexture = tex;
  return tex;
}

function createCrossedTailMesh(tex) {
  // שני מישורים מוצלבים ב-90° סביב ציר +X (ראש הזנב ב-0, קצה ב-+1) כדי שהזנב ייראה מלא מכל זווית
  const g1 = new THREE.PlaneGeometry(1, 1);
  g1.translate(0.5, 0, 0);
  const g2 = new THREE.PlaneGeometry(1, 1);
  g2.rotateX(Math.PI * 0.5);
  g2.translate(0.5, 0, 0);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const grp = new THREE.Group();
  const m1 = new THREE.Mesh(g1, mat);
  const m2 = new THREE.Mesh(g2, mat);
  m1.frustumCulled = false;
  m2.frustumCulled = false;
  m1.renderOrder = 2;
  m2.renderOrder = 2;
  grp.add(m1, m2);
  return { group: grp, mat };
}

function createMinorBodyProceduralTexture(b) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  const col = new THREE.Color(b.color || 0xcbd5e1);
  const r0 = Math.round(col.r * 255), g0 = Math.round(col.g * 255), b0 = Math.round(col.b * 255);
  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctx.fillRect(0, 0, 256, 128);

  let seed = (b.id.charCodeAt(0) * 197 + b.id.charCodeAt(b.id.length - 1) * 31) || 19;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  if (b.id === "pluto") {
    // לב ספוטניק פלנישיה הבהיר + אזור קתולהו האדמדם
    ctx.fillStyle = "rgba(115, 52, 34, 0.55)";
    ctx.fillRect(0, 52, 130, 32);
    ctx.fillStyle = "rgba(248, 240, 228, 0.85)";
    ctx.beginPath();
    ctx.ellipse(165, 62, 34, 24, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 75; i++) {
    const x = rnd() * 256, y = rnd() * 128, cr = 1.5 + rnd() * 9;
    ctx.fillStyle = rnd() > 0.45 ? "rgba(0,0,0,0.16)" : "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.arc(x, y, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function buildMinorBodyOrbitGeometry(b, realScale) {
  const pts = [];
  const inc = b.inc * DEG_TO_RAD;
  const om = b.Omega * DEG_TO_RAD;
  const w = b.omega * DEG_TO_RAD;
  const cO = Math.cos(om), sO = Math.sin(om);
  const cw = Math.cos(w), sw = Math.sin(w);
  const ci = Math.cos(inc), si = Math.sin(inc);
  const Px = cO * cw - sO * sw * ci, Py = sO * cw + cO * sw * ci, Pz = sw * si;
  const Qx = -cO * sw - sO * cw * ci, Qy = -sO * sw + cO * cw * ci, Qz = cw * si;

  const pushOrbitPt = (xOrb, yOrb) => {
    const ex = Px * xOrb + Qx * yOrb;
    const ey = Py * xOrb + Qy * yOrb;
    const ez = Pz * xOrb + Qz * yOrb;
    const v = new THREE.Vector3(ex, ez, -ey);
    const rAU = v.length();
    if (rAU > 1e-6) {
      const targetR = realScale ? (rAU * 72.0) : mapHelioAuToDisplayRadius(rAU);
      v.multiplyScalar(targetR / rAU);
    }
    pts.push(v);
  };

  if (b.e < 0.992) {
    const a = b.q / (1.0 - b.e);
    const sq = Math.sqrt(Math.max(0, 1.0 - b.e * b.e));
    const steps = b.e > 0.7 ? 512 : 256;
    for (let i = 0; i <= steps; i++) {
      const E = (i / steps) * Math.PI * 2;
      pushOrbitPt(a * (Math.cos(E) - b.e), a * sq * Math.sin(E));
    }
  } else {
    // מסלול כמעט-פרבולי / היפרבולי — דגימת קשת מלאה סביב השמש עד ~45 AU
    const maxR = realScale ? 45.0 : 55.0;
    const cosNuMin = Math.max(-0.995, (b.q * (1.0 + b.e) / maxR - 1.0) / Math.max(0.01, b.e));
    const nuMax = Math.acos(Math.max(-0.995, Math.min(0.995, cosNuMin)));
    const steps = 256;
    for (let i = 0; i <= steps; i++) {
      const nu = -nuMax + (i / steps) * (2.0 * nuMax);
      const r = (b.q * (1.0 + b.e)) / Math.max(0.005, 1.0 + b.e * Math.cos(nu));
      pushOrbitPt(r * Math.cos(nu), r * Math.sin(nu));
    }
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function initMinorBodies3D() {
  if (minorBodiesInitialized || !threeScene) return;
  minorBodiesInitialized = true;

  minorBodiesRootGroup = new THREE.Group();
  threeScene.add(minorBodiesRootGroup);

  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin("anonymous");
  const stellTexBase = (typeof STELLARIUM_TEX_BASE === "string")
    ? STELLARIUM_TEX_BASE
    : "https://cdn.jsdelivr.net/gh/Stellarium/stellarium@master/textures/";

  const glowTex = createMinorGlowTexture();
  const comaTex = createCometComaTexture();
  const ionTex = createCometTailTexture(true);
  const dustTex = createCometTailTexture(false);

  const orbitColorByCat = {
    dwarf: 0xc084fc,
    asteroid: 0xfb923c,
    comet: 0x22d3ee
  };
  const labelAccentByCat = {
    dwarf: "#d8b4fe",
    asteroid: "#fdba74",
    comet: "#67e8f9"
  };

  MINOR_BODIES_DATA.forEach(b => {
    // 1. קו המסלול בתלת-ממד
    const orbitGeo = buildMinorBodyOrbitGeometry(b, isRealScaleSpace);
    const orbitMat = new THREE.LineBasicMaterial({
      color: orbitColorByCat[b.category] || 0x94a3b8,
      transparent: true,
      opacity: b.category === "comet" ? 0.34 : (b.category === "dwarf" ? 0.36 : 0.26)
    });
    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    orbitLine.frustumCulled = false;
    minorBodiesRootGroup.add(orbitLine);

    // 2. קבוצת הגוף
    const group = new THREE.Group();
    minorBodiesRootGroup.add(group);

    // קבוצת ציר סיבוב (אם קיימים קוטבי IAU כגון פלוטו)
    let spinParent = group;
    if (typeof b.poleRA === "number" && typeof b.poleDec === "number") {
      const axGrp = new THREE.Group();
      const raRad = b.poleRA * DEG_TO_RAD;
      const decRad = b.poleDec * DEG_TO_RAD;
      const axisY = astroEqjToThreeEcliptic({
        x: Math.cos(decRad) * Math.cos(raRad),
        y: Math.cos(decRad) * Math.sin(raRad),
        z: Math.sin(decRad)
      }).normalize();
      const axisX = astroEqjToThreeEcliptic({
        x: -Math.sin(raRad),
        y: Math.cos(raRad),
        z: 0
      }).normalize();
      const axisZ = axisX.clone().cross(axisY).normalize();
      axGrp.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisX, axisY, axisZ));
      group.add(axGrp);
      spinParent = axGrp;
    }

    const segs = b.category === "dwarf" ? 32 : 20;
    const geo = new THREE.SphereGeometry(b.displayRadius, segs, Math.round(segs * 0.75));
    const mat = new THREE.MeshStandardMaterial({
      map: createMinorBodyProceduralTexture(b),
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0
    });
    if (b.tex) {
      texLoader.load(stellTexBase + b.tex, (tex) => {
        mat.map = tex;
        mat.needsUpdate = true;
      }, undefined, () => {});
    }

    const mesh = new THREE.Mesh(geo, mat);
    if (b.squash) mesh.scale.set(b.squash[0], b.squash[1], b.squash[2]);
    mesh.userData = {
      id: b.id,
      name: b.heb,
      category: b.category,
      radius: b.displayRadius,
      radiusKm: b.radiusKm,
      isMinorBody: true
    };
    spinParent.add(mesh);

    // הילת נקודת אור (לזיהוי מרחוק במבט אופק ובמצב AU)
    const glowMat = new THREE.SpriteMaterial({
      map: b.category === "comet" ? comaTex : glowTex,
      color: b.color,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const skyGlow = new THREE.Sprite(glowMat);
    skyGlow.visible = false;
    skyGlow.userData = { name: b.heb, category: b.category, targetMesh: mesh };
    group.add(skyGlow);

    // זנב יונים כחול + זנב אבק זהוב-לבן עבור שביטים
    let comaSprite = null, comaMat = null, ionTail = null, dustTail = null;
    if (b.category === "comet") {
      comaMat = new THREE.SpriteMaterial({
        map: comaTex,
        color: 0xbff6ff,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      comaSprite = new THREE.Sprite(comaMat);
      comaSprite.visible = false;
      comaSprite.renderOrder = 3;
      comaSprite.userData = { name: b.heb, category: b.category, targetMesh: mesh };
      group.add(comaSprite);

      ionTail = createCrossedTailMesh(ionTex);
      dustTail = createCrossedTailMesh(dustTex);
      ionTail.group.visible = false;
      dustTail.group.visible = false;
      group.add(ionTail.group);
      group.add(dustTail.group);
    }

    // ירח כארון של פלוטו (מסתובב במישור המשווה של פלוטו)
    let charonObj = null;
    if (b.id === "pluto") {
      const chGeo = new THREE.SphereGeometry(b.displayRadius * (606.0 / 1188.3), 24, 18);
      const chMat = new THREE.MeshStandardMaterial({
        map: createMinorBodyProceduralTexture({ id: "charon", color: 0xbcb6b0 }),
        color: 0xffffff,
        roughness: 0.94,
        metalness: 0.0
      });
      texLoader.load(stellTexBase + "charon.png", (tex) => {
        chMat.map = tex;
        chMat.needsUpdate = true;
      }, undefined, () => {});
      const chMesh = new THREE.Mesh(chGeo, chMat);
      chMesh.userData = {
        id: "charon",
        name: "כארון (Charon)",
        radius: b.displayRadius * 0.51,
        radiusKm: 606.0,
        isMoon: true
      };
      const chGroup = new THREE.Group();
      chGroup.add(chMesh);
      spinParent.add(chGroup);

      charonObj = {
        group: chGroup,
        mesh: chMesh,
        data: {
          id: "charon", heb: "כארון", eng: "Charon",
          distR: 19596 / 1188.3, radR: 606.0 / 1188.3, radiusKm: 606.0,
          period: 6.38723, mag: 16.8, inc: 0, note: "הירח הגדול של פלוטו (חצי מקוטרו — יוצרים מערכת כפולה)"
        },
        pickObj: {
          dir: new THREE.Vector3(0, 1, 0),
          mag: 16.8,
          name: "🪐 כארון (Charon)",
          raDeg: 0, decDeg: 0,
          isPlanetMoon: true,
          parentPlanetId: "pluto",
          parentShortName: "פלוטו",
          parentPlanetName: "פלוטו (134340 Pluto)",
          parentBaseR: b.displayRadius,
          parentRadiusKm: 1188.3,
          moonData: {
            heb: "כארון", eng: "Charon",
            distR: 19596 / 1188.3, radR: 606.0 / 1188.3, radiusKm: 606.0,
            period: 6.38723, mag: 16.8, inc: 0,
            note: "הירח הגדול של פלוטו (חצי מקוטרו — מערכת כפולה)"
          },
          mesh: chMesh,
          parentScale: 1
        }
      };
    }

    // תווית במבט החלל (בסגנון התוויות של כוכבי הלכת)
    const iconPrefix = b.category === "comet" ? "☄️ " : (b.category === "dwarf" ? "🪐 " : "🪨 ");
    const label = createHebrewLabelSprite(iconPrefix + b.heb, "", true, labelAccentByCat[b.category]);
    label.position.set(0, b.displayRadius + 2.6, 0);
    label.scale.set(10, 2.6, 1);
    label.visible = false;
    label.userData.targetMesh = mesh;
    group.add(label);

    const pickObj = {
      dir: new THREE.Vector3(0, 1, 0),
      mag: 12.0,
      name: `${iconPrefix}${b.heb} (${b.eng})`,
      shortLabel: b.heb,
      raDeg: 0,
      decDeg: 0,
      isMinorBody: true,
      minorData: b,
      mesh,
      group,
      rAU: 10,
      deltaAU: 10,
      phaseDeg: 0,
      elongDeg: 0,
      angRadiusDeg: 0.001
    };

    minorBodiesList.push({
      data: b,
      orbitLine,
      group,
      spinParent,
      mesh,
      skyGlow,
      glowMat,
      comaSprite,
      comaMat,
      ionTail,
      dustTail,
      charonObj,
      label,
      pickObj,
      helioAU: new THREE.Vector3(),
      helioVelAU: new THREE.Vector3(),
      rAU: 10,
      deltaAU: 10,
      visualMag: 12.0,
      cometActivity: 0,
      visibleInHorizon: false
    });
  });

  minorLastOrbitScaleMode = isRealScaleSpace;
  applyMinorBodiesSpaceVisibility();
}

function setMinorBodyCategoryVisible(cat, visible) {
  if (cat in minorBodyCategoryState) {
    minorBodyCategoryState[cat] = Boolean(visible);
    applyMinorBodiesSpaceVisibility();
  }
}

function setMinorOrbitsVisible(visible) {
  showMinorOrbits = Boolean(visible);
  applyMinorBodiesSpaceVisibility();
}

function applyMinorBodiesSpaceVisibility() {
  if (!minorBodiesList.length) return;
  const hideOrbits = isGroundMode || !showMinorOrbits;
  // בדיוק כמו בשאר כוכבי הלכת: בתצוגה נוחה התוויות מוסתרות ומתגלות בריחוף בלבד, ובמצב AU הן קבועות
  const showPermanentLabels = isRealScaleSpace && !isGroundMode;

  minorBodiesList.forEach(item => {
    const catOn = Boolean(minorBodyCategoryState[item.data.category]);
    item.group.visible = catOn;
    item.orbitLine.visible = catOn && !hideOrbits;
    if (item.label) {
      item.label.visible = catOn && showPermanentLabels;
    }
  });
}

function rebuildMinorOrbitsIfNeeded() {
  if (minorLastOrbitScaleMode === isRealScaleSpace) return;
  minorLastOrbitScaleMode = isRealScaleSpace;
  minorBodiesList.forEach(item => {
    const newGeo = buildMinorBodyOrbitGeometry(item.data, isRealScaleSpace);
    if (item.orbitLine.geometry) item.orbitLine.geometry.dispose();
    item.orbitLine.geometry = newGeo;
  });
}

const _minorXAxis = new THREE.Vector3(1, 0, 0);
const _minorTmpDir = new THREE.Vector3();
const _minorTmpVec = new THREE.Vector3();

function updateMinorBodies3D(jd, utcDate, earthHelioAU, earthWorldPos) {
  if (!minorBodiesInitialized) initMinorBodies3D();
  if (!minorBodiesList.length) return;

  rebuildMinorOrbitsIfNeeded();

  const useAstroEngine = typeof Astronomy !== "undefined";
  const daysFromJ2000 = jd - 2451545.0;
  const fovNow = threeCamera ? threeCamera.fov : 60;
  const camPos = threeCamera ? threeCamera.position : new THREE.Vector3();

  // תנאי תאורה במבט אופק (יום/לילה + זום טלסקופי)
  let nightMult = 1.0;
  let magLimit = 14.0;
  if (isGroundMode) {
    const sunAltRad = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uSunAlt.value : -0.5;
    const eclipseDark = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uEclipseDarkness.value : 0.0;
    const atmoActiveMB = (typeof showAtmosphere === 'undefined') ? true : showAtmosphere;
    const rawDay = atmoActiveMB ? (Math.min(1, Math.max(0, (sunAltRad + 0.09) / 0.22)) * (1.0 - Math.pow(eclipseDark, 1.5) * 0.65)) : 0.0;
    nightMult = 1.0 - rawDay * 0.90;
    const zoomSteps = Math.max(0, Math.log2(60 / Math.max(0.0002, fovNow)));
    magLimit = Math.min(18.8, 5.8 + zoomSteps * 1.35) - rawDay * 5.5;
  }

  minorBodiesList.forEach(item => {
    const b = item.data;
    const catOn = Boolean(minorBodyCategoryState[b.category]);
    if (!catOn) {
      item.group.visible = false;
      item.orbitLine.visible = false;
      item.visibleInHorizon = false;
      return;
    }

    // 1. מיקום הליוצנטרי מדויק ב-AU (עבור פלוטו — JPL DE405/421 דרך astronomy-engine!)
    let posAU, velAU, rAU;
    if (b.useAstroPluto && useAstroEngine) {
      posAU = astroEqjToThreeEcliptic(Astronomy.HelioVector("Pluto", utcDate));
      rAU = Math.max(0.01, posAU.length());
      velAU = new THREE.Vector3(0, 0, 0);
    } else {
      const sol = solveMinorBodyHelioPosVel(b, jd);
      posAU = sol.pos;
      velAU = sol.vel;
      rAU = sol.rAU;
    }

    item.helioAU.copy(posAU);
    item.helioVelAU.copy(velAU);
    item.rAU = rAU;

    // מיקום גאוצנטרי ב-AU (עם תיקון זמן אור במבט האופק!)
    let geoAU;
    if (earthHelioAU) {
      geoAU = posAU.clone().sub(earthHelioAU);
      if (isGroundMode) {
        const ltDays = (geoAU.length() * 499.004784) / 86400.0;
        if (b.useAstroPluto && useAstroEngine) {
          geoAU = astroEqjToThreeEcliptic(Astronomy.GeoVector("Pluto", utcDate, true));
        } else if (ltDays > 0.0001) {
          const ltSol = solveMinorBodyHelioPosVel(b, jd - ltDays);
          geoAU = ltSol.pos.sub(earthHelioAU);
        }
      }
    } else {
      geoAU = posAU.clone();
    }

    const deltaAU = Math.max(0.0001, geoAU.length());
    item.deltaAU = deltaAU;

    // זווית פאזה ואילונגציה מהשמש + בהירות פיזיקלית אמיתית
    let phaseRad = 0, elongDeg = 0;
    if (earthHelioAU) {
      const rE = earthHelioAU.length();
      const cosPhase = Math.max(-1, Math.min(1, (rAU * rAU + deltaAU * deltaAU - rE * rE) / Math.max(1e-9, 2 * rAU * deltaAU)));
      phaseRad = Math.acos(cosPhase);
      const cosElong = Math.max(-1, Math.min(1, (rE * rE + deltaAU * deltaAU - rAU * rAU) / Math.max(1e-9, 2 * rE * deltaAU)));
      elongDeg = Math.acos(cosElong) * RAD_TO_DEG;
    }
    const visMag = computeMinorBodyVisualMag(b, rAU, deltaAU, phaseRad);
    item.visualMag = visMag;

    // פעילות שביט לפי מרחק מהשמש (מתעורר מתחת ל-~4.8 AU ופורח מתחת ל-2 AU)
    let act = 0;
    if (b.category === "comet") {
      act = Math.max(0, Math.min(1, Math.pow(3.4 / Math.max(0.22, rAU), 1.85) - 0.14));
      if (b.id === "halebopp" && rAU < 7.5) {
        act = Math.max(act, Math.min(1, Math.pow(5.5 / Math.max(0.8, rAU), 1.6) - 0.15));
      }
    }
    item.cometActivity = act;

    // 2. מיקום וגודל בסצנה התלת-ממדית
    if (isGroundMode && earthWorldPos) {
      const dir = geoAU.clone().divideScalar(deltaAU);
      const sceneDist = Math.min(9500, deltaAU * 72.0);
      item.group.position.copy(earthWorldPos).addScaledVector(dir, sceneDist);

      const angRad = b.radiusKm / (deltaAU * MINOR_AU_KM);
      const targetWorldR = Math.max(0.00008, sceneDist * Math.tan(angRad));
      const realScale = targetWorldR / b.displayRadius;
      if (b.squash) {
        item.mesh.scale.set(realScale * b.squash[0], realScale * b.squash[1], realScale * b.squash[2]);
      } else {
        item.mesh.scale.setScalar(realScale);
      }

      // נראות לפי בהירות וזום
      const isSelected = (groundSelectedStar === item.pickObj);
      const deltaMag = magLimit - visMag;
      const waveVis = Math.max(0, Math.min(1, (deltaMag + 0.7) / 1.8));
      const showBody = isSelected || (waveVis > 0.02 && nightMult > 0.04) || (b.category === "comet" && act > 0.15 && visMag < 10.5 && nightMult > 0.06);

      item.visibleInHorizon = showBody;
      item.group.visible = showBody;
      item.orbitLine.visible = false;
      if (item.label) item.label.visible = false;

      if (showBody) {
        // הילת נקודת אור שמתכווצת כשמגדילים לתוך הכדור האמיתי
        const discAngDeg = 2 * angRad * RAD_TO_DEG;
        const discFade = Math.max(0, Math.min(1, 1.0 - (discAngDeg / Math.max(0.00001, fovNow) - 0.01) / 0.015));

        if (b.category === "comet" && act > 0.04 && item.comaSprite) {
          // קומה פיזיקלית של השביט (רדיוס פיזי 15,000–250,000 ק"מ + רצפת נראות עדינה)
          const comaKm = (35000 + 210000 * act) * (b.tailScale || 1.0);
          const comaAngRad = comaKm / (deltaAU * MINOR_AU_KM);
          const physComaDiam = 2 * sceneDist * Math.tan(comaAngRad);
          const minGlowDiam = 2 * sceneDist * Math.tan((fovNow * 0.009 * (0.7 + act * 0.9)) * DEG_TO_RAD);
          const comaSize = Math.max(physComaDiam, minGlowDiam);
          item.comaSprite.scale.set(comaSize, comaSize, 1);
          item.comaMat.opacity = Math.min(0.95, (0.38 + 0.57 * act) * nightMult * Math.max(0.3, waveVis));
          item.comaSprite.visible = item.comaMat.opacity > 0.02;
          item.skyGlow.visible = false;

          // זנב יונים וזנב אבק בגודל פיזי אמיתי ב-AU (0.04–0.45 AU)
          const tailLenAU = (0.04 + 0.34 * Math.pow(act, 1.25)) * (b.tailScale || 1.0);
          const tailLenScene = Math.min(sceneDist * 0.85, tailLenAU * 72.0);
          orientCometTails(item, posAU, velAU, tailLenScene, act * nightMult * Math.max(0.25, waveVis));
        } else {
          if (item.comaSprite) item.comaSprite.visible = false;
          if (item.ionTail) item.ionTail.group.visible = false;
          if (item.dustTail) item.dustTail.group.visible = false;

          if (discFade > 0.02) {
            const sizeBoost = Math.max(0.55, Math.min(1.6, 0.6 + Math.max(0, deltaMag) * 0.12));
            const glowDiam = 2 * sceneDist * Math.tan((fovNow * 0.0075 * sizeBoost) * DEG_TO_RAD);
            item.skyGlow.scale.set(glowDiam, glowDiam, 1);
            item.glowMat.opacity = Math.max(isSelected ? 0.85 : 0, waveVis * nightMult * discFade * 0.92);
            item.skyGlow.visible = item.glowMat.opacity > 0.02;
          } else {
            item.skyGlow.visible = false;
          }
        }
      }

      // עדכון אובייקט הבחירה ופאנל הנתונים
      item.pickObj.mag = visMag;
      item.pickObj.rAU = rAU;
      item.pickObj.deltaAU = deltaAU;
      item.pickObj.phaseDeg = phaseRad * RAD_TO_DEG;
      item.pickObj.elongDeg = elongDeg;
      item.pickObj.angRadiusDeg = Math.max(angRad * RAD_TO_DEG, b.category === "comet" && act > 0.1 ? (0.03 + act * 0.22) : 0.0005);
      if (threeZodiacGroup) {
        item.pickObj.dir.copy(dir).applyQuaternion(threeZodiacGroup.quaternion.clone().invert()).normalize();
      }
    } else {
      // מצב מערכת השמש (3D Space)
      item.visibleInHorizon = false;
      item.group.visible = true;
      item.orbitLine.visible = showMinorOrbits;

      if (isRealScaleSpace) {
        item.group.position.copy(posAU).multiplyScalar(72.0);
        const realR = Math.max(0.00012, b.radiusKm * SPACE_UNITS_PER_KM);
        const s = realR / b.displayRadius;
        if (b.squash) item.mesh.scale.set(s * b.squash[0], s * b.squash[1], s * b.squash[2]);
        else item.mesh.scale.setScalar(s);

        const dCam = camPos.distanceTo(item.group.position);
        const showDot = dCam > realR * 20;
        item.skyGlow.visible = showDot && !(b.category === "comet" && act > 0.1);
        if (item.skyGlow.visible) {
          const dotSize = dCam * (b.category === "dwarf" ? 0.014 : 0.011);
          item.skyGlow.scale.set(dotSize, dotSize, 1);
          item.glowMat.opacity = 0.88;
        }
      } else {
        const displayR = mapHelioAuToDisplayRadius(rAU);
        item.group.position.copy(posAU).multiplyScalar(displayR / Math.max(1e-6, rAU));
        if (b.squash) item.mesh.scale.set(b.squash[0], b.squash[1], b.squash[2]);
        else item.mesh.scale.setScalar(1.0);
        item.skyGlow.visible = false;
      }

      // זנבות שביט במבט החלל
      if (b.category === "comet" && item.comaSprite) {
        if (act > 0.04) {
          const cSize = isRealScaleSpace
            ? Math.max(0.8, camPos.distanceTo(item.group.position) * 0.018 * (0.6 + act))
            : (2.2 + 3.4 * act) * (b.tailScale || 1.0);
          item.comaSprite.scale.set(cSize, cSize, 1);
          item.comaMat.opacity = 0.45 + 0.50 * act;
          item.comaSprite.visible = true;

          const tailLen = isRealScaleSpace
            ? (0.06 + 0.35 * act) * 72.0 * (b.tailScale || 1.0)
            : (7.0 + 26.0 * act) * (b.tailScale || 1.0);
          orientCometTails(item, posAU, velAU, tailLen, 0.35 + 0.62 * act);
        } else {
          item.comaSprite.visible = false;
          item.ionTail.group.visible = false;
          item.dustTail.group.visible = false;
        }
      }
    }

    // סיבוב עצמי
    if (typeof b.Wdot === "number") {
      item.mesh.rotation.y = (((b.W0 || 0) + b.Wdot * daysFromJ2000) % 360) * DEG_TO_RAD;
    }

    // עדכון הירח כארון סביב פלוטו (מחזור 6.38723 ימים, נעול גאותית)
    if (item.charonObj) {
      const ch = item.charonObj;
      const pScale = item.mesh.scale.x || 1.0;
      ch.group.scale.setScalar(pScale);
      ch.pickObj.parentScale = pScale;

      const dtCh = jd - 2451544.5;
      const ang = (276.0 + (360.0 / 6.38723) * dtCh) * DEG_TO_RAD;
      const distLocal = (isGroundMode || isRealScaleSpace)
        ? b.displayRadius * (19596.0 / 1188.3)
        : b.displayRadius * 3.1;
      ch.mesh.position.set(Math.cos(ang) * distLocal, 0, -Math.sin(ang) * distLocal);
      ch.mesh.rotation.y = Math.atan2(ch.mesh.position.z, -ch.mesh.position.x);
      ch.mesh.visible = isGroundMode ? (fovNow < 0.08 && item.visibleInHorizon) : true;
    }
  });
}

function orientCometTails(item, posAU, velAU, tailLen, opacity) {
  if (!item.ionTail || !item.dustTail) return;
  const antiSun = _minorTmpDir.copy(posAU).normalize();

  // זנב יונים — מצביע ישר הרחק מהשמש
  item.ionTail.group.quaternion.setFromUnitVectors(_minorXAxis, antiSun);
  item.ionTail.group.scale.set(tailLen, tailLen * 0.14, tailLen * 0.14);
  item.ionTail.mat.opacity = Math.min(0.92, opacity * 0.90);
  item.ionTail.group.visible = item.ionTail.mat.opacity > 0.02;

  // זנב אבק — נטוי מעט אחורה לאורך מסלול השביט (לחץ קרינה + תנע זוויתי)
  const dustDir = _minorTmpVec.copy(antiSun);
  if (velAU && velAU.lengthSq() > 1e-12) {
    dustDir.addScaledVector(velAU.clone().normalize(), -0.34).normalize();
  }
  item.dustTail.group.quaternion.setFromUnitVectors(_minorXAxis, dustDir);
  item.dustTail.group.scale.set(tailLen * 0.82, tailLen * 0.24, tailLen * 0.24);
  item.dustTail.mat.opacity = Math.min(0.88, opacity * 0.82);
  item.dustTail.group.visible = item.dustTail.mat.opacity > 0.02;
}

function updateMinorBodiesLabelSizes(applyConstantPixelSize, camPos, tanHalfFov, viewportH) {
  if (isGroundMode || !minorBodiesList.length) return;
  minorBodiesList.forEach(item => {
    if (!item.label || !item.label.visible) return;
    const dist = Math.max(0.001, camPos.distanceTo(item.group.position));
    const visualR = item.data.displayRadius * item.mesh.scale.x;
    const offset = visualR + 2 * dist * tanHalfFov * (20 / viewportH);
    item.label.position.set(0, offset, 0);
    applyConstantPixelSize(item.label, 15);
  });
}

function getMinorBodiesInteractiveMeshes() {
  const out = [];
  minorBodiesList.forEach(item => {
    if (!item.group.visible) return;
    out.push(item.mesh);
    if (item.skyGlow && item.skyGlow.visible) out.push(item.skyGlow);
    if (item.comaSprite && item.comaSprite.visible) out.push(item.comaSprite);
    if (item.label && item.label.visible) out.push(item.label);
    if (item.charonObj && item.charonObj.mesh.visible) out.push(item.charonObj.mesh);
  });
  return out;
}

function findNearestMinorBodyInHorizon(rayWorldDir, fovDeg) {
  if (!isGroundMode || !minorBodiesList.length || !threeCamera) return null;
  const camPos = threeCamera.position;
  const tmpPos = new THREE.Vector3();
  const minDot = Math.cos(Math.max(0.00008, Math.min(0.85, fovDeg * 0.028)) * DEG_TO_RAD);
  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < minorBodiesList.length; i++) {
    const item = minorBodiesList[i];
    if (!item.visibleInHorizon) continue;
    item.mesh.getWorldPosition(tmpPos);
    const dir = tmpPos.sub(camPos).normalize();
    const dot = rayWorldDir.dot(dir);
    if (dot >= minDot) {
      const score = dot - item.visualMag * 0.00002;
      if (score > bestScore) {
        bestScore = score;
        best = item.pickObj;
      }
    }

    // בדיקת הירח כארון בזום קרוב על פלוטו
    if (item.charonObj && item.charonObj.mesh.visible && fovDeg < 0.06) {
      item.charonObj.mesh.getWorldPosition(tmpPos);
      const cDir = tmpPos.sub(camPos).normalize();
      const cDot = rayWorldDir.dot(cDir);
      if (cDot >= Math.cos(Math.max(0.00002, fovDeg * 0.04) * DEG_TO_RAD) && cDot > bestScore + 0.000001) {
        bestScore = cDot;
        best = item.charonObj.pickObj;
      }
    }
  }
  return best;
}

// הזנת תוויות שביטים, ננסיים ואסטרואידים לשכבת התוויות החכמה במבט האופק
function collectMinorBodyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, outCandidates) {
  if (!minorBodiesList.length) return;
  const tmpPos = new THREE.Vector3();
  const proj = new THREE.Vector3();
  const zoomSteps = Math.max(0, Math.log2(60 / Math.max(0.05, fovNow)));
  const lblMagLim = 6.2 + zoomSteps * 1.65;

  for (let i = 0; i < minorBodiesList.length; i++) {
    const item = minorBodiesList[i];
    if (!item.visibleInHorizon) continue;
    const b = item.data;
    const isSelected = (groundSelectedStar === item.pickObj);
    const isActiveComet = b.category === "comet" && item.cometActivity > 0.12 && item.visualMag < 9.5;
    const isBrightBody = item.visualMag <= lblMagLim;

    if (!isSelected && !isActiveComet && !isBrightBody) continue;
    if (!isSelected && fovNow > 30 && !isActiveComet && item.visualMag > 7.2) continue;

    item.mesh.getWorldPosition(tmpPos);
    const dirW = tmpPos.sub(camPos).normalize();
    const appLocalDir = dirW.clone().applyQuaternion(zQuat.clone().invert()).normalize();
    const sinAlt = appLocalDir.dot(localUp);
    if (sinAlt < 0.005) continue;
    if (appLocalDir.dot(localCamFwd) < cosViewCone) continue;
    proj.copy(camPos).addScaledVector(dirW, 100).project(threeCamera);
    if (proj.z > 1.0 || proj.z < -1.0) continue;

    const sx = (proj.x * 0.5 + 0.5) * cssW;
    const sy = (-proj.y * 0.5 + 0.5) * cssH;
    if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

    const horizonFade = Math.min(1, Math.max(0, sinAlt / 0.14));
    const icon = b.category === "comet" ? "☄️ " : (b.category === "dwarf" ? "🪐 " : "🪨 ");
    outCandidates.push({
      sx, sy,
      label: `${icon}${b.heb}`,
      type: b.category === "comet" ? "meteor" : (b.category === "dwarf" ? "nebula" : "galaxy"),
      alpha: isSelected ? 0.98 : Math.min(0.92, nightFactor * horizonFade * 0.90),
      priority: (isSelected ? 1000 : 0) + (isActiveComet ? 95 : 55) + Math.max(0, 15 - item.visualMag) * 2.5,
      isSelected,
      hideIcon: true
    });
  }
}

function jumpToMinorBodyEvent(eventKey) {
  const ev = MINOR_BODY_EVENTS[eventKey];
  if (!ev) return;

  activeDate = new Date(ev.y, ev.m - 1, ev.d);
  const tz = getLocationTimezone(activeLocationKey, activeDate);
  let localMin = ev.utcMin + tz * 60;
  while (localMin < 0) { localMin += 1440; activeDate.setDate(activeDate.getDate() - 1); }
  while (localMin >= 1440) { localMin -= 1440; activeDate.setDate(activeDate.getDate() + 1); }
  activeMinuteOfDay = localMin;

  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(localMin);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(localMin, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  // מוודא שהקטגוריה דלוקה
  const targetItem = minorBodiesList.find(x => x.data.id === ev.bodyId);
  if (targetItem) {
    setMinorBodyCategoryVisible(targetItem.data.category, true);
    const cbMap = { dwarf: "chkMinorDwarfs", asteroid: "chkMinorAsteroids", comet: "chkMinorComets" };
    const cb = document.getElementById(cbMap[targetItem.data.category]);
    if (cb) cb.checked = true;
  }

  if (typeof toggleDrawer === "function") toggleDrawer(false);
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  if (targetItem) {
    if (isGroundMode) {
      groundSelectedStar = targetItem.pickObj;
      groundTrackedTarget = null;
      groundTargetDir = null;
      isGroundLockActive = true;
    } else {
      focusOnObject(targetItem.mesh);
    }
  }
}


