/* =========================================================================
   sky-advanced.js — 4 שדרוגי-על בסגנון סטלריום:
   1. מעקב חי אחרי תחנת החלל הבינלאומית (ISS), האבל וטיאנגונג (אופק + גלובוס)
   2. 88 קבוצות הכוכבים המלאות: שמות בעברית, גבולות IAU (B) ואיורי קבוצות (R)
   3. שובלי תנועה (Trails / T — נסיגת מאדים וכוכבי לכת) ועקומת אנלמה שנתית לשמש
   4. פונקציות עזר לחישוב הכתם האדום של צדק (System II) ומעבר הבא של ה-ISS
   ========================================================================= */

let showSatellitesLayer = true;
let showSatelliteOrbits = false;
let showConstellationNames88 = false;
let showConstellationBounds = false;
let showConstellationArt = false;
let showMotionTrails = false;
let showSolarAnalemma = false;

let advUiInitialized = false;

// --- 88 קבוצות הכוכבים הרשמיות (IAU) בעברית ובאנגלית ---
const CONSTELLATIONS_88_HEB = {
  And: { heb: "אנדרומדה", eng: "Andromeda" },
  Ant: { heb: "משאבת האוויר", eng: "Antlia" },
  Aps: { heb: "ציפור גן עדן", eng: "Apus" },
  Aqr: { heb: "דלי", eng: "Aquarius" },
  Aql: { heb: "נשר", eng: "Aquila" },
  Ara: { heb: "מזבח", eng: "Ara" },
  Ari: { heb: "טלה", eng: "Aries" },
  Aur: { heb: "עגלון", eng: "Auriga" },
  Boo: { heb: "רועה הדובים", eng: "Boötes" },
  Cae: { heb: "חרט", eng: "Caelum" },
  Cam: { heb: "ג׳ירף", eng: "Camelopardalis" },
  Cnc: { heb: "סרטן", eng: "Cancer" },
  CVn: { heb: "כלבי ציד", eng: "Canes Venatici" },
  CMa: { heb: "הכלב הגדול", eng: "Canis Major" },
  CMi: { heb: "הכלב הקטן", eng: "Canis Minor" },
  Cap: { heb: "גדי", eng: "Capricornus" },
  Car: { heb: "שדרית", eng: "Carina" },
  Cas: { heb: "קסיופאה", eng: "Cassiopeia" },
  Cen: { heb: "קנטאור", eng: "Centaurus" },
  Cep: { heb: "קפאוס", eng: "Cepheus" },
  Cet: { heb: "לווייתן", eng: "Cetus" },
  Cha: { heb: "זיקית", eng: "Chamaeleon" },
  Cir: { heb: "מחוגה", eng: "Circinus" },
  Col: { heb: "יונה", eng: "Columba" },
  Com: { heb: "שערות ברניקי", eng: "Coma Berenices" },
  CrA: { heb: "הכתר הדרומי", eng: "Corona Australis" },
  CrB: { heb: "הכתר הצפוני", eng: "Corona Borealis" },
  Crv: { heb: "עורב", eng: "Corvus" },
  Crt: { heb: "גביע", eng: "Crater" },
  Cru: { heb: "הצלב הדרומי", eng: "Crux" },
  Cyg: { heb: "ברבור", eng: "Cygnus" },
  Del: { heb: "דולפין", eng: "Delphinus" },
  Dor: { heb: "דג זהב", eng: "Dorado" },
  Dra: { heb: "דרקון", eng: "Draco" },
  Equ: { heb: "סוסון", eng: "Equuleus" },
  Eri: { heb: "ארידנוס", eng: "Eridanus" },
  For: { heb: "כבשן", eng: "Fornax" },
  Gem: { heb: "תאומים", eng: "Gemini" },
  Gru: { heb: "עגור", eng: "Grus" },
  Her: { heb: "הרקולס", eng: "Hercules" },
  Hor: { heb: "שעון", eng: "Horologium" },
  Hya: { heb: "הידרה", eng: "Hydra" },
  Hyi: { heb: "נחש מים", eng: "Hydrus" },
  Ind: { heb: "הודי", eng: "Indus" },
  Lac: { heb: "לטאה", eng: "Lacerta" },
  Leo: { heb: "אריה", eng: "Leo" },
  LMi: { heb: "האריה הקטן", eng: "Leo Minor" },
  Lep: { heb: "ארנבת", eng: "Lepus" },
  Lib: { heb: "מאזניים", eng: "Libra" },
  Lup: { heb: "זאב", eng: "Lupus" },
  Lyn: { heb: "לינקס", eng: "Lynx" },
  Lyr: { heb: "נבל", eng: "Lyra" },
  Men: { heb: "שולחן", eng: "Mensa" },
  Mic: { heb: "מיקרוסקופ", eng: "Microscopium" },
  Mon: { heb: "חד קרן", eng: "Monoceros" },
  Mus: { heb: "זבוב", eng: "Musca" },
  Nor: { heb: "סרגל", eng: "Norma" },
  Oct: { heb: "אוקטנט", eng: "Octans" },
  Oph: { heb: "נושא הנחש", eng: "Ophiuchus" },
  Ori: { heb: "אוריון (כסיל)", eng: "Orion" },
  Pav: { heb: "טווס", eng: "Pavo" },
  Peg: { heb: "פגסוס", eng: "Pegasus" },
  Per: { heb: "פרסאוס", eng: "Perseus" },
  Phe: { heb: "עוף החול", eng: "Phoenix" },
  Pic: { heb: "כן הציור", eng: "Pictor" },
  Psc: { heb: "דגים", eng: "Pisces" },
  PsA: { heb: "הדג הדרומי", eng: "Piscis Austrinus" },
  Pup: { heb: "ירכתי הספינה", eng: "Puppis" },
  Pyx: { heb: "מצפן", eng: "Pyxis" },
  Ret: { heb: "רשת", eng: "Reticulum" },
  Sge: { heb: "חץ", eng: "Sagitta" },
  Sgr: { heb: "קשת", eng: "Sagittarius" },
  Sco: { heb: "עקרב", eng: "Scorpius" },
  Scl: { heb: "פסל", eng: "Sculptor" },
  Sct: { heb: "מגן", eng: "Scutum" },
  Ser: { heb: "נחש", eng: "Serpens" },
  Sex: { heb: "סקסטנט", eng: "Sextans" },
  Tau: { heb: "שור", eng: "Taurus" },
  Tel: { heb: "טלסקופ", eng: "Telescopium" },
  Tri: { heb: "משולש", eng: "Triangulum" },
  TrA: { heb: "המשולש הדרומי", eng: "Triangulum Australe" },
  Tuc: { heb: "טוקן", eng: "Tucana" },
  UMa: { heb: "הדובה הגדולה", eng: "Ursa Major" },
  UMi: { heb: "הדובה הקטנה", eng: "Ursa Minor" },
  Vel: { heb: "מפרש", eng: "Vela" },
  Vir: { heb: "בתולה", eng: "Virgo" },
  Vol: { heb: "דג מעופף", eng: "Volans" },
  Vul: { heb: "שועלון", eng: "Vulpecula" }
};

let constellationCentroids88 = [];
let constBoundsLine3D = null;
let constBoundsLoading = false;
let constArtGroup3D = null;
let constArtEntries = [];
let constArtLoading = false;
let constArtLoaded = false;

/* =========================================================================
   חלק א׳: גבולות 88 קבוצות הכוכבים (IAU Boundaries — B) + איורים (Art — R)
   ========================================================================= */
