/* =========================================================================
   space-core.js — ליבת מנוע התלת-ממד (סצנה, כוכבי לכת, מסלולים וליקויים)
   ========================================================================= */

let threeScene, threeCamera, threeRenderer, threeControls;
let threePlanets = [];
let threeEarthMesh, threeMoonMesh, threeSunMesh;
let threeEarthAxialGroup, threeEarthShadowMesh, threeSunDirLight;
let threeMoonOrbitGroup, threeZodiacGroup;
let threeAscendingNode, threeDescendingNode;
let threeSunCorona, threeSunLabel;
let threeSunGlowSprite = null;
let threeSunEclipseCoronaSprite = null;
let realStarsMat = null;
let currentStarMagLimit = 4.6;
let currentStarLocalUp = new THREE.Vector3(0, 1, 0);
let isGroundLockActive = false;
let groundReticleEl = null;
let threeOrbitLines = [];
let threeSkyLabels = [];

// מנוע שבירה אטמוספרית אחיד לכל כיפת השמיים (נוסחת Saemundsson/Bennett זהה לסטלריום)
const SKY_REFRACTION_UNIFORMS = {
  uSkyRefractActive: { value: 0.0 },
  uSkyObsPos:        { value: new THREE.Vector3() },
  uSkyWorldUp:       { value: new THREE.Vector3(0, 1, 0) },
  uSkyLocalUp:       { value: new THREE.Vector3(0, 1, 0) }
};
const threeSunVertScaleUniform = { value: 1.0 };

const GLSL_SKY_REFRACT_FUNCS = `
  float skyRefractDeg(float trueAltDeg) {
    if (trueAltDeg <= -5.0) return 0.0;
    float h = clamp(trueAltDeg, -1.0, 90.0);
    float argRad = radians(h + 10.3 / (h + 5.11));
    float rArcmin = max(0.0, 1.02 / tan(argRad) + 0.0019279);
    float rDeg = rArcmin / 60.0;
    if (trueAltDeg < -1.0) {
      float t = clamp((trueAltDeg + 5.0) / 4.0, 0.0, 1.0);
      rDeg *= t * t * (3.0 - 2.0 * t);
    }
    return rDeg;
  }

  vec3 skyRefractDir(vec3 d, vec3 up) {
    float sinAlt = clamp(dot(d, up), -1.0, 1.0);
    if (abs(sinAlt) >= 0.999999) return d;
    float trueAltRad = asin(sinAlt);
    float rDeg = skyRefractDeg(degrees(trueAltRad));
    if (rDeg <= 1e-6) return d;
    vec3 horiz = d - up * sinAlt;
    float hLen = length(horiz);
    if (hLen < 1e-6) return d;
    float appAltRad = min(1.5707963, trueAltRad + radians(rDeg));
    return (horiz / hLen) * cos(appAltRad) + up * sin(appAltRad);
  }

  vec3 skyUnrefractDir(vec3 appD, vec3 up) {
    float sinAlt = clamp(dot(appD, up), -1.0, 1.0);
    if (abs(sinAlt) >= 0.999999) return appD;
    float appAltDeg = degrees(asin(sinAlt));
    if (appAltDeg <= -5.0) return appD;
    float h = appAltDeg;
    h = appAltDeg - skyRefractDeg(h);
    h = appAltDeg - skyRefractDeg(h);
    h = appAltDeg - skyRefractDeg(h);
    h = appAltDeg - skyRefractDeg(h);
    vec3 horiz = appD - up * sinAlt;
    float hLen = length(horiz);
    if (hLen < 1e-6) return appD;
    float trueAltRad = clamp(radians(h), -1.5707963, 1.5707963);
    return (horiz / hLen) * cos(trueAltRad) + up * sin(trueAltRad);
  }
`;

function attachSkyRefractionToMaterial(mat, cacheTag = "skyRefr", useWorldSpace = false) {
  if (!mat || mat._skyRefractionAttached) return mat;
  mat._skyRefractionAttached = true;
  mat.customProgramCacheKey = () => `sky_refract_${cacheTag}_${useWorldSpace ? "w" : "l"}_v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyRefractActive = SKY_REFRACTION_UNIFORMS.uSkyRefractActive;
    if (useWorldSpace) {
      shader.uniforms.uSkyObsPos = SKY_REFRACTION_UNIFORMS.uSkyObsPos;
      shader.uniforms.uSkyWorldUp = SKY_REFRACTION_UNIFORMS.uSkyWorldUp;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform float uSkyRefractActive;
           uniform vec3 uSkyObsPos;
           uniform vec3 uSkyWorldUp;
           ${GLSL_SKY_REFRACT_FUNCS}`
        )
        .replace(
          "#include <project_vertex>",
          `vec4 mvPosition = vec4( transformed, 1.0 );
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
           #endif
           if (uSkyRefractActive > 0.5) {
             vec4 wPosRefr = modelMatrix * mvPosition;
             vec3 relObs = wPosRefr.xyz - uSkyObsPos;
             float rLen = length(relObs);
             if (rLen > 0.001) {
               vec3 appDir = skyRefractDir(relObs / rLen, uSkyWorldUp);
               wPosRefr.xyz = uSkyObsPos + appDir * rLen;
             }
             mvPosition = viewMatrix * wPosRefr;
           } else {
             mvPosition = modelViewMatrix * mvPosition;
           }
           gl_Position = projectionMatrix * mvPosition;`
        );
    } else {
      // שבירה אטמוספרית במרחב המקומי (uSkyLocalUp + modelViewMatrix בלבד) —
      // עובד ב-100% גם על LineBasicMaterial וגם על MeshBasicMaterial ב-Three.js r128 ללא תלות ב-viewMatrix!
      shader.uniforms.uSkyLocalUp = SKY_REFRACTION_UNIFORMS.uSkyLocalUp;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform float uSkyRefractActive;
           uniform vec3 uSkyLocalUp;
           ${GLSL_SKY_REFRACT_FUNCS}`
        )
        .replace(
          "#include <project_vertex>",
          `vec3 refrPos = transformed;
           if (uSkyRefractActive > 0.5) {
             float rLen = length(transformed);
             if (rLen > 0.001) {
               refrPos = skyRefractDir(transformed / rLen, normalize(uSkyLocalUp)) * rLen;
             }
           }
           vec4 mvPosition = vec4( refrPos, 1.0 );
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
           #endif
           mvPosition = modelViewMatrix * mvPosition;
           gl_Position = projectionMatrix * mvPosition;`
        );
    }
  };
  return mat;
}
let threeZodiacStars = [];
let threeZodiacEdgesMat = null;
let halachicDateLineChazonIsh = null;
let halachicDateLineTukachinsky = null;
let otherConstellationsLines = null;

function setOtherConstellationsVisible(visible) {
  if (otherConstellationsLines) {
    otherConstellationsLines.visible = Boolean(visible);
  }
}

function setHalachicDateLineVisible(method, visible) {
  if (method === "chazon_ish" && halachicDateLineChazonIsh) {
    halachicDateLineChazonIsh.visible = Boolean(visible);
  } else if (method === "tukachinsky" && halachicDateLineTukachinsky) {
    halachicDateLineTukachinsky.visible = Boolean(visible);
  }
}
const orbitLayers = {
  mercury: [], venus: [], earth: [], mars: [],
  jupiter: [], saturn: [], uranus: [], neptune: [],
  moon: [], zodiacGrid: []
};
const orbitLayerState = {
  mercury: true, venus: true, earth: true, mars: true,
  jupiter: true, saturn: true, uranus: true, neptune: true,
  moon: true, zodiacGrid: false
};

function registerOrbitLayer(key, obj) {
  if (orbitLayers[key] && obj) orbitLayers[key].push(obj);
}

function applyOrbitLayersVisibility() {
  const hideClutter = isGroundMode;
  Object.keys(orbitLayers).forEach(key => {
    const show = key === "zodiacGrid"
      ? orbitLayerState[key]
      : (!hideClutter && orbitLayerState[key]);
    orbitLayers[key].forEach(obj => { obj.visible = show; });
  });
}

function setOrbitLayerVisible(key, visible) {
  if (key in orbitLayerState) {
    orbitLayerState[key] = Boolean(visible);
    applyOrbitLayersVisibility();
  }
}

function setAllOrbitLayersVisible(visible) {
  Object.keys(orbitLayerState).forEach(key => {
    orbitLayerState[key] = Boolean(visible);
  });
  applyOrbitLayersVisibility();
  if (typeof setMinorOrbitsVisible === "function") setMinorOrbitsVisible(visible);
  if (typeof setSatelliteOrbitsVisible === "function") setSatelliteOrbitsVisible(visible);
  if (typeof setSpacecraftOrbitsVisible === "function") setSpacecraftOrbitsVisible(visible);
  if (typeof syncSpaceAllOrbitsState === "function") syncSpaceAllOrbitsState(visible);
}
let isHorizonCleanSky = true; // ברירת מחדל: שמיים נקיים (רק שמש, ירח ומזלות)
let lastRealMoonDistER = 60.268;
let lastRealMoonDistKm = 384400;
let isRealScaleSpace = false; // false = תצוגה נוחה, true = מרחקים אמיתיים ב-AU
let isThreeInitialized = false;
let raycaster, mouse;
let focusedTarget = null;
let cameraTargetPos = new THREE.Vector3(0, 160, 320);
let controlsTargetPos = new THREE.Vector3(0, 0, 0);
let isLerpingTarget = false;
let isZoomingToTarget = false;
let threeAmbientLight;

const PLANET_3D_DATA = [
  { id: "mercury", name: "כוכב חמה", dist: 38,  aAU: 0.387098, radius: 1.5, radiusKm: 2440,  glowSize: 0.80, color: 0xa8a29e, emissive: 0x1c1917, L0: 252.2509, n: 4.09233445, varpi: 77.4561,  e: 0.20563, inc: 7.0049, Omega: 48.3313,  poleRA: 281.01,  poleDec: 61.45,   W0: 329.55, Wdot: 6.1385025 },
  { id: "venus",   name: "נוגה",      dist: 52,  aAU: 0.723332, radius: 2.4, radiusKm: 6052,  glowSize: 1.50, color: 0xfde047, emissive: 0x422006, L0: 181.9798, n: 1.60213034, varpi: 131.5637, e: 0.00677, inc: 3.3947, Omega: 76.6807,  poleRA: 272.76,  poleDec: 67.16,   W0: 160.20, Wdot: -1.4813688 },
  { id: "earth",   name: "כדור הארץ והירח", dist: 72, aAU: 1.000001, radius: 3.2, radiusKm: 6371, glowSize: 1.0, color: 0x38bdf8, isEarth: true, emissive: 0x0369a1, varpi: 102.9372, e: 0.01671, inc: 0, Omega: 0 },
  { id: "mars",    name: "מאדים",     dist: 94,  aAU: 1.523679, radius: 2.0, radiusKm: 3390,  glowSize: 1.10, color: 0xef4444, emissive: 0x450a0a, L0: 355.4330, n: 0.52403295, varpi: 336.0602, e: 0.09340, inc: 1.8506, Omega: 49.5574,  poleRA: 317.681, poleDec: 52.887,  W0: 176.63, Wdot: 350.891982 },
  { id: "jupiter", name: "צדק",       dist: 135, aAU: 5.2044,   radius: 6.8, radiusKm: 69911, glowSize: 1.35, color: 0xfb923c, bands: true, emissive: 0x7c2d12, L0: 34.3515, n: 0.08309121, varpi: 14.3312, e: 0.04849, inc: 1.3053, Omega: 100.4542, poleRA: 268.057, poleDec: 64.495,  W0: 284.95, Wdot: 870.536 },
  { id: "saturn",  name: "שבתאי",     dist: 180, aAU: 9.5826,   radius: 5.6, radiusKm: 58232, glowSize: 1.05, color: 0xfef08a, rings: true, emissive: 0x713f12, L0: 50.0774, n: 0.03345965, varpi: 93.0572, e: 0.05551, inc: 2.4845, Omega: 113.6634, poleRA: 40.589,  poleDec: 83.537,  W0: 38.90,  Wdot: 810.793902 },
  { id: "uranus",  name: "אורנוס",    dist: 220, aAU: 19.2184,  radius: 4.0, radiusKm: 25362, glowSize: 0.55, color: 0x67e8f9, rings: true, emissive: 0x164e63, L0: 314.0550, n: 0.01173129, varpi: 173.0052, e: 0.04630, inc: 0.7699, Omega: 74.0005,  poleRA: 257.311, poleDec: -15.175, W0: 203.81, Wdot: -501.160093 },
  { id: "neptune", name: "נפטון",     dist: 260, aAU: 30.1104,  radius: 3.8, radiusKm: 24622, glowSize: 0.50, color: 0x818cf8, emissive: 0x1e1b4b, L0: 304.3487, n: 0.00598103, varpi: 48.1202, e: 0.00899, inc: 1.7692, Omega: 131.7806, poleRA: 299.36,  poleDec: 43.46,   W0: 253.18, Wdot: 536.312849 }
];

const ZODIAC_SIGNS = [
  { name: "טלה", symbol: "♈", deg: 0, season: "תקופת ניסן (שוויון אביבי)" },
  { name: "שור", symbol: "♉", deg: 30, season: "אייר" },
  { name: "תאומים", symbol: "♊", deg: 60, season: "סיוון" },
  { name: "סרטן", symbol: "♋", deg: 90, season: "תקופת תמוז (היפוך קיץ)" },
  { name: "אריה", symbol: "♌", deg: 120, season: "אב" },
  { name: "בתולה", symbol: "♍", deg: 150, season: "אלול" },
  { name: "מאזניים", symbol: "♎", deg: 180, season: "תקופת תשרי (שוויון סתווי)" },
  { name: "עקרב", symbol: "♏", deg: 210, season: "חשוון" },
  { name: "קשת", symbol: "♐", deg: 240, season: "כסלו" },
  { name: "גדי", symbol: "♑", deg: 270, season: "תקופת טבת (היפוך חורף)" },
  { name: "דלי", symbol: "♒", deg: 300, season: "שבט" },
  { name: "דגים", symbol: "♓", deg: 330, season: "אדר" }
];

/* יצירת תווית שם בעברית בסגנון הניאון של גלגל המזלות */
function createHebrewLabelSprite(title, subtitle = "", isPlanet = false, accentColor = null) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = subtitle ? 168 : 116;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "rgba(2, 6, 23, 0.84)";
  ctx.roundRect(10, 10, 492, canvas.height - 20, 24);
  ctx.fill();
  ctx.strokeStyle = accentColor || (isPlanet ? "rgba(56, 189, 248, 0.85)" : "rgba(56, 189, 248, 0.65)");
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = accentColor || "#38bdf8";
  ctx.font = `bold ${isPlanet ? 58 : 54}px 'Assistant', sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(title, 256, subtitle ? 78 : 78);

  if (subtitle) {
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "32px 'Assistant', sans-serif";
    ctx.fillText(subtitle, 256, 130);
  }

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false
    })
  );
  sprite.userData.aspect = canvas.width / canvas.height;
  sprite.userData.hasSubtitle = Boolean(subtitle);
  return sprite;
}

