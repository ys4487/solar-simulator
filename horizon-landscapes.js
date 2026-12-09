/* =========================================================================
   horizon-landscapes.js — מנוע נופי אופק פנורמיים 360° (מבודד לחלוטין מהשמש והשמיים)
   • תמיכה כפולה:
     1. תמונה בודדת (landscapes/<name>.jpg/.png/.webp) — מהיר וקל
     2. מצב HD רב-פאנלים בסגנון סטלריום (side_0..side_7 + ground) — פי 6–10 יותר חדות בזום!
   • הסרת שמיים אוטומטית (Flood-Fill + 3-Ring RGB Bleed) + תמיכה בשקיפות מוכנה (RGBA WebP/PNG)
   • שוליים טבעיים וישרים (ללא עיוות גלי לבניינים) + צללית Backlight טבעית מול השמש בשקיעה/זריחה
   • תמיכה מלאה ברזולוציות גבוהות (עד 16K בפאנלים) + Anisotropy מרבי + טעינת תמונה מהמחשב
   ========================================================================= */

/*
  איך מפעילים נוף HD רב-פאנלים (אופציה 1 — צילום 8K/16K חתוך ל-8 פאנלים + קרקע):
  לכל נוף ברשימה אפשר להוסיף שדה `panels`, לדוגמה:
    negev: {
      label: "מצפה רמון — שפת המכתש (HD)",
      base: "landscapes/negev",
      azOffsetDeg: 0, isCity: false, isCoast: false,
      skyKey: [0.54, 0.75, 0.92],
      panels: {
        dir: "landscapes/negev_hd", // מכיל side_0.webp..side_7.webp + ground.webp
        count: 8,
        ext: ".webp",
        minAltDeg: -22,
        maxAltDeg: 22,
        groundTopDeg: -16,
        hasAlpha: true
      }
    }
*/
function makeHdPanelCfg(dir) {
  return { dir, count: 8, ext: ".webp", minAltDeg: -22, maxAltDeg: 22, groundTopDeg: -16, hasAlpha: true };
}

const PHOTO_LANDSCAPES_CONFIG = {
  negev:     { label: "מצפה רמון — שפת המכתש", base: "landscapes/negev",     azOffsetDeg: 0, isCity: false, isCoast: false, skyKey: [0.54, 0.75, 0.92], panels: makeHdPanelCfg("landscapes/negev_hd") },
  coast:     { label: "חוף הים התיכון (מערב)",  base: "landscapes/coast",     azOffsetDeg: 0, isCity: false, isCoast: true,  skyKey: [0.59, 0.78, 0.91], panels: makeHdPanelCfg("landscapes/coast_hd") },
  jerusalem: { label: "הרי ירושלים וטרסות",     base: "landscapes/jerusalem", azOffsetDeg: 0, isCity: false, isCoast: false, skyKey: [0.50, 0.74, 0.92], panels: makeHdPanelCfg("landscapes/jerusalem_hd") },
  galilee:   { label: "גליל עליון ואחו ירוק",   base: "landscapes/galilee",   azOffsetDeg: 0, isCity: false, isCoast: false, skyKey: [0.53, 0.76, 0.91], panels: makeHdPanelCfg("landscapes/galilee_hd") },
  city:      { label: "גג עירוני — גוש דן",     base: "landscapes/city",      azOffsetDeg: 0, isCity: true,  isCoast: false, skyKey: [0.58, 0.79, 0.93], panels: makeHdPanelCfg("landscapes/city_hd") }
};

const LANDSCAPE_EXT_ORDER = [".jpg", ".jpeg", ".png", ".webp"];
const LANDSCAPE_STORAGE_KEY = "solarSimHorizonLandscapeMode";

let photoLandscapeMode = "clean";
let photoLandscapeSphere = null;
let photoLandscapeMat = null;
let photoMultiPanelGroup = null;
let photoMultiPanelMeshes = [];   // [{ mesh, mat, isGround }]
let photoMultiPanelSig = "";
let photoMultiPanelAppliedEntry = null;
let photoLandscapeCache = {};     // mode -> { type: "single"|"multi", status, ... }
let photoLandscapeUiReady = false;

function getMinGroundElevationDeg() {
  if (typeof showGroundHorizon !== "undefined" && !showGroundHorizon) return -89;
  return isPhotoLandscapeActiveAndReady() ? -38 : -5;
}

function isPhotoLandscapeActiveAndReady() {
  if (!photoLandscapeMode || photoLandscapeMode === "clean") return false;
  const entry = photoLandscapeCache[photoLandscapeMode];
  if (!entry || entry.status !== "ready") return false;
  if (entry.type === "multi") return Boolean(entry.sideTextures && entry.sideTextures.length > 0);
  return Boolean(entry.texture);
}

