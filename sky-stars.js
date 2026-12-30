/* =========================================================================
   sky-stars.js — גלגל המזלות, קטלוג 118,000 כוכבים, 88 קבוצות ו-Hover Tooltip
   ========================================================================= */

let realStarCatalogList = [];

/* גלגל המזלות האסטרונומי האמיתי (קואורדינטות J2000, בהירויות כוכבים, קווים דקים ומחיצות 30°) */
function buildZodiacSphere3D() {
  threeZodiacGroup = new THREE.Group();
  const zodiacRadius = 385;

  // המרת אורך ורוחב אקליפטיים (במעלות) לנקודה תלת-ממדית על כיפת השמיים
  const eclipticToVec3 = (lonDeg, latDeg, r = zodiacRadius) => {
    const lon = lonDeg * DEG_TO_RAD;
    const lat = latDeg * DEG_TO_RAD;
    return new THREE.Vector3(
      r * Math.cos(lat) * Math.cos(lon),
      r * Math.sin(lat),
      -r * Math.cos(lat) * Math.sin(lon)
    );
  };

  // 1. מישור המילקה + מסילות גבול עדינות של רצועת המזלות (±22°)
  const buildRing = (latDeg, color, opacity) => {
    const pts = [];
    for (let i = 0; i <= 180; i++) {
      pts.push(eclipticToVec3(i * 2, latDeg));
    }
    const ringMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(ringMat, "zodiacRing");
    const ringLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      ringMat
    );
    threeZodiacGroup.add(ringLine);
    registerOrbitLayer("zodiacGrid", ringLine);
  };
  buildRing(0, 0x38bdf8, 0.22);   // קו המילקה
  buildRing(22, 0x1e3a8a, 0.18);  // גבול עליון של הגלגל
  buildRing(-22, 0x1e3a8a, 0.18); // גבול תחתון של הגלגל

  // 2. סימון דק בין מזל למזל (מחיצות כל 30°)
  const dividerMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });
  if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(dividerMat, "zodiacDiv");
  for (let deg = 0; deg < 360; deg += 30) {
    const divPts = [];
    for (let lat = -22; lat <= 22; lat += 4) {
      divPts.push(eclipticToVec3(deg, lat));
    }
    const divLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(divPts),
      dividerMat
    );
    threeZodiacGroup.add(divLine);
    registerOrbitLayer("zodiacGrid", divLine);
  }

  // 3. קטלוג כוכבים אמיתי (Hipparcos — ~20,000 כוכבים עם מיקום J2000, בהירות וצבע B-V אמיתי)
  loadRealStarCatalog3D(threeZodiacGroup, zodiacRadius + 8);
  // 4. קווי כל 88 קבוצות הכוכבים הרשמיות (כולל 12 המזלות בדיוק J2000)
  loadConstellationLines3D(threeZodiacGroup, zodiacRadius + 8);
  if (typeof initChazalSky3D === "function") initChazalSky3D(threeZodiacGroup, zodiacRadius + 7);

  // תוויות 12 המשבצות העונתיות בראש המסגרת הצפונית (+22°), גדולות מעט ונעלמות עם קווי המזלות
  ZODIAC_SIGNS.forEach(sign => {
    const labelPos = eclipticToVec3(sign.deg + 15, 22);
    const labelSprite = createHebrewLabelSprite(`${sign.symbol} מזל ${sign.name}`, sign.season, false);
    labelSprite.position.copy(labelPos);
    labelSprite.scale.set(34, 13, 1);
    labelSprite.userData.pxHeight = 23; // מעט גדול יותר מהרגיל (18)
    threeZodiacGroup.add(labelSprite);
    threeSkyLabels.push(labelSprite);
    registerOrbitLayer("zodiacGrid", labelSprite);
  });

  // 5. כוכב הצפון (Polaris) במבט החלל — המרה מדויקת מקואורדינטות משווניות J2000 למישור המילקה
  const polRA = 37.9545 * DEG_TO_RAD;
  const polDec = 89.2641 * DEG_TO_RAD;
  const epsJ2000 = 23.439291 * DEG_TO_RAD;

  const polPos = new THREE.Vector3(
    Math.cos(polDec) * Math.cos(polRA),
    Math.sin(polDec),
    -Math.cos(polDec) * Math.sin(polRA)
  )
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), -epsJ2000)
    .multiplyScalar(zodiacRadius);

  spacePolarisGroup = new THREE.Group();
  spacePolarisGroup.position.copy(polPos);
  threeZodiacGroup.add(spacePolarisGroup);

  threeScene.add(threeZodiacGroup);
}

function bvToRgbColor(bv) {
  const t = Math.max(-0.4, Math.min(2.0, isNaN(bv) ? 0.6 : bv));
  let r = 1, g = 1, b = 1;
  if (t < 0.0) {
    r = 0.65 + 0.35 * ((t + 0.4) / 0.4);
    g = 0.78 + 0.22 * ((t + 0.4) / 0.4);
    b = 1.0;
  } else if (t < 0.4) {
    r = 1.0;
    g = 0.96 - 0.04 * (t / 0.4);
    b = 1.0 - 0.12 * (t / 0.4);
  } else if (t < 1.0) {
    r = 1.0;
    g = 0.92 - 0.20 * ((t - 0.4) / 0.6);
    b = 0.88 - 0.40 * ((t - 0.4) / 0.6);
  } else {
    r = 1.0;
    g = 0.72 - 0.28 * ((t - 1.0) / 1.0);
    b = 0.48 - 0.28 * ((t - 1.0) / 1.0);
  }
  return [r, g, b];
}