/* יצירת טקסטורות פרוצדורליות לכל גרמי השמיים */
function createCelestialTexture(type) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  if (type === "sun") {
    const grad = ctx.createLinearGradient(0, 0, 1024, 512);
    grad.addColorStop(0, "#fffbeb");
    grad.addColorStop(0.25, "#fef08a");
    grad.addColorStop(0.65, "#f59e0b");
    grad.addColorStop(1, "#d97706");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 512;
      const r = Math.random() * 14 + 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = Math.random() > 0.4 ? "rgba(255, 255, 255, 0.45)" : "rgba(180, 83, 9, 0.35)";
      ctx.fill();
    }
  } else if (type === "mercury") {
    ctx.fillStyle = "#78716c";
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 450; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 512;
      const r = Math.random() * 12 + 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(231, 229, 228, 0.35)" : "rgba(41, 37, 36, 0.45)";
      ctx.fill();
    }
  } else if (type === "venus") {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, "#f5f2e6");
    grad.addColorStop(0.25, "#f3ecd8");
    grad.addColorStop(0.5, "#ece3c8");
    grad.addColorStop(0.75, "#f1ead4");
    grad.addColorStop(1.0, "#f4f0e4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 45; i++) {
      const y = Math.random() * 512;
      const h = Math.random() * 48 + 14;
      const bandGrad = ctx.createLinearGradient(0, y, 0, y + h);
      bandGrad.addColorStop(0, "rgba(255, 252, 240, 0)");
      bandGrad.addColorStop(0.5, Math.random() > 0.45 ? "rgba(255, 254, 248, 0.22)" : "rgba(218, 206, 176, 0.16)");
      bandGrad.addColorStop(1, "rgba(255, 252, 240, 0)");
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, y, 1024, h);
    }
  } else if (type === "mars") {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#f87171");
    grad.addColorStop(0.5, "#dc2626");
    grad.addColorStop(1, "#991b1b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "rgba(69, 10, 10, 0.55)";
    ctx.beginPath();
    ctx.ellipse(450, 260, 120, 80, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(800, 220, 90, 60, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fef2f2";
    ctx.fillRect(0, 0, 1024, 28);
    ctx.fillRect(0, 488, 1024, 24);
  } else if (type === "jupiter") {
    const colors = ["#fef3c7", "#fed7aa", "#f97316", "#c2410c", "#7c2d12", "#fde047", "#ea580c"];
    let curY = 0;
    while (curY < 512) {
      const h = Math.random() * 26 + 10;
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.fillRect(0, curY, 1024, h);
      curY += h;
    }
    ctx.fillStyle = "#991b1b";
    ctx.beginPath();
    ctx.ellipse(620, 310, 65, 38, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f87171";
    ctx.beginPath();
    ctx.ellipse(620, 310, 42, 22, 0.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "saturn") {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#fef9c3");
    grad.addColorStop(0.3, "#fef08a");
    grad.addColorStop(0.5, "#fde047");
    grad.addColorStop(0.7, "#ca8a04");
    grad.addColorStop(1, "#854d0e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = "rgba(113, 63, 18, 0.12)";
      ctx.fillRect(0, Math.random() * 512, 1024, Math.random() * 15 + 4);
    }
  } else if (type === "uranus") {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#cffafe");
    grad.addColorStop(0.5, "#67e8f9");
    grad.addColorStop(1, "#0891b2");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
  } else if (type === "neptune") {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#60a5fa");
    grad.addColorStop(0.5, "#2563eb");
    grad.addColorStop(1, "#1e3a8a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(150, 240, 260, 9);
    ctx.fillRect(520, 310, 180, 7);
  } else if (type === "moon") {
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(0, 0, 1024, 512);
    ctx.fillStyle = "rgba(71, 85, 105, 0.65)";
    ctx.beginPath();
    ctx.ellipse(320, 210, 80, 70, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(560, 240, 110, 80, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(720, 290, 75, 55, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(canvas);
}

function createRadialRingTexture(planetId) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  const cx = 512, cy = 512, maxR = 512;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);

  if (planetId === "saturn") {
    // ממופה בדיוק ליחס הרדיוסים 1.24R עד 2.32R: טבעת C, טבעת B, מרווח קאסיני, טבעת A ורווח אנקה
    grad.addColorStop(0.000, "rgba(0, 0, 0, 0.0)");
    grad.addColorStop(0.530, "rgba(0, 0, 0, 0.0)");
    grad.addColorStop(0.545, "rgba(155, 145, 130, 0.22)"); // טבעת C (שקופה ודקה)
    grad.addColorStop(0.648, "rgba(175, 162, 142, 0.34)");
    grad.addColorStop(0.658, "rgba(228, 212, 180, 0.90)"); // טבעת B (בהירה וצפופה)
    grad.addColorStop(0.735, "rgba(242, 230, 202, 0.96)");
    grad.addColorStop(0.790, "rgba(216, 198, 165, 0.88)");
    grad.addColorStop(0.836, "rgba(232, 216, 185, 0.92)");
    grad.addColorStop(0.844, "rgba(25, 22, 18, 0.06)");    // מרווח קאסיני
    grad.addColorStop(0.868, "rgba(25, 22, 18, 0.08)");
    grad.addColorStop(0.876, "rgba(205, 192, 168, 0.72)"); // טבעת A
    grad.addColorStop(0.946, "rgba(195, 182, 158, 0.66)");
    grad.addColorStop(0.953, "rgba(25, 22, 18, 0.14)");    // רווח אנקה
    grad.addColorStop(0.958, "rgba(198, 186, 162, 0.62)");
    grad.addColorStop(0.978, "rgba(185, 174, 152, 0.55)");
    grad.addColorStop(0.985, "rgba(0, 0, 0, 0.0)");
    grad.addColorStop(0.992, "rgba(215, 205, 185, 0.30)"); // טבעת F הדקה
    grad.addColorStop(1.000, "rgba(0, 0, 0, 0.0)");
  } else {
    // טבעות אורנוס (דקות וקרחיות)
    grad.addColorStop(0.00, "rgba(0, 0, 0, 0.0)");
    grad.addColorStop(0.76, "rgba(0, 0, 0, 0.0)");
    grad.addColorStop(0.80, "rgba(175, 225, 240, 0.24)");
    grad.addColorStop(0.86, "rgba(150, 210, 230, 0.10)");
    grad.addColorStop(0.93, "rgba(195, 238, 250, 0.32)");
    grad.addColorStop(0.97, "rgba(165, 220, 238, 0.16)");
    grad.addColorStop(1.00, "rgba(0, 0, 0, 0.0)");
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);
  return new THREE.CanvasTexture(canvas);
}

function createPlanetGlowSprite(hexColor) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const c = new THREE.Color(hexColor);
  const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);

  // הילה רכה בסגנון סטלריום: ליבה בהירה וחמה + עטרה אופטית עדינה סביבה
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.00, "rgba(255, 255, 252, 1.0)");
  grad.addColorStop(0.11, "rgba(255, 251, 236, 0.96)");
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.80)`);
  grad.addColorStop(0.40, `rgba(${r}, ${g}, ${b}, 0.28)`);
  grad.addColorStop(0.66, `rgba(${r}, ${g}, ${b}, 0.08)`);
  grad.addColorStop(1.00, "rgba(0, 0, 0, 0.0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sprite.visible = false;
  return sprite;
}

function createSunCoronaRig() {
  const group = new THREE.Group();

  // 1. הילת אור שמש רכה ורציפה (ללא שוליים חדים)
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 512;
  glowCanvas.height = 512;
  const gCtx = glowCanvas.getContext("2d");
  const gGrad = gCtx.createRadialGradient(256, 256, 0, 256, 256, 256);
  gGrad.addColorStop(0.0, "rgba(255, 253, 240, 0.95)");
  gGrad.addColorStop(0.28, "rgba(255, 244, 200, 0.72)");
  gGrad.addColorStop(0.48, "rgba(253, 196, 84, 0.28)");
  gGrad.addColorStop(0.72, "rgba(245, 158, 11, 0.06)");
  gGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 512, 512);

  threeSunGlowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  threeSunGlowSprite.scale.set(84, 84, 1);
  group.add(threeSunGlowSprite);

  // 2. עטרת ליקוי חמה מלא (קורונה לבנה-פנינתית עם קרניים עדינות — נדלקת רק בשיא הליקוי)
  const corCanvas = document.createElement("canvas");
  corCanvas.width = 512;
  corCanvas.height = 512;
  const cCtx = corCanvas.getContext("2d");

  const cGrad = cCtx.createRadialGradient(256, 256, 46, 256, 256, 250);
  cGrad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  cGrad.addColorStop(0.10, "rgba(240, 248, 255, 0.88)");
  cGrad.addColorStop(0.28, "rgba(210, 230, 255, 0.36)");
  cGrad.addColorStop(0.58, "rgba(180, 210, 255, 0.10)");
  cGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 512, 512);

  // קרני עטרה רכות (חזקות יותר לאורך קו המשווה של השמש)
  cCtx.save();
  cCtx.translate(256, 256);
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.04;
    const eqBoost = 0.65 + 0.55 * Math.pow(Math.abs(Math.cos(angle)), 1.5);
    const len = (145 + (i % 5) * 20) * eqBoost;
    const width = 18 + (i % 4) * 7;
    cCtx.save();
    cCtx.rotate(angle);
    const rayGrad = cCtx.createLinearGradient(48, 0, len, 0);
    rayGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.34)");
    rayGrad.addColorStop(0.45, "rgba(215, 232, 255, 0.12)");
    rayGrad.addColorStop(1.0, "rgba(180, 210, 255, 0.0)");
    cCtx.fillStyle = rayGrad;
    cCtx.beginPath();
    cCtx.moveTo(46, -width * 0.35);
    cCtx.lineTo(len, 0);
    cCtx.lineTo(46, width * 0.35);
    cCtx.closePath();
    cCtx.fill();
    cCtx.restore();
  }
  cCtx.restore();

  threeSunEclipseCoronaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(corCanvas),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  threeSunEclipseCoronaSprite.scale.set(140, 140, 1);
  group.add(threeSunEclipseCoronaSprite);

  return group;
}

function initSolarSystem3D() {
  const container = document.getElementById("containerSolar");
  if (isThreeInitialized && threeRenderer) {
    container.appendChild(threeRenderer.domElement);
    onWindowResize3D();
    return;
  }
  container.innerHTML = "";

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  // 1. Scene
  threeScene = new THREE.Scene();

  // 2. Camera (near קטן מאוד עבור זום לגדלים אמיתיים ב-AU)
  threeCamera = new THREE.PerspectiveCamera(45, width / height, 0.0005, 4000);
  threeCamera.position.copy(cameraTargetPos);

  // 3. Renderer (logarithmicDepthBuffer מונע הבהובים בזום עמוק)
  threeRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: true });
  threeRenderer.setSize(width, height);
  threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(threeRenderer.domElement);

  // 4. OrbitControls
  threeControls = new THREE.OrbitControls(threeCamera, threeRenderer.domElement);
  threeControls.enableDamping = true;
  threeControls.dampingFactor = 0.05;
  threeControls.minDistance = 6;
  threeControls.maxDistance = 1500;
  threeControls.maxPolarAngle = Math.PI;
  threeControls.enablePan = true;
  threeControls.screenSpacePanning = true;
  threeControls.touches.TWO = THREE.TOUCH.DOLLY_PAN;

  // מפסיק משיכה אוטומטית למרכז ברגע שהמשתמש מזיז ידנית
  threeControls.addEventListener("start", () => {
    isLerpingTarget = false;
    isZoomingToTarget = false;
  });

  // משחרר נעילה על כוכב כשגוררים עם 2 אצבעות (מובייל) או כפתור ימני (מחשב)
  threeRenderer.domElement.addEventListener("touchstart", (e) => {
    if (!isGroundMode && e.touches.length === 2) focusedTarget = null;
  }, { passive: true });
  threeRenderer.domElement.addEventListener("pointerdown", (e) => {
    if (!isGroundMode && e.button === 2) focusedTarget = null;
  });

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();
  threeRenderer.domElement.addEventListener("pointerdown", onPlanetPointerDown);
  threeRenderer.domElement.addEventListener("pointerup", onPlanetPointerUp);
  threeRenderer.domElement.addEventListener("dblclick", onSpaceDoubleClick);

  // 5. Lighting
  threeAmbientLight = new THREE.AmbientLight(0xffffff, 0.18);
  threeScene.add(threeAmbientLight);

  const sunLight = new THREE.PointLight(0xfffbeb, 2.2, 0, 0);
  threeScene.add(sunLight);

  threeSunDirLight = new THREE.DirectionalLight(0xfffbeb, 2.0);
  threeSunDirLight.position.set(0, 0, 0);
  threeScene.add(threeSunDirLight);

  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin("anonymous");

  // 6. Central Sun
  const sunGeo = new THREE.SphereGeometry(14, 48, 48);
  const sunMat = new THREE.MeshBasicMaterial({
    map: createCelestialTexture("sun"),
    color: 0xffffff
  });
  sunMat.customProgramCacheKey = () => "sun_horizon_flatten_v1";
  sunMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyRefractActive = SKY_REFRACTION_UNIFORMS.uSkyRefractActive;
    shader.uniforms.uSkyWorldUp = SKY_REFRACTION_UNIFORMS.uSkyWorldUp;
    shader.uniforms.uBodyVertScale = threeSunVertScaleUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uSkyRefractActive;
         uniform vec3 uSkyWorldUp;
         uniform float uBodyVertScale;`
      )
      .replace(
        "#include <project_vertex>",
        `vec4 mvPosition = vec4( transformed, 1.0 );
         #ifdef USE_INSTANCING
           mvPosition = instanceMatrix * mvPosition;
         #endif
         if (uSkyRefractActive > 0.5 && uBodyVertScale < 0.9999) {
           vec4 wPosF = modelMatrix * mvPosition;
           vec3 cPosF = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
           vec3 offF = wPosF.xyz - cPosF;
           wPosF.xyz -= uSkyWorldUp * (dot(offF, uSkyWorldUp) * (1.0 - uBodyVertScale));
           mvPosition = viewMatrix * wPosF;
         } else {
           mvPosition = modelViewMatrix * mvPosition;
         }
         gl_Position = projectionMatrix * mvPosition;`
      );
  };
  threeSunMesh = new THREE.Mesh(sunGeo, sunMat);
  threeSunMesh.userData = { id: "sun", name: "שמש", radius: 14 };
  threeScene.add(threeSunMesh);
  texLoader.load("https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/sunmap.jpg", (tex) => {
    sunMat.map = tex;
    sunMat.needsUpdate = true;
  });

  threeSunLabel = createHebrewLabelSprite("☀️ שמש", "", true);
  threeSunLabel.position.set(0, 21, 0);
  threeSunLabel.scale.set(22, 5.5, 1);
  threeScene.add(threeSunLabel);

  threeSunCorona = createSunCoronaRig();
  threeScene.add(threeSunCorona);

  // 7. Planets, Orbits & NASA Textures
  threePlanets = [];
  PLANET_3D_DATA.forEach(p => {
    const orbitPoints = [];
    const incRad = (p.inc || 0) * DEG_TO_RAD;
    const omegaRad = (p.Omega || 0) * DEG_TO_RAD;
    const varpiRad = (p.varpi || 0) * DEG_TO_RAD;
    const ecc = p.e || 0;

    for (let i = 0; i <= 2048; i++) {
      const u = (i / 2048) * Math.PI * 2;
      const trueAnom = (u + omegaRad) - varpiRad;
      const rDist = (p.dist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(trueAnom));
      const ox = rDist * (Math.cos(omegaRad) * Math.cos(u) - Math.sin(omegaRad) * Math.sin(u) * Math.cos(incRad));
      const oy = rDist * (Math.sin(u) * Math.sin(incRad));
      const oz = -rDist * (Math.sin(omegaRad) * Math.cos(u) + Math.cos(omegaRad) * Math.sin(u) * Math.cos(incRad));
      orbitPoints.push(new THREE.Vector3(ox, oy, oz));
    }
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
    const orbitMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.45 });
    const orbitGroup = new THREE.Group();
    threeScene.add(orbitGroup);

    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    orbitGroup.add(orbitLine);
    threeOrbitLines.push(orbitLine);
    registerOrbitLayer(p.id, orbitLine);

    // 2 נקודות הצמתים (הקשר העולה והיורד) — יושבות בדיוק על המסלול האליפטי
    if (p.inc > 0) {
      const pNodeGeo = new THREE.SphereGeometry(0.16, 16, 16);
      const pNodeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

      const rAsc = (p.dist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(omegaRad - varpiRad));
      const ascNode = new THREE.Mesh(pNodeGeo, pNodeMat);
      ascNode.position.set(Math.cos(omegaRad) * rAsc, 0, -Math.sin(omegaRad) * rAsc);
      orbitGroup.add(ascNode);
      threeOrbitLines.push(ascNode);
      registerOrbitLayer(p.id, ascNode);

      const rDesc = (p.dist * (1 - ecc * ecc)) / (1 - ecc * Math.cos(omegaRad - varpiRad));
      const descNode = new THREE.Mesh(pNodeGeo, pNodeMat);
      descNode.position.set(-Math.cos(omegaRad) * rDesc, 0, Math.sin(omegaRad) * rDesc);
      orbitGroup.add(descNode);
      threeOrbitLines.push(descNode);
      registerOrbitLayer(p.id, descNode);
    }

    const pGroup = new THREE.Group();
    threeScene.add(pGroup);

    const pGeo = new THREE.SphereGeometry(p.radius, 48, 48);
    let pMat;

    if (p.isEarth) {
      // Shader אסטרונומי: כיסוי שמש אמיתי (+0.833°) + רצועת דמדומים הלכתית (-8.5° / -16.1°)
      pMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: createCelestialTexture(p.id) },
          uSunDir: { value: new THREE.Vector3(1, 0, 0) },
          uShadowPerp: { value: new THREE.Vector3(10, 0, 0) },
          uShadowActive: { value: 0.0 },
          uShadowUmbraStrength: { value: 1.0 }
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform sampler2D uMap;
          uniform vec3 uSunDir;
          uniform vec3 uShadowPerp;
          uniform float uShadowActive;
          uniform float uShadowUmbraStrength;
          varying vec2 vUv;
          varying vec3 vWorldNormal;

          void main() {
            #include <logdepthbuf_fragment>
            vec3 texColor = texture2D(uMap, vUv).rgb;
            vec3 N = normalize(vWorldNormal);
            vec3 L = normalize(uSunDir);

            // sin(גובה השמש מעל האופק) בכל נקודה על הגלובוס
            float sinAlt = dot(N, L);

            float dayFactor = smoothstep(-0.0145, 0.06, sinAlt);
            float diffuse = max(0.0, (sinAlt + 0.0145) / 1.0145);

            vec3 dayColor = texColor * (0.28 + 0.95 * pow(diffuse, 0.72));
            vec3 nightColor = texColor * 0.075;

            // רצועת בין השמשות (0° עד -8.5°)
            float sunsetBand = smoothstep(-0.1478, -0.0145, sinAlt) * (1.0 - smoothstep(-0.0145, 0.05, sinAlt));
            vec3 sunsetGlow = vec3(0.85, 0.36, 0.08) * sunsetBand * 0.42;

            // רצועת דמדומים עמוקים / עלות השחר (-8.5° עד -16.1°)
            float dawnBand = smoothstep(-0.2773, -0.1478, sinAlt) * (1.0 - smoothstep(-0.1478, -0.0145, sinAlt));
            vec3 dawnGlow = vec3(0.10, 0.22, 0.55) * dawnBand * 0.32;

            vec3 finalColor = mix(nightColor, dayColor, dayFactor) + sunsetGlow + dawnGlow;

            // צל ליקוי חמה פיזיקלי (הטלה אמיתית של חרוט הצל על קימור כדור הארץ)
            if (uShadowActive > 0.5 && sinAlt > -0.02) {
              vec3 pPerp = N - L * sinAlt;
              float distER = length(pPerp - uShadowPerp);
              float penumbra = 1.0 - smoothstep(0.04, 0.55, distER);
              float umbra = 1.0 - smoothstep(0.015, 0.065, distER);
              float shadowAmt = clamp(penumbra * 0.65 + umbra * 0.35 * uShadowUmbraStrength, 0.0, 0.96);
              shadowAmt *= smoothstep(-0.02, 0.05, sinAlt);
              finalColor *= (1.0 - shadowAmt);
            }

            gl_FragColor = vec4(finalColor, 1.0);
          }
        `
      });
    } else {
      pMat = new THREE.MeshStandardMaterial({
        map: createCelestialTexture(p.id),
        roughness: 0.92,
        metalness: 0.0
      });

      // שיידר הטלת צל פיזיקלי בזמן אמת של 4 ירחי גלילאו על ענני צדק (Shadow Transits)
      if (p.id === "jupiter") {
        const jupShadowUniforms = {
          uJupSunDirW: { value: new THREE.Vector3(1, 0, 0) },
          uJupCenterW: { value: new THREE.Vector3(0, 0, 0) },
          uJupMoonRelW: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
          uJupMoonRadW: { value: [0, 0, 0, 0] },
          uJupShadowOn: { value: 0.0 }
        };
        pMat.jupShadowUniforms = jupShadowUniforms;
        pMat.customProgramCacheKey = () => "jupiter_shadow_transit_v2";
        pMat.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, jupShadowUniforms);
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              `#include <common>
               varying vec3 vJupFragRel;
               varying vec3 vJupWorldNorm;`
            )
            .replace(
              "#include <beginnormal_vertex>",
              `#include <beginnormal_vertex>
               vJupWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
            )
            .replace(
              "#include <project_vertex>",
              `// וקטור יחסי ממרכז צדק לפני השטח: חסין לחלוטין להזזת שבירה אטמוספרית ולאובדן דיוק float32
               vJupFragRel = mat3(modelMatrix) * transformed;
               #include <project_vertex>`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <common>",
              `#include <common>
               uniform vec3 uJupSunDirW;
               uniform vec3 uJupMoonRelW[4];
               uniform float uJupMoonRadW[4];
               uniform float uJupShadowOn;
               varying vec3 vJupFragRel;
               varying vec3 vJupWorldNorm;`
            )
            .replace(
              "#include <tonemapping_fragment>",
              `if (uJupShadowOn > 0.5) {
                 vec3 N = normalize(vJupWorldNorm);
                 vec3 L = normalize(uJupSunDirW);
                 float ndl = dot(N, L);
                 if (ndl > 0.01) {
                   vec3 fragRel = vJupFragRel;
                   float shadowFactor = 1.0;
                   for (int i = 0; i < 4; i++) {
                     float mRad = uJupMoonRadW[i];
                     if (mRad > 0.0) {
                       vec3 toMoon = uJupMoonRelW[i] - fragRel;
                       float tSun = dot(toMoon, L);
                       if (tSun > 0.0) {
                         float rPerp = length(toMoon - L * tSun);
                         // חרוט צל פיזיקלי (רדיוס זוויתי של השמש מצדק ~0.00089 rad)
                         float pen = tSun * 0.00095;
                         float rUmbra = max(mRad * 0.35, mRad - pen);
                         float rPenumbra = mRad + pen * 1.15;
                         float s = smoothstep(rUmbra, rPenumbra, rPerp);
                         shadowFactor = min(shadowFactor, mix(0.03, 1.0, s));
                       }
                     }
                   }
                   gl_FragColor.rgb *= shadowFactor;
                 }
               }
               #include <tonemapping_fragment>`
            );
        };
      }
    }

    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.userData = p;
    pGroup.add(pMesh);

    const PLANET_TEX_BASE = "https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/";
    const REMOTE_PLANET_TEXTURES = {
      mercury: { map: PLANET_TEX_BASE + "mercurymap.jpg", bump: PLANET_TEX_BASE + "mercurybump.jpg", bumpScale: 0.003 },
      earth:   { map: "https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_atmos_2048.jpg" },
      mars:    { map: PLANET_TEX_BASE + "marsmap1k.jpg",  bump: PLANET_TEX_BASE + "marsbump1k.jpg",  bumpScale: 0.004 },
      jupiter: { map: PLANET_TEX_BASE + "jupitermap.jpg" },
      saturn:  { map: PLANET_TEX_BASE + "saturnmap.jpg" },
      uranus:  { map: PLANET_TEX_BASE + "uranusmap.jpg" },
      neptune: { map: PLANET_TEX_BASE + "neptunemap.jpg" }
    };

    const remoteCfg = REMOTE_PLANET_TEXTURES[p.id];
    if (remoteCfg) {
      texLoader.load(remoteCfg.map, (tex) => {
        if (p.isEarth && pMat.uniforms) {
          pMat.uniforms.uMap.value = tex;
        } else {
          pMat.map = tex;
        }
        pMat.needsUpdate = true;
      });
      if (!p.isEarth && remoteCfg.bump) {
        texLoader.load(remoteCfg.bump, (bTex) => {
          pMat.bumpMap = bTex;
          pMat.bumpScale = remoteCfg.bumpScale || 0.025;
          pMat.needsUpdate = true;
        });
      }
    }

    if (p.isEarth) {
      // קבוצת נטיית הציר הקבועה בחלל (23.44° לכיוון כוכב הצפון / -Z)
      const earthAxialGroup = new THREE.Group();
      earthAxialGroup.rotation.set(-23.44 * DEG_TO_RAD, 0, 0);
      pGroup.add(earthAxialGroup);
      threeEarthAxialGroup = earthAxialGroup;

      pGroup.remove(pMesh);
      earthAxialGroup.add(pMesh);

      // רשת קווי אורך ורוחב אמיתית + חוגי עונות וקו התאריך
      const gridGroup = new THREE.Group();
      const rGeo = p.radius * 1.002;
      const gridLineMat = new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.28 });
      const equatorMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
      const dateLineMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 });

      for (let latDeg = -75; latDeg <= 75; latDeg += 15) {
        const latRad = latDeg * DEG_TO_RAD;
        const rLat = rGeo * Math.cos(latRad);
        const yLat = rGeo * Math.sin(latRad);
        const pts = [];
        for (let i = 0; i <= 64; i++) {
          const lon = (i / 64) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(lon) * rLat, yLat, -Math.sin(lon) * rLat));
        }
        gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), latDeg === 0 ? equatorMat : gridLineMat));
      }

      // 4 קווי רוחב מיוחדים מקווקווים (חוג הסרטן/גדי ±23.44° והחוגים הקוטביים ±66.56°)
      const specialLats = [
        { deg: 23.44,  color: 0xfbbf24 }, // חוג הסרטן
        { deg: -23.44, color: 0xfbbf24 }, // חוג הגדי
        { deg: 66.56,  color: 0x67e8f9 }, // החוג הארקטי
        { deg: -66.56, color: 0x67e8f9 }  // החוג האנטארקטי
      ];
      specialLats.forEach(({ deg, color }) => {
        const latRad = deg * DEG_TO_RAD;
        const rLat = rGeo * 1.001 * Math.cos(latRad);
        const yLat = rGeo * 1.001 * Math.sin(latRad);
        const pts = [];
        for (let i = 0; i <= 96; i++) {
          const lon = (i / 96) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(lon) * rLat, yLat, -Math.sin(lon) * rLat));
        }
        const dashedMat = new THREE.LineDashedMaterial({
          color,
          dashSize: 0.14,
          gapSize: 0.1,
          transparent: true,
          opacity: 0.7
        });
        const dashedLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dashedMat);
        dashedLine.computeLineDistances();
        gridGroup.add(dashedLine);
      });

      for (let lonDeg = 0; lonDeg < 360; lonDeg += 15) {
        const lonRad = lonDeg * DEG_TO_RAD;
        const pts = [];
        for (let i = 0; i <= 36; i++) {
          const latRad = -Math.PI / 2 + (i / 36) * Math.PI;
          const x = rGeo * Math.cos(latRad) * Math.cos(lonRad);
          const y = rGeo * Math.sin(latRad);
          const z = -rGeo * Math.cos(latRad) * Math.sin(lonRad);
          pts.push(new THREE.Vector3(x, y, z));
        }
        // קו אורך 180° = קו התאריך הבינלאומי (באדום)
        const mat = lonDeg === 180 ? dateLineMat : gridLineMat;
        gridGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
      }
      pMesh.add(gridGroup);

      // קווי התאריך ההלכתיים על הגלובוס (90° ו-180° מירושלים)
      const buildHalachicMeridian = (lonDeg, hexColor) => {
        const lonRad = lonDeg * DEG_TO_RAD;
        const rLine = p.radius * 1.006;
        const pts = [];
        for (let i = 0; i <= 72; i++) {
          const latRad = -Math.PI / 2 + (i / 72) * Math.PI;
          pts.push(new THREE.Vector3(
            rLine * Math.cos(latRad) * Math.cos(lonRad),
            rLine * Math.sin(latRad),
            -rLine * Math.cos(latRad) * Math.sin(lonRad)
          ));
        }
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: hexColor, transparent: true, opacity: 0.95 })
        );
        line.visible = false;
        return line;
      };

      // שיטת החזו"א / בעל המאור: 90° מזרחה מירושלים (125.2345°E)
      halachicDateLineChazonIsh = buildHalachicMeridian(35.2345 + 90, 0x10b981);
      pMesh.add(halachicDateLineChazonIsh);

      // שיטת הרב טוקצ'ינסקי: 180° מירושלים (144.7655°W)
      halachicDateLineTukachinsky = buildHalachicMeridian(35.2345 - 180, 0xa855f7);
      pMesh.add(halachicDateLineTukachinsky);

      // ציר הסיבוב של כדור הארץ והקטבים
      const axisPoints = [
        new THREE.Vector3(0, -p.radius * 1.75, 0),
        new THREE.Vector3(0, p.radius * 1.75, 0)
      ];
      const axisLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(axisPoints),
        new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
      );
      earthAxialGroup.add(axisLine);

      const poleGeo = new THREE.SphereGeometry(0.22, 12, 12);
      const poleMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
      const northPole = new THREE.Mesh(poleGeo, poleMat);
      northPole.position.set(0, p.radius * 1.75, 0);
      earthAxialGroup.add(northPole);

      const southPole = new THREE.Mesh(poleGeo, poleMat);
      southPole.position.set(0, -p.radius * 1.75, 0);
      earthAxialGroup.add(southPole);

      // צל ליקוי החמה (Umbra & Penumbra)
      const shadowCanvas = document.createElement("canvas");
      shadowCanvas.width = 512;
      shadowCanvas.height = 512;
      const sCtx = shadowCanvas.getContext("2d");

      const pGrad = sCtx.createRadialGradient(256, 256, 12, 256, 256, 256);
      pGrad.addColorStop(0, "rgba(0, 0, 0, 0.98)");
      pGrad.addColorStop(0.08, "rgba(2, 6, 23, 0.92)");
      pGrad.addColorStop(0.25, "rgba(5, 10, 25, 0.70)");
      pGrad.addColorStop(0.55, "rgba(10, 15, 30, 0.40)");
      pGrad.addColorStop(0.80, "rgba(15, 23, 42, 0.15)");
      pGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      sCtx.fillStyle = pGrad;
      sCtx.fillRect(0, 0, 512, 512);

      const uGrad = sCtx.createRadialGradient(256, 256, 0, 256, 256, 18);
      uGrad.addColorStop(0, "rgba(0, 0, 0, 1.0)");
      uGrad.addColorStop(0.85, "rgba(0, 0, 0, 1.0)");
      uGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      sCtx.fillStyle = uGrad;
      sCtx.beginPath();
      sCtx.arc(256, 256, 18, 0, Math.PI * 2);
      sCtx.fill();

      const shadowMat = new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(shadowCanvas),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        toneMapped: false
      });

      // יצירת כיפה קמורה שצמודה בדיוק לקימור כדור הארץ
      const shadowGeo = new THREE.PlaneGeometry(2.6, 2.6, 16, 16);
      const posAttr = shadowGeo.attributes.position;
      const shadowR = p.radius * 1.008;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = Math.sqrt(Math.max(0.1, shadowR * shadowR - (vx * vx + vy * vy)));
        posAttr.setXYZ(i, vx, vy, vz);
      }
      shadowGeo.computeVertexNormals();

      threeEarthShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      threeEarthShadowMesh.renderOrder = 2;
      pGroup.add(threeEarthShadowMesh);

      // הילת אטמוספירה
      const atmoGeo = new THREE.SphereGeometry(p.radius * 1.05, 32, 32);
      const atmoMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide
      });
      earthAxialGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
    }

    // יישור מלא לתקן IAU J2000: Y = קוטב צפוני, X = קשר העלייה על משווה J2000, Z = -W (מערכת ימנית)
    let axialGroup = null;
    if (!p.isEarth && typeof p.poleRA === "number" && typeof p.poleDec === "number") {
      axialGroup = new THREE.Group();
      const raRad = p.poleRA * DEG_TO_RAD;
      const decRad = p.poleDec * DEG_TO_RAD;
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
      const basisMat = new THREE.Matrix4().makeBasis(axisX, axisY, axisZ);
      axialGroup.quaternion.setFromRotationMatrix(basisMat);
      pGroup.add(axialGroup);
      pGroup.remove(pMesh);
      axialGroup.add(pMesh);
    }

    let ringMesh = null;
    if (p.rings) {
      const innerR = p.id === "saturn" ? p.radius * 1.24 : p.radius * 1.55;
      const outerR = p.id === "saturn" ? p.radius * 2.32 : p.radius * 2.05;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 96);
      const ringTex = createRadialRingTexture(p.id);
      const ringMat = new THREE.MeshStandardMaterial({
        map: ringTex,
        emissiveMap: ringTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.48,
        side: THREE.DoubleSide,
        transparent: true,
        roughness: 0.85,
        metalness: 0.0,
        depthWrite: false
      });
      ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      (axialGroup || pGroup).add(ringMesh);
    }

    // ירחי צדק (16 ירחים כולל ירחי גלילאו) מנוהלים כעת במנוע המאוחד ב-planet-moons.js
    const jupiterMoonsGroup = null;
    const jupiterMoons = [];

    let skyGlow = null;
    if (!p.isEarth) {
      skyGlow = createPlanetGlowSprite(p.color);
      pGroup.add(skyGlow);
    }

    let moonMesh = null;
    let inclinedTrackGroup = null;
    let moonOrbitLineMesh = null;
    if (p.isEarth) {
      threeEarthMesh = pMesh;
      const moonOrbitRadius = 9.2;

      threeMoonOrbitGroup = new THREE.Group();
      pGroup.add(threeMoonOrbitGroup);

      // מישור המילקה סביב כדור הארץ
      const eclipticRefPoints = [];
      for (let i = 0; i <= 128; i++) {
        const theta = (i / 128) * Math.PI * 2;
        eclipticRefPoints.push(new THREE.Vector3(Math.cos(theta) * moonOrbitRadius, 0, -Math.sin(theta) * moonOrbitRadius));
      }
      const moonEclipticLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(eclipticRefPoints),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
      );
      threeMoonOrbitGroup.add(moonEclipticLine);
      registerOrbitLayer("moon", moonEclipticLine);

      // מסלול הירח הנטוי ב-5.14 מעלות
      inclinedTrackGroup = new THREE.Group();
      inclinedTrackGroup.rotation.x = 5.14 * DEG_TO_RAD;
      threeMoonOrbitGroup.add(inclinedTrackGroup);

      const moonOrbitPoints = [];
      for (let i = 0; i <= 512; i++) {
        const theta = (i / 512) * Math.PI * 2;
        moonOrbitPoints.push(new THREE.Vector3(Math.cos(theta) * moonOrbitRadius, 0, -Math.sin(theta) * moonOrbitRadius));
      }
      moonOrbitLineMesh = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(moonOrbitPoints),
        new THREE.LineBasicMaterial({ color: 0xcfd8dc, transparent: true, opacity: 0.75 })
      );
      inclinedTrackGroup.add(moonOrbitLineMesh);
      registerOrbitLayer("moon", moonOrbitLineMesh);

      // ראש וזנב התלי
      const nodeGeo = new THREE.SphereGeometry(0.16, 16, 16);
      threeAscendingNode = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      threeAscendingNode.position.set(moonOrbitRadius, 0, 0);
      threeAscendingNode.userData = { name: "ראש התלי (Ascending Node ☊)" };
      threeMoonOrbitGroup.add(threeAscendingNode);
      registerOrbitLayer("moon", threeAscendingNode);

      threeDescendingNode = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      threeDescendingNode.position.set(-moonOrbitRadius, 0, 0);
      threeDescendingNode.userData = { name: "זנב התלי (Descending Node ☋)" };
      threeMoonOrbitGroup.add(threeDescendingNode);
      registerOrbitLayer("moon", threeDescendingNode);

      const mGeo = new THREE.SphereGeometry(0.85, 32, 32);
      const moonEclipseUniforms = {
        uSunDir: { value: new THREE.Vector3(1, 0, 0) },
        uEclipseActive: { value: 0.0 },
        uMoonPerpER: { value: new THREE.Vector3(10, 0, 0) },
        uUmbraR: { value: 0.74 },
        uPenumbraR: { value: 1.30 },
        uMoonR: { value: 0.2725 },
        uBodyVertScale: { value: 1.0 }
      };

      const mMat = new THREE.MeshStandardMaterial({
        map: createCelestialTexture("moon"),
        roughness: 0.85,
        metalness: 0.0
      });
      mMat.uniforms = moonEclipseUniforms; // שומר על תאימות מלאה עם updatePlanetaryPositions3D

      mMat.customProgramCacheKey = () => "moon_eclipse_flatten_v1";
      mMat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, moonEclipseUniforms);
        shader.uniforms.uSkyRefractActive = SKY_REFRACTION_UNIFORMS.uSkyRefractActive;
        shader.uniforms.uSkyWorldUp = SKY_REFRACTION_UNIFORMS.uSkyWorldUp;

        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform float uSkyRefractActive;
             uniform vec3 uSkyWorldUp;
             uniform float uBodyVertScale;
             varying vec3 vMoonWorldNormal;`
          )
          .replace(
            "#include <beginnormal_vertex>",
            `#include <beginnormal_vertex>
             vMoonWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
          )
          .replace(
            "#include <project_vertex>",
            `vec4 mvPosition = vec4( transformed, 1.0 );
             #ifdef USE_INSTANCING
               mvPosition = instanceMatrix * mvPosition;
             #endif
             if (uSkyRefractActive > 0.5 && uBodyVertScale < 0.9999) {
               vec4 wPosF = modelMatrix * mvPosition;
               vec3 cPosF = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
               vec3 offF = wPosF.xyz - cPosF;
               wPosF.xyz -= uSkyWorldUp * (dot(offF, uSkyWorldUp) * (1.0 - uBodyVertScale));
               mvPosition = viewMatrix * wPosF;
             } else {
               mvPosition = modelViewMatrix * mvPosition;
             }
             gl_Position = projectionMatrix * mvPosition;`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform vec3 uSunDir;
             uniform float uEclipseActive;
             uniform vec3 uMoonPerpER;
             uniform float uUmbraR;
             uniform float uPenumbraR;
             uniform float uMoonR;
             varying vec3 vMoonWorldNormal;`
          )
          .replace(
            "#include <tonemapping_fragment>",
            `if (uEclipseActive > 0.5) {
               vec3 N = normalize(vMoonWorldNormal);
               vec3 L = normalize(uSunDir);
               float sunFacing = dot(N, L);
               if (sunFacing > 0.0) {
                 vec3 ptPerpOffset = (N - L * sunFacing) * uMoonR;
                 float distER = length(uMoonPerpER + ptPerpOffset);

                 float penumbra = 1.0 - smoothstep(uUmbraR, uPenumbraR, distER);
                 float umbra = 1.0 - smoothstep(uUmbraR - 0.14, uUmbraR + 0.06, distER);

                 // 1. עמעום הדרגתי של אור השמש האמיתי בחצי-הצל
                 vec3 dimmed = gl_FragColor.rgb * mix(vec3(1.0), vec3(0.45, 0.40, 0.36), penumbra);

                 // 2. גוון אדמדם הדרגתי בצל המלא (שוליים נחושת -> עומק אדום-דם -> מרכז כהה)
                 float depth = clamp(1.0 - distER / max(0.01, uUmbraR), 0.0, 1.0);
                 vec3 baseTex = diffuseColor.rgb;
                 vec3 edgeCopper = baseTex * vec3(0.48, 0.24, 0.14);
                 vec3 midBlood   = baseTex * vec3(0.58, 0.13, 0.04);
                 vec3 coreDark   = baseTex * vec3(0.28, 0.04, 0.015);

                 vec3 umbraColor = depth < 0.5
                   ? mix(edgeCopper, midBlood, depth * 2.0)
                   : mix(midBlood, coreDark, (depth - 0.5) * 2.0);

                 gl_FragColor.rgb = mix(dimmed, umbraColor, umbra);
               }
             }
             #include <tonemapping_fragment>`
          );
      };

      const MOON_TEX_BASE = "https://cdn.jsdelivr.net/gh/jeromeetienne/threex.planets@master/images/";
      texLoader.load(MOON_TEX_BASE + "moonmap1k.jpg", (tex) => {
        mMat.map = tex;
        mMat.needsUpdate = true;
      });
      texLoader.load(MOON_TEX_BASE + "moonbump1k.jpg", (bTex) => {
        mMat.bumpMap = bTex;
        mMat.bumpScale = 0.85 * 0.0015;
        mMat.needsUpdate = true;
      });

      moonMesh = new THREE.Mesh(mGeo, mMat);
      moonMesh.userData = { id: "moon", name: "ירח", radius: 0.85, isMoon: true, parentPlanet: pMesh };
      inclinedTrackGroup.add(moonMesh);
      threeMoonMesh = moonMesh;
    }

    // תווית שם לכוכב הלכת בסגנון גלגל המזלות
    const planetLabel = createHebrewLabelSprite(p.name, "", true);
    planetLabel.position.set(0, p.radius + (p.isEarth ? 4.2 : 3.6), 0);
    const labelScale = Math.max(12, p.radius * 3.2);
    planetLabel.scale.set(labelScale, labelScale * 0.26, 1);
    pGroup.add(planetLabel);

    threePlanets.push({
      data: p,
      group: pGroup,
      orbitGroup,
      mesh: pMesh,
      ringMesh,
      jupiterMoonsGroup,
      jupiterMoons,
      skyGlow,
      moon: moonMesh,
      moonOrbit: threeMoonOrbitGroup,
      moonTrack: inclinedTrackGroup,
      moonOrbitLine: moonOrbitLineMesh,
      label: planetLabel
    });
  });

  // 9. Zodiac Constellations Sphere
  buildZodiacSphere3D();
  if (typeof initMinorBodies3D === "function") initMinorBodies3D();
  if (typeof initSpacecraft3D === "function") initSpacecraft3D();

  applyHorizonCleanSky();
  bindSkyHoverTooltip();
  isThreeInitialized = true;
  animate3D();
}