function setConstellationNames88Visible(v) {
  showConstellationNames88 = Boolean(v);
  const cb = document.getElementById("chkConstNames88");
  if (cb) cb.checked = showConstellationNames88;
}

function setConstellationBoundsVisible(v) {
  showConstellationBounds = Boolean(v);
  const cb = document.getElementById("chkConstBounds");
  if (cb) cb.checked = showConstellationBounds;
  if (showConstellationBounds) ensureConstellationBoundsLoaded();
  if (constBoundsLine3D) constBoundsLine3D.visible = showConstellationBounds && isGroundMode;
}

function setConstellationArtVisible(v) {
  showConstellationArt = Boolean(v);
  const cb = document.getElementById("chkConstArt");
  if (cb) cb.checked = showConstellationArt;
  if (showConstellationArt) ensureConstellationArtLoaded();
  if (constArtGroup3D) constArtGroup3D.visible = showConstellationArt && isGroundMode;
}

function ensureConstellationBoundsLoaded() {
  if (constBoundsLine3D || constBoundsLoading || !threeZodiacGroup) return;
  constBoundsLoading = true;
  const localUrl = "./stars/constellations.bounds.json";
  const cdnUrl = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/constellations.bounds.json";
  const eps = 23.4392911 * DEG_TO_RAD;
  const xAxis = new THREE.Vector3(1, 0, 0);
  const rBound = 389;
  const toVec = (raDeg, decDeg) => {
    const rR = raDeg * DEG_TO_RAD;
    const dR = decDeg * DEG_TO_RAD;
    return new THREE.Vector3(
      Math.cos(dR) * Math.cos(rR),
      Math.sin(dR),
      -Math.cos(dR) * Math.sin(rR)
    ).applyAxisAngle(xAxis, -eps).multiplyScalar(rBound);
  };

  (typeof fetchJsonLocalFirst === "function"
    ? fetchJsonLocalFirst(localUrl, cdnUrl)
    : fetch(cdnUrl).then(res => res.json()))
    .then(data => {
      constBoundsLoading = false;
      if (!data || !Array.isArray(data.features)) return;
      const positions = [];
      const pushRing = (coords) => {
        for (let i = 0; i < coords.length - 1; i++) {
          const [ra1, dec1] = coords[i];
          const [ra2, dec2] = coords[i + 1];
          const p1 = toVec(ra1, dec1);
          const p2 = toVec(ra2, dec2);
          positions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        }
      };

      data.features.forEach(f => {
        if (!f.geometry || !f.geometry.coordinates) return;
        const g = f.geometry;
        if (g.type === "LineString") pushRing(g.coordinates);
        else if (g.type === "MultiLineString" || g.type === "Polygon") {
          g.coordinates.forEach(ring => pushRing(ring));
        } else if (g.type === "MultiPolygon") {
          g.coordinates.forEach(poly => poly.forEach(ring => pushRing(ring)));
        }
      });

      if (!positions.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xe879f9,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(mat, "constBounds");
      constBoundsLine3D = new THREE.LineSegments(geo, mat);
      constBoundsLine3D.frustumCulled = false;
      constBoundsLine3D.visible = showConstellationBounds && isGroundMode;
      threeZodiacGroup.add(constBoundsLine3D);
    })
    .catch(() => { constBoundsLoading = false; });
}

function buildHipLookupMap() {
  const map = new Map();
  if (typeof realStarCatalogList !== "undefined" && realStarCatalogList.length) {
    for (let i = 0; i < realStarCatalogList.length; i++) {
      const s = realStarCatalogList[i];
      if (s.hipId) map.set(String(s.hipId), s.dir);
    }
  }
  return map;
}

function buildConstellationArtMesh(tex, v1, v2, v3, x1, y1, x2, y2, x3, y3, skyR) {
  const imgW = (tex.image && tex.image.width) ? tex.image.width : 512;
  const imgH = (tex.image && tex.image.height) ? tex.image.height : 512;

  const det = (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
  if (Math.abs(det) < 1e-4) return null;

  const center = v1.clone().add(v2).add(v3).normalize();
  const d1 = v1.dot(center), d2 = v2.dot(center), d3 = v3.dot(center);
  if (d1 < 0.25 || d2 < 0.25 || d3 < 0.25) return null;

  // הטלה גנומונית למישור המשיק סביב מרכז הקבוצה (זהה לאלגוריתם של סטלריום)
  const t1 = v1.clone().divideScalar(d1).sub(center);
  const t2 = v2.clone().divideScalar(d2).sub(center);
  const t3 = v3.clone().divideScalar(d3).sub(center);

  const segs = 6;
  const n = segs + 1;
  const positions = new Float32Array(n * n * 3);
  const uvs = new Float32Array(n * n * 2);
  const indices = [];

  let pIdx = 0, uvIdx = 0;
  for (let iv = 0; iv < n; iv++) {
    const vTop = iv / segs; // 0 = ראש התמונה, 1 = תחתית התמונה
    const py = vTop * imgH;
    for (let iu = 0; iu < n; iu++) {
      const u = iu / segs;
      const px = u * imgW;

      const a = ((px - x3) * (y2 - y3) - (x2 - x3) * (py - y3)) / det;
      const b = ((x1 - x3) * (py - y3) - (px - x3) * (y1 - y3)) / det;
      const c = 1.0 - a - b;

      let vx = center.x + a * t1.x + b * t2.x + c * t3.x;
      let vy = center.y + a * t1.y + b * t2.y + c * t3.y;
      let vz = center.z + a * t1.z + b * t2.z + c * t3.z;
      const len = Math.hypot(vx, vy, vz) || 1.0;
      const sc = skyR / len;

      positions[pIdx++] = vx * sc;
      positions[pIdx++] = vy * sc;
      positions[pIdx++] = vz * sc;
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = 1.0 - vTop; // Three.js flipY=true -> v=1 בראש התמונה
    }
  }

  for (let iv = 0; iv < segs; iv++) {
    for (let iu = 0; iu < segs; iu++) {
      const a = iv * n + iu, b = a + 1, c = a + n, d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(0x93c5fd),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(mat, "constArt");
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  return { mesh, mat, center };
}

function ensureConstellationArtLoaded() {
  if (constArtLoaded || constArtLoading || !threeZodiacGroup) return;
  constArtLoading = true;

  if (!constArtGroup3D) {
    constArtGroup3D = new THREE.Group();
    constArtGroup3D.visible = false;
    threeZodiacGroup.add(constArtGroup3D);
  }

  const bases = [
    "https://cdn.jsdelivr.net/gh/Stellarium/stellarium@v0.22.2/skycultures/western/",
    "https://cdn.jsdelivr.net/gh/Stellarium/stellarium@v23.4/skycultures/western/"
  ];

  const loadFab = (baseIdx) => {
    if (baseIdx >= bases.length) { constArtLoading = false; return; }
    const baseUrl = bases[baseIdx];
    fetch(baseUrl + "constellationsart.fab")
      .then(res => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(text => {
        constArtLoaded = true;
        constArtLoading = false;
        const lines = text.split(/\r?\n/);
        const hipMap = buildHipLookupMap();
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin("anonymous");
        const skyR = 378;

        const parsed = [];
        lines.forEach(raw => {
          const clean = raw.replace(/#.*$/, "").trim();
          if (!clean) return;
          const p = clean.split(/\s+/);
          if (p.length < 11) return;
          parsed.push({
            con: p[0],
            file: p[1],
            x1: parseFloat(p[2]), y1: parseFloat(p[3]), h1: p[4],
            x2: parseFloat(p[5]), y2: parseFloat(p[6]), h2: p[7],
            x3: parseFloat(p[8]), y3: parseFloat(p[9]), h3: p[10],
            built: false
          });
        });

        const buildAvailable = () => {
          const curMap = buildHipLookupMap();
          parsed.forEach(item => {
            if (item.built) return;
            const v1 = curMap.get(item.h1) || hipMap.get(item.h1);
            const v2 = curMap.get(item.h2) || hipMap.get(item.h2);
            const v3 = curMap.get(item.h3) || hipMap.get(item.h3);
            if (!v1 || !v2 || !v3) return;
            item.built = true;

            loader.load(baseUrl + item.file, (tex) => {
              tex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.magFilter = THREE.LinearFilter;
              const built = buildConstellationArtMesh(
                tex, v1, v2, v3,
                item.x1, item.y1, item.x2, item.y2, item.x3, item.y3,
                skyR
              );
              if (built && constArtGroup3D) {
                constArtGroup3D.add(built.mesh);
                constArtEntries.push(built);
              }
            }, undefined, () => {});
          });
        };

        buildAvailable();
        // השלמת איורים שכוכבי העוגן שלהם מגיעים מ-stars.14.json לאחר 3 שניות
        setTimeout(buildAvailable, 3200);
      })
      .catch(() => loadFab(baseIdx + 1));
  };

  loadFab(0);
}

function updateConstellationExtras3D(nightFactor, localUp) {
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  if (constBoundsLine3D) {
    constBoundsLine3D.visible = showConstellationBounds && isGroundMode;
    if (constBoundsLine3D.material) {
      constBoundsLine3D.material.opacity = Math.min(0.42, 0.24 + nightFactor * 0.18);
    }
  }
  if (constArtGroup3D) {
    const artVis = showConstellationArt && isGroundMode;
    constArtGroup3D.visible = artVis;
    if (artVis) {
      for (let i = 0; i < constArtEntries.length; i++) {
        const e = constArtEntries[i];
        const sinAlt = e.center.dot(localUp);
        if (gndOn && sinAlt < -0.22) {
          e.mesh.visible = false;
          continue;
        }
        const hFade = gndOn ? Math.min(1.0, Math.max(0.0, (sinAlt + 0.18) / 0.35)) : 1.0;
        e.mesh.visible = true;
        e.mat.opacity = Math.min(0.32, (0.15 + nightFactor * 0.17) * hFade);
      }
    }
  }
}

/* =========================================================================
   חלק ב׳: מעקב חי אחרי תחנת החלל הבינלאומית (ISS), האבל וטיאנגונג
   ========================================================================= */
const SATELLITES_CATALOG = [
  {
    id: "iss", norad: "25544", heb: "תחנת החלל הבינלאומית (ISS)", shortHeb: "ISS", eng: "ISS (ZARYA)",
    color: 0x38bdf8, mag: -3.2,
    fallbackL1: "1 25544U 98067A   26340.50000000  .00016717  00000-0  29850-3 0  9999",
    fallbackL2: "2 25544  51.6416 142.3850 0004210 118.4200 241.7300 15.49815234485120"
  },
  {
    id: "hst", norad: "20580", heb: "טלסקופ החלל האבל", shortHeb: "האבל", eng: "HST (Hubble)",
    color: 0xfbbf24, mag: 1.5,
    fallbackL1: "1 20580U 90037B   26340.50000000  .00002150  00000-0  95200-4 0  9992",
    fallbackL2: "2 20580  28.4695 215.1200 0002650 185.3100 174.7800 15.16842105742107"
  },
  {
    id: "css", norad: "48274", heb: "תחנת החלל טיאנגונג", shortHeb: "טיאנגונג", eng: "CSS (Tiangong)",
    color: 0x34d399, mag: -1.8,
    fallbackL1: "1 48274U 21035A   26340.50000000  .00019200  00000-0  22400-3 0  9999",
    fallbackL2: "2 48274  41.4730  86.4100 0005120 204.1500 155.9200 15.60412890321403"
  }
];

let satellitesRuntime = [];
let satellitesGlobeGroup = null;
let satellitesHorizonGroup = null;
let satellitesInitialized = false;
let satellitesLiveTleFetched = false;
let satLastArcBuildMs = 0;
let satLastArcKey = "";
let satGlowTex = null;

function createSatelliteGlowTexture() {
  if (satGlowTex) return satGlowTex;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.24, "rgba(186, 230, 253, 0.92)");
  g.addColorStop(0.55, "rgba(56, 189, 248, 0.28)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  satGlowTex = new THREE.CanvasTexture(c);
  satGlowTex.needsUpdate = true;
  return satGlowTex;
}

function setSatellitesVisible(v) {
  showSatellitesLayer = Boolean(v);
  const cb = document.getElementById(isGroundMode ? "chkHorizonSatellites" : "chkSpaceSatellites");
  if (cb) cb.checked = showSatellitesLayer;
  if (satellitesGlobeGroup) satellitesGlobeGroup.visible = showSatellitesLayer && !isGroundMode;
  if (satellitesHorizonGroup) satellitesHorizonGroup.visible = showSatellitesLayer && isGroundMode;
}

function setSatelliteOrbitsVisible(v) {
  showSatelliteOrbits = Boolean(v);
  const cb = document.getElementById(isGroundMode ? "chkHorizonSatelliteOrbits" : "chkSpaceSatelliteOrbits");
  if (cb) cb.checked = showSatelliteOrbits;
  satellitesRuntime.forEach(item => {
    if (item.globeTrackLine) {
      item.globeTrackLine.visible = showSatellitesLayer && showSatelliteOrbits && !isGroundMode;
    }
    if (item.horizonArcLine) {
      item.horizonArcLine.visible = showSatellitesLayer && showSatelliteOrbits && isGroundMode && item.visibleInHorizon;
    }
  });
  if (showSatelliteOrbits) {
    satLastArcKey = "";
    satLastArcBuildMs = 0;
  }
}

function fetchLiveSatelliteTles() {
  if (satellitesLiveTleFetched || typeof satellite === "undefined") return;
  satellitesLiveTleFetched = true;

  const parseTleBlock = (text) => {
    const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    for (let i = 0; i < lines.length - 1; i++) {
      if (lines[i].startsWith("1 ") && lines[i + 1].startsWith("2 ")) {
        const norad = lines[i].substring(2, 7).trim();
        const item = satellitesRuntime.find(s => s.data.norad === norad);
        if (item) {
          try {
            const rec = satellite.twoline2satrec(lines[i], lines[i + 1]);
            if (rec && !rec.error) {
              item.satrec = rec;
              item.tleSource = "חי (CelesTrak)";
              satLastArcKey = "";
            }
          } catch (e) {}
        }
      }
    }
  };

  fetch("https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle")
    .then(r => r.ok ? r.text() : "")
    .then(txt => { if (txt) parseTleBlock(txt); })
    .catch(() => {
      // גיבוי ייעודי ל-ISS מ-wheretheiss.at
      fetch("https://api.wheretheiss.at/v1/satellites/25544/tles")
        .then(r => r.ok ? r.json() : null)
        .then(j => {
          if (j && j.line1 && j.line2) {
            const iss = satellitesRuntime.find(s => s.data.id === "iss");
            if (iss) {
              const rec = satellite.twoline2satrec(j.line1, j.line2);
              if (rec && !rec.error) {
                iss.satrec = rec;
                iss.tleSource = "חי (WTIA)";
                satLastArcKey = "";
              }
            }
          }
        })
        .catch(() => {});
    });

  fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=20580&FORMAT=tle")
    .then(r => r.ok ? r.text() : "")
    .then(txt => { if (txt) parseTleBlock(txt); })
    .catch(() => {});
}

function initSatellites3D() {
  if (satellitesInitialized || typeof satellite === "undefined" || !threeEarthMesh) return;
  satellitesInitialized = true;

  satellitesGlobeGroup = new THREE.Group();
  threeEarthMesh.add(satellitesGlobeGroup);

  const glowTex = createSatelliteGlowTexture();

  SATELLITES_CATALOG.forEach(cfg => {
    let satrec = null;
    try {
      satrec = satellite.twoline2satrec(cfg.fallbackL1, cfg.fallbackL2);
    } catch (e) {}

    // א. אובייקטים על גלובוס כדור הארץ (מצב חלל)
    const globeDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 14, 14),
      new THREE.MeshBasicMaterial({ color: cfg.color })
    );
    globeDot.userData = { name: `🛰️ ${cfg.heb}`, radius: 0.25, isSatellite: true };
    satellitesGlobeGroup.add(globeDot);

    const globeTrackGeo = new THREE.BufferGeometry();
    const globeTrackLine = new THREE.Line(
      globeTrackGeo,
      new THREE.LineBasicMaterial({ color: cfg.color, transparent: true, opacity: cfg.id === "iss" ? 0.52 : 0.26 })
    );
    globeTrackLine.visible = showSatelliteOrbits;
    satellitesGlobeGroup.add(globeTrackLine);

    // ב. אובייקטים במבט האופק (ייווצרו כש-groundHorizonGroup קיים)
    const pickObj = {
      dir: new THREE.Vector3(0, 1, 0),
      mag: cfg.mag,
      name: `🛰️ ${cfg.heb}`,
      shortLabel: `🛰️ ${cfg.shortHeb}`,
      raDeg: 0, decDeg: 0,
      isSatellite: true,
      satData: cfg,
      altKm: 420,
      rangeKm: 800,
      speedKmS: 7.66,
      latDeg: 0, lonDeg: 0,
      azDeg: 0, elDeg: -90,
      isSunlit: true,
      tleSource: "אפמריס מובנה"
    };

    satellitesRuntime.push({
      data: cfg,
      satrec,
      tleSource: "אפמריס מובנה",
      globeDot,
      globeTrackLine,
      horizonSprite: null,
      horizonMat: null,
      horizonArcLine: null,
      pickObj,
      visibleInHorizon: false,
      worldPosHorizon: new THREE.Vector3(),
      glowTex
    });
  });

  fetchLiveSatelliteTles();
}

function ensureSatellitesHorizonGroup() {
  if (satellitesHorizonGroup || !groundHorizonGroup || !satellitesRuntime.length) return;
  satellitesHorizonGroup = new THREE.Group();
  groundHorizonGroup.add(satellitesHorizonGroup);

  satellitesRuntime.forEach(item => {
    const spMat = new THREE.SpriteMaterial({
      map: item.glowTex,
      color: item.data.color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sp = new THREE.Sprite(spMat);
    sp.visible = false;
    sp.renderOrder = 4;
    satellitesHorizonGroup.add(sp);

    const arcLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: item.data.color, transparent: true, opacity: 0.34, depthWrite: false })
    );
    arcLine.visible = false;
    arcLine.frustumCulled = false;
    satellitesHorizonGroup.add(arcLine);

    item.horizonSprite = sp;
    item.horizonMat = spMat;
    item.horizonArcLine = arcLine;
  });
}

function getSunEciUnitVec(utcDate) {
  if (typeof Astronomy !== "undefined") {
    const v = Astronomy.GeoVector("Sun", utcDate, false);
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  }
  return { x: 1, y: 0, z: 0 };
}

function isSatSunlitEci(posEci, sunUnit) {
  const proj = posEci.x * sunUnit.x + posEci.y * sunUnit.y + posEci.z * sunUnit.z;
  if (proj >= 0) return true;
  const r2 = posEci.x * posEci.x + posEci.y * posEci.y + posEci.z * posEci.z;
  const perp2 = Math.max(0, r2 - proj * proj);
  return perp2 > (6378.137 * 6378.137);
}

function updateSatellites3D(utcDate) {
  if (typeof satellite === "undefined") return;
  if (!satellitesInitialized) initSatellites3D();
  if (!satellitesRuntime.length) return;

  if (satellitesGlobeGroup) satellitesGlobeGroup.visible = showSatellitesLayer && !isGroundMode;
  if (isGroundMode) ensureSatellitesHorizonGroup();
  if (satellitesHorizonGroup) satellitesHorizonGroup.visible = showSatellitesLayer && isGroundMode;
  if (!showSatellitesLayer) return;

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const gmst = satellite.gstime(utcDate);
  const sunEci = getSunEciUnitVec(utcDate);
  const nowMs = performance.now();
  const arcKey = `${activeLocationKey}_${Math.floor(utcDate.getTime() / 20000)}_${isGroundMode ? 1 : 0}`;
  const rebuildArcs = (arcKey !== satLastArcKey) && (nowMs - satLastArcBuildMs > 450);
  if (rebuildArcs) {
    satLastArcKey = arcKey;
    satLastArcBuildMs = nowMs;
  }

  const earthR = 3.2;
  const fovNow = threeCamera ? threeCamera.fov : 60;
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;

  satellitesRuntime.forEach(item => {
    if (!item.satrec) return;
    const pv = satellite.propagate(item.satrec, utcDate);
    if (!pv || !pv.position || isNaN(pv.position.x)) return;

    const posEci = pv.position;
    const velEci = pv.velocity || { x: 0, y: 0, z: 0 };
    const posEcf = satellite.eciToEcf(posEci, gmst);
    const gd = satellite.eciToGeodetic(posEci, gmst);
    const latDeg = satellite.degreesLat(gd.latitude);
    const lonDeg = satellite.degreesLong(gd.longitude);
    const altKm = gd.height;
    const speedKmS = Math.hypot(velEci.x, velEci.y, velEci.z);
    const sunlit = isSatSunlitEci(posEci, sunEci);
    const look = satellite.ecfToLookAngles(obsGd, posEcf);
    const azDeg = ((look.azimuth * RAD_TO_DEG) % 360 + 360) % 360;
    const elDeg = look.elevation * RAD_TO_DEG;

    const pk = item.pickObj;
    pk.altKm = altKm;
    pk.rangeKm = look.rangeSat;
    pk.speedKmS = speedKmS;
    pk.latDeg = latDeg;
    pk.lonDeg = lonDeg;
    pk.azDeg = azDeg;
    pk.elDeg = elDeg;
    pk.isSunlit = sunlit;
    pk.tleSource = item.tleSource;
    pk.mag = sunlit ? item.data.mag : (item.data.mag + 4.5);

    // 1. מיקום ומסלול על גלובוס כדור הארץ (מצב חלל)
    const rGlobe = earthR * (1.0 + Math.max(0.068, altKm / 6371.0));
    const latR = latDeg * DEG_TO_RAD;
    const lonR = lonDeg * DEG_TO_RAD;
    item.globeDot.position.set(
      rGlobe * Math.cos(latR) * Math.cos(lonR),
      rGlobe * Math.sin(latR),
      -rGlobe * Math.cos(latR) * Math.sin(lonR)
    );

    if (item.globeTrackLine) {
      item.globeTrackLine.visible = showSatelliteOrbits && !isGroundMode;
    }
    if (showSatelliteOrbits && rebuildArcs && !isGroundMode) {
      const pts = [];
      const baseMs = utcDate.getTime();
      for (let m = -46; m <= 48; m += 2) {
        const dt = new Date(baseMs + m * 60000);
        const p2 = satellite.propagate(item.satrec, dt);
        if (!p2 || !p2.position || isNaN(p2.position.x)) continue;
        const g2 = satellite.eciToGeodetic(p2.position, satellite.gstime(dt));
        const r2 = earthR * (1.0 + Math.max(0.068, g2.height / 6371.0));
        pts.push(new THREE.Vector3(
          r2 * Math.cos(g2.latitude) * Math.cos(g2.longitude),
          r2 * Math.sin(g2.latitude),
          -r2 * Math.cos(g2.latitude) * Math.sin(g2.longitude)
        ));
      }
      if (pts.length > 2) {
        if (item.globeTrackLine.geometry) item.globeTrackLine.geometry.dispose();
        item.globeTrackLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      }
    }

    // 2. מיקום וקשת מעבר במבט האופק (כולל שבירה אטמוספרית כשהאטמוספירה פעילה)
    if (isGroundMode && item.horizonSprite && groundHorizonGroup) {
      const appElDeg = elDeg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(elDeg) : 0);
      const visibleNow = !gndOn || appElDeg >= 0.0;
      item.visibleInHorizon = visibleNow;
      item.horizonSprite.visible = visibleNow;

      const rSky = 320;
      const elR = appElDeg * DEG_TO_RAD;
      const azR = azDeg * DEG_TO_RAD;
      const lx = rSky * Math.cos(elR) * Math.sin(azR);
      const ly = rSky * Math.sin(elR);
      const lz = -rSky * Math.cos(elR) * Math.cos(azR);
      item.horizonSprite.position.set(lx, ly, lz);

      // עדכון וקטור הכיוון האקליפטי J2000 עבור נעילת מצלמה ופאנל נתונים
      if (typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid && threeZodiacGroup) {
        const { worldNorth, worldEast, worldUp } = lastHorizonBasis;
        const hDir = worldNorth.clone().multiplyScalar(Math.cos(azR)).addScaledVector(worldEast, Math.sin(azR));
        const wDir = hDir.multiplyScalar(Math.cos(elR)).addScaledVector(worldUp, Math.sin(elR)).normalize();
        pk.dir.copy(wDir).applyQuaternion(threeZodiacGroup.quaternion.clone().invert()).normalize();

        // חישוב RA/Dec J2000 אמיתי (ללא שבירה כפולה בפאנל הנתונים)
        const trueElR = elDeg * DEG_TO_RAD;
        const trueSatW = worldNorth.clone().multiplyScalar(Math.cos(azR)).addScaledVector(worldEast, Math.sin(azR))
          .multiplyScalar(Math.cos(trueElR)).addScaledVector(worldUp, Math.sin(trueElR)).normalize();
        const trueSatLocal = trueSatW.applyQuaternion(threeZodiacGroup.quaternion.clone().invert()).normalize();
        const eps = 23.4392911 * DEG_TO_RAD;
        const eqV = trueSatLocal.applyAxisAngle(new THREE.Vector3(1, 0, 0), eps).normalize();
        pk.decDeg = Math.asin(Math.max(-1, Math.min(1, eqV.y))) * RAD_TO_DEG;
        pk.raDeg = ((Math.atan2(-eqV.z, eqV.x) * RAD_TO_DEG) % 360 + 360) % 360;
      }

      const spSize = Math.max(1.2, 2 * rSky * Math.tan((fovNow * (sunlit ? 0.011 : 0.0065)) * DEG_TO_RAD));
      item.horizonSprite.scale.set(spSize, spSize, 1);
      item.horizonMat.opacity = sunlit ? 0.96 : 0.38;

      // קשת מעבר בשמיים (±6 דקות) — נדלקת ונכבית יחד עם קווי מסלול הלוויינים
      if (item.horizonArcLine) {
        if (!showSatelliteOrbits || !visibleNow) {
          item.horizonArcLine.visible = false;
        } else if (rebuildArcs) {
          const arcPts = [];
          const baseMs = utcDate.getTime();
          for (let s = -360; s <= 360; s += 15) {
            const dt = new Date(baseMs + s * 1000);
            const p2 = satellite.propagate(item.satrec, dt);
            if (!p2 || !p2.position || isNaN(p2.position.x)) continue;
            const l2 = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(p2.position, satellite.gstime(dt)));
            const e2Deg = l2.elevation * RAD_TO_DEG;
            const e2 = (e2Deg + (typeof getAtmosphericRefractionDeg === "function" ? getAtmosphericRefractionDeg(e2Deg) : 0)) * DEG_TO_RAD;
            if (!gndOn || e2 >= 0.0) {
              arcPts.push(new THREE.Vector3(
                rSky * Math.cos(e2) * Math.sin(l2.azimuth),
                rSky * Math.sin(e2),
                -rSky * Math.cos(e2) * Math.cos(l2.azimuth)
              ));
            }
          }
          if (arcPts.length >= 2) {
            if (item.horizonArcLine.geometry) item.horizonArcLine.geometry.dispose();
            item.horizonArcLine.geometry = new THREE.BufferGeometry().setFromPoints(arcPts);
            item.horizonArcLine.visible = true;
          } else {
            item.horizonArcLine.visible = false;
          }
        } else {
          const posAttr = item.horizonArcLine.geometry && item.horizonArcLine.geometry.attributes && item.horizonArcLine.geometry.attributes.position;
          item.horizonArcLine.visible = Boolean(posAttr && posAttr.count >= 2);
        }
      }
    }
  });
}

function findNearestSatelliteInHorizon(rayWorldDir, fovDeg) {
  if (!showSatellitesLayer || !isGroundMode || !satellitesRuntime.length || !threeZodiacGroup) return null;
  const zQuat = threeZodiacGroup.quaternion;
  const minDot = Math.cos(Math.max(0.18, Math.min(1.6, fovDeg * 0.028)) * DEG_TO_RAD);
  let best = null, bestDot = minDot;

  for (let i = 0; i < satellitesRuntime.length; i++) {
    const it = satellitesRuntime[i];
    if (!it.visibleInHorizon) continue;
    const wDir = it.pickObj.dir.clone().applyQuaternion(zQuat).normalize();
    const d = rayWorldDir.dot(wDir);
    if (d > bestDot) {
      bestDot = d;
      best = it.pickObj;
    }
  }
  return best;
}

// מציאת המעבר הגלוי הבא של לוויין (למשל ISS) מעל העיר הפעילה תוך 48 שעות
function findNextSatellitePass(satId = "iss") {
  if (typeof satellite === "undefined" || !satellitesRuntime.length) return null;
  const item = satellitesRuntime.find(s => s.data.id === satId) || satellitesRuntime[0];
  if (!item || !item.satrec) return null;

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
  const startMs = (jd - 2440587.5) * 86400000.0;
  const obsGd = {
    longitude: loc.lon * DEG_TO_RAD,
    latitude: loc.lat * DEG_TO_RAD,
    height: Math.max(0, Number(loc.elevation) || 0) / 1000.0
  };
  const observer = typeof Astronomy !== "undefined" ? new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0)) : null;

  let bestSunlitPass = null;
  let bestAnyPass = null;
  let inPass = false;
  let curPeakEl = -90, curPeakMs = 0, curSunlit = false, curNight = false;

  // סריקה של 48 שעות בצעדים של 45 שניות
  for (let sec = 60; sec <= 48 * 3600; sec += 45) {
    const ms = startMs + sec * 1000;
    const dt = new Date(ms);
    const pv = satellite.propagate(item.satrec, dt);
    if (!pv || !pv.position || isNaN(pv.position.x)) continue;
    const look = satellite.ecfToLookAngles(obsGd, satellite.eciToEcf(pv.position, satellite.gstime(dt)));
    const elDeg = look.elevation * RAD_TO_DEG;

    if (elDeg >= 8.0) {
      if (!inPass) {
        inPass = true;
        curPeakEl = elDeg;
        curPeakMs = ms;
        curSunlit = false;
        curNight = false;
      }
      if (elDeg > curPeakEl) {
        curPeakEl = elDeg;
        curPeakMs = ms;
      }
      if (!curSunlit && isSatSunlitEci(pv.position, getSunEciUnitVec(dt))) {
        curSunlit = true;
      }
      if (!curNight && observer) {
        const sEq = Astronomy.Equator("Sun", dt, observer, true, true);
        const sHor = Astronomy.Horizon(dt, observer, sEq.ra, sEq.dec, "normal");
        if (sHor.altitude < -4.0) curNight = true;
      }
    } else if (inPass) {
      inPass = false;
      if (curPeakEl >= 14.0) {
        const res = { item, peakUtcMs: curPeakMs, maxElDeg: curPeakEl, isVisibleNightPass: curSunlit && curNight };
        if (res.isVisibleNightPass && !bestSunlitPass) {
          bestSunlitPass = res;
          break; // מצאנו מעבר לילה מואר קרוב!
        }
        if (!bestAnyPass) bestAnyPass = res;
      }
    }
  }
  return bestSunlitPass || bestAnyPass;
}

