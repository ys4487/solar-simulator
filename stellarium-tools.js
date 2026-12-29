/* =========================================================================
   stellarium-tools.js — חבילת הכלים המקצועית בסגנון סטלריום למצב אופק:
   • קפסולת אייקונים מהירה: אטמוספירה (A), קרקע (G), לילה אדום (N), תצפית (🧰)
   • רשת משוונית (E), רשת אזימוטלית (Z), מרידיאן (;) וקו משווה שמיימי (.)
   • סולם זיהום אור (Bortle 1-9) ונופי אופק 360° (נקי / מדבר / הרי ירושלים)
   • תוויות חכמות לכוכבים בהירים, כוכבי לכת וירחים (ללא חפיפה)
   • כלי תצפית: "מה יש לראות הלילה?", עינית טלסקופ (Oculars), מד זווית ומצפן נייד
   ========================================================================= */

let showAtmosphere = true;
let showGroundHorizon = true;
let isNightRedMode = false;
let bortleScale = 4; // 1 = מדבר חשוך, 4 = כפר/פרבר, 9 = מרכז עיר
let activeLandscapeMode = "clean"; // "clean" | "desert" | "jerusalem"

let showStarLabelsLayer = false;
let showPlanetLabelsLayer = true;

let showEqGrid = false;
let showCelEquatorLine = false;
let showAzGrid = false;
let showMeridianLine = false;

let activeOcularPreset = "off";
let isAngleRulerMode = false;
let angleRulerStartDir = null;
let angleRulerEndDir = null;
let angleRulerDragging = false;

let isGyroCompassActive = false;
let gyroListenerBound = false;
let gyroHasAbsoluteSource = false;
let gyroLastRawHeadingDeg = null;
let gyroFilteredSinAz = 0;
let gyroFilteredCosAz = 1;
let gyroFilteredEl = 18;
let gyroFilterInitialized = false;
let gyroAzOffsetDeg = 0;
try {
  const savedOff = parseFloat(localStorage.getItem("solarSimGyroAzOffset"));
  if (!isNaN(savedOff) && savedOff >= -60 && savedOff <= 60) gyroAzOffsetDeg = savedOff;
} catch (e) {}

let isArCameraMode = false;
let arCameraStream = null;
let isPushToGuideActive = false;
let arSavedPrevFov = null;
let stellariumToolsUiReady = false;
let stellariumObsTab = "tonight";

// אובייקטי 3D של רשתות ונופים
let eqGridGroup3D = null;
let celEquatorLine3D = null;
let azGridGroup3D = null;
let meridianLine3D = null;
let horizonLandscapeMeshes = {};
let horizonLandscapeMaterials = {};

const BORTLE_LABELS = {
  1: "1 — מדבר מושלם",
  2: "2 — אתר חשוך במיוחד",
  3: "3 — שמיים כפריים",
  4: "4 — מעבר כפרי-פרברי",
  5: "5 — שמיים פרבריים",
  6: "6 — פרבר מואר",
  7: "7 — שולי עיר",
  8: "8 — שמיים עירוניים",
  9: "9 — מרכז עיר מואר"
};

const OCULAR_PRESETS = {
  off:        { label: "ללא מסגרת עינית", shape: "none" },
  bino_10x50: { label: "משקפת 10×50 (6.5°)", shape: "circle", fovDeg: 6.5 },
  scope_8_25: { label: "טלסקופ 8\" • 25mm (0.65°)", shape: "circle", fovDeg: 0.65 },
  scope_8_10: { label: "טלסקופ 8\" • 10mm (0.26°)", shape: "circle", fovDeg: 0.26 },
  dslr_200:   { label: "מצלמת Full-Frame • 200mm (10.3°×6.9°)", shape: "rect", wDeg: 10.3, hDeg: 6.87 }
};

/* =========================================================================
   1. פונקציות שליטה במתגים (אטמוספירה, קרקע, לילה אדום, Bortle, נופים, רשתות)
   ========================================================================= */
function getBortleStarMagPenalty(fovNow) {
  if (!showAtmosphere) return 0.75; // ללא אטמוספירה — שמיים פתוחים לגמרי
  // ב-Bortle 4 = 0, ב-Bortle 1 = +0.75 (עמוק יותר), ב-Bortle 9 = -1.75 (עירוני)
  const wideOffset = (4 - bortleScale) * (bortleScale < 4 ? 0.25 : 0.35);
  // בזום טלסקופי השפעת זיהום האור מצטמצמת בהדרגה (טלסקופ מרכז אור ומקטין רקע)
  const zoomRelief = Math.max(0.28, Math.min(1.0, fovNow / 35.0));
  return wideOffset * zoomRelief;
}

function getBortleSkyGlowFactor() {
  if (!showAtmosphere) return 0.0;
  return Math.max(0.0, (bortleScale - 1) / 8.0);
}

function syncCapsuleButtonVisuals() {
  const bAtmo = document.getElementById("btnCapAtmo");
  const bGnd = document.getElementById("btnCapGround");
  const bRed = document.getElementById("btnCapNightRed");
  const bMenu = document.getElementById("btnOrbitMenu");

  if (bAtmo) {
    bAtmo.classList.toggle("text-sky-300", showAtmosphere);
    bAtmo.classList.toggle("bg-sky-500/20", showAtmosphere);
    bAtmo.classList.toggle("border-sky-500/45", showAtmosphere);
    bAtmo.classList.toggle("text-slate-500", !showAtmosphere);
    bAtmo.classList.toggle("border-slate-700/80", !showAtmosphere);
    bAtmo.title = showAtmosphere ? "אטמוספירה: פעילה (A — לחץ לכיבוי)" : "אטמוספירה: כבויה (A — לחץ להפעלה)";
  }
  if (bGnd) {
    bGnd.classList.toggle("text-emerald-300", showGroundHorizon);
    bGnd.classList.toggle("bg-emerald-500/20", showGroundHorizon);
    bGnd.classList.toggle("border-emerald-500/45", showGroundHorizon);
    bGnd.classList.toggle("text-slate-500", !showGroundHorizon);
    bGnd.classList.toggle("border-slate-700/80", !showGroundHorizon);
    bGnd.title = showGroundHorizon ? "קרקע ואופק: פעילים (G — לחץ להסתרה)" : "קרקע ואופק: מוסתרים (G — לחץ להחזרה)";
  }
  if (bRed) {
    bRed.classList.toggle("text-rose-400", isNightRedMode);
    bRed.classList.toggle("bg-rose-600/30", isNightRedMode);
    bRed.classList.toggle("border-rose-500/60", isNightRedMode);
    bRed.classList.toggle("text-slate-400", !isNightRedMode);
    bRed.classList.toggle("border-slate-700/90", !isNightRedMode);
    bRed.title = isNightRedMode ? "מצב לילה אדום: פעיל (N)" : "מצב לילה אדום (N — שומר על ראיית לילה)";
  }
  if (bMenu && isGroundMode) {
    const toolsActive = activeOcularPreset !== "off" || isAngleRulerMode || isGyroCompassActive || isArCameraMode || isPushToGuideActive;
    bMenu.classList.toggle("border-amber-400/70", toolsActive);
  }

  const bAr = document.getElementById("btnCapArCamera");
  if (bAr) {
    bAr.classList.toggle("text-sky-200", isArCameraMode);
    bAr.classList.toggle("bg-sky-600/35", isArCameraMode);
    bAr.classList.toggle("border-sky-400/75", isArCameraMode);
    bAr.classList.toggle("text-slate-300", !isArCameraMode);
    bAr.classList.toggle("border-slate-700/90", !isArCameraMode);
    bAr.title = isArCameraMode ? "מצב AR מצלמה: פעיל (לחץ לכיבוי)" : "מצב AR — מצלמה חיה ומצפן";
  }

  const bPt = document.getElementById("btnCapPushTo");
  if (bPt) {
    bPt.classList.toggle("text-amber-200", isPushToGuideActive);
    bPt.classList.toggle("bg-amber-600/35", isPushToGuideActive);
    bPt.classList.toggle("border-amber-400/75", isPushToGuideActive);
    bPt.classList.toggle("text-slate-300", !isPushToGuideActive);
    bPt.classList.toggle("border-slate-700/90", !isPushToGuideActive);
    bPt.title = isPushToGuideActive ? "חץ הכוונה למטרה (Push-To): פעיל" : "חץ הכוונה למטרה (Push-To)";
  }
}

function setAtmosphereVisible(v) {
  showAtmosphere = Boolean(v);
  syncCapsuleButtonVisuals();
}

function toggleAtmosphere() {
  setAtmosphereVisible(!showAtmosphere);
}

function setGroundHorizonVisible(v) {
  showGroundHorizon = Boolean(v);
  if (showGroundHorizon && groundElevationDeg < -5) {
    groundElevationDeg = -2;
  }
  syncCapsuleButtonVisuals();
}

function toggleGroundHorizon() {
  setGroundHorizonVisible(!showGroundHorizon);
}

function setNightRedMode(v) {
  isNightRedMode = Boolean(v);
  document.body.classList.toggle("night-red-mode", isNightRedMode);
  syncCapsuleButtonVisuals();
}

function toggleNightRedMode() {
  setNightRedMode(!isNightRedMode);
}

function setBortleScale(val) {
  bortleScale = Math.max(1, Math.min(9, parseInt(val, 10) || 4));
  const lbl = document.getElementById("labelBortleValue");
  if (lbl) lbl.textContent = BORTLE_LABELS[bortleScale] || String(bortleScale);
}

function setLandscapeMode(mode) {
  activeLandscapeMode = mode || "clean";
  Object.keys(horizonLandscapeMeshes).forEach(k => {
    if (horizonLandscapeMeshes[k]) {
      horizonLandscapeMeshes[k].visible = showGroundHorizon && (k === activeLandscapeMode);
    }
  });
}

function setStarLabelsVisible(v) {
  showStarLabelsLayer = Boolean(v);
}