let planetDownX = 0, planetDownY = 0;

function onPlanetPointerDown(event) {
  if (isGroundMode) return;
  planetDownX = event.clientX;
  planetDownY = event.clientY;
}

function onPlanetPointerUp(event) {
  if (isGroundMode || event.button === 2) return;
  // אם המשתמש גרר (סובב את הכדור) — לא להפעיל פוקוס
  if (Math.hypot(event.clientX - planetDownX, event.clientY - planetDownY) > 5) return;

  const rect = threeRenderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, threeCamera);
  const interactiveMeshes = [threeSunMesh];
  threePlanets.forEach(p => {
    interactiveMeshes.push(p.mesh);
    if (p.label) {
      p.label.userData.targetMesh = p.mesh;
      interactiveMeshes.push(p.label);
    }
    if (p.moon) interactiveMeshes.push(p.moon);
  });
  if (typeof getPlanetMoonsInteractiveMeshes === "function") {
    interactiveMeshes.push(...getPlanetMoonsInteractiveMeshes());
  }
  if (typeof getMinorBodiesInteractiveMeshes === "function") {
    interactiveMeshes.push(...getMinorBodiesInteractiveMeshes());
  }
  if (typeof getSpacecraftInteractiveMeshes === "function") {
    interactiveMeshes.push(...getSpacecraftInteractiveMeshes());
  }

  const intersects = raycaster.intersectObjects(interactiveMeshes);
  if (intersects.length > 0) {
    const hit = intersects[0].object;
    const target = hit.userData.targetMesh || hit;
    // אם כבר ממוקדים על הכוכב הזה (למשל בזום על כדור הארץ) — לא להקפיץ את המצלמה אחורה
    if (focusedTarget !== target) {
      focusOnObject(target);
    }
  }
}