function jumpToNextSatellitePass(satId = "iss") {
  const pass = findNextSatellitePass(satId);
  if (!pass) return;

  const targetUtc = new Date(pass.peakUtcMs);
  let tz = getLocationTimezone(activeLocationKey, targetUtc);
  let localDt = new Date(targetUtc.getTime() + tz * 3600000);
  const tzCheck = getLocationTimezone(activeLocationKey, new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate()));
  if (tzCheck !== tz) {
    tz = tzCheck;
    localDt = new Date(targetUtc.getTime() + tz * 3600000);
  }

  activeDate = new Date(localDt.getUTCFullYear(), localDt.getUTCMonth(), localDt.getUTCDate());
  activeMinuteOfDay = localDt.getUTCHours() * 60 + localDt.getUTCMinutes() + localDt.getUTCSeconds() / 60;

  if (typeof setSharedLayerForCurrentMode === "function") setSharedLayerForCurrentMode("satellites", true);
  else setSatellitesVisible(true);
  if (typeof sliderTime !== "undefined" && sliderTime) sliderTime.value = Math.floor(activeMinuteOfDay);
  if (typeof textClock !== "undefined" && textClock && typeof formatTime === "function") {
    textClock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  const obsPanel = document.getElementById("obsToolsPanel");
  if (obsPanel) obsPanel.classList.add("hidden");

  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  if (isGroundMode) {
    groundSelectedStar = pass.item.pickObj;
    groundTrackedTarget = null;
    groundTargetDir = null;
    isGroundLockActive = true;
    if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    if (typeof updateAstroInfoPanel === "function") updateAstroInfoPanel(true);
  }
}

