/* =========================================================================
   horizon-landscapes.js — מנוע נופי אופק פנורמיים 360° (בסגנון סטלריום)
   • טעינה מקומית מתיקיית landscapes/ (תומך אוטומטית ב-.jpg / .jpeg / .png / .webp)
   • הסרת שמיים אוטומטית (Flood-Fill + ריכוך שוליים + ניקוי הילה כחולה + איחוי תפר 360°)
   • גיבוי שיידר GPU להסרת שמיים גם בפתיחה ישירה מ-file:// ללא שרת מקומי
   • תאורת יום, דמדומים כיווניים לפי מיקום השמש, ליקוי חמה, אור ירח ואורות עיר בלילה
   • טעינת תמונת אופק 360° מותאמת אישית מהמחשב
   ========================================================================= */

const PHOTO_LANDSCAPES_CONFIG = {
  negev:     { label: "מצפה רמון — שפת המכתש", base: "landscapes/negev",     azOffsetDeg: 0, isCity: false, skyKey: [0.54, 0.75, 0.92] },
  coast:     { label: "חוף הים התיכון (מערב)",  base: "landscapes/coast",     azOffsetDeg: 0, isCity: false, skyKey: [0.59, 0.78, 0.91] },
  jerusalem: { label: "הרי ירושלים וטרסות",     base: "landscapes/jerusalem", azOffsetDeg: 0, isCity: false, skyKey: [0.50, 0.74, 0.92] },
  galilee:   { label: "גליל עליון ואחו ירוק",   base: "landscapes/galilee",   azOffsetDeg: 0, isCity: false, skyKey: [0.53, 0.76, 0.91] },
  city:      { label: "גג עירוני — גוש דן",     base: "landscapes/city",      azOffsetDeg: 0, isCity: true,  skyKey: [0.58, 0.79, 0.93] }
};

const LANDSCAPE_EXT_ORDER = [".jpg", ".jpeg", ".png", ".webp"];
const LANDSCAPE_STORAGE_KEY = "solarSimHorizonLandscapeMode";

let photoLandscapeMode = "clean";
let photoLandscapeSphere = null;
let photoLandscapeMat = null;
let photoLandscapeCache = {}; // mode -> { status: "loading"|"ready"|"error", texture, useGpuSkyKey, skyKey, isCity, azOffsetDeg }
let photoLandscapeUiReady = false;

function getMinGroundElevationDeg() {
  if (typeof showGroundHorizon !== "undefined" && !showGroundHorizon) return -89;
  return isPhotoLandscapeActiveAndReady() ? -38 : -5;
}