function onSpaceDoubleClick(event) {
  if (isGroundMode || !threeCamera || !threeControls) return;
  const rect = threeRenderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, threeCamera);
  const eclipticPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(eclipticPlane, hitPoint)) {
    focusedTarget = null;
    controlsTargetPos.copy(hitPoint);
    isLerpingTarget = true;
    const btnReset = document.getElementById("btnResetCamera");
    if (btnReset) btnReset.classList.remove("hidden");
  }
}

function focusOnObject(obj) {
  focusedTarget = obj;
  isZoomingToTarget = true;
  const btnReset = document.getElementById("btnResetCamera");
  if (btnReset) btnReset.classList.remove("hidden");
  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

function resetCameraToOverview() {
  focusedTarget = null;
  controlsTargetPos.set(0, 0, 0);
  isLerpingTarget = true;
  cameraTargetPos.set(0, 160, 320);
  const btnReset = document.getElementById("btnResetCamera");
  if (btnReset) btnReset.classList.add("hidden");
  if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
}

function onWindowResize3D() {
  if (!threeRenderer || !threeCamera) return;
  const container = document.getElementById("containerSolar");
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  threeCamera.aspect = width / height;
  threeCamera.updateProjectionMatrix();
  threeRenderer.setSize(width, height);
}

function updateUnifiedLabelSizes() {
  if (!threeCamera || !threeRenderer) return;

  const viewportH = threeRenderer.domElement.clientHeight || window.innerHeight;
  const tanHalfFov = Math.tan((threeCamera.fov * DEG_TO_RAD) / 2);
  const camPos = threeCamera.position;
  const tmpPos = new THREE.Vector3();

  const applyConstantPixelSize = (sprite, pxHeight) => {
    if (!sprite || !sprite.visible) return;
    sprite.getWorldPosition(tmpPos);
    const dist = Math.max(0.001, camPos.distanceTo(tmpPos));
    const worldH = 2 * dist * tanHalfFov * (pxHeight / viewportH);
    const aspect = sprite.userData.aspect || 4.0;
    const parentScale = sprite.parent ? sprite.parent.getWorldScale(new THREE.Vector3()).x : 1.0;
    const safeScale = Math.max(0.00001, parentScale);
    sprite.scale.set((worldH * aspect) / safeScale, worldH / safeScale, 1);
  };

  // 1. תווית השמש
  if (threeSunLabel && threeSunLabel.visible) {
    const sunR = threeSunMesh ? 14 * threeSunMesh.scale.x : 14;
    const sunDist = Math.max(0.001, camPos.length());
    const offset = sunR + 2 * sunDist * tanHalfFov * (26 / viewportH);
    threeSunLabel.position.set(0, offset, 0);
    applyConstantPixelSize(threeSunLabel, 18);
  }

  // 2. תוויות כל כוכבי הלכת
  threePlanets.forEach(pObj => {
    if (!pObj.label || !pObj.label.visible) return;
    const pDist = Math.max(0.001, camPos.distanceTo(pObj.group.position));
    const visualR = pObj.data.isEarth
      ? pObj.data.radius * (threeEarthAxialGroup ? threeEarthAxialGroup.scale.x : 1)
      : pObj.data.radius * pObj.mesh.scale.x;
    const offset = visualR + 2 * pDist * tanHalfFov * (24 / viewportH);
    pObj.label.position.set(0, offset, 0);
    applyConstantPixelSize(pObj.label, 18);
  });

  // 2ב. תוויות ננסיים, אסטרואידים ושביטים
  if (typeof updateMinorBodiesLabelSizes === "function") {
    updateMinorBodiesLabelSizes(applyConstantPixelSize, camPos, tanHalfFov, viewportH);
  }
  if (typeof updateSpacecraftLabelSizes === "function") {
    updateSpacecraftLabelSizes(applyConstantPixelSize, camPos, tanHalfFov, viewportH);
  }

  // 3. תוויות המזלות וכוכב הצפון
  threeSkyLabels.forEach(sprite => {
    const px = sprite.userData.pxHeight || 18;
    applyConstantPixelSize(sprite, px);
  });
}

function animate3D() {
  requestAnimationFrame(animate3D);
  if ((activeView === "solar" || activeView === "horizon") && threeControls) {
    updatePlanetaryPositions3D();

    if (isGroundMode) {
      updateGroundHorizonCamera();
    } else {
      if (focusedTarget) {
        const worldPos = new THREE.Vector3();
        focusedTarget.getWorldPosition(worldPos);
        threeControls.target.lerp(worldPos, 0.048);

        let effRadius = focusedTarget.userData.radius || 3.0;
        let customRealIdealDist = null;
        if (isRealScaleSpace) {
          if (focusedTarget.userData.id === "sun") effRadius = 696340 * SPACE_UNITS_PER_KM;
          else if (focusedTarget.userData.radiusKm) effRadius = Math.max(0.00025, focusedTarget.userData.radiusKm * SPACE_UNITS_PER_KM);
          else if (focusedTarget.userData.isMoon) effRadius = 1737.4 * SPACE_UNITS_PER_KM;
          else effRadius = 3000 * SPACE_UNITS_PER_KM;

          // במעבר צמוד לכדור הארץ במצב AU (כגון אפופיס 2029): מסגור שמציג יחד את האסטרואיד ואת כדור הארץ
          if (focusedTarget.userData.isMinorBody && threeEarthMesh) {
            const ePosW = new THREE.Vector3();
            threeEarthMesh.getWorldPosition(ePosW);
            const dEarthW = worldPos.distanceTo(ePosW);
            if (dEarthW < 0.25) {
              customRealIdealDist = Math.max(0.032, Math.min(0.28, dEarthW * 2.6));
            }
          }
        }

        threeControls.maxDistance = isRealScaleSpace ? 14000 : 1500;
        const rawMinDist = focusedTarget.userData.isSpacecraft ? (isRealScaleSpace ? 0.015 : 4.5) : (focusedTarget.userData.isEarth ? effRadius * 1.15 : effRadius * 2.0);
        threeControls.minDistance = isRealScaleSpace ? Math.max(0.0012, rawMinDist) : rawMinDist;

        if (isZoomingToTarget) {
          const idealDistance = isRealScaleSpace
            ? (customRealIdealDist !== null ? customRealIdealDist : Math.max(0.0024, effRadius * 4.8))
            : (effRadius * 4.8 + 6);
          const camOffset = threeCamera.position.clone().sub(threeControls.target);
          const distDiff = Math.abs(camOffset.length() - idealDistance);
          if (distDiff > Math.max(0.0005, idealDistance * 0.08)) {
            camOffset.setLength(idealDistance);
            threeCamera.position.lerp(worldPos.clone().add(camOffset), 0.048);
          } else {
            isZoomingToTarget = false;
          }
        }
      } else {
        threeControls.minDistance = isRealScaleSpace ? 0.005 : 6;
        if (isLerpingTarget) {
          threeControls.target.lerp(controlsTargetPos, 0.048);
          if (threeControls.target.distanceTo(controlsTargetPos) < 0.5) {
            isLerpingTarget = false;
          }
        }
      }

      // במצב AU אמיתי: שמירה על נקודות אור קריאות מרחוק שנעלמות בזום קרוב
      if (isRealScaleSpace) {
        const camPos = threeCamera.position;
        threePlanets.forEach(pObj => {
          const d = camPos.distanceTo(pObj.group.position);
          const realR = (pObj.data.radiusKm || 3000) * SPACE_UNITS_PER_KM;

          if (pObj.skyGlow) {
            const showDot = d > realR * 25;
            pObj.skyGlow.visible = showDot;
            if (showDot) {
              const dotSize = d * 0.016 * (pObj.data.glowSize || 1.0);
              pObj.skyGlow.scale.set(dotSize, dotSize, 1);
              pObj.skyGlow.material.opacity = 0.85;
            }
          }
        });
      }
      threeControls.update();
      updateEarthZoomLabels();
      if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel();
    }

    updateUnifiedLabelSizes();
    threeRenderer.render(threeScene, threeCamera);
  }
}

const ASTRO_BODY_MAP = {
  mercury: "Mercury", venus: "Venus", earth: "Earth", mars: "Mars",
  jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune"
};

function astroEqjToThreeEcliptic(vec) {
  const epsJ2000 = 23.439291 * DEG_TO_RAD;
  return new THREE.Vector3(vec.x, vec.z, -vec.y)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -epsJ2000);
}