/* =========================================================================
   חלק ג׳: שובלי תנועה (Trails — T) ועקומת אנלמה שנתית לשמש
   ========================================================================= */
let motionTrailLine3D = null;
let motionTrailLastKey = "";
let motionTrailLabel = "";

let analemmaLine3D = null;
let analemmaLastKey = "";
let analemmaMonthPoints = []; // [{ localPos, label }]

function setMotionTrailsVisible(v) {
  showMotionTrails = Boolean(v);
  if (motionTrailLine3D) motionTrailLine3D.visible = showMotionTrails && isGroundMode;
  const btn = document.getElementById("btnToggleMotionTrails");
  if (btn) {
    btn.classList.toggle("bg-amber-600/80", showMotionTrails);
    btn.classList.toggle("text-white", showMotionTrails);
    btn.classList.toggle("border-amber-400", showMotionTrails);
    btn.textContent = showMotionTrails ? "➰ שובל תנועה (T): פעיל" : "➰ הפעל שובל תנועה לעצם (T)";
  }
  motionTrailLastKey = "";
}

function setSolarAnalemmaVisible(v) {
  showSolarAnalemma = Boolean(v);
  if (analemmaLine3D) analemmaLine3D.visible = showSolarAnalemma && isGroundMode;
  const btn = document.getElementById("btnToggleAnalemma");
  if (btn) {
    btn.classList.toggle("bg-orange-600/80", showSolarAnalemma);
    btn.classList.toggle("text-white", showSolarAnalemma);
    btn.classList.toggle("border-orange-400", showSolarAnalemma);
    btn.textContent = showSolarAnalemma ? "♾️ אנלמה שנתית לשמש: פעילה" : "♾️ הצג עקומת אנלמה שנתית לשמש";
  }
  analemmaLastKey = "";
}

