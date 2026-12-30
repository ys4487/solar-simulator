/* =========================================================================
   interstellar-3d.js — מרחב בין-כוכבי בתלת-ממד ("שכונת הכוכבים" בשנות אור)
   • טוען ./stars/stars3d.bin + ./stars/stars3d-meta.json (נתוני פרלקסה של Stellarium / Gaia DR3)
   • 1.0 יחידת סצנה = 1.0 שנת אור, באותה אוריינטציה אקליפטית J2000 של שביל החלב
   • קווי 88 קבוצות הכוכבים נמתחים לעומק 3D אמיתי + טבעות מרחק ועמודי גובה + טיסה לכל כוכב
   ========================================================================= */

let isInterstellarMode = false;
let interstellarRootGroup = null;
let interstellarStarsPoints = null;
let interstellarStarsMat = null;
let interstellarSunGroup = null;
let interstellarSunCoreMesh = null;
let interstellarSunHaloSprite = null;
let interstellarRingsGroup = null;
let interstellarSpokesLine = null;
let interstellarSpokesMat = null;
let interstellarStemsLine = null;
let interstellarStemsMat = null;
let interstellarConstZodiacLines = null;
let interstellarConstOtherLines = null;

let interstellarDataLoaded = false;
let interstellarDataLoading = false;
let interstellarUsingFallback = false;
let interstellarStarCount = 0;
let interstellarPos = null;       // Float32Array (N * 3) in ly (Three.js Ecliptic J2000)
let interstellarAppMag = null;    // Float32Array (N)
let interstellarAbsMag = null;    // Float32Array (N)
let interstellarBV = null;        // Float32Array (N)
let interstellarDistLy = null;    // Float32Array (N)
let interstellarMetaIdx = null;   // Uint16Array (N)
let interstellarNamesTable = [];  // [[hip, engName, desig, con, rv10], ...]
let interstellarConstData = [];   // [{ id, z, s: [...] }, ...]
let interstellarLabelAnchors = []; // Precomputed famous/bright star indices for 2D labels & stems
let interstellarRingItems = [];   // [{ radiusLy, line, labelPos }]

let interstellarSelectedStar = null; // null = Sun (or none); object = selected 3D star
let interstellarFlyStartTarget = null;
let interstellarFlyStartCam = null;
let interstellarFlyTargetPos = null;
let interstellarFlyCamPos = null;
let interstellarFlyStartMs = 0;
let interstellarFlyDurationMs = 850;
let interstellarFlyActive = false;
let interstellarControlsHooked = false;

let showInterstellarConstellations = false;
let showInterstellarGridAndStems = true;
let showInterstellarLabels = true;
let isInterstellarCardCollapsed = false;

let interstellarSavedSpaceState = null;
let interstellarLabelsCanvas = null;
let interstellarLabelsCtx = null;
let interstellarUiBound = false;
let lastInterstellarHudReadoutMs = 0;

const INTERSTELLAR_LY_PER_PC = 3.261563777;
const INTERSTELLAR_AU_PER_LY = 63241.077;
const INTERSTELLAR_EPS_J2000 = 23.4392911 * DEG_TO_RAD;
const INTERSTELLAR_COS_EPS = Math.cos(INTERSTELLAR_EPS_J2000);
const INTERSTELLAR_SIN_EPS = Math.sin(INTERSTELLAR_EPS_J2000);

const INTERSTELLAR_HEB_EXTRA = {
  "Proxima Centauri": "פרוקסימה קנטאורי",
  "Rigil Kentaurus": "אלפא קנטאורי",
  "Barnard's Star": "כוכב ברנרד",
  "Ran": "אפסילון ארידני",
  "Tau Ceti": "טאו סטי",
  "Alcyone": "אלקיונה (כימה)",
  "Sirius": "סיריוס",
  "Procyon": "פרוקיון",
  "Altair": "אלטאיר",
  "Vega": "וגה",
  "Fomalhaut": "פומלהאוט",
  "Pollux": "פולוקס",
  "Arcturus": "ארקטורוס",
  "Capella": "קאפלה",
  "Castor": "קסטור",
  "Aldebaran": "אלדברן",
  "Regulus": "רגולוס",
  "Spica": "ספיקה",
  "Canopus": "קנופוס",
  "Polaris": "כוכב הצפון",
  "Betelgeuse": "ביטלג׳וז",
  "Antares": "אנטארס",
  "Rigel": "ריגל",
  "Mintaka": "מינטקה (חגורת אוריון)",
  "Alnitak": "אלניטק (חגורת אוריון)",
  "Alnilam": "אלנילם (חגורת אוריון)",
  "Deneb": "דנב",
  "Bellatrix": "בלאטריקס",
  "Dubhe": "דובה (העגלה הגדולה)",
  "Merak": "מרק (העגלה הגדולה)",
  "Alioth": "אליות (העגלה הגדולה)",
  "Mizar": "מיזר (העגלה הגדולה)",
  "Alkaid": "אלקאיד (העגלה הגדולה)",
  "Achernar": "אכרנר",
  "Hadar": "האדר",
  "Acrux": "אקרוקס"
};

// כוכבי גיבוי מובנים (משמשים רק אם המשתמש עדיין לא הריץ python build_interstellar_3d.py)
const INTERSTELLAR_FALLBACK_STARS = [
  [70890,  217.4289, -62.6795,   4.2465, 11.13,  1.82, "Proxima Centauri", "Alf Cen C", "Cen", -22.4],
  [71683,  219.9021, -60.8340,   4.344,  -0.01,  0.71, "Rigil Kentaurus",  "Alf Cen A", "Cen", -21.4],
  [87937,  269.4521,   4.6934,   5.963,   9.51,  1.74, "Barnard's Star",   "V2500 Oph", "Oph", -110.5],
  [32349,  101.2872, -16.7161,   8.60,   -1.46,  0.00, "Sirius",           "Alf CMa",   "CMa",  -5.5],
  [16537,   53.2327,  -9.4583,  10.47,    3.73,  0.88, "Ran",              "Eps Eri",   "Eri",  16.4],
  [37279,  114.8255,   5.2250,  11.46,    0.34,  0.42, "Procyon",          "Alf CMi",   "CMi",  -3.2],
  [8102,    26.0170, -15.9375,  11.91,    3.50,  0.72, "Tau Ceti",         "Tau Cet",   "Cet", -16.6],
  [97649,  297.6958,   8.8683,  16.73,    0.76,  0.22, "Altair",           "Alf Aql",   "Aql", -26.1],
  [91262,  279.2347,  38.7837,  25.04,    0.03,  0.00, "Vega",             "Alf Lyr",   "Lyr", -13.9],
  [113368, 344.4127, -29.6222,  25.13,    1.16,  0.09, "Fomalhaut",        "Alf PsA",   "PsA",   6.5],
  [37826,  116.3289,  28.0262,  33.78,    1.14,  1.00, "Pollux",           "Bet Gem",   "Gem",   3.2],
  [69673,  213.9153,  19.1824,  36.7,    -0.05,  1.23, "Arcturus",         "Alf Boo",   "Boo",  -5.2],
  [24608,   79.1723,  45.9980,  42.9,     0.08,  0.80, "Capella",          "Alf Aur",   "Aur",  29.2],
  [36850,  113.6494,  31.8883,  50.9,     1.58,  0.03, "Castor",           "Alf Gem",   "Gem",   6.0],
  [21421,   68.9802,  16.5093,  65.3,     0.86,  1.54, "Aldebaran",        "Alf Tau",   "Tau",  54.3],
  [49669,  152.0929,  11.9672,  79.3,     1.36, -0.11, "Regulus",          "Alf Leo",   "Leo",   5.9],
  [65474,  201.2983, -11.1613, 250.0,     0.97, -0.23, "Spica",            "Alf Vir",   "Vir",   1.0],
  [30438,   95.9880, -52.6957, 310.0,    -0.74,  0.15, "Canopus",          "Alf Car",   "Car",  20.3],
  [11767,   37.9546,  89.2641, 433.0,     1.98,  0.60, "Polaris",          "Alf UMi",   "UMi", -16.4],
  [17702,   56.8712,  24.1051, 444.0,     2.87, -0.09, "Alcyone",          "Eta Tau",   "Tau",  10.1],
  [27989,   88.7929,   7.4071, 548.0,     0.50,  1.85, "Betelgeuse",       "Alf Ori",   "Ori",  21.9],
  [80763,  247.3519, -26.4320, 550.0,     0.96,  1.83, "Antares",          "Alf Sco",   "Sco",  -3.4],
  [24436,   78.6345,  -8.2016, 863.0,     0.13, -0.03, "Rigel",            "Bet Ori",   "Ori",  17.8],
  [25930,   83.0017,  -0.2991, 1200.0,    2.23, -0.22, "Mintaka",          "Del Ori",   "Ori",  18.5],
  [26727,   85.1897,  -1.9426, 1260.0,    1.77, -0.21, "Alnitak",          "Zet Ori",   "Ori",  18.5],
  [26311,   84.0534,  -1.2019, 2000.0,    1.69, -0.18, "Alnilam",          "Eps Ori",   "Ori",  27.3],
  [102098, 310.3580,  45.2803, 2615.0,    1.25,  0.09, "Deneb",            "Alf Cyg",   "Cyg",  -4.9]
];

