/* =========================================================================
   planet-moons.js — מנוע 29 ירחי מערכת השמש (TASS 1.7 / GUST86 / MarsSat + NASA)
   ========================================================================= */
let saturnMoonsGroup3D = null;
let saturnMoonsList = [];
let saturnMoonGlowTexture = null;
let planetMoonsInitialized = false;
const planetMoonsGroups = {};

const STELLARIUM_TEX_BASE = "https://cdn.jsdelivr.net/gh/Stellarium/stellarium@master/textures/";

const PLANET_MOONS_CONFIG = {
  mars: {
    shortName: "מאדים",
    fullName: "מאדים (Mars)",
    radiusKm: 3390,
    moons: [
      { id: "phobos", heb: "פובוס",  eng: "Phobos", distR: 2.766, radR: 0.00332, radiusKm: 11.3, period: 0.31891023, mag: 11.8, e: 0.0151, inc: 1.09, node: 207.7, varpi: 150.1, L0: 158.0, color: 0xb8a38f, tex: "phobos.png", style: "cratered", note: "מקיף את מאדים מהר יותר מהסיבוב העצמי של מאדים (זורח במערב!)" },
      { id: "deimos", heb: "דיימוס", eng: "Deimos", distR: 6.921, radR: 0.00183, radiusKm: 6.2,  period: 1.2624407,  mag: 12.9, e: 0.0003, inc: 0.93, node: 24.5,  varpi: 260.7, L0: 292.0, color: 0xc2b09c, tex: "deimos.png", style: "cratered", note: "הירח החיצוני והקטן יותר של מאדים" }
    ]
  },
  saturn: {
    shortName: "שבתאי",
    fullName: "שבתאי (Saturn)",
    radiusKm: 58232,
    moons: [
      // אורכים ממוצעים (L0) ואליפטיות מכוילים לתקן IAU J2000 (קשר עלייה Q) מול סטלריום
      { id: "titan",      heb: "טיטאן",     eng: "Titan",      distR: 20.98,  radR: 0.0442,  radiusKm: 2575, period: 15.945421,  mag: 8.4,  e: 0.0288, inc: 0.35,   node: 28.06,  varpi: 208.59, wdot: 0.00142, L0: 11.90,  color: 0xf5b942, tex: "titan.png",     style: "titan",    note: "הירח הגדול ביותר של שבתאי (בעל אטמוספירה כתומה סמיכה)" },
      { id: "rhea",       heb: "ריאה",      eng: "Rhea",       distR: 9.05,   radR: 0.0131,  radiusKm: 764,  period: 4.518212,   mag: 9.7,  e: 0.0010, inc: 0.35,   node: 351.0,  varpi: 235.0,  L0: 226.1,  color: 0xe2e8f0, tex: "rhea.png",      style: "icy",      note: "הירח השני בגודלו של שבתאי" },
      { id: "tethys",     heb: "תטיס",      eng: "Tethys",     distR: 5.06,   radR: 0.0091,  radiusKm: 531,  period: 1.8878022,  mag: 10.2, e: 0.0001, inc: 1.09,   node: 259.8,  varpi: 259.8,  L0: 270.3,  color: 0xf1f5f9, tex: "tethys.png",    style: "icy",      note: "ירח קרח מלווה בירחים הטרויאניים טלסטו וקליפסו" },
      { id: "dione",      heb: "דיונה",     eng: "Dione",      distR: 6.48,   radR: 0.0096,  radiusKm: 561,  period: 2.7369147,  mag: 10.4, e: 0.0022, inc: 0.03,   node: 168.0,  varpi: 168.0,  L0: 179.0,  color: 0xe2e8f0, tex: "dione.png",     style: "icy",      note: "ירח קרח בעל צוקי קרח בהירים (תהודה 2:1 עם אנקלדוס)" },
      { id: "iapetus",    heb: "יאפטוס",    eng: "Iapetus",    distR: 61.15,  radR: 0.0126,  radiusKm: 735,  period: 79.3215,    mag: 11.1, e: 0.0286, inc: 15.47,  node: 139.0,  varpi: 271.6,  L0: 134.2,  color: 0xd6cfc2, tex: "iapetus.png",   style: "iapetus",  note: "ירח חיצוני במסלול נטוי (15.5°) בעל חצי כדור כהה וחצי בהיר" },
      { id: "enceladus",  heb: "אנקלדוס",   eng: "Enceladus",  distR: 4.09,   radR: 0.0043,  radiusKm: 252,  period: 1.3702179,  mag: 11.7, e: 0.0047, inc: 0.01,   node: 169.5,  varpi: 169.5,  L0: 200.3,  color: 0xffffff, tex: "enceladus.png", style: "enceladus",note: "ירח קרח פעיל עם גייזרים של מים המזינים את טבעת E" },
      { id: "mimas",      heb: "מימאס",     eng: "Mimas",      distR: 3.19,   radR: 0.0034,  radiusKm: 198,  period: 0.9424220,  mag: 12.9, e: 0.0196, inc: 1.57,   node: 173.0,  varpi: 145.5,  L0: 159.7,  color: 0xdbeafe, tex: "mimas.png",     style: "mimas",    note: "בעל מכתש הרשל הענק; יוצר את מרווח קאסיני בטבעות" },
      { id: "hyperion",   heb: "היפריון",   eng: "Hyperion",   distR: 25.43,  radR: 0.0023,  radiusKm: 135,  period: 21.27661,   mag: 14.2, e: 0.1230, inc: 0.43,   node: 120.0,  varpi: 148.0,  L0: 177.0,  color: 0xd4c4b0, tex: "hyperion.png",  style: "cratered", note: "ירח ספוגי בעל סיבוב כאוטי ותהודה 4:3 עם טיטאן" },
      { id: "janus",      heb: "יאנוס",     eng: "Janus",      distR: 2.60,   radR: 0.0015,  radiusKm: 89,   period: 0.694660,   mag: 14.4, e: 0.0068, inc: 0.16,   node: 48.0,   varpi: 48.0,   L0: 112.0,  color: 0xcbd5e1, tex: "janus.png",     style: "cratered", note: "חולק מסלול משותף עם אפימתאוס" },
      { id: "epimetheus", heb: "אפימתאוס",  eng: "Epimetheus", distR: 2.60,   radR: 0.0010,  radiusKm: 58,   period: 0.694333,   mag: 15.6, e: 0.0098, inc: 0.35,   node: 228.0,  varpi: 228.0,  L0: 290.0,  color: 0xcbd5e1, tex: "epimetheus.png",style: "cratered", note: "מחליף מסלול עם יאנוס אחת ל-4 שנים" },
      { id: "prometheus", heb: "פרומתאוס",  eng: "Prometheus", distR: 2.39,   radR: 0.00074, radiusKm: 43,   period: 0.612990,   mag: 15.8, e: 0.0022, inc: 0.01,   node: 0.0,    varpi: 0.0,    L0: 45.0,   color: 0xe2e8f0, tex: "prometheus.png",style: "cratered", note: "ירח רועה בשוליים הפנימיים של טבעת F" },
      { id: "phoebe",     heb: "פויבה",     eng: "Phoebe",     distR: 222.49, radR: 0.0018,  radiusKm: 106,  period: 550.5646,   mag: 16.4, e: 0.1635, inc: 151.8,  node: 240.0,  varpi: 185.0,  L0: 85.0,   color: 0x94a3b8, tex: "phoebe.png",    style: "cratered", note: "ירח חיצוני כהה במסלול הפוך (רטרוגרדי)" },
      { id: "pandora",    heb: "פנדורה",    eng: "Pandora",    distR: 2.43,   radR: 0.00070, radiusKm: 41,   period: 0.628504,   mag: 16.5, e: 0.0042, inc: 0.05,   node: 0.0,    varpi: 0.0,    L0: 215.0,  color: 0xe2e8f0, tex: "pandora.png",   style: "cratered", note: "ירח רועה בשוליים החיצוניים של טבעת F" },
      { id: "helene",     heb: "הלנה",      eng: "Helene",     distR: 6.48,   radR: 0.00031, radiusKm: 18,   period: 2.7369147,  mag: 18.4, e: 0.0022, inc: 0.21,   node: 168.0,  varpi: 168.0,  L0: 239.0,  color: 0xcbd5e1, tex: "helene.png",    style: "icy",      note: "ירח טרויאני (נקודת L4 — 60° לפני דיונה)" },
      { id: "telesto",    heb: "טלסטו",     eng: "Telesto",    distR: 5.06,   radR: 0.00021, radiusKm: 12,   period: 1.8878022,  mag: 18.5, e: 0.0002, inc: 1.19,   node: 259.8,  varpi: 259.8,  L0: 330.3,  color: 0xcbd5e1, tex: "telesto.png",   style: "icy",      note: "ירח טרויאני (נקודת L4 — 60° לפני תטיס)" },
      { id: "calypso",    heb: "קליפסו",    eng: "Calypso",    distR: 5.06,   radR: 0.00019, radiusKm: 11,   period: 1.8878022,  mag: 18.7, e: 0.0005, inc: 1.56,   node: 259.8,  varpi: 259.8,  L0: 210.3,  color: 0xcbd5e1, tex: "calypso.png",   style: "icy",      note: "ירח טרויאני (נקודת L5 — 60° אחרי תטיס)" },
      { id: "atlas",      heb: "אטלס",      eng: "Atlas",      distR: 2.36,   radR: 0.00026, radiusKm: 15,   period: 0.601695,   mag: 19.0, e: 0.0012, inc: 0.003,  node: 0.0,    varpi: 0.0,    L0: 160.0,  color: 0xe2e8f0, tex: "atlas.png",     style: "icy",      note: "ירח זעיר בקצה החיצוני של טבעת A" },
      { id: "pan",        heb: "פאן",       eng: "Pan",        distR: 2.29,   radR: 0.00024, radiusKm: 14,   period: 0.575051,   mag: 19.4, e: 0.0001, inc: 0.001,  node: 0.0,    varpi: 0.0,    L0: 28.0,   color: 0xe2e8f0, tex: "pan.png",       style: "icy",      note: "נע בתוך רווח אנקה (Encke Gap) שבטבעת A" },
      { id: "daphnis",    heb: "דפניס",     eng: "Daphnis",    distR: 2.34,   radR: 0.00012, radiusKm: 4,    period: 0.594080,   mag: 21.0, e: 0.0001, inc: 0.004,  node: 0.0,    varpi: 0.0,    L0: 305.0,  color: 0xe2e8f0, tex: "daphnis.png",   style: "icy",      note: "נע בתוך רווח קילר (Keeler Gap) ויוצר גלים בטבעת" }
    ]
  },
  uranus: {
    shortName: "אורנוס",
    fullName: "אורנוס (Uranus)",
    radiusKm: 25362,
    moons: [
      // אורנוס מסתובב הפוך סביב הקוטב IAU שלו (inc ~ 180° מדמה בדיוק תנועה עם סיבוב הטבעות)
      { id: "titania", heb: "טיטניה",  eng: "Titania", distR: 17.188, radR: 0.03109, radiusKm: 788.4, period: 8.705872,  mag: 13.9, e: 0.0011, inc: 179.66, node: 99.8,  varpi: 284.4, L0: 24.6,  color: 0xd8d2c8, tex: "titania.png", style: "icy",      note: "הירח הגדול ביותר של אורנוס" },
      { id: "oberon",  heb: "אוברון",  eng: "Oberon",  distR: 23.008, radR: 0.03002, radiusKm: 761.4, period: 13.463234, mag: 14.1, e: 0.0014, inc: 179.94, node: 279.8, varpi: 104.4, L0: 283.1, color: 0xc9bfb5, tex: "oberon.png",  style: "cratered", note: "החיצוני מבין חמשת הירחים הגדולים של אורנוס" },
      { id: "ariel",   heb: "אריאל",   eng: "Ariel",   distR: 7.532,  radR: 0.02283, radiusKm: 578.9, period: 2.520379,  mag: 14.3, e: 0.0012, inc: 179.74, node: 22.4,  varpi: 115.3, L0: 156.2, color: 0xe6e8ec, tex: "ariel.png",   style: "icy",      note: "הירח הבהיר ביותר של אורנוס, חרוץ עמקי קרח" },
      { id: "umbriel", heb: "אומבריאל",eng: "Umbriel", distR: 10.500, radR: 0.02305, radiusKm: 584.7, period: 4.144177,  mag: 15.0, e: 0.0039, inc: 179.87, node: 33.5,  varpi: 84.7,  L0: 12.8,  color: 0x8d8f96, tex: "umbriel.png", style: "cratered", note: "הירח הכהה ביותר מבין הירחים הגדולים של אורנוס" },
      { id: "miranda", heb: "מירנדה",  eng: "Miranda", distR: 5.102,  radR: 0.00930, radiusKm: 235.8, period: 1.413479,  mag: 16.3, e: 0.0013, inc: 175.77, node: 326.4, varpi: 68.3,  L0: 311.3, color: 0xd4d7dd, tex: "miranda.png", style: "icy",      note: "בעל צוקים בגובה 20 ק״מ ותוואי קרקע משובצים" }
    ]
  },
  neptune: {
    shortName: "נפטון",
    fullName: "נפטון (Neptune)",
    radiusKm: 24622,
    moons: [
      { id: "triton",  heb: "טריטון",  eng: "Triton",  distR: 14.408, radR: 0.05497, radiusKm: 1353.4, period: 5.876854, mag: 13.5, e: 0.0000, inc: 156.88, node: 177.6, varpi: 220.5, L0: 264.0, color: 0xe8d9cf, tex: "triton.png",  style: "triton",   note: "הירח הגדול היחיד במערכת השמש במסלול הפוך (גייזרים של חנקן)" },
      { id: "nereid",  heb: "נראידה",  eng: "Nereid",  distR: 223.94, radR: 0.00725, radiusKm: 178.5,  period: 360.136,  mag: 19.2, e: 0.7507, inc: 7.09,   node: 334.8, varpi: 281.0, L0: 35.0,  color: 0xb8bec8, tex: "nereid.png",  style: "cratered", note: "בעל המסלול האליפטי ביותר מבין ירחי מערכת השמש (e=0.75)" },
      { id: "proteus", heb: "פרוטאוס", eng: "Proteus", distR: 4.778,  radR: 0.00853, radiusKm: 210.0,  period: 1.122315, mag: 20.3, e: 0.0005, inc: 0.52,   node: 0.0,   varpi: 0.0,   L0: 145.0, color: 0x9aa0a8, tex: "proteus.png", style: "cratered", note: "הירח השני בגודלו של נפטון, צורתו לא-כדורית וכהה" }
    ]
  }
};