function updateMotionTrail3D(jd, utcDate) {
  if (!threeZodiacGroup) return;
  if (!showMotionTrails || !isGroundMode || typeof Astronomy === "undefined") {
    if (motionTrailLine3D) motionTrailLine3D.visible = false;
    return;
  }

  // זיהוי העצם למעקב (העצם הנבחר, או מאדים כברירת מחדל קלאסית ללולאת נסיגה!)
  let targetId = "mars";
  let astroBody = "Mars";
  let minorItem = null;
  let spanDays = 165;
  let hexCol = 0xf87171;
  motionTrailLabel = "מאדים";

  if (groundTrackedTarget) {
    if (groundTrackedTarget === threeSunMesh) {
      targetId = "sun"; astroBody = "Sun"; spanDays = 182; hexCol = 0xfbbf24; motionTrailLabel = "השמש";
    } else if (groundTrackedTarget === threeMoonMesh) {
      targetId = "moon"; astroBody = "Moon"; spanDays = 14; hexCol = 0xe2e8f0; motionTrailLabel = "הירח";
    } else {
      const pObj = threePlanets.find(p => p.mesh === groundTrackedTarget);
      if (pObj && ASTRO_BODY_MAP[pObj.data.id]) {
        targetId = pObj.data.id;
        astroBody = ASTRO_BODY_MAP[pObj.data.id];
        hexCol = pObj.data.color || 0x38bdf8;
        motionTrailLabel = pObj.data.name;
        spanDays = (targetId === "mercury") ? 45 : (targetId === "venus" ? 95 : 170);
      }
    }
  } else if (groundSelectedStar && groundSelectedStar.isMinorBody && groundSelectedStar.minorData) {
    minorItem = groundSelectedStar.minorData;
    targetId = `minor_${minorItem.id}`;
    astroBody = null;
    hexCol = minorItem.color || 0x22d3ee;
    motionTrailLabel = minorItem.heb;
    spanDays = minorItem.category === "comet" ? 65 : 140;
  }

  // עבור הירח: מתחשבים בפרלקסה הטופוצנטרית (הזזת נקודת המבט לפני כדוה״א — עד ~1°!)
  // ולכן המפתח מתעדכן בקצב עדין עם סיבוב כדור הארץ ושינוי מיקום כדי שהמסלול יישב בול על מרכז הירח
  const hasTopoBasis = (typeof lastHorizonBasis !== "undefined" && lastHorizonBasis.valid);
  const isMoonTrail = (targetId === "moon");
  const key = isMoonTrail
    ? `moon_${activeLocationKey}_${Math.floor(jd * 720)}`
    : `${targetId}_${Math.floor(jd * 2)}`;
  if (key === motionTrailLastKey && motionTrailLine3D) {
    motionTrailLine3D.visible = true;
    return;
  }
  motionTrailLastKey = key;

  const steps = isMoonTrail ? 224 : 160;
  const rTrail = 380;
  const posArr = new Float32Array((steps + 1) * 3);
  const colArr = new Float32Array((steps + 1) * 3);
  const baseC = new THREE.Color(hexCol);
  const baseMs = utcDate.getTime();
  const invZQuat = threeZodiacGroup.quaternion.clone().invert();
  const AU_IN_ER = 149597870.7 / 6371.0;
  let count = 0;

  for (let i = 0; i <= steps; i++) {
    const frac = (i / steps) * 2.0 - 1.0; // -1 .. +1
    const dDays = frac * spanDays;
    const sampleDate = new Date(baseMs + dDays * 86400000);
    let dirVec = null;

    if (isMoonTrail) {
      // מסלול הירח החודשי על רקע הכוכבים מוזז לנקודת התצפית הטופוצנטרית (r_moon(t) - r_obs_now)
      const mEclAU = astroEqjToThreeEcliptic(Astronomy.GeoMoon(sampleDate));
      const mVecER = mEclAU.multiplyScalar(AU_IN_ER);
      if (hasTopoBasis) mVecER.sub(lastHorizonBasis.worldUp);
      dirVec = mVecER.normalize().applyQuaternion(invZQuat);
    } else if (astroBody) {
      dirVec = astroEqjToThreeEcliptic(Astronomy.GeoVector(astroBody, sampleDate, true)).normalize().applyQuaternion(invZQuat);
    } else if (minorItem && typeof solveMinorBodyHelioPosVel === "function") {
      const ePos = astroEqjToThreeEcliptic(Astronomy.HelioVector("Earth", sampleDate));
      const bPos = minorItem.useAstroPluto
        ? astroEqjToThreeEcliptic(Astronomy.HelioVector("Pluto", sampleDate))
        : solveMinorBodyHelioPosVel(minorItem, jd + dDays).pos;
      dirVec = bPos.sub(ePos).normalize().applyQuaternion(invZQuat);
    }
    if (!dirVec) continue;

    posArr[count * 3]     = dirVec.x * rTrail;
    posArr[count * 3 + 1] = dirVec.y * rTrail;
    posArr[count * 3 + 2] = dirVec.z * rTrail;

    // דהייה אלגנטית בשני הקצוות והדגשה סביב התאריך הנוכחי
    const fade = Math.max(0.18, 1.0 - Math.pow(Math.abs(frac), 1.4) * 0.82);
    colArr[count * 3]     = baseC.r * fade;
    colArr[count * 3 + 1] = baseC.g * fade;
    colArr[count * 3 + 2] = baseC.b * fade;
    count++;
  }

  if (count < 2) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posArr.slice(0, count * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colArr.slice(0, count * 3), 3));

  if (!motionTrailLine3D) {
    const trailMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.90, depthWrite: false });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(trailMat, "motionTrail");
    motionTrailLine3D = new THREE.Line(geo, trailMat);
    motionTrailLine3D.frustumCulled = false;
    threeZodiacGroup.add(motionTrailLine3D);
  } else {
    if (motionTrailLine3D.geometry) motionTrailLine3D.geometry.dispose();
    motionTrailLine3D.geometry = geo;
  }
  motionTrailLine3D.visible = true;
}