const HEBREW_STAR_NAMES = {
  // כוכבים בהירים בשמיים
  "Sirius": "סיריוס", "Canopus": "קנופוס", "Rigil Kentaurus": "אלפא קנטאורי",
  "Arcturus": "ארקטורוס", "Vega": "וגה", "Capella": "קאפלה",
  "Rigel": "ריגל", "Procyon": "פרוקיון", "Betelgeuse": "ביטלג'וז",
  "Altair": "אלטאיר", "Fomalhaut": "פומלהאוט", "Deneb": "דנב",
  "Polaris": "כוכב הצפון", "Alnilam": "אלנילם (חגורת אוריון)",
  "Alnitak": "אלניטק (חגורת אוריון)", "Mintaka": "מינטקה (חגורת אוריון)",

  // טלה
  "Hamal": "חמל (טלה)", "Sheratan": "שרטן (טלה)", "Mesarthim": "מסרתים (טלה)",
  // שור
  "Aldebaran": "אלדברן (שור)", "Elnath": "אלנת (שור)", "Alcyone": "אלקיונה (כימה / שור)",
  // תאומים
  "Pollux": "פולוקס (תאומים)", "Castor": "קסטור (תאומים)", "Alhena": "אלהנה (תאומים)",
  // סרטן
  "Acubens": "אקובנס (סרטן)", "Altarf": "אלטרף (סרטן)", "Asellus Australis": "אסלוס אוסטרליס (סרטן)",
  // אריה
  "Regulus": "רגולוס (אריה)", "Denebola": "דנבולה (אריה)", "Algieba": "אלג'יבה (אריה)", "Zosma": "זוסמה (אריה)",
  // בתולה
  "Spica": "ספיקה (בתולה)", "Vindemiatrix": "וינדמיאטריקס (בתולה)", "Porrima": "פורימה (בתולה)",
  // מאזניים
  "Zubeneschamali": "זובן אשמלי (מאזניים)", "Zubenelgenubi": "זובן אלג'נובי (מאזניים)",
  // עקרב
  "Antares": "אנטארס (עקרב)", "Shaula": "שאולה (עקרב)", "Sargas": "סרגס (עקרב)", "Dschubba": "דז'ובה (עקרב)",
  // קשת
  "Kaus Australis": "קאוס אוסטרליס (קשת)", "Nunki": "נונקי (קשת)", "Ascella": "אסלה (קשת)",
  // גדי
  "Deneb Algedi": "דנב אלג'די (גדי)", "Dabih": "דאביח (גדי)", "Algedi": "אלג'די (גדי)",
  // דלי
  "Sadalsuud": "סדאלסוד (דלי)", "Sadalmelik": "סדאלמליק (דלי)", "Skat": "סקאט (דלי)",
  // דגים
  "Alrescha": "אלרשה (דגים)", "Fumalsamakah": "פום אל-סמכה (דגים)"
};

function fetchJsonLocalFirst(localUrl, cdnUrl) {
  return fetch(localUrl)
    .then(r => {
      if (!r.ok) throw new Error(`Local HTTP ${r.status}`);
      return r.json();
    })
    .catch(() => fetch(cdnUrl).then(r => r.json()));
}