function getInterstellarHebName(engName) {
  if (!engName) return null;
  if (INTERSTELLAR_HEB_EXTRA[engName]) return INTERSTELLAR_HEB_EXTRA[engName];
  if (typeof HEBREW_STAR_NAMES !== "undefined" && HEBREW_STAR_NAMES[engName]) {
    return HEBREW_STAR_NAMES[engName];
  }
  return null;
}

function formatInterstellarDist(ly) {
  if (ly < 0.01) return "0 ש״א";
  if (ly < 10) return `${ly.toFixed(2)} ש״א`;
  if (ly < 100) return `${ly.toFixed(1)} ש״א`;
  return `${Math.round(ly).toLocaleString()} ש״א`;
}

function buildInterstellarStarRecord(idx) {
  if (idx < 0 || idx >= interstellarStarCount) return null;
  const p3 = idx * 3;
  const x = interstellarPos[p3];
  const y = interstellarPos[p3 + 1];
  const z = interstellarPos[p3 + 2];
  const distLy = interstellarDistLy[idx];
  const appMag = interstellarAppMag[idx];
  const absMag = interstellarAbsMag[idx];
  const bv = interstellarBV[idx];
  const mIdx = interstellarMetaIdx[idx];

  let hip = 0, engName = "", desig = "", con = "", rvKmS = 0;
  if (mIdx !== 65535 && interstellarNamesTable[mIdx]) {
    const row = interstellarNamesTable[mIdx];
    hip = row[0] || 0;
    engName = row[1] || "";
    desig = row[2] || "";
    con = row[3] || "";
    rvKmS = (row[4] || 0) * 0.1;
  }

  const hebName = getInterstellarHebName(engName);
  const shortLabel = hebName || engName || desig || (hip ? `HIP ${hip}` : `כוכב #${idx + 1}`);
  const displayName = hebName && engName ? `${hebName} (${engName})` : shortLabel;

  // שחזור קואורדינטות J2000 (RA/Dec) מהמיקום התלת-ממדי האקליפטי
  const invD = distLy > 1e-6 ? (1.0 / distLy) : 1.0;
  const tx = x * invD, ty = y * invD, tz = z * invD;
  const eqZ = ty * INTERSTELLAR_COS_EPS - tz * INTERSTELLAR_SIN_EPS;
  const eqY = -(ty * INTERSTELLAR_SIN_EPS + tz * INTERSTELLAR_COS_EPS);
  const eqX = tx;
  const decDeg = Math.asin(Math.max(-1, Math.min(1, eqZ))) * RAD_TO_DEG;
  const raDeg = ((Math.atan2(eqY, eqX) * RAD_TO_DEG) % 360 + 360) % 360;

  return {
    isInterstellarStar: true,
    isSunOrigin: false,
    idx,
    x, y, z,
    distLy,
    distPc: distLy / INTERSTELLAR_LY_PER_PC,
    plxMas: distLy > 0.01 ? (1000.0 * INTERSTELLAR_LY_PER_PC) / distLy : 0,
    appMag,
    absMag,
    luminositySolar: Math.pow(10, 0.4 * (4.83 - absMag)),
    bv,
    hip,
    hipId: hip ? String(hip) : "",
    engName,
    hebName,
    desig,
    con,
    rvKmS,
    raDeg,
    decDeg,
    shortLabel,
    name: displayName
  };
}

function getInterstellarSunRecord() {
  return {
    isInterstellarStar: true,
    isSunOrigin: true,
    idx: -1,
    x: 0, y: 0, z: 0,
    distLy: 0,
    distPc: 0,
    plxMas: 0,
    appMag: -26.74,
    absMag: 4.83,
    luminositySolar: 1.0,
    bv: 0.65,
    hip: 0,
    hipId: "",
    engName: "Sun",
    hebName: "השמש (מערכת השמש)",
    desig: "G2V",
    con: "",
    rvKmS: 0,
    raDeg: 0,
    decDeg: 0,
    shortLabel: "☀️ השמש",
    name: "☀️ השמש (מערכת השמש)"
  };
}

function ensureInterstellarLabelsCanvas() {
  if (interstellarLabelsCanvas) return interstellarLabelsCanvas;
  const host = document.getElementById("containerSolar");
  if (!host) return null;
  const cv = document.createElement("canvas");
  cv.id = "interstellarLabelsCanvas";
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:15;display:none;";
  host.appendChild(cv);
  interstellarLabelsCanvas = cv;
  interstellarLabelsCtx = cv.getContext("2d");
  return cv;
}

function createInterstellarSunGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, "rgba(255, 255, 240, 1.0)");
  g.addColorStop(0.18, "rgba(255, 232, 150, 0.95)");
  g.addColorStop(0.45, "rgba(251, 191, 36, 0.42)");
  g.addColorStop(0.78, "rgba(245, 158, 11, 0.10)");
  g.addColorStop(1.0, "rgba(245, 158, 11, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function ensureInterstellarRootGroup() {
  if (interstellarRootGroup || !threeScene) return interstellarRootGroup;
  interstellarRootGroup = new THREE.Group();
  interstellarRootGroup.visible = false;
  threeScene.add(interstellarRootGroup);

  // 1. סמן השמש במרכז (0, 0, 0) — נקודת כוכב חדה ונקייה (זהה לנקודת השמש במצב AU למעבר רציף ללא קפיצה!)
  interstellarSunGroup = new THREE.Group();
  const sunPinTex = (typeof createCrispStarPinpointTexture === "function")
    ? createCrispStarPinpointTexture()
    : createInterstellarSunGlowTexture();
  const sunPinMat = new THREE.SpriteMaterial({
    map: sunPinTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  interstellarSunCoreMesh = new THREE.Sprite(sunPinMat);
  interstellarSunCoreMesh.scale.set(1.0, 1.0, 1);
  interstellarSunGroup.add(interstellarSunCoreMesh);

  // הילה זהובה עדינה שנדלקת רק מרחוק (> 8 ש״א) כדי שמיקום השמש יבלוט מבין אלפי הכוכבים
  const sunGlowMat = new THREE.SpriteMaterial({
    map: createInterstellarSunGlowTexture(),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  interstellarSunHaloSprite = new THREE.Sprite(sunGlowMat);
  interstellarSunHaloSprite.scale.set(3.2, 3.2, 1);
  interstellarSunHaloSprite.visible = false;
  interstellarSunHaloSprite.userData.isSunHalo = true;
  interstellarSunGroup.add(interstellarSunHaloSprite);
  interstellarRootGroup.add(interstellarSunGroup);

  // 2. טבעות מרחק קונצנטריות במישור המילקה (y = 0) — כולל 0.1 ו-1 ש״א (ענן אורט) להמחשת המעבר ממערכת השמש
  interstellarRingsGroup = new THREE.Group();
  interstellarRingItems = [];
  const ringRadii = [0.1, 1, 10, 25, 50, 100, 250, 500, 1000, 2500];
  ringRadii.forEach((rLy, idx) => {
    const segs = 128;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rLy, 0, Math.sin(a) * rLy));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const isOortRing = rLy <= 1.0;
    const mat = new THREE.LineBasicMaterial({
      color: isOortRing ? 0xfbbf24 : (idx % 2 === 0 ? 0x38bdf8 : 0x6366f1),
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    interstellarRingsGroup.add(line);
    interstellarRingItems.push({
      radiusLy: rLy,
      line,
      mat,
      labelPos: new THREE.Vector3(rLy, 0, 0)
    });
  });

  // 4 קרני מצפן עדינות במישור (עד 2500 ש״א)
  const spokePts = [];
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 4);
    spokePts.push(
      new THREE.Vector3(-Math.cos(a) * 2500, 0, -Math.sin(a) * 2500),
      new THREE.Vector3(Math.cos(a) * 2500, 0, Math.sin(a) * 2500)
    );
  }
  const spokeGeo = new THREE.BufferGeometry().setFromPoints(spokePts);
  interstellarSpokesMat = new THREE.LineBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  interstellarSpokesLine = new THREE.LineSegments(spokeGeo, interstellarSpokesMat);
  interstellarSpokesLine.frustumCulled = false;
  interstellarSpokesLine.visible = false;
  interstellarRingsGroup.add(interstellarSpokesLine);
  interstellarRootGroup.add(interstellarRingsGroup);

  return interstellarRootGroup;
}

function buildInterstellarSceneGeometry() {
  const root = ensureInterstellarRootGroup();
  if (!root || !interstellarStarCount) return;

  // ניקוי גאומטריות קודמות אם נבנה מחדש
  if (interstellarStarsPoints) {
    root.remove(interstellarStarsPoints);
    interstellarStarsPoints.geometry?.dispose();
    interstellarStarsPoints = null;
  }
  if (interstellarStemsLine) {
    interstellarRingsGroup?.remove(interstellarStemsLine);
    interstellarStemsLine.geometry?.dispose();
    interstellarStemsLine = null;
  }
  if (interstellarConstZodiacLines) {
    root.remove(interstellarConstZodiacLines);
    interstellarConstZodiacLines.geometry?.dispose();
    interstellarConstZodiacLines = null;
  }
  if (interstellarConstOtherLines) {
    root.remove(interstellarConstOtherLines);
    interstellarConstOtherLines.geometry?.dispose();
    interstellarConstOtherLines = null;
  }

  const n = interstellarStarCount;
  const colors = new Float32Array(n * 3);

  // זיהוי כוכבי מפתח לתוויות ולעמודי גובה 3D
  interstellarLabelAnchors = [];
  const labelAnchorSet = new Set();

  for (let i = 0; i < n; i++) {
    const [cr, cg, cb] = (typeof bvToRgbColor === "function")
      ? bvToRgbColor(interstellarBV[i])
      : [1, 1, 1];
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;

    const mIdx = interstellarMetaIdx[i];
    let engName = "";
    if (mIdx !== 65535 && interstellarNamesTable[mIdx]) {
      engName = interstellarNamesTable[mIdx][1] || "";
    }
    const isFamous = Boolean(engName && INTERSTELLAR_HEB_EXTRA[engName]);
    const distLy = interstellarDistLy[i];
    const appMag = interstellarAppMag[i];

    if (isFamous && !labelAnchorSet.has(i)) {
      labelAnchorSet.add(i);
      interstellarLabelAnchors.push({ idx: i, priority: distLy < 30 ? 300 : (appMag < 1.2 ? 220 : 150) });
    }
  }
  interstellarLabelAnchors.sort((a, b) => b.priority - a.priority || interstellarDistLy[a.idx] - interstellarDistLy[b.idx]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(interstellarPos, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aAbsMag", new THREE.BufferAttribute(interstellarAbsMag, 1));

  interstellarStarsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uDeepFieldFade: { value: 0.0 },
      uSelectedPos: { value: new THREE.Vector3(0, 0, 0) },
      uHasSelected: { value: 0.0 }
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aColor;
      attribute float aAbsMag;
      uniform float uPixelRatio;
      uniform float uDeepFieldFade;
      uniform vec3 uSelectedPos;
      uniform float uHasSelected;
      varying vec3 vColor;
      varying float vVis;
      varying float vDeltaMag;

      void main() {
        vColor = aColor;
        float distCamLy = max(0.05, length(position - cameraPosition));
        float distCamPc = distCamLy / 3.2615638;
        // בהירות נראית פיזיקלית אמיתית ממיקום המצלמה הנוכחי (זהה 1:1 ל-AU סביב השמש!)
        float camMag = aAbsMag + 5.0 * (log(max(0.015, distCamPc)) * 0.43429448) - 5.0;

        // דחיפת קרבה מופעלת רק כשמתקרבים באמת לכוכב (< 4.0 ש״א — אפס השפעה בקו התפר ליד השמש)
        float proxCam = smoothstep(4.0, 0.35, distCamLy);
        float magLimit = 5.8 + uDeepFieldFade * 0.75 + proxCam * 7.2;
        float deltaMag = magLimit - camMag;

        // שמירת נראות ברורה לכוכב שנבחר כרגע ידנית (כגון ננס אדום חלש בתוך ריבוע המיקוד)
        if (uHasSelected > 0.5 && length(position - uSelectedPos) < 0.015) {
          deltaMag = max(deltaMag, 1.8);
        }

        vDeltaMag = deltaMag;
        vVis = smoothstep(-0.30, 0.85, deltaMag);

        // זהה לנוסחת sky-stars.js במצב חלל/AU (×0.55) + גדילה עדינה רק בקרבה של < 3.5 ש״א
        float clampedDelta = min(deltaMag, 10.5);
        float rawSize = 1.65 + pow(max(0.0, clampedDelta + 0.30), 1.55) * 1.15;
        float proxScale = 1.0 + smoothstep(3.5, 0.35, distCamLy) * 0.85;
        float finalSize = clamp(rawSize * 0.55 * proxScale * uPixelRatio, 1.45, 42.0);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (vVis > 0.01) ? finalSize : 0.0;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vColor;
      varying float vVis;
      varying float vDeltaMag;

      void main() {
        #include <logdepthbuf_fragment>
        if (vVis <= 0.01) discard;
        float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
        if (d > 1.0) discard;

        float brightT = clamp((vDeltaMag - 0.5) / 5.5, 0.0, 1.0);
        float coreExp = mix(5.2, 22.0, brightT);
        float core = exp(-d * d * coreExp);
        float halo = exp(-d * 4.3) * mix(0.12, 0.72, brightT) * smoothstep(1.0, 0.65, d);

        vec3 col = mix(vColor, vec3(1.0), core * mix(0.45, 0.90, brightT));
        float intensity = clamp(core + halo, 0.0, 1.0);
        float waveAlpha = mix(0.55, 1.0, clamp(vDeltaMag / 1.8, 0.0, 1.0));
        gl_FragColor = vec4(col, intensity * vVis * waveAlpha);
      }
    `
  });

  interstellarStarsPoints = new THREE.Points(geo, interstellarStarsMat);
  interstellarStarsPoints.frustumCulled = false;
  root.add(interstellarStarsPoints);

  // עמודי גובה אנכיים (Stems) עם Fade-In הדרגתי לפי מרחק מהשמש ולפי טווח המצלמה הנוכחי
  if (interstellarRingsGroup && interstellarLabelAnchors.length) {
    const stemPos = [];
    const stemDist = [];
    for (let k = 0; k < interstellarLabelAnchors.length; k++) {
      const idx = interstellarLabelAnchors[k].idx;
      const sx = interstellarPos[idx * 3];
      const sy = interstellarPos[idx * 3 + 1];
      const sz = interstellarPos[idx * 3 + 2];
      const sd = interstellarDistLy[idx];
      stemPos.push(sx, sy, sz, sx, 0, sz);
      stemDist.push(sd, sd);
    }
    const stemGeo = new THREE.BufferGeometry();
    stemGeo.setAttribute("position", new THREE.Float32BufferAttribute(stemPos, 3));
    stemGeo.setAttribute("aStarDist", new THREE.Float32BufferAttribute(stemDist, 1));
    interstellarStemsMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOverlayFade: { value: 0.0 },
        uCamScale: { value: 14.0 }
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float aStarDist;
        uniform float uOverlayFade;
        uniform float uCamScale;
        varying float vAlpha;
        void main() {
          float rangeFade = smoothstep(uCamScale * 3.6, uCamScale * 1.5, aStarDist);
          vAlpha = 0.24 * uOverlayFade * rangeFade;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying float vAlpha;
        void main() {
          #include <logdepthbuf_fragment>
          if (vAlpha <= 0.008) discard;
          gl_FragColor = vec4(0.22, 0.74, 0.97, vAlpha);
        }
      `
    });
    interstellarStemsLine = new THREE.LineSegments(stemGeo, interstellarStemsMat);
    interstellarStemsLine.frustumCulled = false;
    interstellarStemsLine.visible = false;
    interstellarRingsGroup.add(interstellarStemsLine);
  }

  // קווי כל 88 קבוצות הכוכבים בעומק 3D אמיתי (מתמתחים כשהמצלמה סוטה מהשמש!)
  if (interstellarConstData && interstellarConstData.length) {
    const zPos = [];
    const oPos = [];
    for (let c = 0; c < interstellarConstData.length; c++) {
      const item = interstellarConstData[c];
      const target = item.z ? zPos : oPos;
      const segs = item.s;
      for (let k = 0; k + 1 < segs.length; k += 2) {
        const i1 = segs[k], i2 = segs[k + 1];
        if (i1 < 0 || i1 >= n || i2 < 0 || i2 >= n) continue;
        target.push(
          interstellarPos[i1 * 3], interstellarPos[i1 * 3 + 1], interstellarPos[i1 * 3 + 2],
          interstellarPos[i2 * 3], interstellarPos[i2 * 3 + 1], interstellarPos[i2 * 3 + 2]
        );
      }
    }
    if (zPos.length) {
      const zGeo = new THREE.BufferGeometry();
      zGeo.setAttribute("position", new THREE.Float32BufferAttribute(zPos, 3));
      const zMat = new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.48,
        depthWrite: false
      });
      interstellarConstZodiacLines = new THREE.LineSegments(zGeo, zMat);
      interstellarConstZodiacLines.frustumCulled = false;
      interstellarConstZodiacLines.visible = showInterstellarConstellations;
      root.add(interstellarConstZodiacLines);
    }
    if (oPos.length) {
      const oGeo = new THREE.BufferGeometry();
      oGeo.setAttribute("position", new THREE.Float32BufferAttribute(oPos, 3));
      const oMat = new THREE.LineBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.26,
        depthWrite: false
      });
      interstellarConstOtherLines = new THREE.LineSegments(oGeo, oMat);
      interstellarConstOtherLines.frustumCulled = false;
      interstellarConstOtherLines.visible = showInterstellarConstellations;
      root.add(interstellarConstOtherLines);
    }
  }

  applyInterstellarLayerToggles();
}