const PLANET_PERIOD_DAYS = {
  mercury: 87.9691, venus: 224.701, earth: 365.25636, mars: 686.980,
  jupiter: 4332.589, saturn: 10759.22, uranus: 30688.5, neptune: 60182.0
};
let lastOrbitBuildJd = null;
let lastOrbitBuildTimeMs = 0;

function updateRealPlanetOrbits3D(utcDate, jd, force = false) {
  if (typeof Astronomy === "undefined" || !threePlanets.length || isGroundMode) return;

  const nowMs = performance.now();
  const minJdDiff = isRealScaleSpace ? 0.25 : 30;
  if (!force && lastOrbitBuildJd !== null) {
    if (Math.abs(jd - lastOrbitBuildJd) < minJdDiff) return;
    if (nowMs - lastOrbitBuildTimeMs < 250) return;
  }

  lastOrbitBuildJd = jd;
  lastOrbitBuildTimeMs = nowMs;
  const centerMs = utcDate.getTime();

  threePlanets.forEach(pObj => {
    const p = pObj.data;
    const bodyName = ASTRO_BODY_MAP[p.id];
    const period = PLANET_PERIOD_DAYS[p.id];
    const orbitLine = pObj.orbitGroup && pObj.orbitGroup.children[0];
    if (!bodyName || !period || !orbitLine) return;

    const baseScale = p.dist / (p.aAU || 1);
    const pts = [];
    const steps = 360;

    for (let i = 0; i <= steps; i++) {
      // דגימה צפופה פי 4 ליד המיקום הנוכחי של הכוכב כדי שיישב בדיוק על הקו גם בזום AU
      const x = (i / steps) * 2 - 1;
      const frac = 0.25 * x + 0.75 * x * x * x;
      const sampleDate = new Date(centerMs + frac * (period * 0.5) * 86400000);
      const v = astroEqjToThreeEcliptic(Astronomy.HelioVector(bodyName, sampleDate));
      v.multiplyScalar(baseScale);
      pts.push(v);
    }

    const newGeo = new THREE.BufferGeometry().setFromPoints(pts);
    if (orbitLine.geometry) orbitLine.geometry.dispose();
    orbitLine.geometry = newGeo;
  });
}