function loadRealStarCatalog3D(parentGroup, radius) {
  const starsLocal = "./stars/stars.8.json";
  const starsCdn = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/stars.8.json";
  const namesLocal = "./stars/starnames.json";
  const namesCdn = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/starnames.json";
  const epsJ2000 = 23.439291 * DEG_TO_RAD;
  const xAxis = new THREE.Vector3(1, 0, 0);

  Promise.all([
    fetchJsonLocalFirst(starsLocal, starsCdn),
    fetchJsonLocalFirst(namesLocal, namesCdn).catch(() => ({}))
  ])
    .then(([data, starNames]) => {
      if (!data || !Array.isArray(data.features)) return;
      const count = data.features.length;
      const positions = new Float32Array(count * 3);
      const posLow = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const alphas = new Float32Array(count);
      const mags = new Float32Array(count);
      const v = new THREE.Vector3();
      realStarCatalogList = [];

      for (let i = 0; i < count; i++) {
        const f = data.features[i];
        const [raDeg, decDeg] = f.geometry.coordinates;
        const mag = typeof f.properties.mag === "number" ? f.properties.mag : 6.5;
        const bv = parseFloat(f.properties.bv);

        const raRad = raDeg * DEG_TO_RAD;
        const decRad = decDeg * DEG_TO_RAD;

        v.set(
          Math.cos(decRad) * Math.cos(raRad),
          Math.sin(decRad),
          -Math.cos(decRad) * Math.sin(raRad)
        ).applyAxisAngle(xAxis, -epsJ2000);

        const unitDir = v.clone();
        v.multiplyScalar(radius);

        const pxHi = Math.fround(v.x), pyHi = Math.fround(v.y), pzHi = Math.fround(v.z);
        positions[i * 3] = pxHi;
        positions[i * 3 + 1] = pyHi;
        positions[i * 3 + 2] = pzHi;
        posLow[i * 3] = v.x - pxHi;
        posLow[i * 3 + 1] = v.y - pyHi;
        posLow[i * 3 + 2] = v.z - pzHi;

        const [r, g, b] = bvToRgbColor(bv);
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;

        const brightness = Math.max(0.08, Math.min(1.0, (8.2 - mag) / 9.6));
        sizes[i] = Math.max(1.5, Math.pow(brightness, 2.2) * 14.5);
        alphas[i] = Math.max(0.20, Math.pow(brightness, 0.85));
        mags[i] = mag;

        // שמירת מלוא הנתונים לכל כוכב (לזיהוי, מיקוד ופאנל המידע המורחב)
        const hipId = String(f.id || "");
        const info = starNames[hipId] || {};
        const engName = info.name || info.desig || (hipId ? `HIP ${hipId}` : "כוכב");
        const hebName = info.name && HEBREW_STAR_NAMES[info.name] ? HEBREW_STAR_NAMES[info.name] : null;
        const displayName = hebName ? `${hebName} (${info.name})` : engName;

        realStarCatalogList.push({
          dir: unitDir,
          mag,
          name: displayName,
          hebName,
          engName,
          hipId,
          desig: info.desig || "",
          con: info.c || "",
          raDeg,
          decDeg,
          bv: isNaN(bv) ? null : bv
        });
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aPosLow", new THREE.BufferAttribute(posLow, 3));
      geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
      geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
      geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
      geo.setAttribute("aMag", new THREE.BufferAttribute(mags, 1));

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uMagLimit: { value: 5.8 },
          uIsGround: { value: 0.0 },
          uZoomScale: { value: 1.0 },
          uLocalUp: { value: new THREE.Vector3(0, 1, 0) },
          uGroundMask: { value: 1.0 },
          uAtmoExt: { value: 0.85 },
          uTime: { value: 0.0 },
          uTwinkle: { value: 0.0 },
          uRefractActive: (typeof SKY_REFRACTION_UNIFORMS !== "undefined") ? SKY_REFRACTION_UNIFORMS.uSkyRefractActive : { value: 0.0 },
          uDeepZoomMode: { value: 0.0 },
          uRefCenterHi: { value: new THREE.Vector3(0, 0, 393) },
          uRefCenterLo: { value: new THREE.Vector3(0, 0, 0) },
          uRefEAz: { value: new THREE.Vector3(1, 0, 0) },
          uRefEAltTrue: { value: new THREE.Vector3(0, 1, 0) },
          uRefEAltApp: { value: new THREE.Vector3(0, 1, 0) },
          uRefCamRight: { value: new THREE.Vector3(1, 0, 0) },
          uRefCamUp: { value: new THREE.Vector3(0, 1, 0) },
          uRefScaleAz: { value: 1.0 },
          uRefScaleAlt: { value: 1.0 }
        },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          attribute vec3 aPosLow;
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aAlpha;
          attribute float aMag;
          uniform float uPixelRatio;
          uniform float uMagLimit;
          uniform float uIsGround;
          uniform float uZoomScale;
          uniform vec3 uLocalUp;
          uniform float uGroundMask;
          uniform float uAtmoExt;
          uniform float uTime;
          uniform float uTwinkle;
          uniform float uRefractActive;
          uniform float uDeepZoomMode;
          uniform vec3 uRefCenterHi;
          uniform vec3 uRefCenterLo;
          uniform vec3 uRefEAz;
          uniform vec3 uRefEAltTrue;
          uniform vec3 uRefEAltApp;
          uniform vec3 uRefCamRight;
          uniform vec3 uRefCamUp;
          uniform float uRefScaleAz;
          uniform float uRefScaleAlt;
          varying vec3 vColor;
          varying float vVis;
          varying float vDeltaMag;
          ${typeof GLSL_SKY_REFRACT_FUNCS !== "undefined" ? GLSL_SKY_REFRACT_FUNCS : "vec3 skyRefractDir(vec3 d, vec3 up) { return d; }"}
          void main() {
            vColor = aColor;
            float effMag = aMag;
            float horizonMask = 1.0;
            float twMult = 1.0;
            vec3 finalPos = position;
            if (uIsGround > 0.5) {
              float rPos = length(position);
              vec3 nPos = position / max(0.0001, rPos);
              vec3 upN = normalize(uLocalUp);
              vec3 appDir = (uRefractActive > 0.5) ? skyRefractDir(nPos, upN) : nPos;
              finalPos = appDir * rPos;
              float sinAlt = dot(appDir, upN);
              horizonMask = mix(1.0, smoothstep(-0.015, 0.005, sinAlt), uGroundMask);
              float airmassExt = (1.0 - smoothstep(0.0, 0.26, max(0.0, sinAlt))) * uAtmoExt;
              effMag += airmassExt;

              // נצנוץ פיזיקלי (Scintillation) — מתחזק ליד האופק ונחלש בזניט
              if (uTwinkle > 0.05) {
                float seed = fract(dot(nPos, vec3(127.1, 311.7, 74.7)) * 437.5453);
                float airT = 1.0 - smoothstep(0.02, 0.72, max(0.0, sinAlt));
                float wave = sin(uTime * (3.2 + seed * 5.4) + seed * 62.83) * 0.65
                           + sin(uTime * (7.1 + seed * 8.3) + seed * 19.3) * 0.35;
                float amp = (0.045 + 0.19 * airT) * uTwinkle;
                twMult = 1.0 + wave * amp;
              }
            }
            float deltaMag = uMagLimit - effMag;
            vDeltaMag = deltaMag;
            vVis = smoothstep(-0.30, 0.85, deltaMag) * horizonMask * clamp(twMult, 0.72, 1.24);

            // מנוע גלים בסגנון סטלריום: ככל ש-deltaMag גדל עם הזום, הכוכב גדל ומקבל הילה
            float rawSize = (1.65 + pow(max(0.0, deltaMag + 0.30), 1.55) * 1.15) * (0.94 + 0.06 * twMult);
            float modeMult = (uIsGround > 0.5) ? uZoomScale : 0.55;
            float finalSize = clamp(rawSize * modeMult * uPixelRatio, 1.45, 64.0);

            // בזום עמוק (FOV < 0.4°): הקרנה יחסית למרכז המצלמה בדיוק כפול (48-bit Double-Float) — מונע רעידות וסטייה מהריבוע
            if (uIsGround > 0.5 && uDeepZoomMode > 0.5) {
              float rCenter = max(1.0, length(uRefCenterHi));
              vec3 nPosC = position / max(0.0001, length(position));
              if (dot(nPosC, uRefCenterHi / rCenter) < 0.985) {
                vVis = 0.0;
                gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
                gl_PointSize = 0.0;
                return;
              }
              vec3 delta = ((position - uRefCenterHi) + (aPosLow - uRefCenterLo)) / rCenter;
              float du = dot(delta, uRefEAz) * uRefScaleAz;
              float dv = dot(delta, uRefEAltTrue) * uRefScaleAlt;
              vec3 appOff = uRefEAz * du + uRefEAltApp * dv;
              float vx = dot(appOff, uRefCamRight);
              float vy = dot(appOff, uRefCamUp);
              float vz = sqrt(max(0.01, 1.0 - du * du - dv * dv));
              float rView = rCenter * 8.35;
              gl_Position = projectionMatrix * vec4(vx * rView, vy * rView, -vz * rView, 1.0);
              gl_PointSize = (vVis > 0.01) ? finalSize : 0.0;
              #include <logdepthbuf_vertex>
              return;
            }

            gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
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

      realStarsMat = mat;
      const realStarsMesh = new THREE.Points(geo, mat);
      realStarsMesh.frustumCulled = false;
      parentGroup.add(realStarsMesh);
      initDeepSkyAndMeteors3D(parentGroup, radius);

      // מיון לפי בהירות כדי שריחוף העכבר יישאר מיידי גם עם עשרות אלפי כוכבים
      realStarCatalogList.sort((a, b) => a.mag - b.mag);

      // הפעלת אריחי הכוכבים הבינאריים המקומיים ("שביל החלב" — עד בהירות 12.0);
      // רק אם האריחים עדיין לא נבנו מקומית — נטען כגיבוי את stars.14.json מהרשת
      const tilesReadyPromise = (typeof initStarTiles3D === "function")
        ? initStarTiles3D(parentGroup, radius)
        : Promise.resolve(false);

      tilesReadyPromise.then(hasLocalTiles => {
        if (hasLocalTiles) return;

        const loadedIds = new Set(data.features.map(f => String(f.id || "")));
        const deepStarsUrl = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/stars.14.json";

        fetch(deepStarsUrl)
          .then(r => r.json())
          .then(deepData => {
          if (!deepData || !Array.isArray(deepData.features)) return;
          const extraFeatures = deepData.features.filter(f => !loadedIds.has(String(f.id || "")));
          if (!extraFeatures.length) return;

          const dCount = extraFeatures.length;
          const dPos = new Float32Array(dCount * 3);
          const dPosLow = new Float32Array(dCount * 3);
          const dCol = new Float32Array(dCount * 3);
          const dSize = new Float32Array(dCount);
          const dAlpha = new Float32Array(dCount);
          const dMag = new Float32Array(dCount);
          const dv = new THREE.Vector3();

          for (let i = 0; i < dCount; i++) {
            const f = extraFeatures[i];
            const [raDeg, decDeg] = f.geometry.coordinates;
            const mag = typeof f.properties.mag === "number" ? f.properties.mag : 10.5;
            const bv = parseFloat(f.properties.bv);

            const raRad = raDeg * DEG_TO_RAD;
            const decRad = decDeg * DEG_TO_RAD;
            dv.set(
              Math.cos(decRad) * Math.cos(raRad),
              Math.sin(decRad),
              -Math.cos(decRad) * Math.sin(raRad)
            ).applyAxisAngle(xAxis, -epsJ2000);

            const unitDir = dv.clone();
            dv.multiplyScalar(radius);

            const dxHi = Math.fround(dv.x), dyHi = Math.fround(dv.y), dzHi = Math.fround(dv.z);
            dPos[i * 3] = dxHi;
            dPos[i * 3 + 1] = dyHi;
            dPos[i * 3 + 2] = dzHi;
            dPosLow[i * 3] = dv.x - dxHi;
            dPosLow[i * 3 + 1] = dv.y - dyHi;
            dPosLow[i * 3 + 2] = dv.z - dzHi;

            const [r, g, b] = bvToRgbColor(bv);
            dCol[i * 3] = r;
            dCol[i * 3 + 1] = g;
            dCol[i * 3 + 2] = b;

            dSize[i] = 1.5;
            dAlpha[i] = 0.25;
            dMag[i] = mag;

            const hipId = String(f.id || "");
            const info = starNames[hipId] || {};
            const engName = info.name || info.desig || (hipId ? `HIP ${hipId}` : "כוכב");
            const hebName = info.name && HEBREW_STAR_NAMES[info.name] ? HEBREW_STAR_NAMES[info.name] : null;
            const displayName = hebName ? `${hebName} (${info.name})` : engName;

            realStarCatalogList.push({
              dir: unitDir,
              mag,
              name: displayName,
              hebName,
              engName,
              hipId,
              desig: info.desig || "",
              con: info.c || "",
              raDeg,
              decDeg,
              bv: isNaN(bv) ? null : bv
            });
          }

          realStarCatalogList.sort((a, b) => a.mag - b.mag);

          const deepGeo = new THREE.BufferGeometry();
          deepGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
          deepGeo.setAttribute("aPosLow", new THREE.BufferAttribute(dPosLow, 3));
          deepGeo.setAttribute("aColor", new THREE.BufferAttribute(dCol, 3));
          deepGeo.setAttribute("aSize", new THREE.BufferAttribute(dSize, 1));
          deepGeo.setAttribute("aAlpha", new THREE.BufferAttribute(dAlpha, 1));
          deepGeo.setAttribute("aMag", new THREE.BufferAttribute(dMag, 1));

          const deepStarsMesh = new THREE.Points(deepGeo, mat);
          deepStarsMesh.frustumCulled = false;
          parentGroup.add(deepStarsMesh);
          })
          .catch(err => console.warn("Deep star catalog (stars.14.json) skipped:", err));
      });
    })
    .catch(err => console.warn("Real star catalog failed to load:", err));
}

function loadConstellationLines3D(parentGroup, radius) {
  const localUrl = "./stars/constellations.lines.json";
  const cdnUrl = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/constellations.lines.json";
  const ZODIAC_CONSTELLATION_NAMES = {
    Ari: "♈ קבוצת טלה",
    Tau: "♉ קבוצת שור",
    Gem: "♊ קבוצת תאומים",
    Cnc: "♋ קבוצת סרטן",
    Leo: "♌ קבוצת אריה",
    Vir: "♍ קבוצת בתולה",
    Lib: "♎ קבוצת מאזניים",
    Sco: "♏ קבוצת עקרב",
    Sgr: "♐ קבוצת קשת",
    Cap: "♑ קבוצת גדי",
    Aqr: "♒ קבוצת דלי",
    Psc: "♓ קבוצת דגים"
  };
  const epsJ2000 = 23.439291 * DEG_TO_RAD;
  const xAxis = new THREE.Vector3(1, 0, 0);
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  const toEclipticVec = (raDeg, decDeg, outVec) => {
    const raRad = raDeg * DEG_TO_RAD;
    const decRad = decDeg * DEG_TO_RAD;
    return outVec.set(
      Math.cos(decRad) * Math.cos(raRad),
      Math.sin(decRad),
      -Math.cos(decRad) * Math.sin(raRad)
    ).applyAxisAngle(xAxis, -epsJ2000).multiplyScalar(radius);
  };

  fetchJsonLocalFirst(localUrl, cdnUrl)
    .then(data => {
      if (!data || !Array.isArray(data.features)) return;

      const zodiacPositions = [];
      const otherPositions = [];

      data.features.forEach(f => {
        if (!f.geometry || !f.geometry.coordinates) return;
        const isZodiac = Boolean(ZODIAC_CONSTELLATION_NAMES[f.id]);
        const targetArr = isZodiac ? zodiacPositions : otherPositions;
        const lines = f.geometry.type === "MultiLineString"
          ? f.geometry.coordinates
          : [f.geometry.coordinates];

        const centerSum = new THREE.Vector3();
        let pointCount = 0;

        lines.forEach(line => {
          for (let i = 0; i < line.length - 1; i++) {
            const [ra1, dec1] = line[i];
            const [ra2, dec2] = line[i + 1];
            toEclipticVec(ra1, dec1, v1);
            toEclipticVec(ra2, dec2, v2);
            targetArr.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
            centerSum.add(v1).add(v2);
            pointCount += 2;
          }
        });

        if (pointCount > 0 && typeof constellationCentroids88 !== "undefined") {
          constellationCentroids88.push({
            id: f.id,
            dir: centerSum.clone().normalize(),
            isZodiac
          });
        }

        // תווית במרכז קבוצת הכוכבים האמיתית (בזהב, בגודל הרגיל של כל התוויות)
        if (isZodiac && pointCount > 0) {
          const centerPos = centerSum.normalize().multiplyScalar(radius);
          const constLabel = createHebrewLabelSprite(ZODIAC_CONSTELLATION_NAMES[f.id], "", false, "#fbbf24");
          constLabel.position.copy(centerPos);
          constLabel.scale.set(28, 7, 1);
          parentGroup.add(constLabel);
          threeSkyLabels.push(constLabel);
          constLabel.visible = orbitLayerState.zodiacGrid;
          registerOrbitLayer("zodiacGrid", constLabel);
        }
      });

      // 12 המזלות — קווים בזהב עדין ובולט
      if (zodiacPositions.length) {
        const zGeo = new THREE.BufferGeometry();
        zGeo.setAttribute("position", new THREE.Float32BufferAttribute(zodiacPositions, 3));
        const zMat = new THREE.LineBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.55,
          depthWrite: false
        });
        if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(zMat, "constZodiac");
        const zLines = new THREE.LineSegments(zGeo, zMat);
        zLines.frustumCulled = false;
        parentGroup.add(zLines);
        zLines.visible = orbitLayerState.zodiacGrid;
        registerOrbitLayer("zodiacGrid", zLines);
      }

      // שאר 76 קבוצות הכוכבים — קווים בכחול עדין
      if (otherPositions.length) {
        const oGeo = new THREE.BufferGeometry();
        oGeo.setAttribute("position", new THREE.Float32BufferAttribute(otherPositions, 3));
        const oMat = new THREE.LineBasicMaterial({
          color: 0x60a5fa,
          transparent: true,
          opacity: 0.25,
          depthWrite: false
        });
        if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(oMat, "constOther");
        const oLines = new THREE.LineSegments(oGeo, oMat);
        oLines.frustumCulled = false;
        oLines.visible = false; // מוסתר בברירת מחדל
        otherConstellationsLines = oLines;
        parentGroup.add(oLines);
      }
    })
    .catch(err => console.warn("Constellation lines failed to load:", err));
}