function loadInterstellarFallbackData() {
  interstellarUsingFallback = true;
  const n = INTERSTELLAR_FALLBACK_STARS.length;
  interstellarStarCount = n;
  interstellarPos = new Float32Array(n * 3);
  interstellarAppMag = new Float32Array(n);
  interstellarAbsMag = new Float32Array(n);
  interstellarBV = new Float32Array(n);
  interstellarDistLy = new Float32Array(n);
  interstellarMetaIdx = new Uint16Array(n);
  interstellarNamesTable = [];
  interstellarConstData = [];

  for (let i = 0; i < n; i++) {
    const [hip, raDeg, decDeg, distLy, appMag, bv, engName, desig, con, rv] = INTERSTELLAR_FALLBACK_STARS[i];
    const ra = raDeg * DEG_TO_RAD, dec = decDeg * DEG_TO_RAD;
    const ex = Math.cos(dec) * Math.cos(ra);
    const ey = Math.cos(dec) * Math.sin(ra);
    const ez = Math.sin(dec);
    const tx = ex;
    const ty = ez * INTERSTELLAR_COS_EPS - ey * INTERSTELLAR_SIN_EPS;
    const tz = -ez * INTERSTELLAR_SIN_EPS - ey * INTERSTELLAR_COS_EPS;

    interstellarPos[i * 3] = tx * distLy;
    interstellarPos[i * 3 + 1] = ty * distLy;
    interstellarPos[i * 3 + 2] = tz * distLy;
    interstellarDistLy[i] = distLy;
    interstellarAppMag[i] = appMag;
    interstellarAbsMag[i] = appMag - 5.0 * Math.log10(Math.max(0.1, distLy / INTERSTELLAR_LY_PER_PC)) + 5.0;
    interstellarBV[i] = bv;
    interstellarMetaIdx[i] = i;
    interstellarNamesTable.push([hip, engName, desig, con, Math.round(rv * 10)]);
  }
  interstellarDataLoaded = true;
  buildInterstellarSceneGeometry();
  updateInterstellarStatusBanner();
}

function loadInterstellarDataIfNeeded() {
  if (interstellarDataLoaded || interstellarDataLoading) return Promise.resolve();
  interstellarDataLoading = true;
  updateInterstellarStatusBanner("⏳ טוען את שכונת הכוכבים בתלת-ממד...");

  return Promise.all([
    fetch("./stars/stars3d.bin").then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
    fetch("./stars/stars3d-meta.json").then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
  ])
    .then(([buf, meta]) => {
      const dv = new DataView(buf);
      if (buf.byteLength < 12 ||
          dv.getUint8(0) !== 83 || dv.getUint8(1) !== 84 || dv.getUint8(2) !== 51 || dv.getUint8(3) !== 68) {
        throw new Error("Invalid ST3D binary header");
      }
      const count = dv.getUint32(4, true);
      if (!count || buf.byteLength < 12 + count * 20) {
        throw new Error("Truncated ST3D file");
      }

      interstellarStarCount = count;
      interstellarPos = new Float32Array(count * 3);
      interstellarAppMag = new Float32Array(count);
      interstellarAbsMag = new Float32Array(count);
      interstellarBV = new Float32Array(count);
      interstellarDistLy = new Float32Array(count);
      interstellarMetaIdx = new Uint16Array(count);

      let off = 12;
      for (let i = 0; i < count; i++, off += 20) {
        const x = dv.getFloat32(off, true);
        const y = dv.getFloat32(off + 4, true);
        const z = dv.getFloat32(off + 8, true);
        interstellarPos[i * 3] = x;
        interstellarPos[i * 3 + 1] = y;
        interstellarPos[i * 3 + 2] = z;
        interstellarDistLy[i] = Math.hypot(x, y, z);
        interstellarAppMag[i] = dv.getInt16(off + 12, true) * 0.001;
        interstellarAbsMag[i] = dv.getInt16(off + 14, true) * 0.001;
        interstellarBV[i] = dv.getInt16(off + 16, true) * 0.001;
        interstellarMetaIdx[i] = dv.getUint16(off + 18, true);
      }

      interstellarNamesTable = Array.isArray(meta.names) ? meta.names : [];
      interstellarConstData = Array.isArray(meta.constellations) ? meta.constellations : [];
      interstellarUsingFallback = false;
      interstellarDataLoaded = true;
      buildInterstellarSceneGeometry();
      updateInterstellarStatusBanner();
    })
    .catch(() => {
      loadInterstellarFallbackData();
    })
    .finally(() => {
      interstellarDataLoading = false;
    });
}

function updateInterstellarStatusBanner(customText = null) {
  const subEl = document.getElementById("interstellarCardSubtitle");
  const warnEl = document.getElementById("interstellarFallbackHint");
  if (subEl) {
    if (customText) {
      subEl.textContent = customText;
    } else if (interstellarUsingFallback) {
      subEl.textContent = `תצוגה מקדימה (${interstellarStarCount} כוכבים מרכזיים)`;
    } else {
      subEl.textContent = `${interstellarStarCount.toLocaleString()} כוכבים אמיתיים במרחב 3D (שנות אור)`;
    }
  }
  if (warnEl) {
    warnEl.classList.toggle("hidden", !interstellarUsingFallback);
  }
}

function applyInterstellarLayerToggles() {
  if (interstellarConstZodiacLines) interstellarConstZodiacLines.visible = showInterstellarConstellations;
  if (interstellarConstOtherLines) interstellarConstOtherLines.visible = showInterstellarConstellations;
  if (interstellarRingsGroup) interstellarRingsGroup.visible = showInterstellarGridAndStems;
}

function setSolarSystemObjectsForInterstellar(hideSolar, skipCameraRestore = false) {
  if (hideSolar) {
    interstellarSavedSpaceState = {
      sunVis: threeSunMesh ? threeSunMesh.visible : true,
      coronaVis: threeSunCorona ? threeSunCorona.visible : true,
      sunLabelVis: threeSunLabel ? threeSunLabel.visible : false,
      minorVis: typeof minorBodiesRootGroup !== "undefined" && minorBodiesRootGroup ? minorBodiesRootGroup.visible : true,
      scVis: typeof spacecraftRootGroup !== "undefined" && spacecraftRootGroup ? spacecraftRootGroup.visible : true,
      zodiacChildVis: threeZodiacGroup ? threeZodiacGroup.children.map(ch => ch.visible) : [],
      mwOpacity: (typeof milkyWayMat !== "undefined" && milkyWayMat && milkyWayMat.uniforms?.uOpacity)
        ? milkyWayMat.uniforms.uOpacity.value
        : 0.35,
      camPos: threeCamera ? threeCamera.position.clone() : new THREE.Vector3(0, 160, 320),
      ctrlTarget: threeControls ? threeControls.target.clone() : new THREE.Vector3(0, 0, 0),
      focused: typeof focusedTarget !== "undefined" ? focusedTarget : null
    };

    if (threeSunMesh) threeSunMesh.visible = false;
    if (threeSunCorona) threeSunCorona.visible = false;
    if (threeSunLabel) threeSunLabel.visible = false;
    if (typeof threeSunFarDotSprite !== "undefined" && threeSunFarDotSprite) threeSunFarDotSprite.visible = false;
    if (typeof threeSunLensFlareSprites !== "undefined") {
      threeSunLensFlareSprites.forEach(sp => { sp.visible = false; });
    }
    threePlanets.forEach(pObj => {
      if (pObj.group) pObj.group.visible = false;
      if (pObj.orbitGroup) pObj.orbitGroup.visible = false;
    });
    if (typeof minorBodiesRootGroup !== "undefined" && minorBodiesRootGroup) minorBodiesRootGroup.visible = false;
    if (typeof spacecraftRootGroup !== "undefined" && spacecraftRootGroup) spacecraftRootGroup.visible = false;

    // בכיפת השמיים משאירים רק את פס שביל החלב העדין כרקע באינסוף (מיושר 100% עם כוכבי ה-3D!)
    if (threeZodiacGroup) {
      threeZodiacGroup.children.forEach(ch => {
        const isMw = (typeof milkyWayMesh !== "undefined" && ch === milkyWayMesh);
        ch.visible = Boolean(isMw && (typeof showMilkyWayLayer === "undefined" || showMilkyWayLayer));
      });
      if (typeof milkyWayMat !== "undefined" && milkyWayMat && milkyWayMat.uniforms?.uOpacity) {
        milkyWayMat.uniforms.uOpacity.value = 0.24;
      }
    }
  } else if (interstellarSavedSpaceState) {
    const st = interstellarSavedSpaceState;
    interstellarSavedSpaceState = null;

    if (threeSunMesh) threeSunMesh.visible = st.sunVis;
    if (threeSunCorona) threeSunCorona.visible = st.coronaVis;
    if (threeSunLabel) threeSunLabel.visible = st.sunLabelVis;
    threePlanets.forEach(pObj => {
      if (pObj.group) pObj.group.visible = true;
      if (pObj.orbitGroup) pObj.orbitGroup.visible = true;
    });
    if (typeof minorBodiesRootGroup !== "undefined" && minorBodiesRootGroup) minorBodiesRootGroup.visible = st.minorVis;
    if (typeof spacecraftRootGroup !== "undefined" && spacecraftRootGroup) spacecraftRootGroup.visible = st.scVis;
    if (threeZodiacGroup) {
      threeZodiacGroup.children.forEach((ch, idx) => {
        if (idx < st.zodiacChildVis.length) ch.visible = st.zodiacChildVis[idx];
      });
      if (typeof milkyWayMat !== "undefined" && milkyWayMat && milkyWayMat.uniforms?.uOpacity) {
        milkyWayMat.uniforms.uOpacity.value = st.mwOpacity;
      }
    }
    if (!skipCameraRestore && !isGroundMode && threeCamera && threeControls) {
      threeCamera.position.copy(st.camPos);
      threeControls.target.copy(st.ctrlTarget);
      if (typeof focusedTarget !== "undefined") focusedTarget = st.focused;
      if (typeof syncSpaceTopNavActiveButton === "function") syncSpaceTopNavActiveButton();
      if (typeof applySpaceCameraFarAndLimits === "function") applySpaceCameraFarAndLimits();
      if (typeof syncSpaceSkyboxTransform === "function") syncSpaceSkyboxTransform();
      threeControls.update();
    }
    if (typeof applyHorizonCleanSky === "function") applyHorizonCleanSky();
  }
}