function updateSolarAnalemma3D() {
  if (!groundHorizonGroup) return;
  if (!showSolarAnalemma || !isGroundMode || typeof Astronomy === "undefined") {
    if (analemmaLine3D) analemmaLine3D.visible = false;
    analemmaMonthPoints = [];
    return;
  }

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const yr = activeDate.getFullYear();
  const minBucket = Math.round(activeMinuteOfDay);
  const fixedTz = getLocationTimezone(activeLocationKey, activeDate);
  const atmoRefrMode = (typeof showAtmosphere === "undefined" || showAtmosphere) ? "normal" : undefined;
  const key = `${activeLocationKey}_${yr}_${minBucket}_${fixedTz}_${atmoRefrMode ? 1 : 0}`;

  if (key === analemmaLastKey && analemmaLine3D) {
    analemmaLine3D.visible = true;
    return;
  }
  analemmaLastKey = key;

  const observer = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));
  const rAna = 335;
  const pts = [];
  analemmaMonthPoints = [];
  const monthNames = ["ינו׳", "פבר׳", "מרץ", "אפר׳", "מאי", "יוני", "יולי", "אוג׳", "ספט׳", "אוק׳", "נוב׳", "דצמ׳"];

  const altAzToRigVec = (altDeg, azDeg) => {
    const aR = altDeg * DEG_TO_RAD;
    const zR = azDeg * DEG_TO_RAD;
    return new THREE.Vector3(
      rAna * Math.cos(aR) * Math.sin(zR),
      rAna * Math.sin(aR),
      -rAna * Math.cos(aR) * Math.cos(zR)
    );
  };

  for (let d = 0; d <= 365; d += 4) {
    const dt = new Date(Date.UTC(yr, 0, 1 + d, 0, 0, 0) + (activeMinuteOfDay - fixedTz * 60) * 60000);
    const eq = Astronomy.Equator("Sun", dt, observer, true, true);
    const hor = Astronomy.Horizon(dt, observer, eq.ra, eq.dec, atmoRefrMode);
    pts.push(altAzToRigVec(hor.altitude, hor.azimuth));
  }

  for (let m = 0; m < 12; m++) {
    const dt = new Date(Date.UTC(yr, m, 1, 0, 0, 0) + (activeMinuteOfDay - fixedTz * 60) * 60000);
    const eq = Astronomy.Equator("Sun", dt, observer, true, true);
    const hor = Astronomy.Horizon(dt, observer, eq.ra, eq.dec, atmoRefrMode);
    analemmaMonthPoints.push({
      localPos: altAzToRigVec(hor.altitude, hor.azimuth),
      altDeg: hor.altitude,
      label: monthNames[m]
    });
  }

  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  if (!analemmaLine3D) {
    analemmaLine3D = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, depthWrite: false })
    );
    analemmaLine3D.frustumCulled = false;
    groundHorizonGroup.add(analemmaLine3D);
  } else {
    if (analemmaLine3D.geometry) analemmaLine3D.geometry.dispose();
    analemmaLine3D.geometry = geo;
  }
  analemmaLine3D.visible = true;
}