function findNearestCatalogStar(rayWorldDir, fovDeg) {
  if (!realStarCatalogList.length || !threeZodiacGroup) return null;
  const invQuat = threeZodiacGroup.quaternion.clone().invert();
  const localRayDir = rayWorldDir.clone().normalize().applyQuaternion(invQuat);
  if (isGroundMode && (typeof showGroundHorizon === "undefined" || showGroundHorizon) && localRayDir.dot(currentStarLocalUp) < 0.0) {
    return null;
  }

  // בדיקת הירחים הגלויים של כוכבי הלכת במרחב העולם (מרחק מיתר בריבוע לדיוק מלא גם בזום 0.1″)
  if (isGroundMode && saturnMoonsList.length && threeCamera) {
    const camPos = threeCamera.position;
    const mPos = new THREE.Vector3();
    const maxMoonAngRad = Math.max(0.0000006, Math.min(0.45, fovDeg * 0.025)) * DEG_TO_RAD;
    const maxMoonDistSq = Math.pow(2.0 * Math.sin(maxMoonAngRad * 0.5), 2);
    let bestMoon = null;
    let bestMoonScore = -Infinity;

    for (let i = 0; i < saturnMoonsList.length; i++) {
      const sm = saturnMoonsList[i];
      if (!sm.visibleNow) continue;
      sm.mesh.getWorldPosition(mPos);
      const dirWorld = mPos.sub(camPos).normalize();
      const dmx = rayWorldDir.x - dirWorld.x;
      const dmy = rayWorldDir.y - dirWorld.y;
      const dmz = rayWorldDir.z - dirWorld.z;
      const distSq = dmx * dmx + dmy * dmy + dmz * dmz;
      if (distSq <= maxMoonDistSq) {
        const score = (1.0 - Math.sqrt(distSq / maxMoonDistSq)) - sm.data.mag * 0.002;
        if (score > bestMoonScore) {
          bestMoonScore = score;
          bestMoon = sm;
        }
      }
    }
    if (bestMoon) {
      bestMoon.mesh.getWorldPosition(mPos);
      const dirWorld = mPos.sub(camPos).normalize();
      bestMoon.pickObj.dir.copy(dirWorld).applyQuaternion(invQuat).normalize();
      return bestMoon.pickObj;
    }
  }

  // בדיקת לוויינים חיים (ISS, האבל, טיאנגונג)
  if (isGroundMode && typeof findNearestSatelliteInHorizon === "function") {
    const pickedSat = findNearestSatelliteInHorizon(rayWorldDir, fovDeg);
    if (pickedSat) return pickedSat;
  }

  // בדיקת כוכבי לכת ננסיים (פלוטו+כארון, קרס...), אסטרואידים ושביטים גלויים במבט האופק
  if (isGroundMode && typeof findNearestMinorBodyInHorizon === "function") {
    const pickedMinor = findNearestMinorBodyInHorizon(rayWorldDir, fovDeg);
    if (pickedMinor) return pickedMinor;
  }

  // רדיוס זיהוי פרופורציונלי לגובה המסך (~16 פיקסלים) לכל עומק זום — מ-85° ועד 0.1″
  // שימוש במרחק מיתר בריבוע (|a-b|²) במקום cos כדי לשמור על דיוק Float64 מלא גם בזוויות של אלפיות שניית קשת
  const maxAngleRad = Math.max(0.0000004, Math.min(1.0, fovDeg * 0.018)) * DEG_TO_RAD;
  const maxChord = 2.0 * Math.sin(maxAngleRad * 0.5);
  const maxDistSq = maxChord * maxChord;
  const localUp = currentStarLocalUp;
  // שבירה הפוכה לקרן העכבר כדי שפגיעה בכוכבים/DSO/מטאורים מוגבהים ליד האופק תהיה מדויקת לפיקסל
  const skyRayDir = (isGroundMode && typeof unrefractLocalDir === "function")
    ? unrefractLocalDir(localRayDir, localUp)
    : localRayDir;
  const minPickSinAlt = (isGroundMode && typeof isSkyRefractionActive === "function" && isSkyRefractionActive()) ? -0.0100 : 0.0;

  let bestStar = null;
  let bestScore = -Infinity;

  const gndMaskPick = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  const atmoExtPick = (typeof showAtmosphere === "undefined" || showAtmosphere) ? 0.85 : 0.0;
  const rx = skyRayDir.x, ry = skyRayDir.y, rz = skyRayDir.z;
  for (let i = 0; i < realStarCatalogList.length; i++) {
    const s = realStarCatalogList[i];
    if (s.mag > currentStarMagLimit + 0.15) break;
    const sinAlt = s.dir.dot(localUp);
    if (gndMaskPick && sinAlt < minPickSinAlt) continue;

    // אותו סינון בהירות והחלשה ליד האופק כמו בשיידר — מונע תוויות על כוכבים בלתי נראים
    const tAlt = Math.max(0, Math.min(1, Math.max(0, sinAlt) / 0.26));
    const smoothAlt = tAlt * tAlt * (3 - 2 * tAlt);
    const effMag = s.mag + (1.0 - smoothAlt) * atmoExtPick;
    if (effMag > currentStarMagLimit + 0.15) continue;

    const ddx = rx - s.dir.x, ddy = ry - s.dir.y, ddz = rz - s.dir.z;
    const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
    if (distSq <= maxDistSq) {
      // ניקוד זוויתי מנורמל לכל רמת זום: הכוכב שהסמן מצביע עליו מנצח, עם הטיה קלה בלבד לבהירות
      const score = (1.0 - Math.sqrt(distSq / maxDistSq)) - (s.mag * 0.035);
      if (score > bestScore) {
        bestScore = score;
        bestStar = s;
      }
    }
  }

  // בדיקת כוכבים מאריחי העומק המקומיים (עד בהירות 12.0)
  if (isGroundMode && typeof findNearestTileStar === "function") {
    const tileStar = findNearestTileStar(skyRayDir, maxDistSq, localUp, currentStarMagLimit);
    if (tileStar) {
      const ddx = rx - tileStar.dir.x, ddy = ry - tileStar.dir.y, ddz = rz - tileStar.dir.z;
      const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
      const tScore = (1.0 - Math.sqrt(Math.min(1.0, distSq / maxDistSq))) - (tileStar.mag * 0.035);
      if (!bestStar || tScore > bestScore) {
        bestStar = tileStar;
        bestScore = tScore;
      }
    }
  }

  // בדיקת כוכבי עומק מ-Gaia DR3 שנטענו בזום (מנצחים אם הם קרובים יותר לסמן)
  if (isGroundMode && typeof findNearestGaiaStar === "function") {
    const gaiaStar = findNearestGaiaStar(skyRayDir, maxDistSq, localUp, currentStarMagLimit);
    if (gaiaStar) {
      const ddx = rx - gaiaStar.dir.x, ddy = ry - gaiaStar.dir.y, ddz = rz - gaiaStar.dir.z;
      const distSq = ddx * ddx + ddy * ddy + ddz * ddz;
      const gScore = (1.0 - Math.sqrt(Math.min(1.0, distSq / maxDistSq))) - (gaiaStar.mag * 0.035);
      if (!bestStar || gScore > bestScore) {
        bestStar = gaiaStar;
        bestScore = gScore;
      }
    }
  }

  // אם יש כוכב אמיתי תחת הסמן — הוא תמיד בעדיפות ראשונה
  if (bestStar) return bestStar;

  // בדיקת גרמי שמיים משכבת מסורת ישראל וחז״ל (כאשר השכבה פעילה)
  if (isGroundMode && typeof findNearestChazalSkyObject === "function") {
    const pickedChazal = findNearestChazalSkyObject(skyRayDir, fovDeg, localUp);
    if (pickedChazal) return pickedChazal;
  }

  // בדיקת מוקדי מטרות מטאורים פעילים (כשאין כוכב ישירות מתחת לסמן)
  if (showMeteorShowersLayer && meteorRadiantsGroup3D && meteorRadiantsGroup3D.visible) {
    const mMinDot = Math.cos(Math.max(0.14, Math.min(1.5, fovDeg * 0.025)) * DEG_TO_RAD);
    let bestM = null, bestMDot = mMinDot;
    for (let i = 0; i < meteorRadiantObjects.length; i++) {
      const m = meteorRadiantObjects[i];
      if (!m.sprite.visible) continue;
      const dot = skyRayDir.dot(m.dir);
      if (dot > bestMDot) { bestMDot = dot; bestM = m; }
    }
    if (bestM) return bestM;
  }

  // בדיקת גלקסיות, ערפיליות וצבירי כוכבים גלויים (ברקע הערפילי שבין הכוכבים)
  if (showDeepSkyLayer && dsoGroup3D && dsoGroup3D.visible) {
    let bestDso = null, bestDsoScore = -Infinity;
    for (let i = 0; i < dsoObjectsList.length; i++) {
      const dso = dsoObjectsList[i];
      if (!dso.pickableNow) continue;
      const capDeg = Math.max(0.18, Math.min(1.4, Math.max(fovDeg * 0.02, dso.dsoData.angRadiusDeg * 0.65)));
      const dot = skyRayDir.dot(dso.dir);
      if (dot >= Math.cos(capDeg * DEG_TO_RAD)) {
        const score = dot - dso.mag * 0.0001;
        if (score > bestDsoScore) { bestDsoScore = score; bestDso = dso; }
      }
    }
    if (bestDso) return bestDso;
  }
  return null;
}