/* =========================================================================
   עדכון מיקומים וסיבוב במערכת ייחוס אחידה NASA J2000 / GMST
   ========================================================================= */
function updatePlanetaryPositions3D() {
  if (!threePlanets.length) return;

  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd, daysFromJ2000, T } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const utcDate = new Date((jd - 2440587.5) * 86400000.0);
  const useAstroEngine = typeof Astronomy !== "undefined";
  if (useAstroEngine && !isGroundMode) {
    updateRealPlanetOrbits3D(utcDate, jd);
  }

  // 1. מיקום כדור הארץ במסלולו השנתי (גיבוי למצב אופליין)
  const { earthOrbitalAngle } = getNASA_SunOrbit(T);

  // 2. זמן כוכבים גריניץ' (GMST / IAU-82) מאותו ציר ייחוס J2000 בדיוק
  const gmstRad = getNASA_GMST(daysFromJ2000);

  if (threeSunMesh) {
    threeSunMesh.position.set(0, 0, 0);
    threeSunMesh.rotation.y = ((daysFromJ2000 / 25.38) * Math.PI * 2) % (Math.PI * 2);
  }
  if (threeSunCorona) {
    threeSunCorona.position.set(0, 0, 0);
  }

  threePlanets.forEach(pObj => {
    const p = pObj.data;
    let px, py, pz;

    if (useAstroEngine && ASTRO_BODY_MAP[p.id]) {
      // מיקום מדויק ברמת סטלריום (VSOP87 + הפרעות כבידה הדדיות)
      const helioEclAU = astroEqjToThreeEcliptic(Astronomy.HelioVector(ASTRO_BODY_MAP[p.id], utcDate));
      if (!pObj.helioAU) pObj.helioAU = new THREE.Vector3();
      pObj.helioAU.copy(helioEclAU);

      if (isRealScaleSpace) {
        px = helioEclAU.x * 72;
        py = helioEclAU.y * 72;
        pz = helioEclAU.z * 72;
      } else {
        const rAU = helioEclAU.length();
        const rDist = (rAU / (p.aAU || 1)) * p.dist;
        const scale = rAU > 0 ? rDist / rAU : 1;
        px = helioEclAU.x * scale;
        py = helioEclAU.y * scale;
        pz = helioEclAU.z * scale;
      }
      pObj.group.position.set(px, py, pz);
    } else {
      // גיבוי קפלרי למצב אופליין
      let angle;
      if (p.isEarth) {
        angle = earthOrbitalAngle;
      } else {
        const meanLonDeg = ((p.L0 + p.n * daysFromJ2000) % 360 + 360) % 360;
        const meanAnomRad = (meanLonDeg - p.varpi) * DEG_TO_RAD;
        const eqCenterDeg = (2 * p.e * Math.sin(meanAnomRad) + 1.25 * p.e * p.e * Math.sin(2 * meanAnomRad)) * RAD_TO_DEG;
        const trueLonDeg = ((meanLonDeg + eqCenterDeg) % 360 + 360) % 360;
        angle = trueLonDeg * DEG_TO_RAD;
      }
      const incRad = (p.inc || 0) * DEG_TO_RAD;
      const omegaRad = (p.Omega || 0) * DEG_TO_RAD;
      const varpiRad = (p.varpi || 0) * DEG_TO_RAD;
      const ecc = p.e || 0;
      const activeDist = isRealScaleSpace ? (p.aAU || 1) * 72 : p.dist;
      const rDist = (activeDist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(angle - varpiRad));
      const rAU = ((p.aAU || 1) * (1 - ecc * ecc)) / (1 + ecc * Math.cos(angle - varpiRad));
      const u = angle - omegaRad;
      const ux = Math.cos(omegaRad) * Math.cos(u) - Math.sin(omegaRad) * Math.sin(u) * Math.cos(incRad);
      const uy = Math.sin(u) * Math.sin(incRad);
      const uz = -(Math.sin(omegaRad) * Math.cos(u) + Math.cos(omegaRad) * Math.sin(u) * Math.cos(incRad));
      px = rDist * ux;
      py = rDist * uy;
      pz = rDist * uz;
      pObj.group.position.set(px, py, pz);
      if (!pObj.helioAU) pObj.helioAU = new THREE.Vector3();
      pObj.helioAU.set(rAU * ux, rAU * uy, rAU * uz);
    }

    if (p.isEarth) {
      if (threeSunDirLight) {
        threeSunDirLight.target = pObj.group;
      }

      // סיבוב יומי טהור נגד כיוון השעון (ממערב למזרח) לפי GMST של נאס"א
      // מכיוון שגם המסלול וגם ה-GMST נמדדים מנקודת שוויון האביב (+X),
      // ירושלים (+35.23°E) ניצבת אוטומטית מול השמש בצהריים ובחושך בלילה!
      pObj.mesh.rotation.y = gmstRad;
      // עדכון כיוון קרני השמש האמיתי עבור ה-Shader של כדור הארץ
      if (pObj.mesh.material.uniforms && pObj.mesh.material.uniforms.uSunDir) {
        pObj.mesh.material.uniforms.uSunDir.value.set(-px, 0, -pz).normalize();
      }
    } else {
      if (typeof p.Wdot === "number") {
        if (p.id === "jupiter") {
          const earthObjForSpin = threePlanets.find(x => x.data.isEarth);
          const jDistAU = (isGroundMode && pObj.helioAU && earthObjForSpin && earthObjForSpin.helioAU)
            ? pObj.helioAU.distanceTo(earthObjForSpin.helioAU) : 0;
          const ltDays = (jDistAU * 499.004784) / 86400.0;
          // סיבוב מדויק לפי מערכת System II של צדק (מסונכרן לכתם האדום הגדול)
          const spinDeg = (43.3 + 870.27003539 * (daysFromJ2000 - ltDays)) % 360;
          pObj.mesh.rotation.y = spinDeg * DEG_TO_RAD;
        } else {
          const spinDeg = ((p.W0 || 0) + p.Wdot * daysFromJ2000) % 360;
          pObj.mesh.rotation.y = spinDeg * DEG_TO_RAD;
        }
      }
      if (pObj.jupiterMoons && pObj.jupiterMoons.length) {
        const useRealMoonScale = isRealScaleSpace || isGroundMode;
        let astroMoons = null;
        if (useAstroEngine && typeof Astronomy.JupiterMoons === "function") {
          const earthObjForJM = threePlanets.find(x => x.data.isEarth);
          const jupDistAU = (pObj.helioAU && earthObjForJM && earthObjForJM.helioAU)
            ? pObj.helioAU.distanceTo(earthObjForJM.helioAU)
            : 5.2;
          // תיקון זמן הגעת האור מצדק (~35–52 דקות) כדי שמיקומי הירחים יתאמו בדיוק לסטלריום
          const lightTimeMs = isGroundMode ? (jupDistAU * 499004.784) : 0;
          astroMoons = Astronomy.JupiterMoons(new Date(utcDate.getTime() - lightTimeMs));
        }

        const AU_IN_JUPITER_R = 149597870.7 / (pObj.data.radiusKm || 69911);

        pObj.jupiterMoons.forEach((jm, idx) => {
          const state = astroMoons && jm.data.key ? astroMoons[jm.data.key] : null;
          if (state) {
            const vEclAU = astroEqjToThreeEcliptic(state);
            if (useRealMoonScale) {
              vEclAU.multiplyScalar(AU_IN_JUPITER_R * pObj.data.radius);
              jm.mesh.position.copy(vEclAU);
            } else {
              const d = pObj.data.radius * (1.5 + idx * 0.45);
              jm.mesh.position.copy(vEclAU.normalize().multiplyScalar(d));
            }
          } else {
            const a = (jm.data.L0 + (360 / jm.data.period) * daysFromJ2000) * DEG_TO_RAD;
            const distMult = useRealMoonScale ? jm.data.distR : (1.5 + idx * 0.45);
            const d = pObj.data.radius * distMult;
            jm.mesh.position.set(Math.cos(a) * d, 0, -Math.sin(a) * d);
          }
          jm.mesh.scale.setScalar(useRealMoonScale ? 1.0 : 2.5);
        });
      }
    }

    // תנועת הירח האסטרונומית (Jean Meeus) וליקויים
    if (pObj.moon && pObj.moonOrbit) {
      const D = ((297.8501921 + 445267.1114034 * T - 0.0018819 * T * T) % 360 + 360) % 360;
      const M = ((357.5291092 + 35999.0502909 * T - 0.0001536 * T * T) % 360 + 360) % 360;
      const Mprime = ((134.9633964 + 477198.8675055 * T + 0.0087414 * T * T) % 360 + 360) % 360;
      const F = ((93.2720950 + 483202.0175233 * T - 0.0036539 * T * T) % 360 + 360) % 360;
      const Omega = ((125.04452 - 1934.136261 * T + 0.0020708 * T * T) % 360 + 360) % 360;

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
      const trueElongationDeg = ((D + moonLongCorrectionDeg - sunEquationOfCenter) % 360 + 360) % 360;

      // יישור קו הצמתים בחלל העולמי J2000
      pObj.moonOrbit.rotation.y = Omega * DEG_TO_RAD;

      const trueArgumentOfLatitudeDeg = ((F + moonLongCorrectionDeg) % 360 + 360) % 360;
      const mAngle = trueArgumentOfLatitudeDeg * DEG_TO_RAD;
      let mDist = 9.2 * (1 - 0.0549 * Math.cos(Mp_rad));
      let realMoonDistER = 60.268 * (1 - 0.0549 * Math.cos(Mp_rad));

      if (useAstroEngine) {
        const moonEclAU = astroEqjToThreeEcliptic(Astronomy.GeoMoon(utcDate));
        realMoonDistER = (moonEclAU.length() * 149597870.7) / 6371.0;
        mDist = 9.2 * (realMoonDistER / 60.268);
        const localMoonPos = moonEclAU.clone().normalize()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), -Omega * DEG_TO_RAD)
          .applyAxisAngle(new THREE.Vector3(1, 0, 0), -5.14 * DEG_TO_RAD)
          .multiplyScalar(mDist);
        pObj.moon.position.copy(localMoonPos);
      } else {
        pObj.moon.position.set(Math.cos(mAngle) * mDist, 0, -Math.sin(mAngle) * mDist);
      }
      lastRealMoonDistER = realMoonDistER;
      lastRealMoonDistKm = Math.round(realMoonDistER * 6371);
      const orbitRatio = mDist / 9.2;
      if (pObj.moonOrbitLine) pObj.moonOrbitLine.scale.setScalar(orbitRatio);
      if (pObj.moonOrbit.children[0]) pObj.moonOrbit.children[0].scale.setScalar(orbitRatio);
      if (threeAscendingNode) threeAscendingNode.position.set(mDist, 0, 0);
      if (threeDescendingNode) threeDescendingNode.position.set(-mDist, 0, 0);
      pObj.moon.rotation.y = Math.atan2(pObj.moon.position.z, -pObj.moon.position.x);

      // חישוב ליקויי חמה ולבנה בקנה מידה פיזיקלי אמיתי (1:60 רדיוסי כדור הארץ)
      const moonWorldPos = new THREE.Vector3();
      pObj.moon.getWorldPosition(moonWorldPos);
      const earthWorldPos = new THREE.Vector3();
      pObj.group.getWorldPosition(earthWorldPos);

      // וקטורי כיוון יחידה ממרכז כדור הארץ: אל השמש ואל הירח
      const dirToSun = earthWorldPos.clone().negate().normalize();
      const dirToMoon = moonWorldPos.clone().sub(earthWorldPos).normalize();

      
      const moonPosER = dirToMoon.clone().multiplyScalar(realMoonDistER);

      // הטלה על ציר השמש-ארץ (מישור בסל):
      // projOnSun > 0 -> הירח בצד השמש (ליקוי חמה)
      // projOnSun < 0 -> הירח בצד הלילה (ליקוי לבנה)
      const projOnSun = moonPosER.dot(dirToSun);
      const perpVecER = moonPosER.clone().addScaledVector(dirToSun, -projOnSun);
      const perpDistER = perpVecER.length(); // מרחק אנכי מציר השמש-ארץ (ברדיוסי כדור הארץ)

      // 1. ליקוי חמה פיזיקלי בתוך ה-Shader של כדור הארץ (ממערב למזרח בקצב האמיתי)
      if (threeEarthShadowMesh) {
        threeEarthShadowMesh.material.opacity = 0.0; // ביטול המדבקה הישנה
      }
      if (pObj.mesh.material.uniforms && pObj.mesh.material.uniforms.uShadowActive) {
        const maxSolarPenumbraER = 1.55; // רדיוס כדור הארץ (1.0) + חצי-צל הירח (~0.55)
        if (projOnSun > 0 && perpDistER < maxSolarPenumbraER) {
          pObj.mesh.material.uniforms.uShadowPerp.value.copy(perpVecER);
          pObj.mesh.material.uniforms.uShadowActive.value = 1.0;
          const isAnnular = realMoonDistER > 60.5;
          pObj.mesh.material.uniforms.uShadowUmbraStrength.value = isAnnular ? 0.55 : 1.0;
        } else {
          pObj.mesh.material.uniforms.uShadowActive.value = 0.0;
        }
      }

      // 2. ליקוי לבנה (חרוט הצל האמיתי של כדור הארץ ואדמימות האטמוספירה)
      const distToAscDeg = Math.min(trueArgumentOfLatitudeDeg, 360 - trueArgumentOfLatitudeDeg);
      const distToDescDeg = Math.abs(trueArgumentOfLatitudeDeg - 180);
      const angularDistToNodeDeg = Math.min(distToAscDeg, distToDescDeg);

      if (threeAscendingNode && threeDescendingNode) {
        const atNode = angularDistToNodeDeg < 2.5;
        const baseNodeScale = (isRealScaleSpace && !isGroundMode) ? 0.06 : 1.0;
        const finalNodeScale = baseNodeScale * (atNode ? 1.5 : 1.0);
        threeAscendingNode.scale.setScalar(finalNodeScale);
        threeDescendingNode.scale.setScalar(finalNodeScale);
        threeAscendingNode.material.color.setHex(atNode ? 0xff1111 : 0xef4444);
        threeDescendingNode.material.color.setHex(atNode ? 0xff1111 : 0xef4444);
      }

      if (pObj.moon && pObj.moon.material && pObj.moon.material.uniforms) {
        const u = pObj.moon.material.uniforms;
        u.uSunDir.value.copy(dirToSun);

        const rUmbra = 1.02 - realMoonDistER * 0.004653;    // ~0.74 R_E (צל מלא)
        const rPenumbra = 1.02 + realMoonDistER * 0.004653; // ~1.30 R_E (חצי צל)
        const rMoonER = 0.2725;                             // רדיוס הירח האמיתי

        if (projOnSun < 0 && perpDistER < (rPenumbra + rMoonER)) {
          u.uEclipseActive.value = 1.0;
          u.uMoonPerpER.value.copy(perpVecER);
          u.uUmbraR.value = rUmbra;
          u.uPenumbraR.value = rPenumbra;
          u.uMoonR.value = rMoonER;
        } else {
          u.uEclipseActive.value = 0.0;
        }
      }
    }
  });

  // במבט אופק: הצבת כוכבי הלכת במרחק ה-AU האמיתי (1 AU = 72) לתאורה ומופעים אמיתיים (כגון חרמש נוגה)
  if (isGroundMode) {
    const earthObj = threePlanets.find(p => p.data.isEarth);
    if (earthObj && earthObj.helioAU) {
      const earthWorldPos = earthObj.group.position;
      const fov = threeCamera ? threeCamera.fov : 60;
      const KM_PER_AU = 149597870.7;

      const sunAltRad = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uSunAlt.value : -0.5;
      const eclipseDark = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uEclipseDarkness.value : 0.0;
      const atmoActiveP = (typeof showAtmosphere === 'undefined') ? true : showAtmosphere;
      const rawDayDim = atmoActiveP ? (Math.min(1, Math.max(0, (sunAltRad + 0.08) / 0.25)) * (1.0 - eclipseDark * 0.9)) : 0.0;
      const dayDim = 1.0 - 0.88 * rawDayDim;

      threePlanets.forEach(pObj => {
        if (pObj.data.isEarth || !pObj.helioAU) return;
        const geoAU = (useAstroEngine && ASTRO_BODY_MAP[pObj.data.id])
          ? astroEqjToThreeEcliptic(Astronomy.GeoVector(ASTRO_BODY_MAP[pObj.data.id], utcDate, true))
          : pObj.helioAU.clone().sub(earthObj.helioAU);
        const distAU = Math.max(0.01, geoAU.length());
        const dir = geoAU.divideScalar(distAU);

        const sceneDist = distAU * 72;
        pObj.group.position.copy(earthWorldPos).addScaledVector(dir, sceneDist);

        const angRad = (pObj.data.radiusKm || 3000) / (distAU * KM_PER_AU);
        const targetWorldR = Math.max(0.0005, sceneDist * Math.tan(angRad));
        const realScale = targetWorldR / pObj.data.radius;

        pObj.mesh.scale.setScalar(realScale);
        if (pObj.mesh.material && pObj.mesh.material.bumpMap) {
          pObj.mesh.material.bumpScale = targetWorldR * 0.002;
        }
        if (pObj.ringMesh) pObj.ringMesh.scale.setScalar(realScale);
        if (pObj.jupiterMoonsGroup) pObj.jupiterMoonsGroup.scale.setScalar(realScale);

        if (pObj.skyGlow) {
          // הילה פיזיקלית בסגנון סטלריום: דועכת רק כשהדיסקה האמיתית גדולה מספיק על המסך (מבטל את ה"אזור המת")
          const discScreenFrac = (2.0 * angRad * RAD_TO_DEG) / Math.max(0.00001, fov);
          const fadeStart = pObj.data.rings ? 0.0085 : 0.011;
          const fadeSpan = pObj.data.rings ? 0.020 : 0.022;
          const discFade = Math.max(0.0, Math.min(1.0, 1.0 - (discScreenFrac - fadeStart) / fadeSpan));

          let planetMag = 1.5 - (pObj.data.glowSize || 1.0) * 2.2;
          if (useAstroEngine && ASTRO_BODY_MAP[pObj.data.id] && typeof Astronomy.Illumination === "function") {
            if (pObj._cachedMag === undefined || Math.abs(jd - (pObj._cachedMagJd || 0)) > 0.04) {
              try {
                pObj._cachedMag = Astronomy.Illumination(ASTRO_BODY_MAP[pObj.data.id], utcDate).mag;
                pObj._cachedMagJd = jd;
              } catch (e) {}
            }
            if (typeof pObj._cachedMag === "number") planetMag = pObj._cachedMag;
          }

          const zoomStepsP = Math.max(0, Math.log2(60 / Math.max(0.015, fov)));
          const effMagLim = 5.6 + zoomStepsP * 1.18 - rawDayDim * 7.8;
          const deltaMag = effMagLim - planetMag;
          const magVis = Math.max(0.0, Math.min(1.0, (deltaMag + 0.6) / 1.8));
          const finalOp = discFade * magVis * Math.max(0.30, dayDim) * 0.96;

          pObj.skyGlow.visible = finalOp > 0.02;
          if (pObj.skyGlow.visible) {
            const screenFrac = Math.max(0.010, Math.min(0.115, 0.010 + Math.pow(Math.max(0, deltaMag + 0.4), 1.15) * 0.0044));
            const worldDiam = 2.0 * sceneDist * Math.tan((fov * screenFrac * 0.5) * DEG_TO_RAD);
            pObj.skyGlow.scale.set(worldDiam, worldDiam, 1);
            pObj.skyGlow.material.opacity = finalOp;
          }
        }
      });
    }
  }

  // במנוע astronomy-engine כל הסצנה יושבת בדיוק על J2000 והנקיפה המלאה מחושבת במטריצת האופק
  if (threeZodiacGroup) {
    if (useAstroEngine) {
      threeZodiacGroup.rotation.y = 0;
    } else {
      const yearsFromJ2000 = daysFromJ2000 / 365.25;
      const precessionAngle = (yearsFromJ2000 / 71.6) * DEG_TO_RAD;
      threeZodiacGroup.rotation.y = precessionAngle;
    }
  }
  updateSaturnMoons3D(daysFromJ2000, utcDate, useAstroEngine);
  if (typeof updateMinorBodies3D === "function") {
    const earthObjForMinor = threePlanets.find(p => p.data.isEarth);
    updateMinorBodies3D(
      jd,
      utcDate,
      earthObjForMinor ? earthObjForMinor.helioAU : null,
      earthObjForMinor ? earthObjForMinor.group.position : null
    );
  }
  if (typeof updateSatellites3D === "function") {
    updateSatellites3D(utcDate);
  }
  if (typeof updateSpacecraft3D === "function") {
    const earthObjForSc = threePlanets.find(p => p.data.isEarth);
    updateSpacecraft3D(jd, earthObjForSc ? earthObjForSc.helioAU : null);
  }

}