function createSaturnMoonGlowTexture() {
  if (saturnMoonGlowTexture) return saturnMoonGlowTexture;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.24, "rgba(255, 250, 235, 0.85)");
  g.addColorStop(0.55, "rgba(210, 228, 255, 0.24)");
  g.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  saturnMoonGlowTexture = new THREE.CanvasTexture(c);
  saturnMoonGlowTexture.needsUpdate = true;
  return saturnMoonGlowTexture;
}

function createProceduralMoonTexture(m) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  const baseCol = new THREE.Color(m.color || 0xd8dce4);
  const r0 = Math.round(baseCol.r * 255), g0 = Math.round(baseCol.g * 255), b0 = Math.round(baseCol.b * 255);

  if (m.style === "titan") {
    const gr = ctx.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0.0, "#b87a24");
    gr.addColorStop(0.22, "#e3a43b");
    gr.addColorStop(0.5, "#f0ba4f");
    gr.addColorStop(0.78, "#d99830");
    gr.addColorStop(1.0, "#9e6920");
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 256, 128);
  } else if (m.style === "iapetus") {
    ctx.fillStyle = "#e6e1d6";
    ctx.fillRect(0, 0, 256, 128);
    const dk = ctx.createRadialGradient(128, 64, 10, 128, 64, 92);
    dk.addColorStop(0.0, "rgba(42, 30, 22, 0.94)");
    dk.addColorStop(0.7, "rgba(58, 42, 30, 0.78)");
    dk.addColorStop(1.0, "rgba(230, 225, 214, 0.0)");
    ctx.fillStyle = dk;
    ctx.fillRect(0, 0, 256, 128);
  } else {
    ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
    ctx.fillRect(0, 0, 256, 128);
    let seed = (m.id.charCodeAt(0) * 131 + m.id.charCodeAt(m.id.length - 1) * 17) || 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 65; i++) {
      const x = rnd() * 256, y = rnd() * 128, cr = 2 + rnd() * 11;
      ctx.fillStyle = rnd() > 0.45 ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.14)";
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
    }
    if (m.style === "mimas") {
      ctx.fillStyle = "rgba(40,45,55,0.42)";
      ctx.beginPath(); ctx.arc(128, 62, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2; ctx.stroke();
    } else if (m.style === "enceladus") {
      ctx.strokeStyle = "rgba(140,210,255,0.55)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(80 + i * 24, 96);
        ctx.quadraticCurveTo(96 + i * 24, 110, 115 + i * 22, 120);
        ctx.stroke();
      }
    } else if (m.style === "triton") {
      ctx.fillStyle = "rgba(245, 224, 215, 0.55)";
      ctx.fillRect(0, 74, 256, 54);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function upgradeJupiterMoonTextures(texLoader) {
  const jupObj = threePlanets.find(p => p.data.id === "jupiter");
  if (!jupObj) return;
  const mapByKey = [
    ["איו", "io", "io.png"],
    ["אירופה", "europa", "europa.png"],
    ["גנימדס", "ganymede", "ganymede.png"],
    ["קליסטו", "callisto", "callisto.png"]
  ];
  const root = jupObj.group || jupObj.mesh?.parent;
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh || obj === jupObj.mesh || !obj.material) return;
    const nm = String(obj.userData?.name || "").toLowerCase();
    const match = mapByKey.find(([heb, eng]) => nm.includes(heb) || nm.includes(eng));
    if (match) {
      texLoader.load(STELLARIUM_TEX_BASE + match[2], (tex) => {
        obj.material.map = tex;
        obj.material.color.setHex(0xffffff);
        obj.material.roughness = 0.9;
        obj.material.metalness = 0.0;
        obj.material.needsUpdate = true;
      }, undefined, () => {});
    }
  });
}