function setPlanetLabelsVisible(v) {
  showPlanetLabelsLayer = Boolean(v);
}

function setEqGridVisible(v) {
  showEqGrid = Boolean(v);
  if (eqGridGroup3D) eqGridGroup3D.visible = showEqGrid && isGroundMode;
  const cb = document.getElementById("chkEqGrid");
  if (cb) cb.checked = showEqGrid;
}

function setCelEquatorVisible(v) {
  showCelEquatorLine = Boolean(v);
  if (celEquatorLine3D) celEquatorLine3D.visible = showCelEquatorLine && isGroundMode;
  const cb = document.getElementById("chkCelEquator");
  if (cb) cb.checked = showCelEquatorLine;
}

function setAzGridVisible(v) {
  showAzGrid = Boolean(v);
  if (azGridGroup3D) azGridGroup3D.visible = showAzGrid && isGroundMode;
  const cb = document.getElementById("chkAzGrid");
  if (cb) cb.checked = showAzGrid;
}

function setMeridianLineVisible(v) {
  showMeridianLine = Boolean(v);
  if (meridianLine3D) meridianLine3D.visible = showMeridianLine && isGroundMode;
  const cb = document.getElementById("chkMeridianLine");
  if (cb) cb.checked = showMeridianLine;
}

function setOcularPreset(presetKey) {
  activeOcularPreset = (presetKey && OCULAR_PRESETS[presetKey]) ? presetKey : "off";
  document.querySelectorAll(".ocular-preset-btn").forEach(btn => {
    const on = btn.dataset.preset === activeOcularPreset;
    btn.classList.toggle("bg-amber-600/80", on);
    btn.classList.toggle("text-white", on);
    btn.classList.toggle("border-amber-400", on);
    btn.classList.toggle("bg-slate-900/90", !on);
    btn.classList.toggle("text-slate-300", !on);
    btn.classList.toggle("border-slate-700", !on);
  });
  syncCapsuleButtonVisuals();
}

function setAngleRulerMode(v) {
  isAngleRulerMode = Boolean(v);
  if (!isAngleRulerMode) {
    angleRulerStartDir = null;
    angleRulerEndDir = null;
    angleRulerDragging = false;
  }
  const btn = document.getElementById("btnToggleAngleRuler");
  if (btn) {
    btn.classList.toggle("bg-cyan-600/80", isAngleRulerMode);
    btn.classList.toggle("text-white", isAngleRulerMode);
    btn.classList.toggle("border-cyan-400", isAngleRulerMode);
    btn.textContent = isAngleRulerMode ? "📐 מד זווית פעיל (לחץ על 2 נקודות בשמיים)" : "📐 הפעל מד זווית (מדידת מרחק בשמיים)";
  }
  if (threeRenderer && threeRenderer.domElement) {
    threeRenderer.domElement.style.cursor = isAngleRulerMode ? "crosshair" : "";
  }
  syncCapsuleButtonVisuals();
}

/* =========================================================================
   2. בניית רשתות שמימיות 3D (משוונית E, אזימוטלית Z, מרידיאן, משווה שמיימי)
   ========================================================================= */
function buildSkyGridsAndLandscapes3D() {
  // א. רשת משוונית J2000 + קו משווה שמיימי (מחוברים ל-threeZodiacGroup)
  if (threeZodiacGroup && !eqGridGroup3D) {
    const rEq = 382;
    const eps = 23.4392911 * DEG_TO_RAD;
    const xAxis = new THREE.Vector3(1, 0, 0);
    const eqToLocal = (raDeg, decDeg) => {
      const rR = raDeg * DEG_TO_RAD;
      const dR = decDeg * DEG_TO_RAD;
      return new THREE.Vector3(
        Math.cos(dR) * Math.cos(rR),
        Math.sin(dR),
        -Math.cos(dR) * Math.sin(rR)
      ).applyAxisAngle(xAxis, -eps).multiplyScalar(rEq);
    };

    eqGridGroup3D = new THREE.Group();
    eqGridGroup3D.visible = false;
    const eqGridMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(eqGridMat, "eqGrid");

    // מעגלי נטייה כל 15° (-75°..+75°)
    for (let dec = -75; dec <= 75; dec += 15) {
      if (dec === 0) continue;
      const pts = [];
      for (let ra = 0; ra <= 360; ra += 4) pts.push(eqToLocal(ra, dec));
      eqGridGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), eqGridMat));
    }
    // קווי עלייה ישרה (RA) כל שעה (15°)
    for (let ra = 0; ra < 360; ra += 15) {
      const pts = [];
      for (let dec = -84; dec <= 84; dec += 4) pts.push(eqToLocal(ra, dec));
      eqGridGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), eqGridMat));
    }
    threeZodiacGroup.add(eqGridGroup3D);

    // קו המשווה השמיימי (Dec = 0°) מודגש בנפרד
    const ceqPts = [];
    for (let ra = 0; ra <= 360; ra += 3) ceqPts.push(eqToLocal(ra, 0));
    const celEqMat = new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.55, depthWrite: false });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(celEqMat, "celEquator");
    celEquatorLine3D = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ceqPts),
      celEqMat
    );
    celEquatorLine3D.visible = false;
    threeZodiacGroup.add(celEquatorLine3D);
  }

  // ב. רשת אזימוטלית + קו המרידיאן המקומי + נופי אופק 360° (מחוברים ל-groundHorizonGroup)
  if (groundHorizonGroup && !azGridGroup3D) {
    const rAz = 360;
    const altAzToRig = (altDeg, azDeg) => {
      const aR = altDeg * DEG_TO_RAD;
      const zR = azDeg * DEG_TO_RAD;
      return new THREE.Vector3(
        rAz * Math.cos(aR) * Math.sin(zR),
        rAz * Math.sin(aR),
        -rAz * Math.cos(aR) * Math.cos(zR)
      );
    };

    azGridGroup3D = new THREE.Group();
    azGridGroup3D.visible = false;
    const azGridMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    });

    for (let alt = -75; alt <= 75; alt += 15) {
      const pts = [];
      for (let az = 0; az <= 360; az += 4) pts.push(altAzToRig(alt, az));
      azGridGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), azGridMat));
    }
    for (let az = 0; az < 360; az += 15) {
      const pts = [];
      for (let alt = -84; alt <= 84; alt += 4) pts.push(altAzToRig(alt, az));
      azGridGroup3D.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), azGridMat));
    }
    groundHorizonGroup.add(azGridGroup3D);

    // קו המרידיאן המקומי (צפון -> זניט -> דרום -> נאדיר)
    const merPts = [];
    for (let a = 0; a <= 360; a += 3) {
      const rad = a * DEG_TO_RAD;
      merPts.push(new THREE.Vector3(0, rAz * Math.sin(rad), -rAz * Math.cos(rad)));
    }
    meridianLine3D = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(merPts),
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55, depthWrite: false })
    );
    meridianLine3D.visible = false;
    groundHorizonGroup.add(meridianLine3D);

    // נופי אופק 360° (מדבר / הרי ירושלים)
    buildHorizonLandscapeCylinders();
  }
}