function setLandscapeStatusMessage(msg, isError = false) {
  const el = document.getElementById("landscapeLoadStatus");
  if (!el) return;
  if (!msg) {
    el.textContent = "";
    el.classList.add("hidden");
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
  el.classList.toggle("text-amber-300/90", !isError);
  el.classList.toggle("border-amber-500/30", !isError);
  el.classList.toggle("text-rose-300", isError);
  el.classList.toggle("border-rose-500/40", isError);
}

// יצירת חומר שיידר אחיד (משותף לכדור תמונה בודדת ולפאנלים של מצב HD)
function createPhotoLandscapeShaderMaterial(isMultiPanel = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.FrontSide,
    uniforms: {
      uMap:            { value: null },
      uTexelSize:      { value: new THREE.Vector2(1.0 / 1024.0, 1.0 / 1024.0) },
      uSeamInset:      { value: isMultiPanel ? 1.0 : 0.0 },
      uZoomFactor:     { value: 0.0 },
      uDayFactor:      { value: 1.0 },
      uTwilightFactor: { value: 0.0 },
      uLowSunFactor:   { value: 0.0 },
      uMoonGlow:       { value: 0.0 },
      uBortleGlow:     { value: 0.35 },
      uSunLocalDir:    { value: new THREE.Vector3(0, 1, 0) },
      uIsCity:         { value: 0.0 },
      uIsCoast:        { value: 0.0 },
      uGpuSkyKey:      { value: 0.0 },
      uSkyKeyRgb:      { value: new THREE.Vector3(0.55, 0.77, 0.92) }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalDir;
      void main() {
        vUv = uv;
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec2 uTexelSize;
      uniform float uSeamInset;
      uniform float uZoomFactor;
      uniform float uDayFactor;
      uniform float uTwilightFactor;
      uniform float uLowSunFactor;
      uniform float uMoonGlow;
      uniform float uBortleGlow;
      uniform vec3 uSunLocalDir;
      uniform float uIsCity;
      uniform float uIsCoast;
      uniform float uGpuSkyKey;
      uniform vec3 uSkyKeyRgb;
      varying vec2 vUv;
      varying vec3 vLocalDir;

      const float PI = 3.141592653589793;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        // במצב רב-פאנלים: תיקון חצי-פיקסל מדויק בקצוות כך ששני פאנלים סמוכים דוגמים את אותו פיקסל בדיוק (אפס תפר!)
        vec2 sampleUv = vUv;
        if (uSeamInset > 0.5) {
          sampleUv.x = mix(0.5 * uTexelSize.x, 1.0 - 0.5 * uTexelSize.x, vUv.x);
          sampleUv.y = mix(0.5 * uTexelSize.y, 1.0 - 0.5 * uTexelSize.y, vUv.y);
        }

        vec4 tex = texture2D(uMap, sampleUv);
        float alpha = tex.a;

        vec3 dir = normalize(vLocalDir);
        // קואורדינטות אקווי-רקטנגולריות גלובליות (0..1) — זהות במצב תמונה בודדת ובמצב רב-פאנלים
        float equiY = 0.5 + asin(clamp(dir.y, -1.0, 1.0)) / PI;
        float equiX = fract(atan(dir.z, dir.x) / (2.0 * PI) + 1.0);

        // גיבוי GPU להסרת שמיים (רק בפתיחה ישירה מ-file:// בלי שרת מקומי ועל תמונות ללא ערוץ אלפא)
        if (uGpuSkyKey > 0.5) {
          if (equiY > 0.56) discard;
          if (equiY > 0.44) {
            float dSky = distance(tex.rgb, uSkyKeyRgb);
            float skyMask = smoothstep(0.11, 0.22, dSky);
            float belowSea = 1.0 - smoothstep(0.478, 0.504, equiY);
            alpha *= max(skyMask, belowSea);
          }
        }

        if (alpha < 0.015) discard;

        vec3 baseCol = tex.rgb;
        vec3 sunDir = normalize(uSunLocalDir);
        float nightAmt = clamp(1.0 - uDayFactor, 0.0, 1.0);

        // זווית אופקית מול השמש: 1.0 = ישירות מול השמש, 0.0 = בגב השמש
        vec2 dirXZ = normalize(vec2(dir.x, dir.z) + vec2(1e-5));
        vec2 sunXZ = normalize(vec2(sunDir.x, sunDir.z) + vec2(1e-5));
        float sunFacing = clamp(dot(dirXZ, sunXZ), -1.0, 1.0);
        float sunSide = 0.5 + 0.5 * sunFacing;

        // עמעום בסיסי בין יום ללילה (כולל אור ירח וזיהום אור)
        float minNightLight = 0.06 + uMoonGlow * 0.14 + uBortleGlow * 0.055;
        vec3 nightTint = mix(vec3(0.58, 0.68, 0.90), vec3(0.88, 0.84, 0.76), uBortleGlow * 0.65);
        vec3 dayTint = vec3(1.0);
        vec3 twiTint = mix(vec3(0.76, 0.68, 0.82), vec3(1.08, 0.74, 0.52), sunSide);

        float lumScale = mix(minNightLight, 1.0, pow(uDayFactor, 0.85));
        vec3 litCol = baseCol * lumScale * mix(nightTint, dayTint, uDayFactor);
        litCol = mix(litCol, baseCol * (0.26 + 0.38 * (1.0 - sunSide)) * twiTint, uTwilightFactor * 0.62);

        // תאורה אחורית (Backlight) טבעית בשקיעה/זריחה:
        // כשהשמש נמוכה ומאחורי הבניינים/הרים, הצד הפונה אלינו הופך לצללית כהה ונקייה במקום כתם אפור מואר
        float intoSunCone = pow(max(0.0, sunFacing), 2.2);
        float ridgeZone = smoothstep(-0.14, 0.015, dir.y);
        float silhouetteAmt = uLowSunFactor * intoSunCone * (0.52 + 0.34 * ridgeZone);
        vec3 silCol = mix(vec3(0.035, 0.028, 0.032), vec3(0.08, 0.055, 0.045), uDayFactor);
        litCol = mix(litCol, silCol + baseCol * 0.06, clamp(silhouetteAmt, 0.0, 0.86));

        // איחוד רך מאוד בין קצה הצללית לאור השקיעה הקיים (רק על גבול ה-alpha החיצוני, בלי לשנות את השמיים)
        float softEdge = (1.0 - smoothstep(0.35, 0.95, alpha)) * uLowSunFactor * intoSunCone;
        litCol += vec3(0.55, 0.30, 0.12) * softEdge * 0.25;

        // אובך מרחק עדין ליד קו האופק (פוחת בזום ובאזור הצללית מול השמש)
        float nearHorizon = exp(-abs(dir.y) * 16.0);
        vec3 horizonTint = mix(vec3(0.03, 0.05, 0.11), vec3(0.45, 0.58, 0.76), uDayFactor);
        horizonTint = mix(horizonTint, vec3(0.68, 0.35, 0.16), uTwilightFactor * sunSide * 0.65);
        float hazeAmt = nearHorizon * (0.09 + 0.10 * uTwilightFactor) * (1.0 - silhouetteAmt * 0.65) * (1.0 - uZoomFactor * 0.55);
        litCol = mix(litCol, horizonTint, hazeAmt);

        // בנוף גג עירוני: אורות חלונות ובניינים חמימים שנדלקים בלילה על קו הרקיע
        if (uIsCity > 0.5 && nightAmt > 0.12 && equiY > 0.415 && equiY < 0.515) {
          float bldBand = smoothstep(0.415, 0.435, equiY) * (1.0 - smoothstep(0.495, 0.515, equiY));
          vec2 winGrid = vec2(equiX, equiY) * vec2(540.0, 230.0);
          vec2 cell = floor(winGrid);
          vec2 f = fract(winGrid);
          float rnd = hash21(cell);
          float inPane = step(0.24, f.x) * step(f.x, 0.76) * step(0.26, f.y) * step(f.y, 0.74);
          float baseLuma = dot(baseCol, vec3(0.299, 0.587, 0.114));
          float onBld = smoothstep(0.18, 0.38, baseLuma);
          if (rnd > 0.915 && inPane > 0.5 && onBld > 0.1) {
            vec3 winCol = mix(vec3(1.0, 0.78, 0.38), vec3(0.95, 0.96, 1.0), step(0.972, rnd));
            float winBright = smoothstep(0.15, 0.65, nightAmt) * bldBand * onBld * (0.45 + 0.55 * hash21(cell + 17.3));
            litCol += winCol * winBright * 0.85;
          }
        }

        gl_FragColor = vec4(litCol, alpha);
      }
    `
  });
}

function ensurePhotoLandscapeSphere() {
  if (photoLandscapeSphere || !groundHorizonGroup) return photoLandscapeSphere;

  // כדור 360° צפוף (128x64) הפוך פנימה — u=0.5 מכוון למערב (270°)
  const geo = new THREE.SphereGeometry(4.86, 128, 64);
  geo.scale(-1, 1, 1);

  photoLandscapeMat = createPhotoLandscapeShaderMaterial(false);
  photoLandscapeSphere = new THREE.Mesh(geo, photoLandscapeMat);
  photoLandscapeSphere.renderOrder = 6;
  photoLandscapeSphere.frustumCulled = false;
  photoLandscapeSphere.visible = false;
  groundHorizonGroup.add(photoLandscapeSphere);
  return photoLandscapeSphere;
}

// בניית טבעת הפאנלים הכדורית + כיפת הקרקע למצב HD (בסגנון סטלריום)
function ensureMultiPanelRig(panelCfg) {
  if (!groundHorizonGroup || !panelCfg) return null;

  const count = Math.max(4, Math.min(16, panelCfg.count || 8));
  const minAlt = typeof panelCfg.minAltDeg === "number" ? panelCfg.minAltDeg : -22;
  const maxAlt = typeof panelCfg.maxAltDeg === "number" ? panelCfg.maxAltDeg : 22;
  const groundTop = typeof panelCfg.groundTopDeg === "number" ? panelCfg.groundTopDeg : (minAlt + 6);
  const sig = `${count}_${minAlt}_${maxAlt}_${groundTop}`;

  if (photoMultiPanelGroup && photoMultiPanelSig === sig) {
    return photoMultiPanelGroup;
  }

  // ניקוי מערכת קודמת אם השתנתה הגיאומטריה
  if (photoMultiPanelGroup) {
    photoMultiPanelMeshes.forEach(item => {
      if (item.mesh.geometry) item.mesh.geometry.dispose();
      if (item.mat) item.mat.dispose();
    });
    groundHorizonGroup.remove(photoMultiPanelGroup);
    photoMultiPanelGroup = null;
    photoMultiPanelMeshes = [];
  }

  photoMultiPanelGroup = new THREE.Group();
  photoMultiPanelGroup.visible = false;
  photoMultiPanelSig = sig;
  photoMultiPanelAppliedEntry = null;

  // 1. כיפת קרקע תחתונה (groundTopDeg עד -90°) — יושבת מעט מאחורי הטבעת הצדדית עם חפיפה של ~6° למניעת חריץ
  const gThetaStart = (90 - groundTop) * DEG_TO_RAD;
  const gThetaLen = (groundTop + 90) * DEG_TO_RAD;
  const groundGeo = new THREE.SphereGeometry(4.88, 96, 24, 0, Math.PI * 2, gThetaStart, gThetaLen);
  groundGeo.scale(-1, 1, 1);
  const groundMat = createPhotoLandscapeShaderMaterial(false);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.renderOrder = 6;
  groundMesh.frustumCulled = false;
  photoMultiPanelGroup.add(groundMesh);
  photoMultiPanelMeshes.push({ mesh: groundMesh, mat: groundMat, isGround: true, idx: -1 });

  // 2. טבעת פאנלים צדדיים (side_0 .. side_{count-1}) ברצועת האופק [minAlt..maxAlt]
  const thetaStart = (90 - maxAlt) * DEG_TO_RAD;
  const thetaLen = (maxAlt - minAlt) * DEG_TO_RAD;
  const phiStep = (Math.PI * 2) / count;
  const segsPerPanel = Math.max(16, Math.round(160 / count));

  for (let i = 0; i < count; i++) {
    const phiStart = i * phiStep;
    const pGeo = new THREE.SphereGeometry(4.85, segsPerPanel, 32, phiStart, phiStep, thetaStart, thetaLen);
    pGeo.scale(-1, 1, 1);
    const pMat = createPhotoLandscapeShaderMaterial(true);
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.renderOrder = 7;
    pMesh.frustumCulled = false;
    photoMultiPanelGroup.add(pMesh);
    photoMultiPanelMeshes.push({ mesh: pMesh, mat: pMat, isGround: false, idx: i });
  }

  groundHorizonGroup.add(photoMultiPanelGroup);
  return photoMultiPanelGroup;
}

// עיבוד תמונת 360° בדפדפן (עבור תמונה בודדת או פאנל ללא אלפא מוכנה)
function buildProcessedLandscapeTexture(img, cfg, isPanelTile = false) {
  let gpuMaxTex = 4096;
  if (typeof threeRenderer !== "undefined" && threeRenderer && threeRenderer.capabilities) {
    gpuMaxTex = Math.min(8192, threeRenderer.capabilities.maxTextureSize || 4096);
  }
  const srcW = img.naturalWidth || img.width || 1024;
  const srcH = img.naturalHeight || img.height || 512;
  const maxAniso = (typeof threeRenderer !== "undefined" && threeRenderer && threeRenderer.capabilities)
    ? Math.min(16, threeRenderer.capabilities.getMaxAnisotropy() || 4)
    : 4;

  // מסלול מהיר לפאנלים מוכנים מראש עם ערוץ שקיפות (WebP/PNG מ-slice_landscape.py):
  // אפס עיבוד CPU, עובד מיידית גם ב-file:// וב-16K!
  if (isPanelTile && cfg && cfg.panels && cfg.panels.hasAlpha) {
    const tex = new THREE.Texture(img);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return { texture: tex, texW: srcW, texH: srcH, useGpuSkyKey: false };
  }

  const scale = srcW > gpuMaxTex ? (gpuMaxTex / srcW) : 1.0;
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const skyMask = new Uint8Array(total);
    const maxSkyRow = isPanelTile ? (h - 2) : Math.floor(h * 0.62);

    // 1. בדיקה אם לתמונה כבר יש שמיים שקופים
    let topSamples = 0, topTransparent = 0;
    const sampleRows = Math.min(8, h);
    const rs = [], gs = [], bs = [];
    for (let y = 0; y < sampleRows; y++) {
      for (let x = 0; x < w; x += 4) {
        const p = (y * w + x) * 4;
        topSamples++;
        if (data[p + 3] < 30) {
          topTransparent++;
        } else {
          rs.push(data[p]);
          gs.push(data[p + 1]);
          bs.push(data[p + 2]);
        }
      }
    }

    const alreadyHasTransparentSky = (topSamples > 0 && (topTransparent / topSamples) > 0.72);

    if (alreadyHasTransparentSky) {
      for (let i = 0; i < total; i++) {
        if (data[i * 4 + 3] < 12) skyMask[i] = 1;
      }
    } else if (rs.length > 10) {
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      const mid = rs.length >> 1;
      const skyR = rs[mid], skyG = gs[mid], skyB = bs[mid];

      // 2. Flood-Fill מראש התמונה (y=0) — גולש אופקית רק בתמונת 360° בודדת
      const queue = new Int32Array(total);
      let qHead = 0, qTail = 0;
      const threshSq = 38 * 38;

      for (let x = 0; x < w; x++) {
        const p = x * 4;
        const dr = data[p] - skyR, dg = data[p + 1] - skyG, db = data[p + 2] - skyB;
        if (dr * dr + dg * dg + db * db <= threshSq) {
          skyMask[x] = 1;
          queue[qTail++] = x;
        }
      }

      while (qHead < qTail) {
        const idx = queue[qHead++];
        const y = (idx / w) | 0;
        const x = idx - y * w;

        const nLeft  = isPanelTile ? (x > 0 ? idx - 1 : -1) : (y * w + (x === 0 ? w - 1 : x - 1));
        const nRight = isPanelTile ? (x < w - 1 ? idx + 1 : -1) : (y * w + (x === w - 1 ? 0 : x + 1));
        const nUp    = y > 0 ? idx - w : -1;
        const nDown  = y < maxSkyRow ? idx + w : -1;

        const neighbors = [nLeft, nRight, nUp, nDown];
        for (let k = 0; k < 4; k++) {
          const ni = neighbors[k];
          if (ni < 0 || skyMask[ni]) continue;
          const p = ni * 4;
          const dr = data[p] - skyR, dg = data[p + 1] - skyG, db = data[p + 2] - skyB;
          if (dr * dr + dg * dg + db * db <= threshSq) {
            skyMask[ni] = 1;
            queue[qTail++] = ni;
          }
        }
      }

      for (let i = 0; i < total; i++) {
        if (skyMask[i]) data[i * 4 + 3] = 0;
      }

      // 3. אנטי-אליאסינג טבעי וניקוי זליגת כחול מקצות הבניינים/עצים/רכסים
      const borderMaxY = Math.min(h - 1, maxSkyRow + 3);
      for (let y = 1; y < borderMaxY; y++) {
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          if (skyMask[idx]) continue;

          const xL = x === 0 ? (isPanelTile ? 0 : w - 1) : x - 1;
          const xR = x === w - 1 ? (isPanelTile ? w - 1 : 0) : x + 1;
          const nearSky1 = skyMask[idx - w] || skyMask[idx + w] || skyMask[rowOff + xL] || skyMask[rowOff + xR];
          const nearSky2 = !nearSky1 && (
            (y >= 2 && skyMask[idx - 2 * w]) ||
            skyMask[rowOff - w + xL] || skyMask[rowOff - w + xR]
          );

          if (!nearSky1 && !nearSky2) continue;

          const p = idx * 4;
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const d = Math.hypot(r - skyR, g - skyG, b - skyB);

          if (nearSky1 && d < 76) {
            const t = Math.max(0, Math.min(1, (d - 34) / 42));
            data[p + 3] = Math.round(data[p + 3] * t);
          }

          if (b > r + 6 && b > g + 2) {
            const spill = nearSky1 ? 0.82 : 0.45;
            const targetB = Math.max(r, g) + 3;
            data[p + 2] = Math.round(b * (1 - spill) + Math.min(b, targetB) * spill);
          }
        }
      }
    }

    // 4. הרחבת צבע שוליים (3-Ring RGB Bleed) אל פיקסלי השמיים השקופים — מונע פס כחול בקו האופק
    const validRgb = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      if (!skyMask[i] && data[i * 4 + 3] > 60) validRgb[i] = 1;
    }
    const bleedMaxY = Math.min(h - 1, maxSkyRow + 3);
    for (let pass = 0; pass < 3; pass++) {
      const nextValid = new Uint8Array(validRgb);
      for (let y = 1; y < bleedMaxY; y++) {
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          if (validRgb[idx]) continue;

          const xL = x === 0 ? (isPanelTile ? 0 : w - 1) : x - 1;
          const xR = x === w - 1 ? (isPanelTile ? w - 1 : 0) : x + 1;
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          const nbs = [
            idx + w, idx - w, rowOff + xL, rowOff + xR,
            rowOff + w + xL, rowOff + w + xR
          ];
          for (let k = 0; k < nbs.length; k++) {
            const ni = nbs[k];
            if (ni >= 0 && ni < total && validRgb[ni]) {
              const np = ni * 4;
              sr += data[np];
              sg += data[np + 1];
              sb += data[np + 2];
              cnt++;
            }
          }
          if (cnt > 0) {
            const p = idx * 4;
            data[p]     = (sr / cnt) | 0;
            data[p + 1] = (sg / cnt) | 0;
            data[p + 2] = (sb / cnt) | 0;
            nextValid[idx] = 1;
          }
        }
      }
      validRgb.set(nextValid);
    }

    // 5. חידוד צילום עדין (Unsharp Mask 3x3) על הקרקע האטומה בלבד
    const sharpCopy = new Uint8ClampedArray(data);
    const sharpAmt = 0.24;
    for (let y = 1; y < h - 1; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        if (skyMask[idx]) continue;
        const p = idx * 4;
        if (sharpCopy[p + 3] < 245) continue;

        const xL = x === 0 ? (isPanelTile ? 0 : w - 1) : x - 1;
        const xR = x === w - 1 ? (isPanelTile ? w - 1 : 0) : x + 1;
        const iU = idx - w, iD = idx + w, iL = rowOff + xL, iR = rowOff + xR;
        if (skyMask[iU] || skyMask[iD] || skyMask[iL] || skyMask[iR]) continue;

        const pU = iU * 4, pD = iD * 4, pL = iL * 4, pR = iR * 4;
        for (let c = 0; c < 3; c++) {
          const avg = (sharpCopy[pU + c] + sharpCopy[pD + c] + sharpCopy[pL + c] + sharpCopy[pR + c]) * 0.25;
          const v = sharpCopy[p + c] + (sharpCopy[p + c] - avg) * sharpAmt;
          data[p + c] = v < 0 ? 0 : (v > 255 ? 255 : v | 0);
        }
      }
    }

    // 6. איחוי עדין של תפר ה-360° (רק לתמונת 360° בודדת; פאנלים חתוכים כבר רציפים ב-100%)
    if (!isPanelTile) {
      const blendW = Math.max(6, Math.min(24, Math.round(w * 0.016)));
      const seamCopy = new Uint8ClampedArray(data);
      for (let y = 0; y < h; y++) {
        const rowOff = y * w;
        for (let i = 0; i < blendW; i++) {
          const t = 0.5 * (1.0 - i / blendW);
          const pL = (rowOff + i) * 4;
          const pR = (rowOff + (w - 1 - i)) * 4;
          const aL = seamCopy[pL + 3], aR = seamCopy[pR + 3];
          if (aL > 200 && aR > 200) {
            for (let c = 0; c < 3; c++) {
              data[pL + c] = Math.round(seamCopy[pL + c] * (1 - t) + seamCopy[pR + c] * t);
              data[pR + c] = Math.round(seamCopy[pR + c] * (1 - t) + seamCopy[pL + c] * t);
            }
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = isPanelTile ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return { texture: tex, texW: w, texH: h, useGpuSkyKey: false };
  } catch (err) {
    // גיבוי אוטומטי בפתיחה ישירה מ-file://
    const tex = new THREE.Texture(img);
    tex.wrapS = isPanelTile ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return { texture: tex, texW: srcW, texH: srcH, useGpuSkyKey: true };
  }
}

function applyActivePhotoLandscapeUniforms(entry) {
  if (!entry) return;

  if (entry.type === "multi") {
    ensureMultiPanelRig(entry.panelCfg);
    if (!photoMultiPanelGroup) return;
    photoMultiPanelGroup.rotation.y = (entry.azOffsetDeg || 0) * DEG_TO_RAD;

    const maxAnisoNow = (typeof threeRenderer !== "undefined" && threeRenderer && threeRenderer.capabilities)
      ? Math.min(16, threeRenderer.capabilities.getMaxAnisotropy() || 4)
      : 0;
    photoMultiPanelMeshes.forEach(item => {
      const m = item.mat;
      const texInfo = item.isGround ? entry.groundTexture : entry.sideTextures[item.idx];
      if (texInfo && texInfo.texture) {
        if (maxAnisoNow > 0 && texInfo.texture.anisotropy < maxAnisoNow) {
          texInfo.texture.anisotropy = maxAnisoNow;
          texInfo.texture.needsUpdate = true;
        }
        m.uniforms.uMap.value = texInfo.texture;
        m.uniforms.uTexelSize.value.set(1.0 / (texInfo.texW || 1024), 1.0 / (texInfo.texH || 1024));
        m.uniforms.uGpuSkyKey.value = texInfo.useGpuSkyKey ? 1.0 : 0.0;
        item.mesh.visible = true;
      } else {
        item.mesh.visible = false;
      }
      m.uniforms.uIsCity.value = entry.isCity ? 1.0 : 0.0;
      m.uniforms.uIsCoast.value = entry.isCoast ? 1.0 : 0.0;
      if (entry.skyKey && entry.skyKey.length === 3) {
        m.uniforms.uSkyKeyRgb.value.set(entry.skyKey[0], entry.skyKey[1], entry.skyKey[2]);
      }
    });
    photoMultiPanelAppliedEntry = entry;
    return;
  }

  ensurePhotoLandscapeSphere();
  if (!photoLandscapeMat || !photoLandscapeSphere || !entry.texture) return;

  photoLandscapeMat.uniforms.uMap.value = entry.texture;
  photoLandscapeMat.uniforms.uTexelSize.value.set(1.0 / (entry.texW || 1376), 1.0 / (entry.texH || 768));
  photoLandscapeMat.uniforms.uIsCity.value = entry.isCity ? 1.0 : 0.0;
  photoLandscapeMat.uniforms.uIsCoast.value = entry.isCoast ? 1.0 : 0.0;
  photoLandscapeMat.uniforms.uGpuSkyKey.value = entry.useGpuSkyKey ? 1.0 : 0.0;
  if (entry.skyKey && entry.skyKey.length === 3) {
    photoLandscapeMat.uniforms.uSkyKeyRgb.value.set(entry.skyKey[0], entry.skyKey[1], entry.skyKey[2]);
  }
  photoLandscapeSphere.rotation.y = (entry.azOffsetDeg || 0) * DEG_TO_RAD;
}

// טעינה מקבילית של נוף HD רב-פאנלים (side_0..side_{N-1} + ground)
function loadMultiPanelPhotoLandscape(mode, cfg) {
  const pCfg = cfg.panels;
  const count = Math.max(4, Math.min(16, pCfg.count || 8));
  const ext = pCfg.ext || ".webp";
  const dir = (pCfg.dir || cfg.base).replace(/\/+$/, "");

  const entry = {
    type: "multi",
    status: "loading",
    panelCfg: pCfg,
    sideTextures: new Array(count).fill(null),
    groundTexture: null,
    skyKey: cfg.skyKey,
    isCity: cfg.isCity,
    isCoast: cfg.isCoast,
    azOffsetDeg: cfg.azOffsetDeg
  };
  photoLandscapeCache[mode] = entry;
  setLandscapeStatusMessage(`טוען נוף HD (${count} פאנלים): ${cfg.label}...`, false);

  let loadedCount = 0;
  let failedCount = 0;
  const totalFiles = count + 1;

  const onStepDone = () => {
    if (loadedCount > 0 && entry.status !== "ready") {
      entry.status = "ready";
    }
    if (photoLandscapeMode === mode) {
      applyActivePhotoLandscapeUniforms(entry);
      if (loadedCount + failedCount < totalFiles) {
        setLandscapeStatusMessage(`טוען נוף HD (${loadedCount}/${totalFiles}): ${cfg.label}...`, false);
      } else if (loadedCount === 0) {
        // גיבוי אוטומטי: אם תיקיית ה-HD עדיין לא נוצרה, נסה לטעון תמונה בודדת
        delete photoLandscapeCache[mode];
        loadSinglePhotoLandscapeFallback(mode, cfg);
        return;
      } else {
        setLandscapeStatusMessage("");
      }
    }
  };

  // טעינת כיפת קרקע (ground)
  const gImg = new Image();
  gImg.crossOrigin = "anonymous";
  gImg.onload = () => {
    const maxAniso = (typeof threeRenderer !== "undefined" && threeRenderer && threeRenderer.capabilities)
      ? Math.min(16, threeRenderer.capabilities.getMaxAnisotropy() || 4) : 4;
    const tex = new THREE.Texture(gImg);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    entry.groundTexture = { texture: tex, texW: gImg.naturalWidth || 2048, texH: gImg.naturalHeight || 512, useGpuSkyKey: false };
    loadedCount++;
    onStepDone();
  };
  gImg.onerror = () => { failedCount++; onStepDone(); };
  gImg.src = `${dir}/ground${ext}`;

  // טעינת כל הפאנלים הצדדיים במקביל
  for (let i = 0; i < count; i++) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      entry.sideTextures[i] = buildProcessedLandscapeTexture(img, cfg, true);
      loadedCount++;
      onStepDone();
    };
    img.onerror = () => { failedCount++; onStepDone(); };
    img.src = `${dir}/side_${i}${ext}`;
  }
}

function loadLocalPhotoLandscape(mode) {
  const cfg = PHOTO_LANDSCAPES_CONFIG[mode];
  if (!cfg) return;

  const existing = photoLandscapeCache[mode];
  if (existing && existing.status === "ready") {
    applyActivePhotoLandscapeUniforms(existing);
    setLandscapeStatusMessage("");
    return;
  }
  if (existing && existing.status === "loading") return;

  // אם הוגדרה תיקיית פאנלים HD עבור נוף זה — טוען ישירות במצב רב-פאנלים (ללא 404 מיותרים)
  if (cfg.panels && cfg.panels.dir) {
    loadMultiPanelPhotoLandscape(mode, cfg);
    return;
  }

  loadSinglePhotoLandscapeFallback(mode, cfg);
}

function loadSinglePhotoLandscapeFallback(mode, cfg) {
  photoLandscapeCache[mode] = { type: "single", status: "loading" };
  setLandscapeStatusMessage(`טוען נוף: ${cfg.label}...`, false);

  let extIdx = 0;
  const tryNextExt = () => {
    if (extIdx >= LANDSCAPE_EXT_ORDER.length) {
      photoLandscapeCache[mode] = { type: "single", status: "error" };
      if (photoLandscapeMode === mode) {
        setLandscapeStatusMessage(`לא נמצא קובץ תמונה בתיקייה (${cfg.base}.jpg / .png). ודא שהתמונה נשמרה בתיקיית landscapes.`, true);
      }
      return;
    }

    const url = cfg.base + LANDSCAPE_EXT_ORDER[extIdx++];
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const built = buildProcessedLandscapeTexture(img, cfg, false);
      const entry = {
        type: "single",
        status: "ready",
        texture: built.texture,
        texW: built.texW,
        texH: built.texH,
        useGpuSkyKey: built.useGpuSkyKey,
        skyKey: cfg.skyKey,
        isCity: cfg.isCity,
        isCoast: cfg.isCoast,
        azOffsetDeg: cfg.azOffsetDeg
      };
      photoLandscapeCache[mode] = entry;
      if (photoLandscapeMode === mode) {
        applyActivePhotoLandscapeUniforms(entry);
        setLandscapeStatusMessage("");
      }
    };
    img.onerror = () => tryNextExt();
    img.src = url;
  };

  tryNextExt();
}

function selectPhotoLandscapeMode(mode, persist = true) {
  const cleanMode = mode || "clean";
  photoLandscapeMode = cleanMode;

  if (typeof activeLandscapeMode !== "undefined") {
    activeLandscapeMode = cleanMode;
  }

  const sel = document.getElementById("selectHorizonLandscape");
  if (sel && sel.value !== cleanMode) {
    const hasOpt = Array.from(sel.options).some(o => o.value === cleanMode);
    if (hasOpt) sel.value = cleanMode;
  }

  if (persist && cleanMode !== "custom") {
    try { localStorage.setItem(LANDSCAPE_STORAGE_KEY, cleanMode); } catch (e) {}
  }

  if (cleanMode === "clean") {
    setLandscapeStatusMessage("");
    if (photoLandscapeSphere) photoLandscapeSphere.visible = false;
    if (photoMultiPanelGroup) photoMultiPanelGroup.visible = false;
    if (typeof groundElevationDeg === "number" && groundElevationDeg < -5 && (typeof showGroundHorizon === "undefined" || showGroundHorizon)) {
      groundElevationDeg = -2;
    }
    return;
  }

  if (cleanMode === "custom") {
    const customEntry = photoLandscapeCache.custom;
    if (customEntry && customEntry.status === "ready") {
      applyActivePhotoLandscapeUniforms(customEntry);
      setLandscapeStatusMessage("");
    }
    return;
  }

  loadLocalPhotoLandscape(cleanMode);
}

function handleCustomLandscapeUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  setLandscapeStatusMessage(`מעבד תמונת אופק: ${file.name}...`, false);

  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const cfg = { label: file.name, isCity: false, isCoast: false, azOffsetDeg: 0, skyKey: [0.55, 0.77, 0.92] };
      const built = buildProcessedLandscapeTexture(img, cfg, false);
      if (photoLandscapeCache.custom && photoLandscapeCache.custom.texture) {
        photoLandscapeCache.custom.texture.dispose();
      }
      photoLandscapeCache.custom = {
        type: "single",
        status: "ready",
        texture: built.texture,
        texW: built.texW,
        texH: built.texH,
        useGpuSkyKey: built.useGpuSkyKey,
        skyKey: cfg.skyKey,
        isCity: false,
        isCoast: false,
        azOffsetDeg: 0
      };

      const sel = document.getElementById("selectHorizonLandscape");
      if (sel) {
        let opt = Array.from(sel.options).find(o => o.value === "custom");
        if (!opt) {
          opt = document.createElement("option");
          opt.value = "custom";
          sel.appendChild(opt);
        }
        opt.textContent = `🖼️ מותאם אישית (${file.name.slice(0, 18)})`;
        sel.value = "custom";
      }

      selectPhotoLandscapeMode("custom", false);
    };
    img.onerror = () => setLandscapeStatusMessage("לא ניתן היה לקרוא את קובץ התמונה שנבחר.", true);
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function updateLandscapeMaterialLighting(mat, zoomT, dayFactor, twilightFactor, lowSunFactor, moonGlow, bortleGlow, sunLocalDir) {
  if (!mat || !mat.uniforms) return;
  mat.uniforms.uZoomFactor.value = zoomT;
  mat.uniforms.uDayFactor.value = dayFactor;
  mat.uniforms.uTwilightFactor.value = twilightFactor;
  mat.uniforms.uLowSunFactor.value = lowSunFactor;
  mat.uniforms.uMoonGlow.value = moonGlow;
  mat.uniforms.uBortleGlow.value = bortleGlow;
  if (sunLocalDir) {
    mat.uniforms.uSunLocalDir.value.copy(sunLocalDir);
  }
}

function updateHorizonLandscapes3D(sunAltRad, eclipseDark, sunLocalDir, moonSkyGlow) {
  if (!groundHorizonGroup) return;
  ensurePhotoLandscapeSphere();

  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;
  const ready = isPhotoLandscapeActiveAndReady();
  const visible = Boolean(isGroundMode && gndOn && ready);
  const entry = visible ? photoLandscapeCache[photoLandscapeMode] : null;
  const isMulti = Boolean(entry && entry.type === "multi");

  if (photoLandscapeSphere) {
    photoLandscapeSphere.visible = visible && !isMulti;
  }
  if (photoMultiPanelGroup) {
    photoMultiPanelGroup.visible = visible && isMulti;
  }

  // מסתיר את גלילי הצללית הישנים כשהפנורמה הצילומית פעילה כדי למנוע חפיפה
  if (visible && typeof horizonLandscapeMeshes !== "undefined" && horizonLandscapeMeshes) {
    Object.keys(horizonLandscapeMeshes).forEach(k => {
      if (horizonLandscapeMeshes[k]) horizonLandscapeMeshes[k].visible = false;
    });
  }

  if (!visible || !entry) return;

  const fovNow = (typeof threeCamera !== "undefined" && threeCamera) ? threeCamera.fov : 60;
  const zoomT = Math.max(0.0, Math.min(1.0, Math.log2(55.0 / Math.max(4.0, fovNow)) / 3.0));

  const sunAltDeg = sunAltRad * RAD_TO_DEG;
  const rawDay = atmoOn ? Math.max(0, Math.min(1, (sunAltDeg + 7.5) / 18.0)) : 0.48;
  const dayFactor = rawDay * (1.0 - (eclipseDark || 0) * 0.80);
  const twilightFactor = atmoOn
    ? Math.max(0, Math.min(1, 1.0 - Math.abs(sunAltDeg + 1.5) / 9.5)) * (1.0 - (eclipseDark || 0) * 0.45)
    : 0.0;
  const lowSunFactor = atmoOn
    ? Math.max(0, Math.min(1, 1.0 - Math.abs(sunAltDeg - 2.5) / 11.5)) * (1.0 - (eclipseDark || 0) * 0.5)
    : 0.0;
  const moonGlow = atmoOn ? (moonSkyGlow || 0) : 0.0;
  const bortleGlow = (typeof getBortleSkyGlowFactor === "function") ? getBortleSkyGlowFactor() : 0.35;

  if (isMulti) {
    ensureMultiPanelRig(entry.panelCfg);
    if (photoMultiPanelAppliedEntry !== entry) {
      applyActivePhotoLandscapeUniforms(entry);
    }
    if (photoMultiPanelGroup) photoMultiPanelGroup.visible = true;
    for (let i = 0; i < photoMultiPanelMeshes.length; i++) {
      updateLandscapeMaterialLighting(
        photoMultiPanelMeshes[i].mat,
        zoomT, dayFactor, twilightFactor, lowSunFactor, moonGlow, bortleGlow, sunLocalDir
      );
    }
  } else if (photoLandscapeMat) {
    if (photoLandscapeMat.uniforms.uMap.value !== entry.texture) {
      applyActivePhotoLandscapeUniforms(entry);
    }
    updateLandscapeMaterialLighting(
      photoLandscapeMat,
      zoomT, dayFactor, twilightFactor, lowSunFactor, moonGlow, bortleGlow, sunLocalDir
    );
  }
}

function resetHorizonLandscapesForSpaceMode() {
  if (photoLandscapeSphere) photoLandscapeSphere.visible = false;
  if (photoMultiPanelGroup) photoMultiPanelGroup.visible = false;
}

function initHorizonLandscapesUI() {
  if (photoLandscapeUiReady) return;
  photoLandscapeUiReady = true;

  const sel = document.getElementById("selectHorizonLandscape");
  if (sel) {
    sel.addEventListener("change", (e) => {
      selectPhotoLandscapeMode(e.target.value, true);
    });
  }

  const btnUp = document.getElementById("btnUploadCustomLandscape");
  const inpUp = document.getElementById("inputCustomLandscapeFile");
  if (btnUp && inpUp) {
    btnUp.addEventListener("click", (e) => {
      e.stopPropagation();
      inpUp.click();
    });
    inpUp.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleCustomLandscapeUpload(f);
      inpUp.value = "";
    });
  }

  // שחזור הבחירה האחרונה של המשתמש (אם בחר נוף אופק בעבר)
  try {
    const saved = localStorage.getItem(LANDSCAPE_STORAGE_KEY);
    if (saved && (saved === "clean" || PHOTO_LANDSCAPES_CONFIG[saved])) {
      selectPhotoLandscapeMode(saved, false);
    }
  } catch (e) {}
}