function initSaturnMoons3D() {
  if (planetMoonsInitialized || !threePlanets || !threePlanets.length) return;
  planetMoonsInitialized = true;

  const glowTex = createSaturnMoonGlowTexture();
  const moonTexLoader = new THREE.TextureLoader();
  moonTexLoader.setCrossOrigin("anonymous");

  // שדרוג אוטומטי של 4 הירחים הגליליאניים של צדק לתמונות NASA/סטלריום אמיתיות
  upgradeJupiterMoonTextures(moonTexLoader);

  Object.keys(PLANET_MOONS_CONFIG).forEach(planetId => {
    const cfg = PLANET_MOONS_CONFIG[planetId];
    const pObj = threePlanets.find(p => p.data.id === planetId);
    if (!pObj || !pObj.mesh || !pObj.mesh.parent) return;

    const grp = new THREE.Group();
    pObj.mesh.parent.add(grp); // יושב בתוך axialGroup — מישור XZ הוא מישור המשווה והטבעות
    planetMoonsGroups[planetId] = grp;
    if (planetId === "saturn") {
      saturnMoonsGroup3D = grp;
      pObj.saturnMoonsGroup = grp;
    }

    const baseR = pObj.data.radius || 4.0;

    cfg.moons.forEach((m, idx) => {
      const segs = m.radiusKm >= 150 ? 32 : 20;
      const geo = new THREE.SphereGeometry(Math.max(0.00025, baseR * m.radR), segs, Math.round(segs * 0.75));
      const mat = new THREE.MeshStandardMaterial({
        map: createProceduralMoonTexture(m),
        color: 0xffffff,
        roughness: m.id === "titan" ? 0.84 : 0.93,
        metalness: 0.0
      });

      // טעינת תמונת צילום אמיתית ממאגר סטלריום (עם גיבוי אוטומטי לטקסטורה הפרוצדורלית)
      if (m.tex) {
        moonTexLoader.load(STELLARIUM_TEX_BASE + m.tex, (tex) => {
          mat.map = tex;
          mat.needsUpdate = true;
        }, undefined, () => {});
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { name: `${m.heb} (${m.eng})`, isPlanetMoon: true, parentPlanetId: planetId };

      const spMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: m.color,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const glowSprite = new THREE.Sprite(spMat);
      glowSprite.visible = false;
      grp.add(mesh);
      grp.add(glowSprite);

      const pickObj = {
        dir: new THREE.Vector3(0, 1, 0),
        mag: m.mag,
        name: `🪐 ${m.heb} (${m.eng})`,
        raDeg: 0,
        decDeg: 0,
        isPlanetMoon: true,
        parentPlanetId: planetId,
        parentShortName: cfg.shortName,
        parentPlanetName: cfg.fullName,
        parentBaseR: baseR,
        parentRadiusKm: cfg.radiusKm,
        moonData: m,
        mesh,
        parentScale: 1
      };

      saturnMoonsList.push({
        planetId,
        pObj,
        baseR,
        data: m,
        idx,
        mesh,
        glowSprite,
        spMat,
        pickObj,
        visibleNow: false
      });
    });
  });
}

function refreshSaturnMoonsVisuals() {
  if (!saturnMoonsList.length) return;
  const earthObj = threePlanets.find(p => p.data.isEarth);
  const fovNow = threeCamera ? threeCamera.fov : 60;

  const sunAltRad = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uSunAlt.value : -0.5;
  const eclipseDark = (groundSkyMat && groundSkyMat.uniforms) ? groundSkyMat.uniforms.uEclipseDarkness.value : 0.0;
  const rawDay = Math.min(1, Math.max(0, (sunAltRad + 0.09) / 0.22)) * (1.0 - Math.pow(eclipseDark, 1.5) * 0.65);
  const nightMult = 1.0 - rawDay * 0.92;
  const moonMagLimit = 8.6 + Math.max(0, Math.log2(6.0 / Math.max(0.00003, fovNow))) * 1.55 - rawDay * 5.5;

  saturnMoonsList.forEach(item => {
    const m = item.data;
    const pObj = item.pObj;
    if (!pObj || !pObj.mesh) return;
    const pScale = pObj.mesh.scale.x || 1.0;
    item.pickObj.parentScale = pScale;

    let distAU = pObj.data.aAU || 9.5;
    if (isGroundMode && pObj.helioAU && earthObj && earthObj.helioAU) {
      distAU = Math.max(0.35, pObj.helioAU.distanceTo(earthObj.helioAU));
    }
    const distToPlanetWorld = distAU * 72;

    if (isGroundMode) {
      const deltaMag = moonMagLimit - m.mag;
      const waveVis = Math.max(0, Math.min(1, (deltaMag + 0.5) / 1.4));
      const inZoomRange = fovNow < 5.5 && waveVis > 0.02 && nightMult > 0.05;

      item.visibleNow = inZoomRange;
      item.mesh.visible = inZoomRange;
      item.mesh.scale.setScalar(1.0);

      // ברגע שקוטר הכדור על המסך עובר ~1.2% מגובה המסך, ההילה נכבית ורואים את הירח האמיתי עם התמונה
      const moonAngDiamDeg = 2 * Math.atan2(item.baseR * m.radR * pScale, Math.max(0.001, distToPlanetWorld)) * RAD_TO_DEG;
      const discFade = Math.max(0, Math.min(1, 1.0 - (moonAngDiamDeg / Math.max(0.00001, fovNow) - 0.009) / 0.014));

      if (inZoomRange && discFade > 0.02) {
        const sizeBoost = Math.max(0.55, Math.min(1.65, 0.55 + Math.max(0, deltaMag) * 0.14));
        const glowAngDeg = fovNow * 0.0125 * sizeBoost;
        const worldDiam = 2 * distToPlanetWorld * Math.tan((glowAngDeg * 0.5) * DEG_TO_RAD);
        const localScale = worldDiam / Math.max(1e-9, pScale);
        item.glowSprite.scale.set(localScale, localScale, 1);
        item.spMat.opacity = waveVis * nightMult * discFade * 0.94;
        item.glowSprite.visible = item.spMat.opacity > 0.02;
      } else {
        item.glowSprite.visible = false;
      }
    } else {
      const showInSpace = isRealScaleSpace || item.idx < (item.planetId === "saturn" ? 7 : 5);
      item.visibleNow = showInSpace;
      item.mesh.visible = showInSpace;
      item.mesh.scale.setScalar(isRealScaleSpace ? 1.0 : 4.5);
      item.glowSprite.visible = false;
    }
  });
}

function updateSaturnMoons3D(daysFromJ2000, utcDate, useAstroEngine) {
  if (!planetMoonsInitialized) initSaturnMoons3D();
  if (!saturnMoonsList.length) return;

  const earthObj = threePlanets.find(p => p.data.isEarth);
  const useRealDist = isGroundMode || isRealScaleSpace;
  const baseJd = 2451545.0 + daysFromJ2000;
  const hasEphem = typeof window !== "undefined" && window.MoonsEphem && typeof window.MoonsEphem.getMoonPosVSOP87 === "function";

  // מטמון חד-פעמי לפריים של סיבוב הציר ההפוך וזמן האור לכל כוכב לכת
  const planetFrameCache = {};
  Object.keys(planetMoonsGroups).forEach(pid => {
    const pObj = threePlanets.find(p => p.data.id === pid);
    if (!pObj || !pObj.mesh || !planetMoonsGroups[pid]) return;
    const pScale = pObj.mesh.scale.x || 1.0;
    planetMoonsGroups[pid].scale.setScalar(pScale);

    let lightTimeDays = 0;
    if (isGroundMode && pObj.helioAU && earthObj && earthObj.helioAU) {
      const distAU = Math.max(0.35, pObj.helioAU.distanceTo(earthObj.helioAU));
      lightTimeDays = (distAU * 499.004784) / 86400.0;
    }
    const invParentQuat = pObj.mesh.parent ? pObj.mesh.parent.quaternion.clone().invert() : new THREE.Quaternion();
    planetFrameCache[pid] = { pScale, lightTimeDays, invParentQuat };
  });

  const vLocal = new THREE.Vector3();

  saturnMoonsList.forEach(item => {
    const m = item.data;
    const pObj = item.pObj;
    const frame = planetFrameCache[item.planetId];
    if (!pObj || !pObj.mesh || !frame) return;

    const effJd = baseJd - frame.lightTimeDays;
    const vsop = hasEphem ? window.MoonsEphem.getMoonPosVSOP87(m.id, effJd) : null;

    if (vsop) {
      // המרה ישירה מ-VSOP87 (אקליפטי J2000 ב-AU) לקואורדינטות המקומיות של הקבוצה
      vLocal.set(vsop[0], vsop[2], -vsop[1]).applyQuaternion(frame.invParentQuat);

      if (isGroundMode) {
        vLocal.multiplyScalar(72.0 / Math.max(1e-9, frame.pScale));
      } else if (isRealScaleSpace) {
        const rKm = pObj.data.radiusKm || item.pickObj.parentRadiusKm || 58232;
        vLocal.multiplyScalar((window.MoonsEphem.AU_KM / rKm) * item.baseR);
      } else {
        vLocal.normalize().multiplyScalar(item.baseR * (2.6 + item.idx * 0.42));
      }

      item.mesh.position.copy(vLocal);
      item.mesh.rotation.y = Math.atan2(vLocal.z, -vLocal.x);
      item.glowSprite.position.copy(vLocal);
      return;
    }

    // גיבוי קפלרי במקרה ש-moons-ephem.js לא נטען
    const effectiveDays = daysFromJ2000 - frame.lightTimeDays;
    const meanLonDeg = (m.L0 + (360.0 / m.period) * effectiveDays) % 360;
    const e = m.e || 0;
    const varpiDeg = (m.varpi || 0) + (m.wdot || 0) * effectiveDays;
    const M = (meanLonDeg - varpiDeg) * DEG_TO_RAD;
    const eqCenter = 2 * e * Math.sin(M) + 1.25 * e * e * Math.sin(2 * M);
    const trueAnom = M + eqCenter;
    const trueLonRad = varpiDeg * DEG_TO_RAD + trueAnom;

    const incRad = (m.inc || 0) * DEG_TO_RAD;
    const nodeRad = (m.node || 0) * DEG_TO_RAD;
    const u = trueLonRad - nodeRad;

    const baseDist = useRealDist ? (m.distR * item.baseR) : (item.baseR * (2.6 + item.idx * 0.42));
    const r = useRealDist && e > 0.001
      ? baseDist * (1 - e * e) / Math.max(0.2, 1 + e * Math.cos(trueAnom))
      : baseDist;

    const x1 = Math.cos(u) * r;
    const y1 = Math.sin(u) * r * Math.sin(incRad);
    const z1 = -Math.sin(u) * r * Math.cos(incRad);
    const x = x1 * Math.cos(nodeRad) + z1 * Math.sin(nodeRad);
    const z = -x1 * Math.sin(nodeRad) + z1 * Math.cos(nodeRad);

    item.mesh.position.set(x, y1, z);
    item.mesh.rotation.y = Math.atan2(z, -x);
    item.glowSprite.position.set(x, y1, z);
  });

  refreshSaturnMoonsVisuals();
}