function isPhotoLandscapeActiveAndReady() {
  if (!photoLandscapeMode || photoLandscapeMode === "clean") return false;
  const entry = photoLandscapeCache[photoLandscapeMode];
  return Boolean(entry && entry.status === "ready" && entry.texture);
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

function ensurePhotoLandscapeSphere() {
  if (photoLandscapeSphere || !groundHorizonGroup) return photoLandscapeSphere;

  // כדור 360° הפוך פנימה (scale -1 בציר X מבטל מראת ימין-שמאל ושם את u=0.5 במערב 270°)
  const geo = new THREE.SphereGeometry(4.86, 72, 40);
  geo.scale(-1, 1, 1);

  photoLandscapeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.FrontSide,
    uniforms: {
      uMap:            { value: null },
      uDayFactor:      { value: 1.0 },
      uTwilightFactor: { value: 0.0 },
      uMoonGlow:       { value: 0.0 },
      uBortleGlow:     { value: 0.35 },
      uSunLocalDir:    { value: new THREE.Vector3(0, 1, 0) },
      uIsCity:         { value: 0.0 },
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
      uniform float uDayFactor;
      uniform float uTwilightFactor;
      uniform float uMoonGlow;
      uniform float uBortleGlow;
      uniform vec3 uSunLocalDir;
      uniform float uIsCity;
      uniform float uGpuSkyKey;
      uniform vec3 uSkyKeyRgb;
      varying vec2 vUv;
      varying vec3 vLocalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a;

        // גיבוי GPU להסרת שמיים (בפתיחה ישירה מ-file:// בלי שרת מקומי)
        if (uGpuSkyKey > 0.5) {
          if (vUv.y > 0.56) discard;
          if (vUv.y > 0.44) {
            float dSky = distance(tex.rgb, uSkyKeyRgb);
            float skyMask = smoothstep(0.11, 0.24, dSky);
            // הגנה מפני אכילת הים הכחול מתחת לקו האופק
            float belowSea = 1.0 - smoothstep(0.475, 0.505, vUv.y);
            alpha *= max(skyMask, belowSea);
          }
        }

        if (alpha < 0.015) discard;

        vec3 baseCol = tex.rgb;
        float nightAmt = clamp(1.0 - uDayFactor, 0.0, 1.0);

        // כיווניות תאורה בשקיעה/זריחה (צלע ההרים הפונה לשמש מקבלת גוון זהוב-כתום חם)
        vec3 dir = normalize(vLocalDir);
        vec3 sunDir = normalize(uSunLocalDir);
        float sunFacing = clamp(dot(normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5)), normalize(vec3(sunDir.x, 0.0, sunDir.z) + vec3(1e-5))), -1.0, 1.0);
        float sunSide = 0.5 + 0.5 * sunFacing;

        // עמעום טבעי ללילה (כולל תרומת אור ירח וזיהום אור עירוני)
        float minNightLight = 0.065 + uMoonGlow * 0.14 + uBortleGlow * 0.055;
        vec3 nightTint = mix(vec3(0.58, 0.68, 0.90), vec3(0.88, 0.84, 0.76), uBortleGlow * 0.65);
        vec3 dayTint = vec3(1.0);
        vec3 twiTint = mix(vec3(0.72, 0.64, 0.78), vec3(1.18, 0.78, 0.52), sunSide);

        float lumScale = mix(minNightLight, 1.0, pow(uDayFactor, 0.85));
        vec3 litCol = baseCol * lumScale * mix(nightTint, dayTint, uDayFactor);
        litCol = mix(litCol, baseCol * (0.28 + 0.55 * sunSide) * twiTint, uTwilightFactor * 0.68);

        // רמז עדין לאובך אופק ליד קו הרקיע (אינטגרציה טבעית עם השמיים)
        float nearHorizon = exp(-abs(dir.y) * 14.0);
        vec3 horizonTint = mix(vec3(0.03, 0.05, 0.11), vec3(0.45, 0.58, 0.76), uDayFactor);
        horizonTint = mix(horizonTint, vec3(0.75, 0.36, 0.15), uTwilightFactor * sunSide * 0.75);
        litCol = mix(litCol, horizonTint, nearHorizon * (0.12 + 0.14 * uTwilightFactor));

        // בנוף גג עירוני: אורות חלונות ובניינים חמימים שנדלקים בלילה על קו הרקיע
        if (uIsCity > 0.5 && nightAmt > 0.12 && vUv.y > 0.415 && vUv.y < 0.515) {
          float bldBand = smoothstep(0.415, 0.435, vUv.y) * (1.0 - smoothstep(0.495, 0.515, vUv.y));
          vec2 winGrid = vUv * vec2(540.0, 230.0);
          vec2 cell = floor(winGrid);
          vec2 f = fract(winGrid);
          float rnd = hash21(cell);
          float inPane = step(0.24, f.x) * step(f.x, 0.76) * step(0.26, f.y) * step(f.y, 0.74);
          float baseLuma = dot(baseCol, vec3(0.299, 0.587, 0.114));
          // מאיר חלונות רק על אזורי בניינים ומגדלים (לא על כתמים כהים לגמרי)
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

  photoLandscapeSphere = new THREE.Mesh(geo, photoLandscapeMat);
  photoLandscapeSphere.renderOrder = 6;
  photoLandscapeSphere.frustumCulled = false;
  photoLandscapeSphere.visible = false;
  groundHorizonGroup.add(photoLandscapeSphere);
  return photoLandscapeSphere;
}

// עיבוד תמונת 360° בדפדפן: הסרת שמיים ב-Flood-Fill + ריכוך שוליים + ניקוי הילה כחולה + איחוי תפר 360°
function buildProcessedLandscapeTexture(img, cfg) {
  const maxW = 1536;
  const srcW = img.naturalWidth || img.width || 1024;
  const srcH = img.naturalHeight || img.height || 512;
  const scale = srcW > maxW ? (maxW / srcW) : 1.0;
  const w = Math.max(64, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);

  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 1. בדיקה אם לתמונה כבר יש שמיים שקופים (למשל PNG ממאגר חיצוני)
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

    if (!alreadyHasTransparentSky && rs.length > 10) {
      rs.sort((a, b) => a - b);
      gs.sort((a, b) => a - b);
      bs.sort((a, b) => a - b);
      const mid = rs.length >> 1;
      const skyR = rs[mid], skyG = gs[mid], skyB = bs[mid];

      // 2. Flood-Fill מראש התמונה (y=0) עם גלישה אופקית 360° — מגן לחלוטין על הים והמגדלים
      const total = w * h;
      const skyMask = new Uint8Array(total);
      const queue = new Int32Array(total);
      let qHead = 0, qTail = 0;

      const maxSkyRow = Math.floor(h * 0.62);
      const threshSq = 36 * 36;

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

        // 4 שכנים עם חיבור אופקי מעגלי
        const nLeft  = y * w + (x === 0 ? w - 1 : x - 1);
        const nRight = y * w + (x === w - 1 ? 0 : x + 1);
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

      // איפוס אלפא לכל פיקסלי השמיים
      for (let i = 0; i < total; i++) {
        if (skyMask[i]) data[i * 4 + 3] = 0;
      }

      // 3. ריכוך אנטי-אליאסינג וניקוי הילה כחולה בקו המגע שבין עצים/הרים/בניינים לשמיים (טבעת של 2px)
      const borderMaxY = Math.min(h - 1, maxSkyRow + 2);
      for (let y = 1; y < borderMaxY; y++) {
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x;
          if (skyMask[idx]) continue;

          const xL = x === 0 ? w - 1 : x - 1;
          const xR = x === w - 1 ? 0 : x + 1;
          const nearSky1 = skyMask[idx - w] || skyMask[idx + w] || skyMask[rowOff + xL] || skyMask[rowOff + xR];
          const nearSky2 = !nearSky1 && (
            (y >= 2 && skyMask[idx - 2 * w]) ||
            skyMask[rowOff - w + xL] || skyMask[rowOff - w + xR]
          );

          if (!nearSky1 && !nearSky2) continue;

          const p = idx * 4;
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const d = Math.hypot(r - skyR, g - skyG, b - skyB);

          if (nearSky1 && d < 74) {
            const t = Math.max(0, Math.min(1, (d - 32) / 42));
            data[p + 3] = Math.round(data[p + 3] * t);
          }

          // ניקוי זליגת כחול-שמיים משולי עצים ובניינים כדי שלא יזהרו בכחול בלילה
          if (b > r + 10 && b > g + 4) {
            const spill = nearSky1 ? 0.72 : 0.38;
            const targetB = Math.max(r, g) + 6;
            data[p + 2] = Math.round(b * (1 - spill) + Math.min(b, targetB) * spill);
          }
        }
      }
    }

    // 4. איחוי עדין של תפר ה-360° בין קצה שמאל (x=0) לקצה ימין (x=w-1)
    const blendW = Math.max(8, Math.min(36, Math.round(w * 0.025)));
    const copy = new Uint8ClampedArray(data);
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      for (let i = 0; i < blendW; i++) {
        // משקל 0.5 ממש על התפר, דועך ל-0 במרחק blendW
        const t = 0.5 * (1.0 - i / blendW);
        const pL = (rowOff + i) * 4;
        const pR = (rowOff + (w - 1 - i)) * 4;
        const aL = copy[pL + 3], aR = copy[pR + 3];
        if (aL > 200 && aR > 200) {
          for (let c = 0; c < 3; c++) {
            data[pL + c] = Math.round(copy[pL + c] * (1 - t) + copy[pR + c] * t);
            data[pR + c] = Math.round(copy[pR + c] * (1 - t) + copy[pL + c] * t);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return { texture: tex, useGpuSkyKey: false };
  } catch (err) {
    // גיבוי אוטומטי אם הדף נפתח מ-file:// (SecurityError על getImageData)
    const tex = new THREE.Texture(img);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return { texture: tex, useGpuSkyKey: true };
  }
}

function applyActivePhotoLandscapeUniforms(entry) {
  ensurePhotoLandscapeSphere();
  if (!photoLandscapeMat || !photoLandscapeSphere || !entry || !entry.texture) return;

  photoLandscapeMat.uniforms.uMap.value = entry.texture;
  photoLandscapeMat.uniforms.uIsCity.value = entry.isCity ? 1.0 : 0.0;
  photoLandscapeMat.uniforms.uGpuSkyKey.value = entry.useGpuSkyKey ? 1.0 : 0.0;
  if (entry.skyKey && entry.skyKey.length === 3) {
    photoLandscapeMat.uniforms.uSkyKeyRgb.value.set(entry.skyKey[0], entry.skyKey[1], entry.skyKey[2]);
  }
  photoLandscapeSphere.rotation.y = (entry.azOffsetDeg || 0) * DEG_TO_RAD;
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

  photoLandscapeCache[mode] = { status: "loading" };
  setLandscapeStatusMessage(`טוען נוף: ${cfg.label}...`, false);

  let extIdx = 0;
  const tryNextExt = () => {
    if (extIdx >= LANDSCAPE_EXT_ORDER.length) {
      photoLandscapeCache[mode] = { status: "error" };
      if (photoLandscapeMode === mode) {
        setLandscapeStatusMessage(`לא נמצא קובץ תמונה בתיקייה (${cfg.base}.jpg / .png). ודא שהתמונה נשמרה בתיקיית landscapes.`, true);
      }
      return;
    }

    const url = cfg.base + LANDSCAPE_EXT_ORDER[extIdx++];
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const built = buildProcessedLandscapeTexture(img, cfg);
      const entry = {
        status: "ready",
        texture: built.texture,
        useGpuSkyKey: built.useGpuSkyKey,
        skyKey: cfg.skyKey,
        isCity: cfg.isCity,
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
      const cfg = { label: file.name, isCity: false, azOffsetDeg: 0, skyKey: [0.55, 0.77, 0.92] };
      const built = buildProcessedLandscapeTexture(img, cfg);
      if (photoLandscapeCache.custom && photoLandscapeCache.custom.texture) {
        photoLandscapeCache.custom.texture.dispose();
      }
      photoLandscapeCache.custom = {
        status: "ready",
        texture: built.texture,
        useGpuSkyKey: built.useGpuSkyKey,
        skyKey: cfg.skyKey,
        isCity: false,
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

function updateHorizonLandscapes3D(sunAltRad, eclipseDark, sunLocalDir, moonSkyGlow) {
  if (!groundHorizonGroup) return;
  ensurePhotoLandscapeSphere();

  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;
  const ready = isPhotoLandscapeActiveAndReady();
  const visible = Boolean(isGroundMode && gndOn && ready);

  if (photoLandscapeSphere) {
    photoLandscapeSphere.visible = visible;
  }

  // מסתיר את גלילי הצללית הישנים כשהפנורמה הצילומית פעילה כדי למנוע חפיפה
  if (visible && typeof horizonLandscapeMeshes !== "undefined" && horizonLandscapeMeshes) {
    Object.keys(horizonLandscapeMeshes).forEach(k => {
      if (horizonLandscapeMeshes[k]) horizonLandscapeMeshes[k].visible = false;
    });
  }

  if (!visible || !photoLandscapeMat) return;

  const entry = photoLandscapeCache[photoLandscapeMode];
  if (entry && photoLandscapeMat.uniforms.uMap.value !== entry.texture) {
    applyActivePhotoLandscapeUniforms(entry);
  }

  const sunAltDeg = sunAltRad * RAD_TO_DEG;
  const rawDay = atmoOn ? Math.max(0, Math.min(1, (sunAltDeg + 7.5) / 18.0)) : 0.48;
  const dayFactor = rawDay * (1.0 - (eclipseDark || 0) * 0.80);
  const twilightFactor = atmoOn
    ? Math.max(0, Math.min(1, 1.0 - Math.abs(sunAltDeg + 1.5) / 9.5)) * (1.0 - (eclipseDark || 0) * 0.45)
    : 0.0;

  photoLandscapeMat.uniforms.uDayFactor.value = dayFactor;
  photoLandscapeMat.uniforms.uTwilightFactor.value = twilightFactor;
  photoLandscapeMat.uniforms.uMoonGlow.value = atmoOn ? (moonSkyGlow || 0) : 0.0;
  photoLandscapeMat.uniforms.uBortleGlow.value = (typeof getBortleSkyGlowFactor === "function") ? getBortleSkyGlowFactor() : 0.35;
  if (sunLocalDir) {
    photoLandscapeMat.uniforms.uSunLocalDir.value.copy(sunLocalDir);
  }
}

function resetHorizonLandscapesForSpaceMode() {
  if (photoLandscapeSphere) photoLandscapeSphere.visible = false;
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