function createLandscapeSilhouetteTexture(kind) {
  const w = 1024, h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const baseY = h - 8;
  // שכבת הרים אחורית רכה
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    const t = (x / w) * Math.PI * 2;
    let elev = 0;
    if (kind === "desert") {
      elev = 18 + Math.sin(t * 3 + 0.4) * 14 + Math.sin(t * 7 + 1.2) * 8 + Math.max(0, Math.sin(t * 2 - 0.8)) * 22;
      // מישורי מצוק (Mesas)
      if (Math.sin(t * 4 + 0.5) > 0.65) elev = Math.min(elev + 10, 56);
    } else {
      // הרי ירושלים — גבעות מתגלגלות
      elev = 26 + Math.sin(t * 4 + 0.2) * 18 + Math.sin(t * 9 + 1.9) * 11 + Math.sin(t * 17) * 5;
    }
    ctx.lineTo(x, baseY - elev);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = kind === "desert" ? "rgba(52, 40, 32, 0.72)" : "rgba(32, 42, 54, 0.74)";
  ctx.fill();

  // שכבה קדמית חדה יותר
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 2) {
    const t = (x / w) * Math.PI * 2;
    let elev = 0;
    if (kind === "desert") {
      elev = 10 + Math.sin(t * 5 + 2.1) * 10 + Math.sin(t * 11) * 4;
    } else {
      elev = 15 + Math.sin(t * 6 + 1.1) * 12 + Math.sin(t * 13 + 0.4) * 6;
    }
    ctx.lineTo(x, baseY - elev);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = kind === "desert" ? "rgba(24, 18, 14, 0.96)" : "rgba(14, 20, 28, 0.96)";
  ctx.fill();

  // בהרי ירושלים: כמה צלליות ברושים וכיפות עדינות בקו הרכס
  if (kind === "jerusalem") {
    ctx.fillStyle = "rgba(12, 18, 26, 0.96)";
    for (let i = 0; i < 36; i++) {
      const tx = ((i * 73 + 29) % (w - 20)) + 10;
      const t = (tx / w) * Math.PI * 2;
      const ridgeY = baseY - (15 + Math.sin(t * 6 + 1.1) * 12 + Math.sin(t * 13 + 0.4) * 6);
      if (i % 7 === 0) {
        // כיפה עתיקה קטנה מרחוק
        ctx.beginPath();
        ctx.arc(tx, ridgeY + 2, 7, Math.PI, 0);
        ctx.fill();
      } else {
        // ברוש צר
        const th = 7 + (i % 5) * 2.5;
        ctx.beginPath();
        ctx.moveTo(tx - 2.2, ridgeY + 3);
        ctx.lineTo(tx, ridgeY - th);
        ctx.lineTo(tx + 2.2, ridgeY + 3);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildHorizonLandscapeCylinders() {
  if (!groundHorizonGroup) return;
  ["desert", "jerusalem"].forEach(kind => {
    const tex = createLandscapeSilhouetteTexture(kind);
    const cylGeo = new THREE.CylinderGeometry(4.92, 4.92, 1.45, 72, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(0xffffff),
      transparent: true,
      opacity: 0.98,
      side: THREE.BackSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(cylGeo, mat);
    mesh.position.y = 0.68;
    mesh.renderOrder = 6;
    mesh.visible = false;
    groundHorizonGroup.add(mesh);
    horizonLandscapeMeshes[kind] = mesh;
    horizonLandscapeMaterials[kind] = mat;
  });
}

function updateStellariumTools3D(sunAltRad, eclipseDark) {
  buildSkyGridsAndLandscapes3D();

  // רשתות שמימיות
  if (eqGridGroup3D) eqGridGroup3D.visible = showEqGrid && isGroundMode;
  if (celEquatorLine3D) celEquatorLine3D.visible = showCelEquatorLine && isGroundMode;
  if (azGridGroup3D) azGridGroup3D.visible = showAzGrid && isGroundMode;
  if (meridianLine3D) meridianLine3D.visible = showMeridianLine && isGroundMode;

  // תאורת צללית האופק לפי יום/דמדומים/לילה
  const dayT = showAtmosphere
    ? Math.max(0, Math.min(1, (sunAltRad * RAD_TO_DEG + 10) / 22)) * (1.0 - (eclipseDark || 0) * 0.7)
    : 0.12;
  const twiT = showAtmosphere
    ? Math.max(0, Math.min(1, 1.0 - Math.abs(sunAltRad * RAD_TO_DEG + 3) / 10))
    : 0.0;

  Object.keys(horizonLandscapeMeshes).forEach(k => {
    const mesh = horizonLandscapeMeshes[k];
    const mat = horizonLandscapeMaterials[k];
    if (!mesh || !mat) return;
    mesh.visible = isGroundMode && showGroundHorizon && !isArCameraMode && activeLandscapeMode === k;
    if (mesh.visible) {
      const r = 0.32 + dayT * 0.65 + twiT * 0.25;
      const g = 0.36 + dayT * 0.58 + twiT * 0.08;
      const b = 0.45 + dayT * 0.48;
      mat.color.setRGB(Math.min(1.2, r), Math.min(1.1, g), Math.min(1.1, b));
    }
  });
}

function resetStellariumToolsForSpaceMode() {
  if (eqGridGroup3D) eqGridGroup3D.visible = false;
  if (celEquatorLine3D) celEquatorLine3D.visible = false;
  if (azGridGroup3D) azGridGroup3D.visible = false;
  if (meridianLine3D) meridianLine3D.visible = false;
  setAngleRulerMode(false);
  stopArCameraMode();
  stopGyroCompass();
  setPushToGuideActive(false);
  const panel = document.getElementById("obsToolsPanel");
  if (panel) panel.classList.add("hidden");
}

/* =========================================================================
   3. איסוף תוויות כוכבים בהירים, כוכבי לכת וירחים לשכבת ה-2D המאוחדת
   ========================================================================= */
function collectBrightStarAndPlanetLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, outCandidates) {
  const proj = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpWorldDir = new THREE.Vector3();
  const invZQuat = zQuat.clone().invert();
  const checkHorizon = showGroundHorizon;

  // א. תוויות כוכבי לכת, השמש, הירח וירחי כוכבי הלכת
  if (showPlanetLabelsLayer) {
    const addTrackedBody = (mesh, labelText, priorityBase, isSunOrMoon) => {
      if (!mesh || !mesh.visible) return;
      mesh.getWorldPosition(tmpPos);
      tmpWorldDir.copy(tmpPos).sub(camPos).normalize();
      const localDir = tmpWorldDir.clone().applyQuaternion(invZQuat).normalize();
      const sinAlt = localDir.dot(localUp);
      if (checkHorizon && sinAlt < 0.0) return;
      if (localDir.dot(localCamFwd) < cosViewCone) return;

      proj.copy(camPos).addScaledVector(tmpWorldDir, 100).project(threeCamera);
      if (proj.z > 1.0 || proj.z < -1.0) return;
      const sx = (proj.x * 0.5 + 0.5) * cssW;
      const sy = (-proj.y * 0.5 + 0.5) * cssH;
      if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) return;

      const isSel = (groundTrackedTarget === mesh);
      outCandidates.push({
        sx, sy,
        label: labelText,
        type: "planet",
        alpha: isSel ? 1.0 : (isSunOrMoon ? 0.95 : Math.max(0.45, Math.min(0.95, 0.35 + nightFactor * 0.65))),
        priority: (isSel ? 1200 : priorityBase),
        isSelected: isSel,
        hideIcon: true
      });
    };

    if (threeSunMesh) addTrackedBody(threeSunMesh, "שמש", 320, true);
    if (threeMoonMesh) addTrackedBody(threeMoonMesh, "ירח", 315, true);

    threePlanets.forEach((pObj, idx) => {
      if (pObj.data.isEarth || !pObj.group.visible) return;
      // כשהדיסקה כבר ענקית וממלאת את המסך בזום קיצוני — לא מפריעים עם תווית על הכוכב
      const pR = pObj.data.radius * (pObj.mesh.scale.x || 1);
      const pDist = Math.max(0.01, camPos.distanceTo(pObj.group.position));
      const angDiamDeg = 2 * Math.atan2(pR, pDist) * RAD_TO_DEG;
      if (angDiamDeg > fovNow * 0.45) return;

      addTrackedBody(pObj.mesh, pObj.data.name, 290 - idx, false);
    });

    // תוויות ירחים של צדק, שבתאי, מאדים, אורנוס ונפטון (כשגלויים בזום!)
    if (typeof saturnMoonsList !== "undefined" && saturnMoonsList.length && fovNow < 10.0) {
      for (let i = 0; i < saturnMoonsList.length; i++) {
        const sm = saturnMoonsList[i];
        if (!sm.visibleNow || !sm.mesh) continue;
        sm.mesh.getWorldPosition(tmpPos);
        tmpWorldDir.copy(tmpPos).sub(camPos).normalize();
        const localDir = tmpWorldDir.clone().applyQuaternion(invZQuat).normalize();
        if (checkHorizon && localDir.dot(localUp) < 0.0) continue;
        if (localDir.dot(localCamFwd) < cosViewCone) continue;

        proj.copy(camPos).addScaledVector(tmpWorldDir, 100).project(threeCamera);
        if (proj.z > 1.0 || proj.z < -1.0) continue;
        const sx = (proj.x * 0.5 + 0.5) * cssW;
        const sy = (-proj.y * 0.5 + 0.5) * cssH;
        if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

        const isSel = (groundSelectedStar === sm.pickObj);
        outCandidates.push({
          sx, sy,
          label: sm.data.heb,
          type: "moon",
          alpha: isSel ? 1.0 : Math.min(0.92, nightFactor * 0.90),
          priority: (isSel ? 1150 : 210 - (sm.data.mag || 12) * 3),
          isSelected: isSel,
          hideIcon: true
        });
      }
    }
  }

  // ב. תוויות כוכבים בהירים (סיריוס, וגה, אלדברן, ריגל, כוכב הצפון...)
  if (showStarLabelsLayer && nightFactor > 0.08 && typeof realStarCatalogList !== "undefined" && realStarCatalogList.length) {
    const zoomSteps = Math.max(0, Math.log2(60 / Math.max(0.2, fovNow)));
    const starLabelMagLim = Math.min(5.2, 1.85 + zoomSteps * 0.72);
    const maxScan = Math.min(realStarCatalogList.length, 900);

    for (let i = 0; i < maxScan; i++) {
      const s = realStarCatalogList[i];
      if (s.mag > starLabelMagLim) break;
      if (!s.hebName && (!s.engName || s.engName.startsWith("HIP "))) continue;

      const sAppDir = (typeof refractLocalDir === "function") ? refractLocalDir(s.dir, localUp) : s.dir;
      const sinAlt = sAppDir.dot(localUp);
      if (checkHorizon && sinAlt < 0.005) continue;
      if (sAppDir.dot(localCamFwd) < cosViewCone) continue;

      tmpWorldDir.copy(sAppDir).applyQuaternion(zQuat).normalize();
      proj.copy(camPos).addScaledVector(tmpWorldDir, 100).project(threeCamera);
      if (proj.z > 1.0 || proj.z < -1.0) continue;

      const sx = (proj.x * 0.5 + 0.5) * cssW;
      const sy = (-proj.y * 0.5 + 0.5) * cssH;
      if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

      const isSel = (groundSelectedStar === s);
      const hFade = checkHorizon ? Math.min(1, Math.max(0, sinAlt / 0.14)) : 1.0;
      const alpha = isSel ? 1.0 : Math.min(0.86, nightFactor * hFade * 0.84);
      if (alpha < 0.08) continue;

      outCandidates.push({
        sx, sy,
        label: s.hebName || s.engName,
        type: "star",
        alpha,
        priority: (isSel ? 1100 : (s.hebName ? 175 : 130) - s.mag * 12),
        isSelected: isSel,
        hideIcon: true
      });
    }
  }
}

/* =========================================================================
   4. ציור עינית טלסקופ (Oculars) ומד זווית (Angular Distance Ruler) ב-2D
   ========================================================================= */
function renderStellariumToolsOverlay2D(ctx, cssW, cssH, camPos, fovNow) {
  // א. מסגרת עינית טלסקופ / משקפת / חיישן מצלמה
  const oc = OCULAR_PRESETS[activeOcularPreset];
  if (oc && oc.shape !== "none") {
    const tanHalfFov = Math.tan((fovNow * 0.5) * DEG_TO_RAD);
    const cx = cssW * 0.5;
    const cy = cssH * 0.5;

    ctx.save();
    ctx.strokeStyle = isNightRedMode ? "rgba(255, 90, 90, 0.85)" : "rgba(251, 191, 36, 0.82)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);

    let topLabelY = cy - 40;

    if (oc.shape === "circle") {
      const rPx = (Math.tan((oc.fovDeg * 0.5) * DEG_TO_RAD) / tanHalfFov) * (cssH * 0.5);
      if (rPx >= 4 && rPx < Math.max(cssW, cssH) * 2.5) {
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
        ctx.stroke();

        // צלב כיוון עדין בשולי העינית
        ctx.setLineDash([]);
        ctx.strokeStyle = isNightRedMode ? "rgba(255, 90, 90, 0.4)" : "rgba(251, 191, 36, 0.35)";
        ctx.beginPath();
        ctx.moveTo(cx - rPx - 10, cy); ctx.lineTo(cx - rPx + 6, cy);
        ctx.moveTo(cx + rPx - 6, cy); ctx.lineTo(cx + rPx + 10, cy);
        ctx.moveTo(cx, cy - rPx - 10); ctx.lineTo(cx, cy - rPx + 6);
        ctx.moveTo(cx, cy + rPx - 6); ctx.lineTo(cx, cy + rPx + 10);
        ctx.stroke();
        topLabelY = Math.max(24, cy - rPx - 12);
      } else {
        topLabelY = 26;
      }
    } else if (oc.shape === "rect") {
      const halfW = (Math.tan((oc.wDeg * 0.5) * DEG_TO_RAD) / tanHalfFov) * (cssH * 0.5);
      const halfH = (Math.tan((oc.hDeg * 0.5) * DEG_TO_RAD) / tanHalfFov) * (cssH * 0.5);
      if (halfH >= 4 && halfH < Math.max(cssW, cssH) * 2.5) {
        ctx.strokeRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
        topLabelY = Math.max(24, cy - halfH - 12);
      } else {
        topLabelY = 26;
      }
    }

    ctx.setLineDash([]);
    ctx.font = "700 11.5px 'Assistant', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = `🔭 ${oc.label} • זום נוכחי: ${fovNow >= 1 ? fovNow.toFixed(1) + "°" : (fovNow * 60).toFixed(1) + "'"}`;
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
    ctx.beginPath();
    ctx.roundRect(cx - tw * 0.5, topLabelY - 11, tw, 22, 8);
    ctx.fill();
    ctx.fillStyle = isNightRedMode ? "#fca5a5" : "#fde68a";
    ctx.fillText(text, cx, topLabelY);
    ctx.restore();
  }

  // ב. מד זווית (Angular Distance Ruler)
  if (isAngleRulerMode && angleRulerStartDir && angleRulerEndDir && threeCamera) {
    const pA = camPos.clone().addScaledVector(angleRulerStartDir, 100).project(threeCamera);
    const pB = camPos.clone().addScaledVector(angleRulerEndDir, 100).project(threeCamera);
    if (pA.z <= 1.0 && pB.z <= 1.0) {
      const x1 = (pA.x * 0.5 + 0.5) * cssW;
      const y1 = (-pA.y * 0.5 + 0.5) * cssH;
      const x2 = (pB.x * 0.5 + 0.5) * cssW;
      const y2 = (-pB.y * 0.5 + 0.5) * cssH;

      const angDeg = Math.acos(Math.max(-1, Math.min(1, angleRulerStartDir.dot(angleRulerEndDir)))) * RAD_TO_DEG;
      const d = Math.floor(angDeg);
      const remM = (angDeg - d) * 60;
      const m = Math.floor(remM);
      const s = Math.round((remM - m) * 60);
      const angLabel = `📐 ${d}° ${String(m).padStart(2, "0")}' ${String(s).padStart(2, "0")}" (${angDeg.toFixed(2)}°)`;

      ctx.save();
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = "#67e8f9";
      ctx.beginPath(); ctx.arc(x1, y1, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x2, y2, 4.5, 0, Math.PI * 2); ctx.fill();

      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - 14;
      ctx.font = "700 12px 'Assistant', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tw = ctx.measureText(angLabel).width + 18;
      ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
      ctx.beginPath();
      ctx.roundRect(mx - tw * 0.5, my - 12, tw, 24, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.7)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#a5f3fc";
      ctx.fillText(angLabel, mx, my);
      ctx.restore();
    }
  }

  // ג. שכבת מציאות רבודה (AR): כוונת מרכז מדידת גובה + סמן כיוון התפילה לירושלים (הכותל המערבי)
  if ((isArCameraMode || isGyroCompassActive) && typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid && threeCamera) {
    renderArCompassOverlay2D(ctx, cssW, cssH, camPos);
    updateArHudLiveReadout();
  }

  // ד. מצב חץ הכוונה למטרה (Push-To) — מנחה ישירות אל העצם הנבחר
  if ((isPushToGuideActive || ((isArCameraMode || isGyroCompassActive) && (groundTrackedTarget || groundSelectedStar))) && threeCamera) {
    renderPushToGuideOverlay2D(ctx, cssW, cssH, camPos);
  }
}

function handleAngleRulerPointerDown(clientX, clientY) {
  if (!isAngleRulerMode || !isGroundMode || !threeRenderer || !threeCamera) return false;
  const rect = threeRenderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const rc = new THREE.Raycaster();
  rc.setFromCamera(ndc, threeCamera);
  angleRulerStartDir = rc.ray.direction.clone().normalize();
  angleRulerEndDir = angleRulerStartDir.clone();
  angleRulerDragging = true;
  return true;
}

function handleAngleRulerPointerMove(clientX, clientY) {
  if (!isAngleRulerMode || !angleRulerDragging || !threeRenderer || !threeCamera) return false;
  const rect = threeRenderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  const rc = new THREE.Raycaster();
  rc.setFromCamera(ndc, threeCamera);
  angleRulerEndDir = rc.ray.direction.clone().normalize();
  return true;
}

function handleAngleRulerPointerUp() {
  if (!angleRulerDragging) return false;
  angleRulerDragging = false;
  return true;
}

/* =========================================================================
   5. "מה יש לראות הלילה?" — סריקה חיה של גרמי שמיים בולטים מעל האופק
   ========================================================================= */
function renderWhatsUpTonightList() {
  const listEl = document.getElementById("obsTonightList");
  if (!listEl || typeof collectSkySearchCatalog !== "function" || typeof evaluateSkyEntryAltAz !== "function") return;

  const visibleItems = [];
  const allPlanets = collectSkySearchCatalog("", "planets");
  allPlanets.forEach(e => {
    if (e.id === "body_sun") return;
    const altAz = evaluateSkyEntryAltAz(e);
    if (altAz && altAz.altDeg >= 3.0) {
      visibleItems.push({ entry: e, altAz, grp: "כוכבי לכת וירח", prio: 100 + altAz.altDeg * 0.2 });
    }
  });

  const allMinor = collectSkySearchCatalog("", "minor");
  allMinor.forEach(e => {
    const altAz = evaluateSkyEntryAltAz(e);
    if (altAz && altAz.altDeg >= 5.0 && (e.icon === "☄️" || e.id === "minor_pluto" || e.id === "minor_ceres")) {
      visibleItems.push({ entry: e, altAz, grp: "שביטים וננסיים", prio: 70 + altAz.altDeg * 0.2 });
    }
  });

  const allDso = collectSkySearchCatalog("", "dso");
  allDso.forEach(e => {
    const altAz = evaluateSkyEntryAltAz(e);
    if (altAz && altAz.altDeg >= 12.0) {
      visibleItems.push({ entry: e, altAz, grp: e.isMeteor ? "מטרות מטאורים" : "שמיים עמוקים", prio: (e.isMeteor ? 82 : 55) + altAz.altDeg * 0.25 });
    }
  });

  visibleItems.sort((a, b) => b.prio - a.prio);
  const topList = visibleItems.slice(0, 22);

  listEl.innerHTML = "";

  // מקטע מעברי לוויינים קרובים לכל הלוויינים הפעילים (24/48 שעות) עם סינון מהיר
  if (typeof findUpcomingSatellitePasses === "function") {
    if (typeof window._tonightSatPassFilter === "undefined") window._tonightSatPassFilter = "all";
    const satWrap = document.createElement("div");
    satWrap.className = "bg-slate-950/75 border-b border-sky-500/35";

    const satHdr = document.createElement("div");
    satHdr.className = "px-2.5 py-1.5 flex items-center justify-between gap-1.5 border-b border-slate-800/80";
    satHdr.innerHTML = `
      <span class="text-[10.5px] font-bold text-cyan-300 truncate">🛰️ מעברי לוויינים קרובים</span>
      <div class="flex items-center gap-1 text-[9.5px] shrink-0">
        <button type="button" data-satf="all" class="tonight-satf-btn px-1.5 py-0.5 rounded border transition cursor-pointer ${window._tonightSatPassFilter === "all" ? "bg-cyan-700/80 border-cyan-400 text-white font-bold" : "bg-slate-900 border-slate-700 text-slate-300"}">⭐ כל הבהירים</button>
        <button type="button" data-satf="stations" class="tonight-satf-btn px-1.5 py-0.5 rounded border transition cursor-pointer ${window._tonightSatPassFilter === "stations" ? "bg-cyan-700/80 border-cyan-400 text-white font-bold" : "bg-slate-900 border-slate-700 text-slate-300"}">🏠 תחנות</button>
      </div>
    `;
    satHdr.querySelectorAll(".tonight-satf-btn").forEach(b => {
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        window._tonightSatPassFilter = b.dataset.satf || "all";
        renderWhatsUpTonightList();
      });
    });
    satWrap.appendChild(satHdr);

    const passes = findUpcomingSatellitePasses(window._tonightSatPassFilter, 8);
    if (!passes.length) {
      const emp = document.createElement("div");
      emp.className = "px-2.5 py-2 text-[10px] text-slate-400 text-center";
      emp.textContent = "לא נמצאו מעברים גבוהים (>15°) בטווח הקרוב.";
      satWrap.appendChild(emp);
    } else {
      const satList = document.createElement("div");
      satList.className = "divide-y divide-slate-800/60 max-h-48 overflow-y-auto overscroll-contain";
      passes.forEach(pass => {
        const tz = getLocationTimezone(activeLocationKey, new Date(pass.peakUtcMs));
        const ld = new Date(pass.peakUtcMs + tz * 3600000);
        const hm = `${String(ld.getUTCHours()).padStart(2, "0")}:${String(ld.getUTCMinutes()).padStart(2, "0")}`;
        const dStr = `${String(ld.getUTCDate()).padStart(2, "0")}/${String(ld.getUTCMonth() + 1).padStart(2, "0")}`;
        const statusTag = pass.isVisibleNightPass
          ? `<span class="text-emerald-300 font-semibold">✨ מואר בלילה</span>`
          : (pass.isNight ? `<span class="text-slate-400">🌑 בצל</span>` : `<span class="text-amber-300/85">☀️ ביום</span>`);

        const rowBtn = document.createElement("button");
        rowBtn.type = "button";
        rowBtn.className = "w-full text-right px-2.5 py-1.5 hover:bg-sky-950/75 transition flex items-center justify-between gap-2 cursor-pointer";
        rowBtn.innerHTML = `
          <div class="min-w-0 flex flex-col">
            <span class="text-[11px] font-bold ${pass.item.data.isStation ? "text-sky-300" : "text-slate-100"} truncate">🛰️ ${pass.item.data.heb}</span>
            <span class="text-[9.5px] text-slate-300 truncate">${dStr} • ${hm} • שיא ${Math.round(pass.maxElDeg)}° • ${statusTag}</span>
          </div>
          <span class="shrink-0 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/45 text-sky-200 whitespace-nowrap">⏰ קפוץ</span>
        `;
        rowBtn.addEventListener("click", () => {
          if (typeof jumpToSatellitePass === "function") jumpToSatellitePass(pass);
        });
        satList.appendChild(rowBtn);
      });
      satWrap.appendChild(satList);
    }
    listEl.appendChild(satWrap);
  }

  if (!topList.length) {
    const emptyMsg = document.createElement("div");
    emptyMsg.className = "py-4 text-center text-[11px] text-slate-400";
    emptyMsg.textContent = "אין כרגע כוכבי לכת או DSO גבוהים מעל האופק (נסה להעביר לשעת לילה).";
    listEl.appendChild(emptyMsg);
    return;
  }

  const frag = document.createDocumentFragment();
  topList.forEach(({ entry, altAz, grp }) => {
    const dirName = typeof getCardinalDirHebrew === "function" ? getCardinalDirHebrew(altAz.azDeg) : "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "w-full text-right px-2.5 py-2 hover:bg-sky-950/75 transition flex items-center justify-between gap-2 cursor-pointer";
    btn.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-sm shrink-0">${entry.icon}</span>
        <div class="min-w-0 flex flex-col">
          <span class="text-xs font-bold text-slate-100 truncate">${entry.title}</span>
          <span class="text-[10px] text-slate-400 truncate">${grp} • ${dirName} (${Math.round(altAz.azDeg)}°)</span>
        </div>
      </div>
      <span class="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/35 text-emerald-300 whitespace-nowrap">▲ ${Math.round(altAz.altDeg)}°</span>
    `;
    btn.addEventListener("click", () => {
      const panel = document.getElementById("obsToolsPanel");
      if (panel) panel.classList.add("hidden");
      if (typeof goToSkyObjectInHorizon === "function") goToSkyObjectInHorizon(entry);
    });
    frag.appendChild(btn);
  });
  listEl.appendChild(frag);
}

/* =========================================================================
   6. מצפן חי מוחלק עם כיול אזימוט, מצב AR מצלמה חיה וחץ הכוונה למטרה (Push-To)
   ========================================================================= */
function syncGyroOffsetUI() {
  const txt = `${gyroAzOffsetDeg > 0 ? "+" : ""}${gyroAzOffsetDeg.toFixed(1)}°`;
  const lbl = document.getElementById("labelGyroAzOffset");
  if (lbl) lbl.textContent = txt;
  const rng = document.getElementById("rangeGyroAzOffset");
  if (rng && document.activeElement !== rng) rng.value = String(gyroAzOffsetDeg);
  const arLbl = document.getElementById("arCalibReadout");
  if (arLbl) arLbl.textContent = txt;
}

function setGyroAzOffsetDeg(val) {
  const clamped = Math.max(-60, Math.min(60, Math.round((Number(val) || 0) * 2) / 2));
  gyroAzOffsetDeg = clamped;
  try { localStorage.setItem("solarSimGyroAzOffset", String(clamped)); } catch (e) {}
  syncGyroOffsetUI();
}

function syncArHudBarVisibility() {
  const bar = document.getElementById("arHudBar");
  if (!bar) return;
  const show = Boolean(isGroundMode && (isArCameraMode || isGyroCompassActive));
  bar.classList.toggle("hidden", !show);
  const badge = document.getElementById("arHudModeBadge");
  if (badge) {
    if (isArCameraMode) {
      badge.textContent = isGyroCompassActive ? "📷 AR + מצפן" : "📷 AR מצלמה";
      badge.className = "px-2 py-0.5 rounded-full bg-sky-600/85 text-white font-bold text-[10px] whitespace-nowrap";
    } else {
      badge.textContent = "🧭 מצפן חי";
      badge.className = "px-2 py-0.5 rounded-full bg-emerald-600/85 text-white font-bold text-[10px] whitespace-nowrap";
    }
  }
  syncGyroOffsetUI();
  syncArBelowHorizonOffset();
}

function syncArBelowHorizonOffset() {
  const bar = document.getElementById("arHudBar");
  const mainEl = document.querySelector("main");
  if (!bar || bar.classList.contains("hidden")) {
    document.documentElement.style.removeProperty("--ar-banner-top");
    return;
  }
  const mainTop = mainEl ? mainEl.getBoundingClientRect().top : 0;
  const barRect = bar.getBoundingClientRect();
  const topPx = Math.max(54, Math.ceil((barRect.bottom - mainTop) + 8));
  document.documentElement.style.setProperty("--ar-banner-top", `${topPx}px`);
}

function getOverlaySafeVerticalBounds(cssH) {
  const mainEl = document.querySelector("main");
  const mainRect = mainEl ? mainEl.getBoundingClientRect() : { top: 0, bottom: cssH };
  let safeTopY = 18;
  let safeBottomY = cssH - 22;

  const arBar = document.getElementById("arHudBar");
  if (arBar && !arBar.classList.contains("hidden")) {
    const r = arBar.getBoundingClientRect();
    if (r.height > 0) safeTopY = Math.max(safeTopY, (r.bottom - mainRect.top) + 10);
  }
  const bhBanner = document.getElementById("belowHorizonBanner");
  if (bhBanner && !bhBanner.classList.contains("hidden")) {
    const r = bhBanner.getBoundingClientRect();
    if (r.height > 0) safeTopY = Math.max(safeTopY, (r.bottom - mainRect.top) + 10);
  }

  const horBar = document.getElementById("horizonOverlayControls");
  if (horBar && !horBar.classList.contains("hidden") && !horBar.classList.contains("bottom-hud-collapsed")) {
    const r = horBar.getBoundingClientRect();
    if (r.height > 0) safeBottomY = Math.min(safeBottomY, (r.top - mainRect.top) - 10);
  }
  const togBtn = document.getElementById("btnToggleBottomHud");
  if (togBtn && !togBtn.classList.contains("hidden")) {
    const r = togBtn.getBoundingClientRect();
    if (r.height > 0) safeBottomY = Math.min(safeBottomY, (r.top - mainRect.top) - 8);
  }

  if (safeBottomY < safeTopY + 72) {
    safeBottomY = Math.min(cssH - 16, safeTopY + 72);
  }
  return { safeTopY, safeBottomY };
}

function updateArHudLiveReadout() {
  const el = document.getElementById("arLiveReadout");
  if (!el) return;
  const az = ((groundAzimuthDeg % 360) + 360) % 360;
  const elStr = `${groundElevationDeg >= 0 ? "+" : ""}${groundElevationDeg.toFixed(1)}°`;
  el.textContent = `AZ ${Math.round(az)}° • EL ${elStr}`;
}

function getSelectedSkyTargetInfo() {
  if (!isGroundMode || typeof lastHorizonBasis === "undefined" || !lastHorizonBasis.valid) return null;
  const obsPos = lastHorizonBasis.observerWorldPos;
  let dir = null;
  let name = "";
  let icon = "🎯";

  if (groundSelectedStar) {
    name = groundSelectedStar.name || "עצם נבחר";
    icon = groundSelectedStar.isSatellite ? "🛰️" : (groundSelectedStar.isDSO ? "🌀" : (groundSelectedStar.isMinorBody ? "☄️" : "⭐"));
    if ((groundSelectedStar.isPlanetMoon || groundSelectedStar.isMinorBody) && groundSelectedStar.mesh) {
      const mPos = new THREE.Vector3();
      groundSelectedStar.mesh.getWorldPosition(mPos);
      dir = mPos.sub(obsPos).normalize();
    } else if (threeZodiacGroup && groundSelectedStar.dir) {
      dir = groundSelectedStar.dir.clone().applyQuaternion(threeZodiacGroup.quaternion).normalize();
      if (!groundSelectedStar.isSatellite && typeof refractWorldDir === "function") {
        refractWorldDir(dir, lastHorizonBasis.worldUp, dir);
      }
    }
  } else if (groundTrackedTarget) {
    const tPos = new THREE.Vector3();
    groundTrackedTarget.getWorldPosition(tPos);
    dir = tPos.sub(obsPos).normalize();
    name = (groundTrackedTarget.userData && groundTrackedTarget.userData.name) || "גרם שמיים";
    icon = groundTrackedTarget === threeSunMesh ? "☀️" : (groundTrackedTarget === threeMoonMesh ? "🌙" : "🪐");
  }

  if (!dir) return null;
  const { worldUp, worldNorth, worldEast } = lastHorizonBasis;
  const elDeg = Math.asin(Math.max(-1, Math.min(1, dir.dot(worldUp)))) * RAD_TO_DEG;
  const azDeg = ((Math.atan2(dir.dot(worldEast), dir.dot(worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
  return { dir, name, icon, azDeg, elDeg };
}

function alignGyroToSelectedOrSun() {
  if (!isGroundMode || typeof lastHorizonBasis === "undefined" || !lastHorizonBasis.valid) return;
  let refTarget = getSelectedSkyTargetInfo();
  if (!refTarget && threeSunMesh) {
    const obsPos = lastHorizonBasis.observerWorldPos;
    const sPos = new THREE.Vector3();
    threeSunMesh.getWorldPosition(sPos);
    const sDir = sPos.sub(obsPos).normalize();
    const sAz = ((Math.atan2(sDir.dot(lastHorizonBasis.worldEast), sDir.dot(lastHorizonBasis.worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
    refTarget = { name: "השמש", azDeg: sAz };
  }
  if (!refTarget) return;

  const baseAz = (gyroLastRawHeadingDeg !== null) ? gyroLastRawHeadingDeg : (((groundAzimuthDeg - gyroAzOffsetDeg) % 360) + 360) % 360;
  const diff = ((refTarget.azDeg - baseAz + 540) % 360) - 180;
  setGyroAzOffsetDeg(diff);

  const st = document.getElementById("gyroStatusText");
  if (st) st.textContent = `כוויל לפי ${refTarget.name}: היסט ${gyroAzOffsetDeg >= 0 ? "+" : ""}${gyroAzOffsetDeg.toFixed(1)}°`;
}

function saveArAngleToCustomHorizon() {
  if (typeof setCustomHorizonForLoc !== "function" || typeof getCustomHorizonForLoc !== "function") return;
  const az = ((groundAzimuthDeg % 360) + 360) % 360;
  const el = Number(Math.max(-3, Math.min(35, groundElevationDeg)).toFixed(2));
  const cur = getCustomHorizonForLoc(activeLocationKey);
  const isEast = (az < 180);
  if (isEast) {
    setCustomHorizonForLoc(activeLocationKey, el, cur.westDeg);
  } else {
    setCustomHorizonForLoc(activeLocationKey, cur.eastDeg, el);
  }
  horizonCalcMode = "custom";
  useElevationForSunriseSunset = true;
  const sel = document.getElementById("selectHorizonCalcMode");
  if (sel) sel.value = "custom";
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  const btn = document.getElementById("btnArSaveHorizonAngle");
  if (btn) {
    const dirHeb = isEast ? "מזרח (הנץ)" : "מערב (שקיעה)";
    btn.textContent = `✅ נשמר ל${dirHeb}: ${el >= 0 ? "+" : ""}${el.toFixed(2)}°`;
    setTimeout(() => { btn.textContent = "📐 שמור זווית אופק"; }, 2600);
  }
}

function renderArCompassOverlay2D(ctx, cssW, cssH, camPos) {
  const cx = cssW * 0.5;
  const cy = cssH * 0.5;

  // 1. כוונת מרכז עדינה למדידת זווית בניינים/הרים ויישור מצפן במצב AR
  if (isArCameraMode) {
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.moveTo(cx - 22, cy); ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy);  ctx.lineTo(cx + 22, cy);
    ctx.moveTo(cx, cy - 22); ctx.lineTo(cx, cy - 8);
    ctx.moveTo(cx, cy + 8);  ctx.lineTo(cx, cy + 22);
    ctx.stroke();
    ctx.restore();
  }

  // 2. סמן כיוון התפילה לירושלים (הכותל המערבי) ישירות על קו האופק!
  if (typeof calculateJerusalemDirection === "function" && typeof LOCATIONS !== "undefined") {
    const loc = LOCATIONS[activeLocationKey];
    if (loc) {
      const jDir = calculateJerusalemDirection(loc.lat, loc.lon);
      if (jDir && !jDir.isInJerusalem && typeof jDir.bearing === "number") {
        const azR = jDir.bearing * DEG_TO_RAD;
        const { worldNorth, worldEast, worldUp } = lastHorizonBasis;
        const kotelWorldDir = worldNorth.clone().multiplyScalar(Math.cos(azR))
          .addScaledVector(worldEast, Math.sin(azR))
          .addScaledVector(worldUp, 0.015).normalize();

        const proj = camPos.clone().addScaledVector(kotelWorldDir, 100).project(threeCamera);
        if (proj.z >= -1.0 && proj.z <= 1.0) {
          const sx = (proj.x * 0.5 + 0.5) * cssW;
          const sy = (-proj.y * 0.5 + 0.5) * cssH;
          if (sx >= -60 && sx <= cssW + 60 && sy >= -40 && sy <= cssH + 40) {
            ctx.save();
            // קו אנכי זוהר אל האופק + תגית הכותל
            ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
            ctx.lineWidth = 2.0;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx, sy - 38);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = "#34d399";
            ctx.beginPath();
            ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
            ctx.fill();

            const distTxt = jDir.distanceKm >= 1000
              ? `${Math.round(jDir.distanceKm).toLocaleString()} ק״מ`
              : `${Math.round(jDir.distanceKm)} ק״מ`;
            const label = `🕍 הכותל • ${Math.round(jDir.bearing)}° (${distTxt})`;
            ctx.font = "700 11.5px 'Assistant', sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            const tw = ctx.measureText(label).width + 16;
            const _arB = getOverlaySafeVerticalBounds(cssH);
            const ly = Math.max(_arB.safeTopY + 14, Math.min(_arB.safeBottomY - 14, sy - 50));
            ctx.fillStyle = "rgba(2, 24, 18, 0.88)";
            ctx.beginPath();
            ctx.roundRect(sx - tw * 0.5, ly - 12, tw, 24, 9);
            ctx.fill();
            ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.fillStyle = "#6ee7b7";
            ctx.fillText(label, sx, ly);
            ctx.restore();
          }
        }
      }
    }
  }
}

function renderPushToGuideOverlay2D(ctx, cssW, cssH, camPos) {
  const target = getSelectedSkyTargetInfo();
  const cx = cssW * 0.5;
  const cy = cssH * 0.5;
  const { safeTopY, safeBottomY } = getOverlaySafeVerticalBounds(cssH);
  const safeH = Math.max(80, safeBottomY - safeTopY);
  const isCompactW = cssW <= 420;

  if (!target) {
    if (!isPushToGuideActive) return;
    ctx.save();
    const msg = isCompactW
      ? "🎯 Push-To פעיל — בחר כוכב או חפש עצם (🔍)"
      : "🎯 חץ הכוונה (Push-To) פעיל — בחר כוכב או חפש עצם (🔍) כדי לקבל הכוונה";
    ctx.font = `700 ${isCompactW ? "11" : "11.5"}px 'Assistant', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxPillW = Math.max(160, cssW - 18);
    const tw = Math.min(maxPillW, ctx.measureText(msg).width + 20);
    const py = Math.max(safeTopY + 18, Math.min(safeBottomY - 18, cy + 56));
    ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
    ctx.beginPath();
    ctx.roundRect(cx - tw * 0.5, py - 14, tw, 28, 9);
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.72)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#fde68a";
    ctx.fillText(msg, cx, py, tw - 14);
    ctx.restore();
    return;
  }

  threeCamera.updateMatrixWorld();
  const camFwd = new THREE.Vector3();
  threeCamera.getWorldDirection(camFwd);
  const totalSepDeg = Math.acos(Math.max(-1, Math.min(1, camFwd.dot(target.dir)))) * RAD_TO_DEG;

  const dAz = ((target.azDeg - groundAzimuthDeg + 540) % 360) - 180;
  const dEl = target.elDeg - groundElevationDeg;
  const isCentered = totalSepDeg <= 2.2;
  const isBelowHor = target.elDeg < -0.5;

  // חישוב כיוון המטרה במרחב המצלמה (עובד בצורה מדויקת 360° גם כשהמטרה מאחורי המשתמש!)
  const camInv = threeCamera.matrixWorldInverse;
  const tCam = target.dir.clone().transformDirection(camInv);
  const screenAngle = Math.atan2(-tCam.y, tCam.x);

  // התאמת רדיוס הטבעת לגובה הפנוי (שומר מרווח ברור במובייל ובמצב לרוחב)
  const ringR = Math.min(cssW, safeH) * 0.155;
  const clampedR = Math.max(36, Math.min(78, ringR));

  ctx.save();
  // טבעת מרכז הכוונה (תמיד סביב ציר המבט האמיתי cx, cy)
  ctx.beginPath();
  ctx.arc(cx, cy, clampedR, 0, Math.PI * 2);
  ctx.strokeStyle = isCentered ? "rgba(52, 211, 153, 0.92)" : "rgba(251, 191, 36, 0.48)";
  ctx.lineWidth = isCentered ? 2.6 : 1.5;
  ctx.setLineDash(isCentered ? [] : [5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!isCentered) {
    // חץ הכוונה דינמי המסתובב סביב טבעת המרכז אל כיוון המטרה
    const arrowDist = clampedR + 13;
    const ax = cx + Math.cos(screenAngle) * arrowDist;
    const ay = cy + Math.sin(screenAngle) * arrowDist;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(screenAngle);
    ctx.fillStyle = isBelowHor ? "#fb7185" : "#fbbf24";
    ctx.strokeStyle = "rgba(2, 6, 23, 0.92)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-9, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // תווית הנחיה מילולית ברורה בעברית — ממוקמת תמיד באזור הגלוי (מעל ה-HUD ומתחת לסרגל AR)
  let instrText;
  if (isCentered) {
    instrText = `🎯 ${target.icon} ${target.name} במרכז הכוונת!`;
  } else {
    const parts = [];
    if (Math.abs(dAz) >= 1.5) parts.push(`${dAz > 0 ? "➡️ ימינה" : "⬅️ שמאלה"} ${Math.round(Math.abs(dAz))}°`);
    if (Math.abs(dEl) >= 1.5) parts.push(`${dEl > 0 ? "⬆️ למעלה" : "⬇️ למטה"} ${Math.round(Math.abs(dEl))}°`);
    if (!parts.length) parts.push(`מרחק ${totalSepDeg.toFixed(1)}°`);
    const belowTag = isBelowHor ? ` • ▼ מתחת לאופק (${target.elDeg.toFixed(0)}°)` : "";
    instrText = `${target.icon} ${target.name}: ${parts.join(" • ")}${belowTag}`;
  }

  ctx.font = `700 ${isCompactW ? "11" : "12"}px 'Assistant', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const maxPillW = Math.max(180, cssW - 18);
  const tw = Math.min(maxPillW, ctx.measureText(instrText).width + 22);
  const pillHalfH = 15;

  // מיקום דינמי: עדיפות מתחת לעיגול; אם ה-HUD התחתון קרוב מדי — קופץ נקי מעל העיגול (מתחת לסרגל AR)
  const belowRingY = cy + clampedR + 34;
  const aboveRingY = cy - clampedR - 34;
  let pillY;
  if (belowRingY + pillHalfH <= safeBottomY) {
    pillY = belowRingY;
  } else if (aboveRingY - pillHalfH >= safeTopY) {
    pillY = aboveRingY;
  } else {
    pillY = Math.max(safeTopY + pillHalfH, safeBottomY - pillHalfH);
  }

  ctx.fillStyle = isCentered ? "rgba(6, 46, 36, 0.92)" : "rgba(2, 6, 23, 0.92)";
  ctx.beginPath();
  ctx.roundRect(cx - tw * 0.5, pillY - pillHalfH, tw, pillHalfH * 2, 10);
  ctx.fill();
  ctx.strokeStyle = isCentered ? "rgba(52, 211, 153, 0.9)" : (isBelowHor ? "rgba(251, 113, 133, 0.85)" : "rgba(251, 191, 36, 0.85)");
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = isCentered ? "#6ee7b7" : (isBelowHor ? "#fda4af" : "#fde68a");
  ctx.fillText(instrText, cx, pillY, tw - 14);
  ctx.restore();
}

function setPushToGuideActive(active) {
  isPushToGuideActive = Boolean(active);
  // אם המצלמה נעולה אוטומטית על העצם והמשתמש הפעיל Push-To — משחררים נעילה כדי שיוכל לכוון בעצמו בעזרת החץ
  if (isPushToGuideActive && isGroundLockActive) {
    isGroundLockActive = false;
    groundLockSettled = false;
    groundTargetDir = null;
  }
  const btn = document.getElementById("btnTogglePushTo");
  if (btn) {
    btn.classList.toggle("bg-amber-600/80", isPushToGuideActive);
    btn.classList.toggle("text-white", isPushToGuideActive);
    btn.classList.toggle("border-amber-400", isPushToGuideActive);
    btn.textContent = isPushToGuideActive
      ? "🎯 חץ הכוונה (Push-To) פעיל — לחץ לכיבוי"
      : "🎯 הפעל חץ הכוונה למטרה (Push-To)";
  }
  syncCapsuleButtonVisuals();
}

function getScreenOrientationAngleDeg() {
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === "number") {
    return window.screen.orientation.angle;
  }
  return typeof window.orientation === "number" ? window.orientation : 0;
}

function onGyroOrientationEvent(e) {
  if (!isGyroCompassActive || !isGroundMode) return;
  const isAbsEvent = (e.type === "deviceorientationabsolute") || (e.absolute === true) || (typeof e.webkitCompassHeading === "number");
  if (isAbsEvent) gyroHasAbsoluteSource = true;
  else if (gyroHasAbsoluteSource) return; // מונע קפיצות כפולות באנדרואיד כששני האירועים יורים יחד

  let rawHeading = null;
  if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
    rawHeading = e.webkitCompassHeading;
  } else if (typeof e.alpha === "number" && !isNaN(e.alpha)) {
    rawHeading = (360 - e.alpha) % 360;
  }
  if (rawHeading === null || typeof e.beta !== "number" || isNaN(e.beta)) return;

  // פיצוי סיבוב מסך (Portrait / Landscape)
  const scrAngle = getScreenOrientationAngleDeg();
  let adjustedHeading = rawHeading;
  let pitchDeg = e.beta - 90;
  if (scrAngle === 90 && typeof e.gamma === "number" && !isNaN(e.gamma)) {
    adjustedHeading = (rawHeading + 90) % 360;
    pitchDeg = (-e.gamma) - 90;
  } else if ((scrAngle === -90 || scrAngle === 270) && typeof e.gamma === "number" && !isNaN(e.gamma)) {
    adjustedHeading = (rawHeading + 270) % 360;
    pitchDeg = e.gamma - 90;
  }
  gyroLastRawHeadingDeg = ((adjustedHeading % 360) + 360) % 360;

  const targetAz = ((gyroLastRawHeadingDeg + gyroAzOffsetDeg) % 360 + 360) % 360;
  const minEl = (isArCameraMode || !showGroundHorizon) ? -85 : -5;
  const targetEl = Math.max(minEl, Math.min(89, pitchDeg));

  // מסנן החלקה מעגלי אדפטיבי (מונע רעידות ביד ושומר על תגובה מהירה בסיבוב)
  const rad = targetAz * DEG_TO_RAD;
  const sAz = Math.sin(rad);
  const cAz = Math.cos(rad);
  if (!gyroFilterInitialized) {
    gyroFilteredSinAz = sAz;
    gyroFilteredCosAz = cAz;
    gyroFilteredEl = targetEl;
    gyroFilterInitialized = true;
  } else {
    const prevAz = ((Math.atan2(gyroFilteredSinAz, gyroFilteredCosAz) * RAD_TO_DEG) % 360 + 360) % 360;
    const deltaMove = Math.hypot(((targetAz - prevAz + 540) % 360) - 180, targetEl - gyroFilteredEl);
    if (deltaMove < 0.18) return; // deadband זעיר לביטול רעש חיישן במנוחה
    const alpha = Math.max(0.14, Math.min(0.36, 0.14 + (deltaMove / 25.0) * 0.22));
    gyroFilteredSinAz = gyroFilteredSinAz * (1 - alpha) + sAz * alpha;
    gyroFilteredCosAz = gyroFilteredCosAz * (1 - alpha) + cAz * alpha;
    gyroFilteredEl = gyroFilteredEl * (1 - alpha) + targetEl * alpha;
  }

  isGroundLockActive = false;
  groundLockSettled = false;
  groundTargetDir = null;
  groundAzimuthDeg = ((Math.atan2(gyroFilteredSinAz, gyroFilteredCosAz) * RAD_TO_DEG) % 360 + 360) % 360;
  groundElevationDeg = Math.max(minEl, Math.min(89, gyroFilteredEl));
}

function stopGyroCompass() {
  isGyroCompassActive = false;
  gyroHasAbsoluteSource = false;
  gyroFilterInitialized = false;
  if (gyroListenerBound) {
    window.removeEventListener("deviceorientationabsolute", onGyroOrientationEvent, true);
    window.removeEventListener("deviceorientation", onGyroOrientationEvent, true);
    gyroListenerBound = false;
  }
  const btn = document.getElementById("btnToggleGyro");
  const st = document.getElementById("gyroStatusText");
  if (btn) {
    btn.classList.remove("bg-emerald-600/80", "text-white", "border-emerald-400");
    btn.textContent = "🧭 הפעל מצפן חי (כוון טלפון לשמיים)";
  }
  if (st && !isArCameraMode) st.textContent = "כבוי — זמין במכשירים ניידים עם חיישן מצפן וג׳ירוסקופ.";
  syncArHudBarVisibility();
  syncCapsuleButtonVisuals();
}

function toggleGyroCompass(forceStart = false) {
  if (isGyroCompassActive && !forceStart) {
    stopGyroCompass();
    return;
  }
  if (isGyroCompassActive && forceStart) return;
  const st = document.getElementById("gyroStatusText");
  if (typeof DeviceOrientationEvent === "undefined") {
    if (st) st.textContent = "חיישן כיוון לא נתמך בדפדפן או במכשיר זה.";
    return;
  }

  const startListening = () => {
    isGyroCompassActive = true;
    gyroHasAbsoluteSource = false;
    gyroFilterInitialized = false;
    if (!gyroListenerBound) {
      window.addEventListener("deviceorientationabsolute", onGyroOrientationEvent, true);
      window.addEventListener("deviceorientation", onGyroOrientationEvent, true);
      gyroListenerBound = true;
    }
    const btn = document.getElementById("btnToggleGyro");
    if (btn) {
      btn.classList.add("bg-emerald-600/80", "text-white", "border-emerald-400");
      btn.textContent = "🧭 מצפן חי פעיל — לחץ לכיבוי";
    }
    if (st) st.textContent = "פעיל עם החלקה! כוון את הטלפון לשמיים (ניתן לכייל אזימוט למטה).";
    syncArHudBarVisibility();
    syncCapsuleButtonVisuals();
  };

  if (typeof DeviceOrientationEvent.requestPermission === "function") {
    DeviceOrientationEvent.requestPermission()
      .then(res => {
        if (res === "granted") startListening();
        else if (st) st.textContent = "לא ניתנה הרשאה לגישה לחיישני התנועה במכשיר.";
      })
      .catch(() => {
        if (st) st.textContent = "נדרשת גישה מ-HTTPS כדי להפעיל חיישני תנועה באייפון.";
      });
  } else {
    startListening();
  }
}

function stopArCameraMode() {
  isArCameraMode = false;
  if (arCameraStream) {
    try { arCameraStream.getTracks().forEach(t => t.stop()); } catch (e) {}
    arCameraStream = null;
  }
  const vid = document.getElementById("arCameraVideo");
  if (vid) {
    vid.srcObject = null;
    vid.classList.add("hidden");
  }
  document.body.classList.remove("ar-camera-active");

  if (arSavedPrevFov !== null && isGroundMode) {
    groundTargetFov = arSavedPrevFov;
    arSavedPrevFov = null;
  }

  const btn = document.getElementById("btnToggleArCamera");
  if (btn) {
    btn.classList.remove("bg-sky-600/85", "text-white", "border-sky-400");
    btn.textContent = "📷 הפעל מצב AR (מצלמה חיה + שמיים)";
  }
  syncArHudBarVisibility();
  syncCapsuleButtonVisuals();
}

function toggleArCameraMode() {
  if (isArCameraMode) {
    stopArCameraMode();
    return;
  }
  const st = document.getElementById("gyroStatusText");
  const vid = document.getElementById("arCameraVideo");
  if (!vid || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    if (st) st.textContent = "גישה למצלמה אינה נתמכת בדפדפן זה (נדרש חיבור HTTPS).";
    return;
  }

  if (st) st.textContent = "מבקש גישה למצלמה האחורית...";
  navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false
  }).then(stream => {
    if (!isGroundMode) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    arCameraStream = stream;
    vid.srcObject = stream;
    vid.classList.remove("hidden");
    vid.play().catch(() => {});

    isArCameraMode = true;
    document.body.classList.add("ar-camera-active");
    if (typeof resetHorizonLandscapesForSpaceMode === "function") {
      resetHorizonLandscapesForSpaceMode();
    }
    if (typeof threeCamera !== "undefined" && threeCamera) {
      arSavedPrevFov = groundTargetFov;
      groundTargetFov = 54; // שדה ראייה תואם לעדשת סמארטפון אחורית
    }
    if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);

    // הפעלה אוטומטית של המצפן החי יחד עם ה-AR אם נתמך במכשיר
    if (!isGyroCompassActive && typeof DeviceOrientationEvent !== "undefined") {
      toggleGyroCompass(true);
    }

    const btn = document.getElementById("btnToggleArCamera");
    if (btn) {
      btn.classList.add("bg-sky-600/85", "text-white", "border-sky-400");
      btn.textContent = "📷 מצב AR פעיל — לחץ לכיבוי";
    }
    if (st) st.textContent = "מצב AR פעיל! כוון את המצלמה לשמיים או להרים (אפשר לכייל אזימוט ולשמור זווית אופק).";
    syncArHudBarVisibility();
    syncCapsuleButtonVisuals();
  }).catch(() => {
    if (st) st.textContent = "לא ניתנה הרשאה למצלמה (או שאין מצלמה זמינה במכשיר זה).";
    stopArCameraMode();
  });
}

/* =========================================================================
   7. אתחול ממשק קפסולת סטלריום, פאנל התצפית וקיצורי המקלדת
   ========================================================================= */
function initStellariumToolsUI() {
  if (stellariumToolsUiReady) return;
  stellariumToolsUiReady = true;

  const wrapper = document.getElementById("stellariumCapsuleWrapper");
  const panel = document.getElementById("obsToolsPanel");
  const btnTools = document.getElementById("btnCapObsTools");

  document.getElementById("btnCapAtmo")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleAtmosphere();
  });
  document.getElementById("btnCapGround")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleGroundHorizon();
  });
  document.getElementById("btnCapNightRed")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleNightRedMode();
  });

  if (btnTools && panel) {
    btnTools.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);
      document.getElementById("skySearchPanel")?.classList.add("hidden");

      const opening = panel.classList.contains("hidden");
      panel.classList.toggle("hidden", !opening);
      if (opening) {
        if (typeof fitUpwardPopupPanel === "function") fitUpwardPopupPanel(panel, btnTools);
        renderWhatsUpTonightList();
      }
    });

    document.addEventListener("click", (e) => {
      if (wrapper && !wrapper.contains(e.target)) {
        panel.classList.add("hidden");
      }
    });
  }

  // לשוניות פאנל התצפית (הלילה / עינית ומד זווית / מצפן וקיצורים)
  document.querySelectorAll(".obs-tab-btn").forEach(tb => {
    tb.addEventListener("click", () => {
      stellariumObsTab = tb.dataset.tab || "tonight";
      document.querySelectorAll(".obs-tab-btn").forEach(b => {
        const active = b === tb;
        b.classList.toggle("bg-sky-600", active);
        b.classList.toggle("text-white", active);
        b.classList.toggle("border-sky-400", active);
        b.classList.toggle("bg-slate-900/90", !active);
        b.classList.toggle("text-slate-300", !active);
        b.classList.toggle("border-slate-700", !active);
      });
      ["tonight", "optics", "compass"].forEach(id => {
        document.getElementById(`obsTab_${id}`)?.classList.toggle("hidden", id !== stellariumObsTab);
      });
      if (stellariumObsTab === "tonight") renderWhatsUpTonightList();
    });
  });

  document.querySelectorAll(".ocular-preset-btn").forEach(b => {
    b.addEventListener("click", () => setOcularPreset(b.dataset.preset));
  });
  document.getElementById("btnToggleAngleRuler")?.addEventListener("click", () => {
    setAngleRulerMode(!isAngleRulerMode);
    if (isAngleRulerMode) {
      if (typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);
      if (panel) panel.classList.add("hidden");
    }
  });
  document.getElementById("btnToggleGyro")?.addEventListener("click", () => toggleGyroCompass(false));
  document.getElementById("btnToggleArCamera")?.addEventListener("click", toggleArCameraMode);
  document.getElementById("btnCapArCamera")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleArCameraMode();
  });
  document.getElementById("btnTogglePushTo")?.addEventListener("click", () => {
    setPushToGuideActive(!isPushToGuideActive);
    if (isPushToGuideActive && typeof setOrbitMenuOpen === "function") setOrbitMenuOpen(false);
  });
  document.getElementById("btnCapPushTo")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setPushToGuideActive(!isPushToGuideActive);
  });

  // כיול אזימוט מצפן (מתפריט הפעולות ומפס ה-AR הצף)
  document.getElementById("rangeGyroAzOffset")?.addEventListener("input", (e) => setGyroAzOffsetDeg(e.target.value));
  document.getElementById("btnGyroOffsetMinus")?.addEventListener("click", () => setGyroAzOffsetDeg(gyroAzOffsetDeg - 1));
  document.getElementById("btnGyroOffsetPlus")?.addEventListener("click", () => setGyroAzOffsetDeg(gyroAzOffsetDeg + 1));
  document.getElementById("btnGyroResetOffset")?.addEventListener("click", () => setGyroAzOffsetDeg(0));
  document.getElementById("btnGyroAlignToTarget")?.addEventListener("click", alignGyroToSelectedOrSun);

  document.getElementById("btnArCalibMinus")?.addEventListener("click", () => setGyroAzOffsetDeg(gyroAzOffsetDeg - 1));
  document.getElementById("btnArCalibPlus")?.addEventListener("click", () => setGyroAzOffsetDeg(gyroAzOffsetDeg + 1));
  document.getElementById("btnArAlignSun")?.addEventListener("click", alignGyroToSelectedOrSun);
  document.getElementById("btnArSaveHorizonAngle")?.addEventListener("click", saveArAngleToCustomHorizon);
  document.getElementById("btnArHudClose")?.addEventListener("click", () => {
    if (isArCameraMode) stopArCameraMode();
    if (isGyroCompassActive) stopGyroCompass();
  });
  syncGyroOffsetUI();

  // חיבור פקדים בתפריט מסלולים וקווים
  document.getElementById("chkStarLabels")?.addEventListener("change", (e) => setStarLabelsVisible(e.target.checked));
  document.getElementById("chkPlanetLabels")?.addEventListener("change", (e) => setPlanetLabelsVisible(e.target.checked));
  document.getElementById("chkEqGrid")?.addEventListener("change", (e) => setEqGridVisible(e.target.checked));
  document.getElementById("chkCelEquator")?.addEventListener("change", (e) => setCelEquatorVisible(e.target.checked));
  document.getElementById("chkAzGrid")?.addEventListener("change", (e) => setAzGridVisible(e.target.checked));
  document.getElementById("chkMeridianLine")?.addEventListener("change", (e) => setMeridianLineVisible(e.target.checked));

  const rngBortle = document.getElementById("rangeBortleScale");
  if (rngBortle) {
    rngBortle.addEventListener("input", (e) => setBortleScale(e.target.value));
    setBortleScale(rngBortle.value);
  }
  const selLandscape = document.getElementById("selectHorizonLandscape");
  if (selLandscape) {
    selLandscape.addEventListener("change", (e) => setLandscapeMode(e.target.value));
  }

  // קיצורי מקלדת בסגנון סטלריום במצב אופק
  document.addEventListener("keydown", (e) => {
    if (!isGroundMode || activeView !== "horizon") return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const k = e.key.toLowerCase();
    if (k === "a" || e.code === "KeyA") { e.preventDefault(); toggleAtmosphere(); }
    else if (k === "g" || e.code === "KeyG") { e.preventDefault(); toggleGroundHorizon(); }
    else if (k === "n" || e.code === "KeyN") { e.preventDefault(); toggleNightRedMode(); }
    else if (k === "e" || e.code === "KeyE") { e.preventDefault(); setEqGridVisible(!showEqGrid); }
    else if (k === "z" || e.code === "KeyZ") { e.preventDefault(); setAzGridVisible(!showAzGrid); }
    else if (e.key === ";") { e.preventDefault(); setMeridianLineVisible(!showMeridianLine); }
    else if (e.key === ".") { e.preventDefault(); setCelEquatorVisible(!showCelEquatorLine); }
    else if (e.key === "Escape" && isAngleRulerMode) { setAngleRulerMode(false); }
    else if (e.key === "Escape" && isArCameraMode) { stopArCameraMode(); }
  });

  window.addEventListener("resize", () => {
    syncArBelowHorizonOffset();
    if (panel && btnTools && !panel.classList.contains("hidden") && typeof fitUpwardPopupPanel === "function") {
      fitUpwardPopupPanel(panel, btnTools);
    }
  });

  syncCapsuleButtonVisuals();
}
