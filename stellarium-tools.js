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
    const toolsActive = activeOcularPreset !== "off" || isAngleRulerMode || isGyroCompassActive;
    bMenu.classList.toggle("border-amber-400/70", toolsActive);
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
    mesh.visible = isGroundMode && showGroundHorizon && activeLandscapeMode === k;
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
  stopGyroCompass();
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
  // כרטיס מעבר קרוב של תחנת החלל הבינלאומית (ISS) בראש "מה לראות הלילה"
  if (typeof findNextSatellitePass === "function") {
    const issPass = findNextSatellitePass("iss");
    if (issPass) {
      const tz = getLocationTimezone(activeLocationKey, new Date(issPass.peakUtcMs));
      const ld = new Date(issPass.peakUtcMs + tz * 3600000);
      const hm = `${String(ld.getUTCHours()).padStart(2, "0")}:${String(ld.getUTCMinutes()).padStart(2, "0")}`;
      const dStr = `${String(ld.getUTCDate()).padStart(2, "0")}/${String(ld.getUTCMonth() + 1).padStart(2, "0")}`;
      const issBtn = document.createElement("button");
      issBtn.type = "button";
      issBtn.className = "w-full text-right px-2.5 py-2 bg-sky-950/60 hover:bg-sky-900/75 border-b border-sky-500/35 transition flex items-center justify-between gap-2 cursor-pointer";
      issBtn.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-sm shrink-0">🛰️</span>
          <div class="min-w-0 flex flex-col">
            <span class="text-xs font-bold text-sky-300 truncate">מעבר קרוב של תחנת החלל (ISS)</span>
            <span class="text-[10px] text-slate-300 truncate">${dStr} בשעה ${hm} • שיא גובה ${Math.round(issPass.maxElDeg)}°${issPass.isVisibleNightPass ? " (מואר בלילה!)" : ""}</span>
          </div>
        </div>
        <span class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/25 border border-sky-400/50 text-sky-200 whitespace-nowrap">⏰ קפוץ</span>
      `;
      issBtn.addEventListener("click", () => jumpToNextSatellitePass("iss"));
      listEl.appendChild(issBtn);
    }
  }
  if (!topList.length) {
    listEl.innerHTML = `<div class="py-5 text-center text-[11px] text-slate-400">אין כרגע עצמים בולטים גבוהים מעל האופק (נסה להעביר לשעת לילה).</div>`;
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
   6. מצפן חי בנייד (DeviceOrientation / Gyroscope — "כוון לשמיים")
   ========================================================================= */
function onGyroOrientationEvent(e) {
  if (!isGyroCompassActive || !isGroundMode) return;
  let compassHeading = null;
  if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
    compassHeading = e.webkitCompassHeading;
  } else if (typeof e.alpha === "number" && !isNaN(e.alpha)) {
    compassHeading = (360 - e.alpha) % 360;
  }
  if (compassHeading === null || typeof e.beta !== "number" || isNaN(e.beta)) return;

  // בהחזקת טלפון אנכית (beta ~ 90° = אופק 0°, beta ~ 180° = זניט 90°)
  const targetEl = Math.max(showGroundHorizon ? -5 : -89, Math.min(89, e.beta - 90));
  const targetAz = ((compassHeading % 360) + 360) % 360;

  isGroundLockActive = false;
  groundTargetDir = null;
  const dAz = ((targetAz - groundAzimuthDeg + 540) % 360) - 180;
  groundAzimuthDeg = ((groundAzimuthDeg + dAz * 0.22) % 360 + 360) % 360;
  groundElevationDeg = groundElevationDeg + (targetEl - groundElevationDeg) * 0.22;
}

function stopGyroCompass() {
  isGyroCompassActive = false;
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
  if (st) st.textContent = "כבוי — זמין במכשירים ניידים עם חיישן מצפן וג׳ירוסקופ.";
  syncCapsuleButtonVisuals();
}

function toggleGyroCompass() {
  if (isGyroCompassActive) {
    stopGyroCompass();
    return;
  }
  const st = document.getElementById("gyroStatusText");
  if (typeof DeviceOrientationEvent === "undefined") {
    if (st) st.textContent = "חיישן כיוון לא נתמך בדפדפן או במכשיר זה.";
    return;
  }

  const startListening = () => {
    isGyroCompassActive = true;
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
    if (st) st.textContent = "פעיל! כוון את הטלפון אל השמיים כדי להזיז את המצלמה בזמן אמת.";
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
  document.getElementById("btnToggleGyro")?.addEventListener("click", toggleGyroCompass);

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
  });

  window.addEventListener("resize", () => {
    if (panel && btnTools && !panel.classList.contains("hidden") && typeof fitUpwardPopupPanel === "function") {
      fitUpwardPopupPanel(panel, btnTools);
    }
  });

  syncCapsuleButtonVisuals();
}