function applyHorizonCleanSky() {
  const hideClutter = isGroundMode;
  const showPermanentPlanetLabels = isRealScaleSpace && !isGroundMode;

  threePlanets.forEach(pObj => {
    if (!pObj.data.isEarth) {
      pObj.group.visible = true;
    }
    if (pObj.label) pObj.label.visible = showPermanentPlanetLabels;
    if (pObj.moonOrbitLine) pObj.moonOrbitLine.visible = !hideClutter;
  });

  threeOrbitLines.forEach(line => { line.visible = !hideClutter; });
  if (threeSunLabel) threeSunLabel.visible = showPermanentPlanetLabels;
  if (threeAscendingNode) threeAscendingNode.visible = !hideClutter;
  if (threeDescendingNode) threeDescendingNode.visible = !hideClutter;
  if (threeMoonOrbitGroup && threeMoonOrbitGroup.children[0]) {
    threeMoonOrbitGroup.children[0].visible = !hideClutter; // קו המילקה סביב כדוה"א
  }
  if (spacePolarisGroup) spacePolarisGroup.visible = !isGroundMode;
  
  applyOrbitLayersVisibility();
  if (typeof applyMinorBodiesSpaceVisibility === "function") applyMinorBodiesSpaceVisibility();
  if (typeof applySpacecraftVisibility === "function") applySpacecraftVisibility();
  if (typeof applyGlobalCrescentMapVisibility === "function") applyGlobalCrescentMapVisibility();
}