/* =========================================================================
   חלק ד׳: שכבת תוויות 2D עבור 88 קבוצות, לוויינים ונקודות האנלמה
   ========================================================================= */
function collectAdvancedSkyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, outCandidates) {
  const proj = new THREE.Vector3();
  const tmpW = new THREE.Vector3();
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;

  // 1. תוויות לוויינים (ISS, האבל, טיאנגונג)
  if (showSatellitesLayer && satellitesRuntime.length) {
    for (let i = 0; i < satellitesRuntime.length; i++) {
      const it = satellitesRuntime[i];
      if (!it.visibleInHorizon) continue;
      if (it.pickObj.dir.dot(localCamFwd) < cosViewCone) continue;

      tmpW.copy(it.pickObj.dir).applyQuaternion(zQuat).normalize();
      proj.copy(camPos).addScaledVector(tmpW, 100).project(threeCamera);
      if (proj.z > 1.0 || proj.z < -1.0) continue;
      const sx = (proj.x * 0.5 + 0.5) * cssW;
      const sy = (-proj.y * 0.5 + 0.5) * cssH;
      if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

      const isSel = (groundSelectedStar === it.pickObj);
      outCandidates.push({
        sx, sy,
        label: `🛰️ ${it.data.shortHeb}${it.pickObj.isSunlit ? "" : " (בצל)"}`,
        type: "meteor",
        alpha: isSel ? 1.0 : (it.pickObj.isSunlit ? 0.96 : 0.62),
        priority: isSel ? 1250 : 340,
        isSelected: isSel,
        hideIcon: true
      });
    }
  }

  // 2. שמות כל 88 קבוצות הכוכבים בעברית (נעלמות בעדינות בזום עמוק < 12°)
  if (showConstellationNames88 && fovNow >= 11.0 && nightFactor > 0.06 && constellationCentroids88.length) {
    const zoomFade = Math.min(1.0, Math.max(0.0, (fovNow - 11.0) / 14.0));
    for (let i = 0; i < constellationCentroids88.length; i++) {
      const c = constellationCentroids88[i];
      const info = CONSTELLATIONS_88_HEB[c.id];
      if (!info) continue;
      const cAppDir = (typeof refractLocalDir === "function") ? refractLocalDir(c.dir, localUp) : c.dir;
      const sinAlt = cAppDir.dot(localUp);
      if (gndOn && sinAlt < 0.015) continue;
      if (cAppDir.dot(localCamFwd) < cosViewCone) continue;

      tmpW.copy(cAppDir).applyQuaternion(zQuat).normalize();
      proj.copy(camPos).addScaledVector(tmpW, 100).project(threeCamera);
      if (proj.z > 1.0 || proj.z < -1.0) continue;
      const sx = (proj.x * 0.5 + 0.5) * cssW;
      const sy = (-proj.y * 0.5 + 0.5) * cssH;
      if (sx < 24 || sx > cssW - 24 || sy < 18 || sy > cssH - 18) continue;

      const hFade = gndOn ? Math.min(1.0, Math.max(0.0, sinAlt / 0.16)) : 1.0;
      outCandidates.push({
        sx, sy,
        label: info.heb,
        type: c.isZodiac ? "constZodiac" : "constellation",
        alpha: Math.min(0.76, nightFactor * hFade * zoomFade * (c.isZodiac ? 0.80 : 0.62)),
        priority: c.isZodiac ? 140 : 92,
        isSelected: false,
        hideIcon: true
      });
    }
  }
}