function enterInterstellar3DMode(customCamDir = null, customDistLy = null) {
  if (isInterstellarMode) return;
  if (activeView !== "solar" && typeof switchView === "function") {
    switchView("solar");
  }
  if (!isThreeInitialized && typeof initSolarSystem3D === "function") {
    initSolarSystem3D();
  }
  if (typeof setGlobalCrescentMapVisible === "function" && typeof showGlobalCrescentMap !== "undefined" && showGlobalCrescentMap) {
    setGlobalCrescentMapVisible(false, false);
  }
  if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);

  isInterstellarMode = true;
  ensureInterstellarRootGroup();
  ensureInterstellarLabelsCanvas();
  setSolarSystemObjectsForInterstellar(true);

  if (interstellarRootGroup) interstellarRootGroup.visible = true;
  if (interstellarLabelsCanvas) interstellarLabelsCanvas.style.display = "block";

  const startDistLy = (typeof customDistLy === "number" && customDistLy > 0) ? customDistLy : 1.0;
  const startDir = (customCamDir && customCamDir.lengthSq() > 1e-6)
    ? customCamDir.clone().normalize()
    : new THREE.Vector3(0.0, 0.36, 0.933).normalize();

  if (threeCamera) {
    threeCamera.near = 0.002;
    threeCamera.far = 500000;
    threeCamera.fov = 45;
    threeCamera.position.copy(startDir.multiplyScalar(startDistLy));
    threeCamera.updateProjectionMatrix();
  }
  if (threeControls) {
    threeControls.target.set(0, 0, 0);
    threeControls.minDistance = 0.008; // מאפשר צלילה חלקה מתחת ל-0.0145 ש״א ישירות לתוך מערכת השמש ב-AU
    threeControls.maxDistance = 6800;
    threeControls.zoomSpeed = 1.55;
    threeControls.rotateSpeed = 1.0;
    threeControls.update();
    ensureInterstellarControlsHooked();
  }
  if (typeof focusedTarget !== "undefined") focusedTarget = null;
  if (typeof syncSpaceTopNavActiveButton === "function") syncSpaceTopNavActiveButton();
  interstellarSelectedStar = getInterstellarSunRecord();
  interstellarFlyActive = false;

  const chkConst = document.getElementById("chkInterstellarConst3D");
  if (chkConst) chkConst.checked = showInterstellarConstellations;

  const btn = document.getElementById("btnToggleInterstellar3D");
  if (btn) btn.classList.add("active-nav-btn");
  const card = document.getElementById("interstellarHudCard");
  if (card) card.classList.remove("hidden");
  if (typeof updateInterstellarCardLayout === "function") {
    updateInterstellarCardLayout();
    requestAnimationFrame(updateInterstellarCardLayout);
  }

  loadInterstellarDataIfNeeded().then(() => {
    if (isInterstellarMode && typeof updateAstroInfoPanel === "function") {
      updateAstroInfoPanel(true);
    }
  });

  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

// מעבר רציף ושקוף ממצב AU החוצה אל המרחב הבין-כוכבי באותו כיוון מצלמה בדיוק
function enterInterstellarFromAUSeamless(camDirFromSun, startDistLy) {
  enterInterstellar3DMode(camDirFromSun, startDistLy);
  if (typeof updateInterstellar3DFrame === "function") {
    updateInterstellar3DFrame();
  }
}