const SPACE_UNITS_PER_KM = 72 / 149597870.7; // 1 AU = 72 יחידות

function applySpaceRealSizes(enable) {
  const useReal = enable && !isGroundMode;

  if (threeSunMesh) {
    const sunS = useReal ? (696340 * SPACE_UNITS_PER_KM) / 14.0 : 1.0;
    threeSunMesh.scale.setScalar(sunS);
    if (threeSunCorona) threeSunCorona.scale.setScalar(sunS);
    if (!useReal && threeSunLabel) {
      threeSunLabel.position.set(0, 21, 0);
      threeSunLabel.scale.set(22, 5.5, 1);
    }
  }

  threePlanets.forEach(pObj => {
    const p = pObj.data;
    if (p.isEarth) {
      const earthS = useReal ? (6371 * SPACE_UNITS_PER_KM) / p.radius : 1.0;
      if (threeEarthAxialGroup) threeEarthAxialGroup.scale.setScalar(earthS);
      if (threeMoonOrbitGroup) {
        const moonOrbitS = useReal ? (384400 * SPACE_UNITS_PER_KM) / 9.2 : 1.0;
        threeMoonOrbitGroup.scale.setScalar(moonOrbitS);
        if (threeMoonMesh) {
          const moonS = useReal ? ((1737.4 * SPACE_UNITS_PER_KM) / 0.85) / moonOrbitS : 1.0;
          threeMoonMesh.scale.setScalar(moonS);
          if (threeMoonMesh.material && threeMoonMesh.material.bumpMap) {
            const moonWorldR = useReal ? (1737.4 * SPACE_UNITS_PER_KM) : 0.85;
            threeMoonMesh.material.bumpScale = moonWorldR * 0.0015;
          }
        }
      }
    } else {
      const s = useReal ? ((p.radiusKm || 3000) * SPACE_UNITS_PER_KM) / p.radius : 1.0;
      pObj.mesh.scale.setScalar(s);
      if (pObj.mesh.material && pObj.mesh.material.bumpMap) {
        pObj.mesh.material.bumpScale = (p.radius * s) * 0.002;
      }
      if (pObj.ringMesh) pObj.ringMesh.scale.setScalar(s);
      if (pObj.jupiterMoonsGroup) pObj.jupiterMoonsGroup.scale.setScalar(s);
    }

    if (!useReal) {
      if (pObj.skyGlow) pObj.skyGlow.visible = false;
      if (pObj.label) {
        pObj.label.position.set(0, p.radius + (p.isEarth ? 4.2 : 3.6), 0);
        const labelScale = Math.max(12, p.radius * 3.2);
        pObj.label.scale.set(labelScale, labelScale * 0.26, 1);
      }
    }
  });
}

function toggleRealScaleSpace() {
  isRealScaleSpace = !isRealScaleSpace;

  threePlanets.forEach(pObj => {
    if (pObj.orbitGroup) {
      const ratio = isRealScaleSpace ? ((pObj.data.aAU || 1) * 72) / pObj.data.dist : 1.0;
      pObj.orbitGroup.scale.setScalar(ratio);
    }
  });

  if (threeZodiacGroup && !isGroundMode) threeZodiacGroup.scale.setScalar(isRealScaleSpace ? 8.35 : 1.0);

  if (threeCamera) {
    threeCamera.far = isRealScaleSpace ? 45000 : 4000;
    threeCamera.updateProjectionMatrix();
  }
  if (threeControls) {
    threeControls.maxDistance = isRealScaleSpace ? 14000 : 1500;
  }

  const btn = document.getElementById("btnToggleRealScale");
  if (btn) {
    btn.classList.toggle("active-nav-btn", isRealScaleSpace);
    btn.title = isRealScaleSpace ? "מרחקים: אמיתיים (AU)" : "מרחקים: תצוגה נוחה";
  }

  applySpaceRealSizes(isRealScaleSpace);
  applyHorizonCleanSky();
  lastOrbitBuildJd = null;
  updatePlanetaryPositions3D();
}

function toggleHorizonCleanSky() {
  isHorizonCleanSky = !isHorizonCleanSky;
  applyHorizonCleanSky();

  const btn = document.getElementById("btnToggleCleanSky");
  if (btn) {
    btn.classList.toggle("active-nav-btn", isHorizonCleanSky);
    btn.textContent = isHorizonCleanSky ? "✨ שמיים נקיים: פעיל" : "🪐 הצג את כל כוכבי הלכת";
  }
}