function renderAnalemmaOverlay2D(ctx, cssW, cssH) {
  if (!showSolarAnalemma || !analemmaMonthPoints.length || !groundHorizonGroup || !threeCamera) return;
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const tmpW = new THREE.Vector3();

  ctx.save();
  ctx.font = "700 10.5px 'Assistant', sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i < analemmaMonthPoints.length; i++) {
    const mp = analemmaMonthPoints[i];
    if (gndOn && mp.altDeg < 0.0) continue;
    tmpW.copy(mp.localPos).applyMatrix4(groundHorizonGroup.matrixWorld).project(threeCamera);
    if (tmpW.z > 1.0 || tmpW.z < -1.0) continue;
    const sx = (tmpW.x * 0.5 + 0.5) * cssW;
    const sy = (-tmpW.y * 0.5 + 0.5) * cssH;
    if (sx < 12 || sx > cssW - 12 || sy < 12 || sy > cssH - 12) continue;

    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(sx, sy, 3.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
    ctx.strokeText(mp.label, sx - 6, sy);
    ctx.fillStyle = "#fde68a";
    ctx.fillText(mp.label, sx - 6, sy);
  }
  ctx.restore();
}

/* =========================================================================
   חלק ה׳: חישוב קו אורך מרכזי System II של צדק ומצב הכתם האדום הגדול (GRS)
   ========================================================================= */
function getJupiterSystemIIInfo(jd, lightTimeDays = 0) {
  const effDays = (jd - 2451545.0) - lightTimeDays;
  // נוסחת IAU/ALPO System II לקו האורך המרכזי של צדק (מעלות מערבה)
  const cm2Deg = ((43.3 + 870.27003539 * effDays) % 360 + 360) % 360;
  // קו אורך הכתם האדום הגדול (GRS) ב-System II (~68° בשנת 2026, נסחף ~+1.4° בשנה)
  const yrsFrom2026 = (jd - 2461041.5) / 365.25;
  const grsLon = ((68.0 + yrsFrom2026 * 1.4) % 360 + 360) % 360;
  let diff = ((grsLon - cm2Deg + 540) % 360) - 180;
  const visible = Math.abs(diff) <= 68;
  const statusHeb = visible
    ? `בצד הנראה (${Math.abs(diff) < 8 ? "במרכז הדיסקה!" : (diff > 0 ? Math.round(diff) + "° לפני המעבר" : Math.round(-diff) + "° אחרי המעבר")})`
    : "בצד האחורי של צדק כרגע";
  return { cm2Deg, grsLon, diffDeg: diff, visible, statusHeb };
}

function resetSkyAdvancedForSpaceMode() {
  if (constBoundsLine3D) constBoundsLine3D.visible = false;
  if (constArtGroup3D) constArtGroup3D.visible = false;
  if (motionTrailLine3D) motionTrailLine3D.visible = false;
  if (analemmaLine3D) analemmaLine3D.visible = false;
  if (satellitesHorizonGroup) satellitesHorizonGroup.visible = false;
}

function initSkyAdvancedUI() {
  if (advUiInitialized) return;
  advUiInitialized = true;

  // מתגי הלוויינים מנוהלים בנפרד לכל מסך (חלל / אופק) דרך app-ui.js
  document.getElementById("chkConstNames88")?.addEventListener("change", (e) => setConstellationNames88Visible(e.target.checked));
  document.getElementById("chkConstBounds")?.addEventListener("change", (e) => setConstellationBoundsVisible(e.target.checked));
  document.getElementById("chkConstArt")?.addEventListener("change", (e) => setConstellationArtVisible(e.target.checked));
  document.getElementById("btnToggleMotionTrails")?.addEventListener("click", () => setMotionTrailsVisible(!showMotionTrails));
  document.getElementById("btnToggleAnalemma")?.addEventListener("click", () => setSolarAnalemmaVisible(!showSolarAnalemma));

  // קיצורי מקלדת: B (גבולות 88 קבוצות), R (איורי קבוצות), T (שובל תנועה)
  document.addEventListener("keydown", (e) => {
    if (!isGroundMode || activeView !== "horizon") return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const k = e.key.toLowerCase();
    if (k === "b" || e.code === "KeyB") { e.preventDefault(); setConstellationBoundsVisible(!showConstellationBounds); }
    else if (k === "r" || e.code === "KeyR") { e.preventDefault(); setConstellationArtVisible(!showConstellationArt); }
    else if (k === "t" || e.code === "KeyT") { e.preventDefault(); setMotionTrailsVisible(!showMotionTrails); }
  });
}