function exitInterstellar3DMode(skipRestoreCamera = false) {
  if (!isInterstellarMode) return;
  isInterstellarMode = false;
  interstellarFlyActive = false;

  if (interstellarRootGroup) interstellarRootGroup.visible = false;
  if (interstellarLabelsCanvas) {
    interstellarLabelsCanvas.style.display = "none";
    if (interstellarLabelsCtx) {
      interstellarLabelsCtx.clearRect(0, 0, interstellarLabelsCanvas.width, interstellarLabelsCanvas.height);
    }
  }

  setSolarSystemObjectsForInterstellar(false, skipRestoreCamera);
  if (threeCamera) {
    threeCamera.near = 0.0005;
    threeCamera.updateProjectionMatrix();
  }
  if (threeControls && !isRealScaleSpace) {
    threeControls.zoomSpeed = 1.0;
  }

  const btn = document.getElementById("btnToggleInterstellar3D");
  if (btn) btn.classList.remove("active-nav-btn");
  const card = document.getElementById("interstellarHudCard");
  if (card) card.classList.add("hidden");
  const tip = document.getElementById("skyHoverTooltip");
  if (tip) tip.style.display = "none";
  if (typeof updateSpaceScaleBadgeUI === "function" && (!isRealScaleSpace || skipRestoreCamera)) {
    updateSpaceScaleBadgeUI(null, 0);
  }

  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

// מעבר רציף ושקוף מהמרחב הבין-כוכבי פנימה אל מערכת השמש ב-AU מאותה זווית מצלמה בדיוק
function exitInterstellarToAUSeamless(camDirFromSun, targetDistAU) {
  if (!isInterstellarMode) return;
  exitInterstellar3DMode(true);

  if (typeof setRealScaleSpaceMode === "function") {
    setRealScaleSpaceMode(true);
  }
  const dir = (camDirFromSun && camDirFromSun.lengthSq() > 1e-6)
    ? camDirFromSun.clone().normalize()
    : new THREE.Vector3(0.0, 0.36, 0.933).normalize();
  const distUnits = Math.max(25000, Math.min(66000, (Number(targetDistAU) || 880) * 72.0));

  if (typeof focusedTarget !== "undefined") focusedTarget = null;
  if (typeof syncSpaceTopNavActiveButton === "function") syncSpaceTopNavActiveButton();
  if (typeof isZoomingToTarget !== "undefined") isZoomingToTarget = false;
  if (typeof isLerpingTarget !== "undefined") isLerpingTarget = false;

  if (threeCamera && threeControls) {
    threeControls.target.set(0, 0, 0);
    threeCamera.position.copy(dir.multiplyScalar(distUnits));
    threeControls.zoomSpeed = 2.0;
    threeControls.update();
  }
  if (typeof syncSpaceSkyboxTransform === "function") syncSpaceSkyboxTransform();
  if (typeof applyAuSolarSystemFadeByDist === "function") {
    applyAuSolarSystemFadeByDist(distUnits / 72.0);
  } else if (typeof applyAuSolarSystemFade === "function") {
    applyAuSolarSystemFade(0.0);
  }
  if (typeof threeSunFarDotSprite !== "undefined" && threeSunFarDotSprite && threeSunFarDotSprite.material) {
    threeSunFarDotSprite.visible = true;
    const s = distUnits * 0.022;
    threeSunFarDotSprite.scale.set(s, s, 1);
    threeSunFarDotSprite.material.opacity = 0.96;
  }
}

function toggleInterstellar3DMode(force) {
  const next = typeof force === "boolean" ? force : !isInterstellarMode;
  if (next) enterInterstellar3DMode();
  else exitInterstellar3DMode(false);
}

function cancelInterstellarFlight() {
  interstellarFlyActive = false;
}

function ensureInterstellarControlsHooked() {
  if (interstellarControlsHooked || typeof threeControls === "undefined" || !threeControls) return;
  interstellarControlsHooked = true;
  threeControls.addEventListener("start", cancelInterstellarFlight);
  if (typeof threeRenderer !== "undefined" && threeRenderer && threeRenderer.domElement) {
    threeRenderer.domElement.addEventListener("wheel", () => {
      if (isInterstellarMode) cancelInterstellarFlight();
    }, { passive: true });
  }
}

function startInterstellarFlight(targetPos, camPos) {
  if (!threeCamera || !threeControls) return;
  ensureInterstellarControlsHooked();
  interstellarFlyStartTarget = threeControls.target.clone();
  interstellarFlyStartCam = threeCamera.position.clone();
  interstellarFlyTargetPos = targetPos.clone();
  interstellarFlyCamPos = camPos.clone();

  const travelDist = Math.max(
    interstellarFlyStartTarget.distanceTo(interstellarFlyTargetPos),
    interstellarFlyStartCam.distanceTo(interstellarFlyCamPos)
  );
  // משך טיסה קבוע ומבוקר (0.55 עד 1.15 שניות) — מסתיים תמיד בצורה חלקה בלי להיתקע על כוכבים רחוקים
  const logFactor = Math.min(1.0, Math.log10(1.0 + travelDist) / 3.6);
  interstellarFlyDurationMs = 550 + logFactor * 600;
  interstellarFlyStartMs = performance.now();
  interstellarFlyActive = true;
}

function flyToInterstellarPoint(targetVec, orbitDistLy) {
  if (!isInterstellarMode || !threeCamera || !threeControls) return;
  const dist = Math.max(0.4, Math.min(4800, orbitDistLy || 12));
  const curOffset = threeCamera.position.clone().sub(threeControls.target);
  if (curOffset.lengthSq() < 1e-4) curOffset.set(0, 0.36, 0.933);
  curOffset.normalize().multiplyScalar(dist);

  startInterstellarFlight(targetVec, targetVec.clone().add(curOffset));
}

function focusInterstellarStarByIndex(idx, customOrbitDist = null) {
  if (idx === -1) {
    interstellarSelectedStar = getInterstellarSunRecord();
    flyToInterstellarPoint(new THREE.Vector3(0, 0, 0), customOrbitDist || 1.0);
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
    return;
  }
  const rec = buildInterstellarStarRecord(idx);
  if (!rec) return;
  interstellarSelectedStar = rec;
  const idealDist = customOrbitDist || (rec.absMag > 10.0 ? 1.8 : Math.max(2.6, Math.min(35, rec.distLy < 15 ? 3.4 : (rec.distLy < 80 ? 10.0 : 24.0))));
  flyToInterstellarPoint(new THREE.Vector3(rec.x, rec.y, rec.z), idealDist);
  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

function focusInterstellarStarByHipOrName(query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q || q === "sun" || q === "שמש" || q === "השמש") {
    focusInterstellarStarByIndex(-1, 1.0);
    return true;
  }
  const qNum = /^\d+$/.test(q) ? parseInt(q, 10) : -1;
  for (let i = 0; i < interstellarStarCount; i++) {
    const mIdx = interstellarMetaIdx[i];
    if (mIdx === 65535) continue;
    const row = interstellarNamesTable[mIdx];
    if (!row) continue;
    if (qNum > 0 && row[0] === qNum) {
      focusInterstellarStarByIndex(i);
      return true;
    }
    const eng = (row[1] || "").toLowerCase();
    const des = (row[2] || "").toLowerCase();
    const heb = (getInterstellarHebName(row[1]) || "").toLowerCase();
    if (eng === q || heb === q || des === q) {
      focusInterstellarStarByIndex(i);
      return true;
    }
  }
  return false;
}

function setInterstellarScalePreset(radiusLy) {
  if (!isInterstellarMode || !threeCamera || !threeControls) return;
  const r = Math.max(5, Math.min(5500, Number(radiusLy) || 50));
  const target = interstellarSelectedStar
    ? new THREE.Vector3(interstellarSelectedStar.x, interstellarSelectedStar.y, interstellarSelectedStar.z)
    : new THREE.Vector3(0, 0, 0);
  const elevDir = new THREE.Vector3(0.22, 0.46, 0.86).normalize();
  startInterstellarFlight(target, target.clone().addScaledVector(elevDir, r * 1.45));
}

// זיהוי כוכב 3D הקרוב ביותר לקרן העכבר (ריחוף ולחיצה)
function findNearestInterstellarStar(ray) {
  if (!isInterstellarMode || !ray || !threeCamera) return null;

  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  const tanTol = Math.tan(1.65 * DEG_TO_RAD); // רדיוס זיהוי נוח (~24 פיקסלים)

  let bestIdx = -999; // -1 = השמש
  let bestScore = Infinity;

  // 1. בדיקת השמש ב-(0,0,0)
  const ts = (-ox) * dx + (-oy) * dy + (-oz) * dz;
  if (ts > 0.1) {
    const px = -ox - ts * dx, py = -oy - ts * dy, pz = -oz - ts * dz;
    const perp = Math.hypot(px, py, pz);
    const ratio = perp / ts;
    if (ratio < tanTol * 1.35) {
      bestIdx = -1;
      bestScore = ratio * 0.65;
    }
  }

  // 2. בדיקת כל כוכבי ה-3D
  const n = interstellarStarCount;
  const pos = interstellarPos;
  const absM = interstellarAbsMag;
  const mIdxArr = interstellarMetaIdx;
  for (let i = 0; i < n; i++) {
    const p3 = i * 3;
    const vx = pos[p3] - ox;
    const vy = pos[p3 + 1] - oy;
    const vz = pos[p3 + 2] - oz;
    const t = vx * dx + vy * dy + vz * dz;
    if (t <= 0.08) continue;

    const px = vx - t * dx;
    const py = vy - t * dy;
    const pz = vz - t * dz;
    const perpSq = px * px + py * py + pz * pz;
    const maxPerp = t * tanTol;
    if (perpSq > maxPerp * maxPerp) continue;

    const angRatio = Math.sqrt(perpSq) / t;
    // העדפה קלה לכוכב בהיר יותר או בעל שם כאשר שניים צמודים בקו הראייה
    const camPc = Math.max(0.05, t / INTERSTELLAR_LY_PER_PC);
    const camMag = absM[i] + 5.0 * Math.log10(camPc) - 5.0;
    const namedBonus = mIdxArr[i] !== 65535 ? 0.86 : 1.0;
    const magWeight = 1.0 + Math.max(0, camMag - 2.0) * 0.05;
    const score = angRatio * namedBonus * magWeight;

    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx === -1) return getInterstellarSunRecord();
  if (bestIdx >= 0) return buildInterstellarStarRecord(bestIdx);
  return null;
}

function getInterstellarHoverLabel(ray) {
  const hit = findNearestInterstellarStar(ray);
  if (!hit) return null;
  if (hit.isSunOrigin) return "☀️ השמש (מערכת השמש) • 0 שנות אור";
  return `⭐ ${hit.name} • ${formatInterstellarDist(hit.distLy)}`;
}

function handleInterstellarPointerClick(ray) {
  const hit = findNearestInterstellarStar(ray);
  if (!hit) return false;
  focusInterstellarStarByIndex(hit.idx);
  return true;
}

function renderInterstellarLabelsOverlay() {
  const cv = ensureInterstellarLabelsCanvas();
  if (!cv || !interstellarLabelsCtx || !threeCamera || !threeRenderer) return;

  const rect = threeRenderer.domElement.getBoundingClientRect();
  const cssW = Math.max(1, Math.round(rect.width));
  const cssH = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
  }

  const ctx = interstellarLabelsCtx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const camPos = threeCamera.position;
  const camDistSun = camPos.length();
  const proj = new THREE.Vector3();
  const placedBoxes = [];

  const canPlaceBox = (x, y, w, h) => {
    for (let i = 0; i < placedBoxes.length; i++) {
      const b = placedBoxes[i];
      if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return false;
    }
    placedBoxes.push({ x, y, w, h });
    return true;
  };

  // דעיכה חלקה בקו התפר (1,000 AU -> 0.15 ש״א) וכניסה הדרגתית של תוויות כוכבים רחוקים רק מ-1.8 ש״א ומעלה
  const sunHudFade = Math.max(0.0, Math.min(1.0, (camDistSun - 0.035) / 0.12));
  const starLabelsFade = Math.max(0.0, Math.min(1.0, (camDistSun - 1.8) / 5.5));

  // 1. ריבוע מיקוד 4-פינות נקי וחד סביב הכוכב הנבחר או נקודת השמש
  if (interstellarSelectedStar) {
    const retAlpha = interstellarSelectedStar.isSunOrigin ? sunHudFade : 1.0;
    if (retAlpha > 0.02) {
      proj.set(interstellarSelectedStar.x, interstellarSelectedStar.y, interstellarSelectedStar.z).project(threeCamera);
      if (proj.z >= -1 && proj.z <= 1) {
        const sx = (proj.x * 0.5 + 0.5) * cssW;
        const sy = (-proj.y * 0.5 + 0.5) * cssH;
        const half = 13;
        if (sx >= -30 && sx <= cssW + 30 && sy >= -30 && sy <= cssH + 30) {
          const cl = 6;
          ctx.save();
          ctx.globalAlpha = retAlpha;
          ctx.strokeStyle = interstellarSelectedStar.isSunOrigin ? "#fbbf24" : "#7dd3fc";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx - half, sy - half + cl); ctx.lineTo(sx - half, sy - half); ctx.lineTo(sx - half + cl, sy - half);
          ctx.moveTo(sx + half - cl, sy - half); ctx.lineTo(sx + half, sy - half); ctx.lineTo(sx + half, sy - half + cl);
          ctx.moveTo(sx - half, sy + half - cl); ctx.lineTo(sx - half, sy + half); ctx.lineTo(sx - half + cl, sy + half);
          ctx.moveTo(sx + half - cl, sy + half); ctx.lineTo(sx + half, sy + half); ctx.lineTo(sx + half, sy + half - cl);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  // 2. תוויות טבעות המרחק (0.1 ש״א, 1 ש״א ענן אורט, 10–2,500 ש״א)
  if (showInterstellarGridAndStems && interstellarRingItems.length) {
    ctx.font = "600 10px 'Assistant', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < interstellarRingItems.length; i++) {
      const it = interstellarRingItems[i];
      const op = it.mat.opacity;
      if (op < 0.08) continue;
      proj.copy(it.labelPos).project(threeCamera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * cssW;
      const sy = (-proj.y * 0.5 + 0.5) * cssH;
      if (sx < 30 || sx > cssW - 30 || sy < 20 || sy > cssH - 20) continue;
      const txt = it.radiusLy === 1 ? "1 ש״א (ענן אורט)" : (it.radiusLy < 1 ? `${it.radiusLy} ש״א` : `${it.radiusLy.toLocaleString()} ש״א`);
      const bw = it.radiusLy === 1 ? 92 : 56;
      if (!canPlaceBox(sx - bw * 0.5, sy - 9, bw, 18)) continue;
      const baseRgb = it.radiusLy <= 1 ? "251, 191, 36" : "125, 211, 252";
      ctx.fillStyle = `rgba(${baseRgb}, ${Math.min(0.88, op * 2.5)})`;
      ctx.fillText(txt, sx, sy);
    }
  }

  if (!showInterstellarLabels) return;

  // 3. איסוף תוויות כוכבים מובילים + השמש + הכוכב הנבחר (עם כניסה הדרגתית לפי מרחק)
  const candidates = [];
  if (interstellarSelectedStar && !interstellarSelectedStar.isSunOrigin) {
    candidates.push({
      x: interstellarSelectedStar.x,
      y: interstellarSelectedStar.y,
      z: interstellarSelectedStar.z,
      label: `${interstellarSelectedStar.shortLabel} • ${formatInterstellarDist(interstellarSelectedStar.distLy)}`,
      color: "#7dd3fc",
      bold: true,
      priority: 10000,
      alpha: 1.0
    });
  }
  if (sunHudFade > 0.03) {
    candidates.push({
      x: 0, y: 0, z: 0,
      label: "☀️ השמש (מערכת השמש)",
      color: "#fde68a",
      bold: true,
      priority: 9000,
      extraOffsetPx: 6,
      alpha: sunHudFade
    });
  }

  if (starLabelsFade > 0.03) {
    const selIdx = interstellarSelectedStar ? interstellarSelectedStar.idx : -1;
    const maxLabelRangeLy = Math.max(18.0, camDistSun * 3.2);
    for (let k = 0; k < interstellarLabelAnchors.length; k++) {
      const a = interstellarLabelAnchors[k];
      if (a.idx === selIdx) continue;
      const distLy = interstellarDistLy[a.idx];
      if (distLy > maxLabelRangeLy) continue;
      const mIdx = interstellarMetaIdx[a.idx];
      const row = mIdx !== 65535 ? interstellarNamesTable[mIdx] : null;
      const eng = row ? row[1] : "";
      const lbl = getInterstellarHebName(eng) || eng;
      if (!lbl) continue;
      candidates.push({
        x: interstellarPos[a.idx * 3],
        y: interstellarPos[a.idx * 3 + 1],
        z: interstellarPos[a.idx * 3 + 2],
        label: `${lbl} (${distLy < 10 ? distLy.toFixed(1) : Math.round(distLy)})`,
        color: distLy < 28 ? "#bae6fd" : "#e2e8f0",
        bold: distLy < 15,
        priority: a.priority,
        alpha: starLabelsFade
      });
    }
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.alpha <= 0.02) continue;
    proj.set(c.x, c.y, c.z).project(threeCamera);
    if (proj.z < -1 || proj.z > 1) continue;
    const sx = (proj.x * 0.5 + 0.5) * cssW;
    const sy = (-proj.y * 0.5 + 0.5) * cssH;
    if (sx < 18 || sx > cssW - 18 || sy < 18 || sy > cssH - 18) continue;

    ctx.font = `${c.bold ? "700" : "600"} 11px 'Assistant', sans-serif`;
    const w = ctx.measureText(c.label).width + 10;
    const h = 16;
    const padX = 10 + (c.extraOffsetPx || 0);
    const bx = sx - w - padX;
    const by = sy - h * 0.5;
    if (!canPlaceBox(bx, by, w + 4, h + 2)) continue;

    ctx.globalAlpha = c.alpha;
    ctx.fillStyle = "rgba(2, 6, 23, 0.72)";
    ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = c.color;
    ctx.fillText(c.label, bx + w - 4, sy + 0.5);
  }
  ctx.globalAlpha = 1.0;
}

function updateInterstellar3DFrame() {
  if (!isInterstellarMode || !threeCamera || !threeControls) return;

  // 1. טיסה חלקה וקצובת-זמן (easeOutCubic) — מבוטלת מיד בכל גרירה/גלילה ואינה יכולה להיתקע לעולם
  if (interstellarFlyActive && interstellarFlyTargetPos && interstellarFlyCamPos && interstellarFlyStartTarget && interstellarFlyStartCam) {
    const rawT = Math.max(0.0, Math.min(1.0, (performance.now() - interstellarFlyStartMs) / Math.max(150, interstellarFlyDurationMs)));
    const easeT = 1.0 - Math.pow(1.0 - rawT, 3);
    threeControls.target.lerpVectors(interstellarFlyStartTarget, interstellarFlyTargetPos, easeT);
    threeCamera.position.lerpVectors(interstellarFlyStartCam, interstellarFlyCamPos, easeT);
    if (rawT >= 1.0) {
      threeControls.target.copy(interstellarFlyTargetPos);
      threeCamera.position.copy(interstellarFlyCamPos);
      interstellarFlyActive = false;
    }
  }

  threeControls.update();

  // 2. פס שביל החלב ברקע עוקב אחרי המצלמה באינסוף
  if (threeZodiacGroup) {
    threeZodiacGroup.scale.setScalar(420.0);
    threeZodiacGroup.position.copy(threeCamera.position);
    threeZodiacGroup.updateMatrixWorld();
  }

  // 3. נקודת שמש חדה וקבועה זוויתית (זהה ל-AU: camDist * 0.022) + הילה רכה רק במרחק > 8 ש״א
  const camDistSun = threeCamera.position.length();
  const isCenteredOnSun = threeControls.target.length() < 0.06;
  threeControls.minDistance = isCenteredOnSun ? 0.008 : 0.25;

  if (interstellarSunGroup) {
    interstellarSunGroup.scale.setScalar(Math.max(0.0002, camDistSun * 0.022));
  }
  if (interstellarSunHaloSprite && interstellarSunHaloSprite.material) {
    const haloAlpha = Math.max(0.0, Math.min(0.42, ((camDistSun - 8.0) / 35.0) * 0.42));
    interstellarSunHaloSprite.visible = haloAlpha > 0.01;
    interstellarSunHaloSprite.material.opacity = haloAlpha;
  }

  // קו תפר שקוף: צלילה פנימה אל השמש (<= 0.0145 ש״א ≈ 917 AU) פותחת אוטומטית את מערכת השמש ב-AU!
  const nowSeamlessMs = performance.now();
  if (
    !interstellarFlyActive &&
    isCenteredOnSun &&
    camDistSun <= 0.0145 &&
    (typeof lastSeamlessHandoffMs === "undefined" || (nowSeamlessMs - lastSeamlessHandoffMs) > 420)
  ) {
    if (typeof lastSeamlessHandoffMs !== "undefined") lastSeamlessHandoffMs = nowSeamlessMs;
    const diveDir = threeCamera.position.clone().normalize();
    const targetAu = Math.max(580, Math.min(915, camDistSun * INTERSTELLAR_AU_PER_LY));
    exitInterstellarToAUSeamless(diveDir, targetAu);
    return;
  }

  // 3ב. עדכון Uniforms של שיידר הכוכבים (זהה ל-AU ליד השמש + חשיפה רכה בעומק השכונה)
  const deepFieldFade = Math.max(0.0, Math.min(1.0, (camDistSun - 2.0) / 14.0));
  if (interstellarStarsMat && interstellarStarsMat.uniforms) {
    interstellarStarsMat.uniforms.uDeepFieldFade.value = deepFieldFade;
    if (interstellarSelectedStar && !interstellarSelectedStar.isSunOrigin) {
      interstellarStarsMat.uniforms.uSelectedPos.value.set(
        interstellarSelectedStar.x,
        interstellarSelectedStar.y,
        interstellarSelectedStar.z
      );
      interstellarStarsMat.uniforms.uHasSelected.value = 1.0;
    } else {
      interstellarStarsMat.uniforms.uHasSelected.value = 0.0;
    }
  }

  // 4. שקיפות דינמית של טבעות המרחק + כניסה הדרגתית של קרני המצפן ועמודי הגובה (רק מ-2 ש״א ומעלה)
  const overlayFade = Math.max(0.0, Math.min(1.0, (camDistSun - 2.0) / 8.0));
  if (interstellarSpokesMat && interstellarSpokesLine) {
    interstellarSpokesMat.opacity = 0.18 * overlayFade;
    interstellarSpokesLine.visible = showInterstellarGridAndStems && overlayFade > 0.01;
  }
  if (interstellarStemsMat && interstellarStemsLine) {
    interstellarStemsMat.uniforms.uOverlayFade.value = overlayFade;
    interstellarStemsMat.uniforms.uCamScale.value = Math.max(14.0, camDistSun);
    interstellarStemsLine.visible = showInterstellarGridAndStems && overlayFade > 0.01;
  }

  if (showInterstellarGridAndStems && interstellarRingItems.length) {
    const refDist = Math.max(0.04, camDistSun);
    for (let i = 0; i < interstellarRingItems.length; i++) {
      const it = interstellarRingItems[i];
      const ratio = it.radiusLy / refDist;
      let op = 0.0;
      if (ratio >= 0.09 && ratio <= 4.2) {
        const fadeIn = Math.min(1.0, (ratio - 0.09) / 0.16);
        const fadeOut = Math.min(1.0, (4.2 - ratio) / 1.8);
        op = (it.radiusLy <= 1 ? 0.30 : 0.26) * Math.min(fadeIn, fadeOut);
      }
      it.mat.opacity = op;
      it.line.visible = op > 0.015;
    }
  }

  // תגית מרחק חיה אחידה בראש המסך (AU / ש״א) + רמז כניסה למערכת השמש
  if (typeof updateSpaceScaleBadgeUI === "function") {
    const diveHint = (isCenteredOnSun && camDistSun < 0.25) ? "המשך לקרב לכניסה למערכת השמש 🪐" : "";
    updateSpaceScaleBadgeUI("interstellar", camDistSun, diveHint);
  }

  // 5. עדכון תצוגת המרחק החי בכרטיס ה-HUD (כל ~100ms)
  const nowMs = performance.now();
  if (nowMs - lastInterstellarHudReadoutMs > 100) {
    lastInterstellarHudReadoutMs = nowMs;
    const distEl = document.getElementById("interstellarCamDistReadout");
    if (distEl) {
      const targetStr = interstellarSelectedStar
        ? (interstellarSelectedStar.isSunOrigin
          ? "☀️ ממוקד על השמש"
          : `⭐ ${interstellarSelectedStar.shortLabel} (${formatInterstellarDist(interstellarSelectedStar.distLy)})`)
        : "☀️ ממוקד על השמש";
      const liveDistTxt = camDistSun < 0.05
        ? `${Math.round(camDistSun * INTERSTELLAR_AU_PER_LY).toLocaleString()} AU`
        : formatInterstellarDist(camDistSun);
      distEl.innerHTML = `📍 מרחק המצלמה מהשמש: <strong dir="ltr" class="font-sci-fi text-amber-300">${liveDistTxt}</strong><div class="text-slate-400 truncate mt-0.5">${targetStr}</div>`;
    }
  }

  renderInterstellarLabelsOverlay();
  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel();
}

function initInterstellar3DUI() {
  if (interstellarUiBound) return;
  interstellarUiBound = true;

  // הפסקת טיסה אוטומטית ברגע שהמשתמש גורר/גולל (נרשם גם עצלנית ב-enterInterstellar3DMode)
  ensureInterstellarControlsHooked();

  document.getElementById("btnCloseInterstellarCard")?.addEventListener("click", () => {
    exitInterstellar3DMode(false);
  });

  document.getElementById("btnCollapseInterstellarCard")?.addEventListener("click", () => {
    isInterstellarCardCollapsed = !isInterstellarCardCollapsed;
    const body = document.getElementById("interstellarCardBody");
    const ico = document.getElementById("iconCollapseInterstellarCard");
    if (body) body.classList.toggle("hidden", isInterstellarCardCollapsed);
    if (ico) ico.textContent = isInterstellarCardCollapsed ? "▾" : "▴";
    if (typeof updateInterstellarCardLayout === "function") updateInterstellarCardLayout();
  });

  document.querySelectorAll(".interstellar-jump-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.star || "";
      focusInterstellarStarByHipOrName(q);
    });
  });

  document.querySelectorAll(".interstellar-scale-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      setInterstellarScalePreset(parseFloat(btn.dataset.ly) || 50);
    });
  });

  document.getElementById("chkInterstellarConst3D")?.addEventListener("change", (e) => {
    showInterstellarConstellations = Boolean(e.target.checked);
    applyInterstellarLayerToggles();
  });
  document.getElementById("chkInterstellarGrid3D")?.addEventListener("change", (e) => {
    showInterstellarGridAndStems = Boolean(e.target.checked);
    applyInterstellarLayerToggles();
  });
  document.getElementById("chkInterstellarLabels3D")?.addEventListener("change", (e) => {
    showInterstellarLabels = Boolean(e.target.checked);
  });

  // חיפוש מהיר בכל אלפי הכוכבים בעלי השם / HIP במאגר ה-3D
  const searchInput = document.getElementById("inputInterstellarSearch");
  const searchResults = document.getElementById("interstellarSearchResults");
  if (searchInput && searchResults) {
    searchInput.addEventListener("input", () => {
      const q = searchInput.value.trim().toLowerCase();
      if (q.length < 2) {
        searchResults.classList.add("hidden");
        searchResults.innerHTML = "";
        return;
      }
      const hits = [];
      if ("שמש".includes(q) || "השמש".includes(q) || "sun".includes(q)) {
        hits.push({ idx: -1, title: "☀️ השמש (מערכת השמש)", sub: "G2V", distLy: 0 });
      }
      for (let i = 0; i < interstellarStarCount && hits.length < 18; i++) {
        const mIdx = interstellarMetaIdx[i];
        if (mIdx === 65535) continue;
        const row = interstellarNamesTable[mIdx];
        if (!row) continue;
        const hipStr = row[0] ? `hip ${row[0]}` : "";
        const eng = row[1] || "";
        const des = row[2] || "";
        const con = row[3] || "";
        const heb = getInterstellarHebName(eng) || "";
        const hay = `${heb} ${eng} ${des} ${hipStr} ${con}`.toLowerCase();
        if (hay.includes(q)) {
          const title = heb && eng ? `${heb} (${eng})` : (heb || eng || des || `HIP ${row[0]}`);
          const sub = [des, row[0] ? `HIP ${row[0]}` : "", con].filter(Boolean).join(" • ");
          hits.push({ idx: i, title, sub, distLy: interstellarDistLy[i] });
        }
      }

      searchResults.innerHTML = "";
      if (!hits.length) {
        searchResults.innerHTML = `<div class="px-2.5 py-1.5 text-[10px] text-slate-400">לא נמצא כוכב תואם במאגר ה-3D</div>`;
      } else {
        hits.slice(0, 10).forEach(h => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "w-full text-right px-2.5 py-1.5 hover:bg-sky-950/75 transition flex items-center justify-between gap-2 cursor-pointer";
          b.innerHTML = `
            <div class="min-w-0">
              <div class="text-[11px] font-bold text-sky-200 truncate">${h.title}</div>
              <div class="text-[9px] text-slate-400 truncate">${h.sub || "כוכב"}</div>
            </div>
            <span dir="ltr" class="font-sci-fi text-[10px] text-amber-300 shrink-0">${formatInterstellarDist(h.distLy)}</span>
          `;
          b.addEventListener("click", () => {
            focusInterstellarStarByIndex(h.idx);
            searchInput.value = "";
            searchResults.classList.add("hidden");
          });
          searchResults.appendChild(b);
        });
      }
      searchResults.classList.remove("hidden");
    });

    document.addEventListener("click", (e) => {
      if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
        searchResults.classList.add("hidden");
      }
    });
  }
}