function bindSkyHoverTooltip() {
  if (!threeRenderer || document.getElementById("skyHoverTooltip")) return;

  const tooltip = document.createElement("div");
  tooltip.id = "skyHoverTooltip";
  tooltip.style.cssText = [
    "position:fixed",
    "pointer-events:none",
    "z-index:45",
    "display:none",
    "padding:4px 10px",
    "border-radius:8px",
    "background:rgba(2, 6, 23, 0.88)",
    "border:1px solid rgba(56, 189, 248, 0.65)",
    "color:#e0f2fe",
    "font-size:12px",
    "font-weight:700",
    "font-family:'Assistant', sans-serif",
    "box-shadow:0 4px 14px rgba(0,0,0,0.5)",
    "white-space:nowrap",
    "transform:translate(14px, -50%)"
  ].join(";");
  document.body.appendChild(tooltip);

  const dom = threeRenderer.domElement;
  const hoverRaycaster = new THREE.Raycaster();
  const hoverMouse = new THREE.Vector2();

  dom.addEventListener("pointerleave", () => {
    tooltip.style.display = "none";
  });

  dom.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") tooltip.style.display = "none";
  });

  dom.addEventListener("pointermove", (e) => {
    // במכשירי מגע (טאץ׳) לא מציגים בועת ריחוף כדי שלא תיתקע על המסך
    if (e.pointerType === "touch" || (activeView !== "solar" && activeView !== "horizon") || isDraggingGround || e.buttons > 0) {
      tooltip.style.display = "none";
      return;
    }

    const rect = dom.getBoundingClientRect();
    hoverMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    hoverMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    hoverRaycaster.setFromCamera(hoverMouse, threeCamera);

    // במצב מרחב בין-כוכבי 3D (שנות אור) — זיהוי ישיר של כוכבי ה-3D והשמש
    if (!isGroundMode && typeof isInterstellarMode !== "undefined" && isInterstellarMode) {
      const iLabel = (typeof getInterstellarHoverLabel === "function")
        ? getInterstellarHoverLabel(hoverRaycaster.ray)
        : null;
      if (iLabel) {
        tooltip.textContent = iLabel;
        tooltip.style.display = "block";
        const tw = tooltip.offsetWidth || 120;
        const clampedX = Math.max(8, Math.min(window.innerWidth - tw - 20, e.clientX));
        const clampedY = Math.max(20, Math.min(window.innerHeight - 20, e.clientY));
        tooltip.style.left = `${clampedX}px`;
        tooltip.style.top = `${clampedY}px`;
      } else {
        tooltip.style.display = "none";
      }
      return;
    }

    // כשהקרקע דולקת — לא מציגים תווית ריחוף על עצמים שמתחת לקו האופק (0°)
    if (
      isGroundMode &&
      (typeof showGroundHorizon === "undefined" || showGroundHorizon) &&
      typeof lastHorizonBasis !== "undefined" &&
      lastHorizonBasis.valid &&
      hoverRaycaster.ray.direction.dot(lastHorizonBasis.worldUp) < 0.0
    ) {
      tooltip.style.display = "none";
      return;
    }

    // 1. בדיקה מול השמש, הירח וכוכבי הלכת (כולל ירחי צדק)
    const bodyTargets = [];
    if (threeSunMesh && threeSunMesh.visible) bodyTargets.push(threeSunMesh);
    threePlanets.forEach(p => {
      if (p.data.isEarth) {
        if (!isGroundMode && p.mesh) bodyTargets.push(p.mesh);
        if (!isGroundMode && p.skyGlow && p.skyGlow.visible) {
          p.skyGlow.userData.name = p.data.name;
          p.skyGlow.userData.isPlanetHit = true;
          bodyTargets.push(p.skyGlow);
        }
        if (p.moon) bodyTargets.push(p.moon);
        return;
      }
      if (!p.group.visible) return;
      bodyTargets.push(p.mesh);
      if (p.skyGlow && p.skyGlow.visible) {
        p.skyGlow.userData.name = p.data.name;
        p.skyGlow.userData.isPlanetHit = true;
        bodyTargets.push(p.skyGlow);
      }
    });
    if (!isGroundMode && typeof getPlanetMoonsInteractiveMeshes === "function") {
      bodyTargets.push(...getPlanetMoonsInteractiveMeshes());
    }
    if (!isGroundMode && typeof getMinorBodiesInteractiveMeshes === "function") {
      bodyTargets.push(...getMinorBodiesInteractiveMeshes());
    }
    if (!isGroundMode && typeof getSpacecraftInteractiveMeshes === "function") {
      bodyTargets.push(...getSpacecraftInteractiveMeshes());
    }

    let labelText = null;
    const hits = hoverRaycaster.intersectObjects(bodyTargets, false);
    const nearSunMoonHover = (hits.length === 0 && isGroundMode && typeof findNearestSunMoonInHorizon === "function")
      ? findNearestSunMoonInHorizon(hoverRaycaster.ray.direction, threeCamera ? threeCamera.fov : 60)
      : null;
    if (hits.length > 0 || nearSunMoonHover) {
      let chosenHit = hits.length > 0 ? hits[0] : null;
      let obj = chosenHit ? chosenHit.object : nearSunMoonHover;
      if (!isGroundMode && hits.length > 1 && (obj.userData?.isSpacecraft || obj.userData?.targetMesh?.userData?.isSpacecraft)) {
        const majorHover = hits.find(h => {
          const o = h.object;
          return o === threeSunMesh || o === threeMoonMesh || o === threeEarthMesh || o.userData?.isPlanetHit || threePlanets.some(p => p.mesh === o);
        });
        if (majorHover) {
          chosenHit = majorHover;
          obj = majorHover.object;
        }
      }

      // בזום קרוב על כדור הארץ (כשהגלובוס ממלא את המסך) — מציג בזמן אמת את שם העיר, המדינה או האוקיינוס לפי נ.צ.
      if (!isGroundMode && obj === threeEarthMesh && chosenHit && chosenHit.point && typeof getEarthGlobeHoverLabel === "function") {
        labelText = getEarthGlobeHoverLabel(chosenHit.point);
      }

      if (!labelText) {
        const ud = obj.userData || {};
        const name = ud.name || null;
        if (name) {
          let ico = "🪐";
          if (ud.isSpacecraft) ico = ud.icon || "🚀";
          else if (obj === threeSunMesh) ico = "☀️";
          else if (obj === threeMoonMesh) ico = "🌙";
          else if (obj === threeEarthMesh || ud.isEarth) ico = "🌍";
          else if (ud.category === "comet") ico = "☄️";
          else if (ud.category === "asteroid") ico = "🪨";
          labelText = `${ico} ${name}`;
        }
      }
    } else if (isGroundMode) {
      // 2. במבט אופק בלבד — בדיקה מול כל ~20,000 הכוכבים בקטלוג
      const star = findNearestCatalogStar(hoverRaycaster.ray.direction, threeCamera ? threeCamera.fov : 60);
      if (star) {
        labelText = star.isChazalSky ? `${star.name} — ${star.chazalData.subtitle}` : `⭐ ${star.name}`;
      }
    }

    if (labelText) {
      tooltip.textContent = labelText;
      tooltip.style.display = "block";
      const tw = tooltip.offsetWidth || 120;
      const clampedX = Math.max(8, Math.min(window.innerWidth - tw - 20, e.clientX));
      const clampedY = Math.max(20, Math.min(window.innerHeight - 20, e.clientY));
      tooltip.style.left = `${clampedX}px`;
      tooltip.style.top = `${clampedY}px`;
    } else {
      tooltip.style.display = "none";
    }
  });
}
