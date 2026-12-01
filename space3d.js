/* =========================================================================
   space3d.js — מנוע התלת-ממד המלא (Three.js) מחובר למודל NASA J2000 / GMST
   ========================================================================= */

let threeScene, threeCamera, threeRenderer, threeControls;
let threePlanets = [];
let threeEarthMesh, threeMoonMesh, threeSunMesh;
let threeEarthAxialGroup, threeEarthShadowMesh, threeSunDirLight;
let threeMoonOrbitGroup, threeZodiacGroup;
let threeAscendingNode, threeDescendingNode;
let threeSunCorona, threeSunLabel, threeAsteroidBelt;
let threeOrbitLines = [];
let halachicDateLineChazonIsh = null;
let halachicDateLineTukachinsky = null;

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
  moon: true, zodiacGrid: true
};

function registerOrbitLayer(key, obj) {
  if (orbitLayers[key] && obj) orbitLayers[key].push(obj);
}

function applyOrbitLayersVisibility() {
  const hideClutter = isGroundMode && isHorizonCleanSky;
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
}
let isHorizonCleanSky = true; // ברירת מחדל: שמיים נקיים (רק שמש, ירח ומזלות)
let isThreeInitialized = false;
let raycaster, mouse;
let focusedTarget = null;
let cameraTargetPos = new THREE.Vector3(0, 160, 320);
let controlsTargetPos = new THREE.Vector3(0, 0, 0);
let threeAmbientLight;

const PLANET_3D_DATA = [
  { id: "mercury", name: "כוכב חמה", dist: 38, radius: 1.5, color: 0xa8a29e, emissive: 0x1c1917, L0: 252.2509, n: 4.09233445, varpi: 77.4561, e: 0.20563, inc: 7.0049, Omega: 48.3313 },
  { id: "venus",   name: "נוגה",      dist: 52, radius: 2.4, color: 0xfde047, emissive: 0x422006, L0: 181.9798, n: 1.60213034, varpi: 131.5637, e: 0.00677, inc: 3.3947, Omega: 76.6807 },
  { id: "earth",   name: "כדור הארץ והירח", dist: 72, radius: 3.2, color: 0x38bdf8, isEarth: true, emissive: 0x0369a1, varpi: 102.9372, e: 0.01671, inc: 0, Omega: 0 },
  { id: "mars",    name: "מאדים",     dist: 94, radius: 2.0, color: 0xef4444, emissive: 0x450a0a, L0: 355.4330, n: 0.52403295, varpi: 336.0602, e: 0.09340, inc: 1.8506, Omega: 49.5574 },
  { id: "jupiter", name: "צדק",       dist: 135, radius: 6.8, color: 0xfb923c, bands: true, emissive: 0x7c2d12, L0: 34.3515, n: 0.08309121, varpi: 14.3312, e: 0.04849, inc: 1.3053, Omega: 100.4542 },
  { id: "saturn",  name: "שבתאי",     dist: 180, radius: 5.6, color: 0xfef08a, rings: true, emissive: 0x713f12, L0: 50.0774, n: 0.03345965, varpi: 93.0572, e: 0.05551, inc: 2.4845, Omega: 113.6634 },
  { id: "uranus",  name: "אורנוס",    dist: 220, radius: 4.0, color: 0x67e8f9, rings: true, emissive: 0x164e63, L0: 314.0550, n: 0.01173129, varpi: 173.0052, e: 0.04630, inc: 0.7699, Omega: 74.0005 },
  { id: "neptune", name: "נפטון",     dist: 260, radius: 3.8, color: 0x818cf8, emissive: 0x1e1b4b, L0: 304.3487, n: 0.00598103, varpi: 48.1202, e: 0.00899, inc: 1.7692, Omega: 131.7806 }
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
function createHebrewLabelSprite(title, subtitle = "", isPlanet = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = subtitle ? 96 : 64;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
  ctx.roundRect(8, 8, 240, canvas.height - 16, 14);
  ctx.fill();
  ctx.strokeStyle = isPlanet ? "rgba(56, 189, 248, 0.75)" : "rgba(56, 189, 248, 0.55)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = "#38bdf8";
  ctx.font = `bold ${isPlanet ? 32 : 30}px 'Assistant', sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(title, 128, subtitle ? 44 : 43);

  if (subtitle) {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "16px 'Assistant', sans-serif";
    ctx.fillText(subtitle, 128, 72);
  }

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false
    })
  );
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
    grad.addColorStop(0, "#fef3c7");
    grad.addColorStop(0.3, "#fde68a");
    grad.addColorStop(0.7, "#f59e0b");
    grad.addColorStop(1, "#b45309");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = "rgba(254, 243, 199, 0.22)";
      ctx.fillRect(0, Math.random() * 512, 1024, Math.random() * 35 + 8);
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

  // 2. Camera
  threeCamera = new THREE.PerspectiveCamera(45, width / height, 0.1, 4000);
  threeCamera.position.copy(cameraTargetPos);

  // 3. Renderer
  threeRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();
  threeRenderer.domElement.addEventListener("pointerdown", onPlanetPointerDown);

  // 5. Lighting
  threeAmbientLight = new THREE.AmbientLight(0xffffff, 0.18);
  threeScene.add(threeAmbientLight);

  const sunLight = new THREE.PointLight(0xfffbeb, 3.2, 1800, 0.35);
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
  threeSunMesh = new THREE.Mesh(sunGeo, sunMat);
  threeSunMesh.userData = { id: "sun", name: "שמש", radius: 14 };
  threeScene.add(threeSunMesh);

  threeSunLabel = createHebrewLabelSprite("☀️ שמש", "", true);
  threeSunLabel.position.set(0, 21, 0);
  threeSunLabel.scale.set(22, 5.5, 1);
  threeScene.add(threeSunLabel);

  const coronaGeo = new THREE.SphereGeometry(16.5, 32, 32);
  const coronaMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.38,
    side: THREE.BackSide
  });
  threeSunCorona = new THREE.Mesh(coronaGeo, coronaMat);
  threeScene.add(threeSunCorona);

  // 7. Planets, Orbits & NASA Textures
  threePlanets = [];
  PLANET_3D_DATA.forEach(p => {
    const orbitPoints = [];
    const incRad = (p.inc || 0) * DEG_TO_RAD;
    const omegaRad = (p.Omega || 0) * DEG_TO_RAD;
    const varpiRad = (p.varpi || 0) * DEG_TO_RAD;
    const ecc = p.e || 0;

    for (let i = 0; i <= 128; i++) {
      const u = (i / 128) * Math.PI * 2;
      const trueAnom = (u + omegaRad) - varpiRad;
      const rDist = (p.dist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(trueAnom));
      const ox = rDist * (Math.cos(omegaRad) * Math.cos(u) - Math.sin(omegaRad) * Math.sin(u) * Math.cos(incRad));
      const oy = rDist * (Math.sin(u) * Math.sin(incRad));
      const oz = -rDist * (Math.sin(omegaRad) * Math.cos(u) + Math.cos(omegaRad) * Math.sin(u) * Math.cos(incRad));
      orbitPoints.push(new THREE.Vector3(ox, oy, oz));
    }
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
    const orbitMat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.45 });
    const orbitLine = new THREE.Line(orbitGeo, orbitMat);
    threeScene.add(orbitLine);
    threeOrbitLines.push(orbitLine);
    registerOrbitLayer(p.id, orbitLine);

    // 2 נקודות הצמתים (הקשר העולה והיורד) — יושבות בדיוק על המסלול האליפטי
    if (p.inc > 0) {
      const pNodeGeo = new THREE.SphereGeometry(0.16, 16, 16);
      const pNodeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

      const rAsc = (p.dist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(omegaRad - varpiRad));
      const ascNode = new THREE.Mesh(pNodeGeo, pNodeMat);
      ascNode.position.set(Math.cos(omegaRad) * rAsc, 0, -Math.sin(omegaRad) * rAsc);
      threeScene.add(ascNode);
      threeOrbitLines.push(ascNode);
      registerOrbitLayer(p.id, ascNode);

      const rDesc = (p.dist * (1 - ecc * ecc)) / (1 - ecc * Math.cos(omegaRad - varpiRad));
      const descNode = new THREE.Mesh(pNodeGeo, pNodeMat);
      descNode.position.set(-Math.cos(omegaRad) * rDesc, 0, Math.sin(omegaRad) * rDesc);
      threeScene.add(descNode);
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
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          void main() {
            vUv = uv;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uSunDir;
          uniform vec3 uShadowPerp;
          uniform float uShadowActive;
          uniform float uShadowUmbraStrength;
          varying vec2 vUv;
          varying vec3 vWorldNormal;

          void main() {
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
        roughness: 0.65,
        metalness: 0.05
      });
    }

    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.userData = p;
    pGroup.add(pMesh);

    const REMOTE_PLANET_TEXTURES = {
      earth: "https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/earth_atmos_2048.jpg",
      moon: "https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/moon_1024.jpg"
    };

    if (REMOTE_PLANET_TEXTURES[p.id]) {
      texLoader.load(REMOTE_PLANET_TEXTURES[p.id], (tex) => {
        if (p.isEarth && pMat.uniforms) {
          pMat.uniforms.uMap.value = tex;
        } else {
          pMat.map = tex;
        }
        pMat.needsUpdate = true;
      });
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

    if (p.rings) {
      const ringGeo = new THREE.RingGeometry(p.radius * 1.4, p.radius * 2.5, 64);
      const ringMat = new THREE.MeshStandardMaterial({
        color: p.id === "saturn" ? 0xfef08a : 0xa5f3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
        roughness: 0.6
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2 + 0.35;
      pGroup.add(ringMesh);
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
      for (let i = 0; i <= 128; i++) {
        const theta = (i / 128) * Math.PI * 2;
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
        uMoonR: { value: 0.2725 }
      };

      const mMat = new THREE.MeshStandardMaterial({
        map: createCelestialTexture("moon"),
        roughness: 0.85,
        metalness: 0.0
      });
      mMat.uniforms = moonEclipseUniforms; // שומר על תאימות מלאה עם updatePlanetaryPositions3D

      mMat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, moonEclipseUniforms);

        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
             varying vec3 vMoonWorldNormal;`
          )
          .replace(
            "#include <beginnormal_vertex>",
            `#include <beginnormal_vertex>
             vMoonWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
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

      texLoader.load("https://cdn.jsdelivr.net/gh/mrdoob/three.js@dev/examples/textures/planets/moon_1024.jpg", (tex) => {
        mMat.map = tex;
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
      mesh: pMesh,
      moon: moonMesh,
      moonOrbit: threeMoonOrbitGroup,
      moonTrack: inclinedTrackGroup,
      moonOrbitLine: moonOrbitLineMesh,
      label: planetLabel
    });
  });

  // 8. Asteroid Belt
  const asteroidGeo = new THREE.DodecahedronGeometry(0.4, 0);
  const asteroidMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const asteroidInstanced = new THREE.InstancedMesh(asteroidGeo, asteroidMat, 320);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 320; i++) {
    const dist = 112 + (Math.random() * 18 - 9);
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 6;
    dummy.position.set(Math.cos(theta) * dist, y, -Math.sin(theta) * dist);
    const scale = Math.random() * 1.3 + 0.4;
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    dummy.updateMatrix();
    asteroidInstanced.setMatrixAt(i, dummy.matrix);
  }
  threeAsteroidBelt = asteroidInstanced;
  threeScene.add(asteroidInstanced);

  // 9. Zodiac Constellations Sphere
  buildZodiacSphere3D();

  isThreeInitialized = true;
  animate3D();
}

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
    const ringLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity })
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
    opacity: 0.24
  });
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

  // 3. שדה כוכבי רקע עדינים לאורך כל גלגל המזלות (מראה שמיים אמיתי)
  const bgCount = 900;
  const bgPositions = new Float32Array(bgCount * 3);
  for (let i = 0; i < bgCount; i++) {
    const lon = Math.random() * 360;
    const lat = (Math.random() - 0.5) * 46;
    const v = eclipticToVec3(lon, lat, zodiacRadius + 6);
    bgPositions[i * 3] = v.x;
    bgPositions[i * 3 + 1] = v.y;
    bgPositions[i * 3 + 2] = v.z;
  }
  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute("position", new THREE.BufferAttribute(bgPositions, 3));
  const bgStars = new THREE.Points(
    bgGeo,
    new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.85, transparent: true, opacity: 0.16 })
  );
  threeZodiacGroup.add(bgStars);

  // 4. מאגר כוכבים אמיתיים (J2000: אורך, רוחב, בהירות/גודל, צבע) וקווי חיבור דקים לכל מזל
  const REAL_ZODIAC = [
    {
      name: "טלה", symbol: "♈", season: "תקופת ניסן", labelLon: 15,
      stars: [
        [33.1, 7.1, 1.3], [34.0, 8.5, 1.6], [37.7, 10.0, 2.2, 0xffd2a1], [48.2, 10.4, 1.3]
      ],
      edges: [[0,1], [1,2], [2,3]]
    },
    {
      name: "שור", symbol: "♉", season: "אייר", labelLon: 45,
      stars: [
        [60.0, 4.0, 1.8, 0xbae6fd], [65.8, -5.8, 1.5], [67.0, -4.0, 1.4],
        [68.3, -2.6, 1.5], [69.8, -5.5, 2.6, 0xffb370], [82.6, 5.4, 2.1, 0xe0f2fe], [84.8, -2.2, 1.6]
      ],
      edges: [[0,3], [1,2], [2,3], [1,4], [3,5], [4,6]]
    },
    {
      name: "תאומים", symbol: "♊", season: "סיוון", labelLon: 75,
      stars: [
        [93.4, -0.9, 1.4], [95.3, -0.8, 1.5], [99.1, -6.8, 1.9], [100.0, 2.0, 1.6],
        [105.0, -2.0, 1.5], [108.5, -0.2, 1.5], [110.2, 10.1, 2.2, 0xe0f2fe], [113.2, 6.7, 2.5, 0xffdfa8]
      ],
      edges: [[0,1], [1,3], [3,6], [2,4], [4,5], [5,7], [6,7]]
    },
    {
      name: "סרטן", symbol: "♋", season: "תקופת תמוז", labelLon: 105,
      stars: [
        [121.3, 10.4, 1.5], [124.2, -10.3, 1.6], [127.5, 3.2, 1.5], [128.7, 0.1, 1.6], [133.6, -5.1, 1.4]
      ],
      edges: [[0,2], [2,3], [3,1], [3,4]]
    },
    {
      name: "אריה", symbol: "♌", season: "אב", labelLon: 135,
      stars: [
        [140.7, 9.7, 1.5], [141.4, 12.3, 1.5], [147.6, 11.8, 1.6], [149.6, 8.8, 2.0, 0xffdfa8],
        [149.8, 0.5, 2.5, 0xbae6fd], [161.3, 14.3, 1.8], [163.4, 9.7, 1.6], [171.6, 12.3, 2.1, 0xe0f2fe]
      ],
      edges: [[0,1], [1,2], [2,3], [3,4], [3,5], [5,6], [6,4], [5,7], [6,7]]
    },
    {
      name: "בתולה", symbol: "♍", season: "אלול", labelLon: 165,
      stars: [
        [177.2, 0.7, 1.5], [190.1, 2.8, 1.8], [190.0, 16.2, 1.8, 0xffdfa8],
        [191.5, 8.6, 1.5], [203.8, -2.1, 2.6, 0x93c5fd], [204.0, 8.6, 1.6], [213.9, 2.9, 1.4]
      ],
      edges: [[0,1], [1,3], [3,2], [1,4], [3,5], [4,5], [5,6]]
    },
    {
      name: "מאזניים", symbol: "♎", season: "תקופת תשרי", labelLon: 195,
      stars: [
        [225.1, 0.3, 2.0], [229.4, 8.5, 2.1, 0xbae6fd], [235.1, 4.4, 1.5], [235.1, -1.8, 1.6]
      ],
      edges: [[0,1], [1,2], [2,3], [3,0], [0,2]]
    },
    {
      name: "עקרב", symbol: "♏", season: "חשוון", labelLon: 225,
      stars: [
        [242.6, -2.0, 1.8], [243.2, 1.0, 1.8], [243.5, -5.5, 1.6], [249.8, -4.6, 2.7, 0xff7b54],
        [251.5, -6.1, 1.6], [255.4, -11.7, 1.8], [260.0, -15.5, 1.6], [264.6, -13.8, 2.2, 0xbae6fd], [264.0, -19.6, 1.8]
      ],
      edges: [[0,1], [0,2], [0,3], [3,4], [4,5], [5,6], [6,8], [8,7]]
    },
    {
      name: "קשת", symbol: "♐", season: "כסלו", labelLon: 255,
      stars: [
        [271.3, -6.9, 1.6], [274.6, -6.5, 1.8], [275.1, -11.0, 2.2, 0xbae6fd], [276.3, -2.1, 1.8],
        [280.1, -3.9, 1.6], [282.4, -3.4, 2.1, 0xbae6fd], [283.6, -7.2, 1.7], [284.8, -5.0, 1.5]
      ],
      edges: [[0,1], [0,2], [1,2], [1,3], [3,4], [4,1], [2,6], [6,4], [4,5], [5,7], [7,6]]
    },
    {
      name: "גדי", symbol: "♑", season: "תקופת טבת", labelLon: 285,
      stars: [
        [304.0, 6.9, 1.6], [304.1, 4.6, 1.8], [308.5, -4.5, 1.4],
        [312.6, -8.8, 1.5], [317.0, -7.0, 1.6], [321.8, -2.5, 1.6], [323.5, -2.6, 2.0, 0xe0f2fe]
      ],
      edges: [[0,1], [1,2], [2,3], [3,4], [4,5], [5,6], [6,1]]
    },
    {
      name: "דלי", symbol: "♒", season: "שבט", labelLon: 315,
      stars: [
        [312.4, 8.6, 1.4], [323.4, 8.6, 1.9, 0xffdfa8], [333.4, 10.7, 2.0, 0xffdfa8],
        [336.7, 8.2, 1.5], [339.1, 8.9, 1.4], [338.9, -8.1, 1.7], [341.6, -0.4, 1.6]
      ],
      edges: [[0,1], [1,2], [2,3], [3,4], [2,6], [6,5]]
    },
    {
      name: "דגים", symbol: "♓", season: "אדר", labelLon: 345,
      stars: [
        [348.6, 9.0, 1.5], [351.4, 7.3, 1.6], [354.5, 4.5, 1.4], [358.8, 6.4, 1.5],
        [10.2, 1.5, 1.4], [29.4, -9.1, 1.9, 0xbae6fd], [26.8, 5.4, 1.6], [21.3, 14.2, 1.4]
      ],
      edges: [[0,1], [1,2], [2,3], [3,0], [3,4], [4,5], [5,6], [6,7]]
    }
  ];

  const baseStarGeo = new THREE.SphereGeometry(1, 10, 10);
  const edgePositions = [];

  REAL_ZODIAC.forEach(sign => {
    const starVecs = sign.stars.map(([lon, lat, mag, hexColor]) => {
      const pos = eclipticToVec3(lon, lat);
      const color = hexColor || 0xf8fafc;

      // כוכב מודגש לפי הבהירות האמיתית שלו
      const starMesh = new THREE.Mesh(baseStarGeo, new THREE.MeshBasicMaterial({ color }));
      starMesh.position.copy(pos);
      starMesh.scale.setScalar(mag * 0.72);
      threeZodiacGroup.add(starMesh);

      // הילה עדינה לכוכבים הבולטים
      if (mag >= 1.9) {
        const halo = new THREE.Mesh(
          baseStarGeo,
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28 })
        );
        halo.position.copy(pos);
        halo.scale.setScalar(mag * 1.55);
        threeZodiacGroup.add(halo);
      }

      return pos;
    });

    // קווים דקים שמחברים בדיוק את זוגות הכוכבים של המזל
    sign.edges.forEach(([a, b]) => {
      if (starVecs[a] && starVecs[b]) {
        edgePositions.push(
          starVecs[a].x, starVecs[a].y, starVecs[a].z,
          starVecs[b].x, starVecs[b].y, starVecs[b].z
        );
      }
    });

    // תווית שם המזל בסגנון הקיים (באמצע מקטע 30° של המזל)
    const labelPos = eclipticToVec3(sign.labelLon, 5);
    const labelSprite = createHebrewLabelSprite(`${sign.symbol} מזל ${sign.name}`, sign.season, false);
    labelSprite.position.copy(labelPos);
    labelSprite.scale.set(34, 13, 1);
    threeZodiacGroup.add(labelSprite);
  });

  // ציור כל הקווים הדקים של המזלות בשכבה אחת נקייה
  const edgesGeo = new THREE.BufferGeometry();
  edgesGeo.setAttribute("position", new THREE.Float32BufferAttribute(edgePositions, 3));
  const edgesMesh = new THREE.LineSegments(
    edgesGeo,
    new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.42 })
  );
  threeZodiacGroup.add(edgesMesh);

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

  spacePolarisGroup.add(new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  ));
  spacePolarisGroup.add(new THREE.Mesh(
    new THREE.SphereGeometry(6.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
  ));

  const spacePolarisLabel = createHebrewLabelSprite("⭐ כוכב הצפון", "Polaris", false);
  spacePolarisLabel.position.set(0, 16, 0);
  spacePolarisLabel.scale.set(38, 14.5, 1);
  spacePolarisGroup.add(spacePolarisLabel);

  threeZodiacGroup.add(spacePolarisGroup);

  threeScene.add(threeZodiacGroup);
}

function onPlanetPointerDown(event) {
  const rect = threeRenderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, threeCamera);
  const interactiveMeshes = [threeSunMesh];
  threePlanets.forEach(p => {
    interactiveMeshes.push(p.mesh);
    if (p.moon) interactiveMeshes.push(p.moon);
  });

  const intersects = raycaster.intersectObjects(interactiveMeshes);
  if (intersects.length > 0) {
    focusOnObject(intersects[0].object);
  }
}

function focusOnObject(obj) {
  focusedTarget = obj;
  const btnReset = document.getElementById("btnResetCamera");
  if (btnReset) btnReset.classList.remove("hidden");
}

function resetCameraToOverview() {
  focusedTarget = null;
  controlsTargetPos.set(0, 0, 0);
  cameraTargetPos.set(0, 160, 320);
  const btnReset = document.getElementById("btnResetCamera");
  if (btnReset) btnReset.classList.add("hidden");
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
        threeControls.target.lerp(worldPos, 0.08);

        const pRadius = focusedTarget.userData.radius || 3.0;
        if (focusedTarget.userData.isEarth) {
          threeControls.minDistance = pRadius * 1.12;
          threeControls.maxDistance = pRadius * 18;
        } else if (focusedTarget.userData.id === "sun") {
          threeControls.minDistance = pRadius * 2.0;
          threeControls.maxDistance = 1500;
        } else {
          threeControls.minDistance = pRadius * 2.2;
          threeControls.maxDistance = pRadius * 14;
          const idealDistance = pRadius * 4.8 + 6;
          const camOffset = threeCamera.position.clone().sub(threeControls.target);
          if (camOffset.length() > idealDistance * 2.5 || camOffset.length() < idealDistance * 0.7) {
            camOffset.setLength(idealDistance);
            threeCamera.position.lerp(worldPos.clone().add(camOffset), 0.08);
          }
        }
      } else {
        threeControls.target.lerp(controlsTargetPos, 0.05);
      }
      threeControls.update();
      updateEarthZoomLabels();
    }

    threeRenderer.render(threeScene, threeCamera);
  }
}

/* =========================================================================
   עדכון מיקומים וסיבוב במערכת ייחוס אחידה NASA J2000 / GMST
   ========================================================================= */
function updatePlanetaryPositions3D() {
  if (!threePlanets.length) return;

  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { daysFromJ2000, T } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);

  // 1. מיקום כדור הארץ במסלולו השנתי לפי J2000
  const { earthOrbitalAngle } = getNASA_SunOrbit(T);

  // 2. זמן כוכבים גריניץ' (GMST / IAU-82) מאותו ציר ייחוס J2000 בדיוק
  const gmstRad = getNASA_GMST(daysFromJ2000);

  threePlanets.forEach(pObj => {
    const p = pObj.data;
    let angle;
    if (p.isEarth) {
      angle = earthOrbitalAngle;
    } else {
      // חישוב אורך הליוצנטרי אמיתי (NASA J2000 + משוואת המרכז)
      const meanLonDeg = ((p.L0 + p.n * daysFromJ2000) % 360 + 360) % 360;
      const meanAnomRad = (meanLonDeg - p.varpi) * DEG_TO_RAD;
      const eqCenterDeg = (2 * p.e * Math.sin(meanAnomRad) + 1.25 * p.e * p.e * Math.sin(2 * meanAnomRad)) * RAD_TO_DEG;
      const trueLonDeg = ((meanLonDeg + eqCenterDeg) % 360 + 360) % 360;
      angle = trueLonDeg * DEG_TO_RAD;
    }

    // מיקום תלת-ממדי אמיתי כולל אליפטיות (e, varpi), נטיית המסלול (inc) ואורך הקשר העולה (Omega)
    const incRad = (p.inc || 0) * DEG_TO_RAD;
    const omegaRad = (p.Omega || 0) * DEG_TO_RAD;
    const varpiRad = (p.varpi || 0) * DEG_TO_RAD;
    const ecc = p.e || 0;
    const rDist = (p.dist * (1 - ecc * ecc)) / (1 + ecc * Math.cos(angle - varpiRad));
    const u = angle - omegaRad;
    const px = rDist * (Math.cos(omegaRad) * Math.cos(u) - Math.sin(omegaRad) * Math.sin(u) * Math.cos(incRad));
    const py = rDist * (Math.sin(u) * Math.sin(incRad));
    const pz = -rDist * (Math.sin(omegaRad) * Math.cos(u) + Math.cos(omegaRad) * Math.sin(u) * Math.cos(incRad));
    pObj.group.position.set(px, py, pz);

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
      pObj.mesh.rotation.y += 0.01;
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
      const mDist = 9.2 * (1 - 0.0549 * Math.cos(Mp_rad));

      pObj.moon.position.set(Math.cos(mAngle) * mDist, 0, -Math.sin(mAngle) * mDist);
      pObj.moon.rotation.y = mAngle;

      // חישוב ליקויי חמה ולבנה בקנה מידה פיזיקלי אמיתי (1:60 רדיוסי כדור הארץ)
      const moonWorldPos = new THREE.Vector3();
      pObj.moon.getWorldPosition(moonWorldPos);
      const earthWorldPos = new THREE.Vector3();
      pObj.group.getWorldPosition(earthWorldPos);

      // וקטורי כיוון יחידה ממרכז כדור הארץ: אל השמש ואל הירח
      const dirToSun = earthWorldPos.clone().negate().normalize();
      const dirToMoon = moonWorldPos.clone().sub(earthWorldPos).normalize();

      // מרחק הירח האמיתי ביחידות של רדיוס כדור הארץ (ממוצע 60.27, כולל פריגיאה/אפוגיאה)
      const realMoonDistER = 60.268 * (1 - 0.0549 * Math.cos(Mp_rad));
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
        threeAscendingNode.scale.setScalar(atNode ? 1.5 : 1.0);
        threeDescendingNode.scale.setScalar(atNode ? 1.5 : 1.0);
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

  // נקיפת השוויון (Precession): מעלה אחת בכל 71.6 שנים (~25,772 שנים למחזור מלא)
  if (threeZodiacGroup) {
    const yearsFromJ2000 = daysFromJ2000 / 365.25;
    const precessionAngle = (yearsFromJ2000 / 71.6) * DEG_TO_RAD;
    threeZodiacGroup.rotation.y = precessionAngle;
  }
}

/* =========================================================================
   מצב צלילה לקרקע ומבט אופק 3D (פלנטריום חי מכל עיר על הגלובוס)
   ========================================================================= */
let isGroundMode = false;
let groundDiveProgress = 1;
let groundStartCamPos = new THREE.Vector3();
let groundStartCamUp = new THREE.Vector3(0, 1, 0);
let groundAzimuthDeg = 250;   // ברירת מחדל: מבט לכיוון מערב-דרום-מערב
let groundElevationDeg = 18;  // גובה מבט מעל האופק
let groundHorizonGroup = null;
let groundSkyMat = null;
let groundPolarisGroup = null;
let spacePolarisGroup = null;
let isDraggingGround = false;
let lastPointerX = 0;
let lastPointerY = 0;
let isGroundEventsBound = false;

function buildGroundHorizonRig() {
  if (groundHorizonGroup) return;
  groundHorizonGroup = new THREE.Group();
  groundHorizonGroup.visible = false;

  // 1. משטח קרקע אטום שמסתיר את מה שמתחת לאופק ומדגיש קו אופק חד
  const groundGeo = new THREE.CircleGeometry(5.2, 72);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({
    color: 0x050a14,
    side: THREE.DoubleSide
  });
  const groundDisc = new THREE.Mesh(groundGeo, groundMat);
  groundDisc.position.y = -0.025;
  groundHorizonGroup.add(groundDisc);

  // טבעת אופק זוהרת (0°)
  const ringPts = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.sin(a) * 5.0, 0.0, -Math.cos(a) * 5.0));
  }
  groundHorizonGroup.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
  ));

  // סימוני רוחות השמיים על האופק (0° = צפון, 90° = מזרח, 180° = דרום, 270° = מערב)
  const cardinals = [
    { label: "צפון (N)", az: 0, color: "#38bdf8" },
    { label: "מזרח (E)", az: 90, color: "#fbbf24" },
    { label: "דרום (S)", az: 180, color: "#38bdf8" },
    { label: "מערב (W)", az: 270, color: "#f97316" }
  ];

  cardinals.forEach(c => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(2, 6, 23, 0.8)";
    ctx.roundRect(12, 8, 232, 48, 12);
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.font = "bold 28px 'Assistant', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(c.label, 128, 42);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
    );
    const rad = c.az * DEG_TO_RAD;
    sprite.position.set(Math.sin(rad) * 4.8, 0.32, -Math.cos(rad) * 4.8);
    sprite.scale.set(1.15, 0.3, 1);
    groundHorizonGroup.add(sprite);
  });

  // 2. כיפת שמיים אטמוספרית דינמית (מאחורי כל הכוכבים והמזלות, רדיוס 540)
  const skyGeo = new THREE.SphereGeometry(540, 36, 24);
  groundSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunLocalDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunAlt: { value: 0.2 },
      uEclipseDarkness: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunLocalDir;
      uniform float uSunAlt;
      uniform float uEclipseDarkness;
      varying vec3 vLocalDir;

      void main() {
        vec3 dir = normalize(vLocalDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float sunDot = dot(dir, normalize(uSunLocalDir));
        float sunGlow = max(0.0, sunDot);

        // הדרגתיות ממזרח למערב: הצד של השמש מואר וחם, הצד הנגדי כהה ועמוק יותר
        float eastWestGrad = smoothstep(-0.65, 0.85, sunDot);

        // גובה השמש: יום > 0, בין השמשות עד -8.5°, עלות השחר עד -16.1°
        float dayAmt = smoothstep(-0.02, 0.18, uSunAlt);
        float twilightAmt = smoothstep(-0.28, -0.02, uSunAlt) * (1.0 - smoothstep(-0.01, 0.16, uSunAlt));

        // צבעי יום עם הדרגתיות בין צד השמש לצד הנגדי
        vec3 dayZenith = vec3(0.04, 0.20, 0.54);
        vec3 dayHorizonSun = vec3(0.42, 0.72, 0.94);
        vec3 dayHorizonOpp = vec3(0.14, 0.32, 0.62);
        vec3 dayHorizon = mix(dayHorizonOpp, dayHorizonSun, eastWestGrad);
        vec3 dayCol = mix(dayHorizon, dayZenith, pow(h, 0.55));

        // צבעי זריחה / שקיעה (כתום בצד השמש, כחול-לילה בצד הנגדי)
        vec3 twiZenith = vec3(0.02, 0.05, 0.16);
        vec3 twiHorizonSun = vec3(0.82, 0.32, 0.08);
        vec3 twiHorizonOpp = vec3(0.05, 0.09, 0.24);
        vec3 twiHorizon = mix(twiHorizonOpp, twiHorizonSun, eastWestGrad);
        vec3 twiCol = mix(twiHorizon, twiZenith, pow(h, 0.42));

        // הילה חמה סביב השמש
        vec3 sunHalo = vec3(1.0, 0.58, 0.20) * pow(sunGlow, 6.0) * (twilightAmt * 0.75 + dayAmt * 0.25);

        vec3 skyColor = dayCol * dayAmt + twiCol * twilightAmt + sunHalo;
        float alpha = clamp(dayAmt * (0.72 + 0.14 * eastWestGrad) + twilightAmt * (0.45 + 0.35 * eastWestGrad), 0.0, 0.88);

        // החשכת השמיים בזמן ליקוי חמה (מעבר לאינדיגו כהה של לילה)
        skyColor = mix(skyColor, vec3(0.02, 0.04, 0.12), uEclipseDarkness * 0.92);
        alpha *= (1.0 - uEclipseDarkness * 0.65);

        if (dir.y < 0.0) discard;

        gl_FragColor = vec4(skyColor * alpha, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, groundSkyMat);
  skyDome.renderOrder = 5;
  groundHorizonGroup.add(skyDome);

  // 3. כוכב הצפון (Polaris) — ממוקם בדיוק בצפון בגובה קו הרוחב של העיר
  groundPolarisGroup = new THREE.Group();

  const polarisCore = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  );
  groundPolarisGroup.add(polarisCore);

  const polarisHalo = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
  );
  groundPolarisGroup.add(polarisHalo);

  const polarisLabel = createHebrewLabelSprite("⭐ כוכב הצפון", "Polaris", false);
  polarisLabel.position.set(0, 14, 0);
  polarisLabel.scale.set(42, 16, 1);
  groundPolarisGroup.add(polarisLabel);

  groundHorizonGroup.add(groundPolarisGroup);

  threeScene.add(groundHorizonGroup);
}

function bindGroundControls() {
  if (isGroundEventsBound || !threeRenderer) return;
  const dom = threeRenderer.domElement;

  dom.addEventListener("pointerdown", (e) => {
    if (!isGroundMode) return;
    isDraggingGround = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  });

  window.addEventListener("pointermove", (e) => {
    if (!isGroundMode || !isDraggingGround) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    groundAzimuthDeg = ((groundAzimuthDeg - dx * 0.25) % 360 + 360) % 360;
    groundElevationDeg = Math.max(-5, Math.min(89, groundElevationDeg + dy * 0.22));
  });

  window.addEventListener("pointerup", () => {
    isDraggingGround = false;
  });

  dom.addEventListener("wheel", (e) => {
    if (!isGroundMode || !threeCamera) return;
    e.preventDefault();
    threeCamera.fov = Math.max(20, Math.min(85, threeCamera.fov + e.deltaY * 0.03));
    threeCamera.updateProjectionMatrix();
  }, { passive: false });

  isGroundEventsBound = true;
}

function enterGroundHorizonMode() {
  if (!isThreeInitialized) initSolarSystem3D();
  buildGroundHorizonRig();
  bindGroundControls();

  isGroundMode = true;
  groundDiveProgress = 0;
  groundStartCamPos.copy(threeCamera.position);
  groundStartCamUp.copy(threeCamera.up);

  if (threeControls) threeControls.enabled = false;
  threeCamera.fov = 60;
  threeCamera.updateProjectionMatrix();
  applyHorizonCleanSky();

  if (threeAmbientLight) threeAmbientLight.intensity = 0.0;
}

function exitGroundHorizonMode() {
  if (!isGroundMode) return;
  isGroundMode = false;
  isDraggingGround = false;

  if (groundHorizonGroup) groundHorizonGroup.visible = false;
  if (threeEarthAxialGroup) threeEarthAxialGroup.visible = true;
  if (threeEarthShadowMesh) threeEarthShadowMesh.visible = true;

  threeCamera.up.set(0, 1, 0);
  threeCamera.fov = 45;
  threeCamera.updateProjectionMatrix();

  if (threeControls) {
    threeControls.enabled = true;
    threeControls.update();
  }

  if (threeSunMesh) threeSunMesh.scale.setScalar(1);
  if (threeSunCorona) threeSunCorona.scale.setScalar(1);
  if (threeMoonMesh) threeMoonMesh.scale.setScalar(1);
  applyHorizonCleanSky();

  if (threeAmbientLight) threeAmbientLight.intensity = 0.18;
}

function setGroundLookDirection(azDeg, elDeg = 18) {
  groundAzimuthDeg = ((azDeg % 360) + 360) % 360;
  groundElevationDeg = Math.max(-5, Math.min(89, elDeg));
}

function updateGroundHorizonCamera() {
  if (!threeEarthMesh || !groundHorizonGroup) return;

  // עדכון מטריצות עולמיות של כדור הארץ גם כשהוא מוסתר
  threeEarthMesh.updateWorldMatrix(true, false);

  const loc = LOCATIONS[activeLocationKey] || LOCATIONS.jerusalem;
  const lat = loc.lat * DEG_TO_RAD;
  const lon = loc.lon * DEG_TO_RAD;
  const earthR = 3.2;

  // וקטורים מקומיים על כדור הארץ (למעלה = זניט, צפון, מזרח)
  const uLocal = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  const nLocal = new THREE.Vector3(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon));
  const eLocal = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));

  const worldQuat = new THREE.Quaternion();
  threeEarthMesh.getWorldQuaternion(worldQuat);

  const observerWorldPos = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(observerWorldPos);
  const worldUp = uLocal.clone().applyQuaternion(worldQuat).normalize();
  const worldNorth = nLocal.clone().applyQuaternion(worldQuat).normalize();
  const worldEast = eLocal.clone().applyQuaternion(worldQuat).normalize();

  // גודל זוויתי אמיתי של השמש והירח מכדור הארץ (~0.53° = רדיוס 0.266°)
  const trueHalfAngleTan = Math.tan(0.8 * DEG_TO_RAD);
  if (threeSunMesh) {
    const distToSun = observerWorldPos.length();
    const sunScale = (distToSun * trueHalfAngleTan) / 14.0;
    threeSunMesh.scale.setScalar(sunScale);
    if (threeSunCorona) threeSunCorona.scale.setScalar(sunScale * 1.18);
  }
  if (threeMoonMesh) {
    const moonPos = new THREE.Vector3();
    threeMoonMesh.getWorldPosition(moonPos);
    const distToMoon = observerWorldPos.distanceTo(moonPos);
    const moonScale = (distToMoon * trueHalfAngleTan) / 0.85;
    threeMoonMesh.scale.setScalar(moonScale);
  }

  // מיקום וסיבוב מערכת האופק בדיוק על נקודת התצפית (X = מזרח, Y = זניט, -Z = צפון)
  groundHorizonGroup.position.copy(observerWorldPos);
  const basisMat = new THREE.Matrix4().makeBasis(worldEast, worldUp, worldNorth.clone().negate());
  groundHorizonGroup.quaternion.setFromRotationMatrix(basisMat);

  // עדכון מיקום כוכב הצפון (Polaris) לפי קואורדינטות J2000 אמיתיות (מייצר מעגל קטן סביב הקוטב השמיימי)
  if (groundPolarisGroup) {
    const activeTz = getLocationTimezone(activeLocationKey, activeDate);
    const { daysFromJ2000 } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
    const lstRad = getNASA_GMST(daysFromJ2000) + lon;

    const polarisRA = 37.9545 * DEG_TO_RAD;   // 02h 31m 49s
    const polarisDec = 89.2641 * DEG_TO_RAD;  // +89° 15' 51"
    const haRad = lstRad - polarisRA;

    const sinAlt = Math.sin(lat) * Math.sin(polarisDec) + Math.cos(lat) * Math.cos(polarisDec) * Math.cos(haRad);
    const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

    if (altRad > 0) {
      const azRad = Math.atan2(
        -Math.sin(haRad) * Math.cos(polarisDec),
        Math.sin(polarisDec) * Math.cos(lat) - Math.cos(polarisDec) * Math.sin(lat) * Math.cos(haRad)
      );
      const rPolaris = 340;
      groundPolarisGroup.visible = true;
      groundPolarisGroup.position.set(
        rPolaris * Math.cos(altRad) * Math.sin(azRad),
        rPolaris * Math.sin(altRad),
        -rPolaris * Math.cos(altRad) * Math.cos(azRad)
      );
    } else {
      groundPolarisGroup.visible = false;
    }
  }

  // חישוב כיוון השמש ביחס לאופק המקומי עבור צבעי השמיים
  const earthWorldPos = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(earthWorldPos);
  const dirToSunWorld = earthWorldPos.clone().negate().normalize();
  const sunAltRad = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(dirToSunWorld))));

  if (groundSkyMat) {
    const invRigQuat = groundHorizonGroup.quaternion.clone().invert();
    const sunLocalDir = dirToSunWorld.clone().applyQuaternion(invRigQuat).normalize();
    groundSkyMat.uniforms.uSunLocalDir.value.copy(sunLocalDir);
    groundSkyMat.uniforms.uSunAlt.value = sunAltRad;

    // חישוב החשכת שמיים בזמן ליקוי חמה (כשהירח חופף לשמש)
    let eclipseDark = 0.0;
    if (threeMoonMesh) {
      const moonPos = new THREE.Vector3();
      threeMoonMesh.getWorldPosition(moonPos);
      const dirToMoonWorld = moonPos.sub(observerWorldPos).normalize();
      const sepDeg = dirToSunWorld.angleTo(dirToMoonWorld) * RAD_TO_DEG;
      // החשכה אסטרונומית אמיתית: מתחילה רק כשהמרחק קטן מ-0.55° ומתחזקת בחדות בשיא (מעל 80% כיסוי)
      const rawCoverage = Math.max(0, 1 - sepDeg / 0.55);
      eclipseDark = Math.pow(rawCoverage, 2.2);
    }
    groundSkyMat.uniforms.uEclipseDarkness.value = eclipseDark;
  }

  // חישוב כיוון המבט לפי האזימוט והגובה שגורר המשתמש
  const azRad = groundAzimuthDeg * DEG_TO_RAD;
  const elRad = groundElevationDeg * DEG_TO_RAD;
  const horizDir = worldNorth.clone().multiplyScalar(Math.cos(azRad))
    .addScaledVector(worldEast, Math.sin(azRad));
  const lookDir = horizDir.multiplyScalar(Math.cos(elRad))
    .addScaledVector(worldUp, Math.sin(elRad)).normalize();

  // אנימציית צלילה חלקה מהחלל אל פני הקרקע
  if (groundDiveProgress < 1) {
    groundDiveProgress = Math.min(1, groundDiveProgress + 0.028);
    const t = 1 - Math.pow(1 - groundDiveProgress, 3); // easeOutCubic
    threeCamera.position.lerpVectors(groundStartCamPos, observerWorldPos, t);
    threeCamera.up.lerpVectors(groundStartCamUp, worldUp, t).normalize();
    const diveTarget = earthWorldPos.clone().lerp(observerWorldPos.clone().addScaledVector(lookDir, 60), t);
    threeCamera.lookAt(diveTarget);

    if (groundDiveProgress > 0.85) {
      groundHorizonGroup.visible = true;
      if (threeEarthAxialGroup) threeEarthAxialGroup.visible = false;
      if (threeEarthShadowMesh) threeEarthShadowMesh.visible = false;
    }
  } else {
    groundHorizonGroup.visible = true;
    if (threeEarthAxialGroup) threeEarthAxialGroup.visible = false;
    if (threeEarthShadowMesh) threeEarthShadowMesh.visible = false;

    threeCamera.position.copy(observerWorldPos);
    threeCamera.up.copy(worldUp);
    threeCamera.lookAt(observerWorldPos.clone().addScaledVector(lookDir, 60));
  }

  // עדכון טקסט ה-HUD בממשק
  const hudEl = document.getElementById("groundHudStatus");
  if (hudEl) {
    const dirs = ["צפון", "צפון-מזרח", "מזרח", "דרום-מזרח", "דרום", "דרום-מערב", "מערב", "צפון-מערב"];
    const dirName = dirs[Math.round(groundAzimuthDeg / 45) % 8];
    const sunDeg = (sunAltRad * RAD_TO_DEG).toFixed(1);

    let moonDegText = "--";
    if (threeMoonMesh) {
      const moonWorldPos = new THREE.Vector3();
      threeMoonMesh.getWorldPosition(moonWorldPos);
      const dirToMoonWorld = moonWorldPos.sub(observerWorldPos).normalize();
      const moonAltRad = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(dirToMoonWorld))));
      moonDegText = `${(moonAltRad * RAD_TO_DEG).toFixed(1)}°`;
    }

    hudEl.textContent = `📍 ${loc.name} | מבט: ${dirName} (${Math.round(groundAzimuthDeg)}°) | גובה מבט: ${Math.round(groundElevationDeg)}° | גובה שמש: ${sunDeg}° | גובה ירח: ${moonDegText}`;
  }
}

function applyHorizonCleanSky() {
  const hideClutter = isGroundMode && isHorizonCleanSky;

  threePlanets.forEach(pObj => {
    if (!pObj.data.isEarth) {
      pObj.group.visible = !hideClutter;
    }
    if (pObj.label) pObj.label.visible = !hideClutter;
    if (pObj.moonOrbitLine) pObj.moonOrbitLine.visible = !hideClutter;
  });

  threeOrbitLines.forEach(line => { line.visible = !hideClutter; });
  if (threeAsteroidBelt) threeAsteroidBelt.visible = !hideClutter;
  if (threeSunLabel) threeSunLabel.visible = !hideClutter;
  if (threeAscendingNode) threeAscendingNode.visible = !hideClutter;
  if (threeDescendingNode) threeDescendingNode.visible = !hideClutter;
  if (threeMoonOrbitGroup && threeMoonOrbitGroup.children[0]) {
    threeMoonOrbitGroup.children[0].visible = !hideClutter; // קו המילקה סביב כדוה"א
  }
  if (spacePolarisGroup) spacePolarisGroup.visible = !isGroundMode;
  
  applyOrbitLayersVisibility();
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

/* =========================================================================
   זום עמוק לכדור הארץ + ערים מרכזיות בעולם + בחירת נ.צ. ולחיצה לצלילה
   ========================================================================= */
const WORLD_CITIES_3D = [
  { id: "jerusalem", name: "ירושלים", country: "ישראל", lat: 31.778, lon: 35.235 },
  { id: "tel_aviv", name: "תל אביב", country: "ישראל", lat: 32.085, lon: 34.782 },
  { id: "haifa", name: "חיפה", country: "ישראל", lat: 32.794, lon: 34.990 },
  { id: "eilat", name: "אילת", country: "ישראל", lat: 29.558, lon: 34.952 },
  { id: "cairo", name: "קהיר", country: "מצרים", lat: 30.044, lon: 31.236 },
  { id: "amman", name: "עמאן", country: "ירדן", lat: 31.954, lon: 35.911 },
  { id: "beirut", name: "ביירות", country: "לבנון", lat: 33.894, lon: 35.502 },
  { id: "istanbul", name: "איסטנבול", country: "טורקיה", lat: 41.008, lon: 28.978 },
  { id: "athens", name: "אתונה", country: "יוון", lat: 37.984, lon: 23.728 },
  { id: "rome", name: "רומא", country: "איטליה", lat: 41.903, lon: 12.496 },
  { id: "paris", name: "פריז", country: "צרפת", lat: 48.857, lon: 2.352 },
  { id: "london", name: "לונדון", country: "בריטניה", lat: 51.507, lon: -0.128 },
  { id: "berlin", name: "ברלין", country: "גרמניה", lat: 52.520, lon: 13.405 },
  { id: "madrid", name: "מדריד", country: "ספרד", lat: 40.417, lon: -3.704 },
  { id: "moscow", name: "מוסקבה", country: "רוסיה", lat: 55.756, lon: 37.617 },
  { id: "dubai", name: "דובאי", country: "איחוד האמירויות", lat: 25.205, lon: 55.271 },
  { id: "delhi", name: "ניו דלהי", country: "הודו", lat: 28.614, lon: 77.209 },
  { id: "beijing", name: "בייג'ינג", country: "סין", lat: 39.904, lon: 116.407 },
  { id: "seoul", name: "סיאול", country: "קוריאה הדרומית", lat: 37.567, lon: 126.978 },
  { id: "tokyo", name: "טוקיו", country: "יפן", lat: 35.676, lon: 139.650 },
  { id: "sydney", name: "סידני", country: "אוסטרליה", lat: -33.869, lon: 151.209 },
  { id: "johannesburg", name: "יוהנסבורג", country: "דרום אפריקה", lat: -26.204, lon: 28.047 },
  { id: "newyork", name: "ניו יורק", country: "ארה״ב", lat: 40.713, lon: -74.006 },
  { id: "chicago", name: "שיקגו", country: "ארה״ב", lat: 41.878, lon: -87.630 },
  { id: "los_angeles", name: "לוס אנג'לס", country: "ארה״ב", lat: 34.052, lon: -118.244 },
  { id: "toronto", name: "טורונטו", country: "קנדה", lat: 43.653, lon: -79.383 },
  { id: "mexico_city", name: "מקסיקו סיטי", country: "מקסיקו", lat: 19.433, lon: -99.133 },
  { id: "rio", name: "ריו דה ז'ניירו", country: "ברזיל", lat: -22.907, lon: -43.173 },
  { id: "buenos_aires", name: "בואנוס איירס", country: "ארגנטינה", lat: -34.604, lon: -58.382 }
];

let earthCitiesGroup = null;
let cityPickMarkers = [];
let isEarthCityClickBound = false;

function latLonToEarthLocal(latDeg, lonDeg, r) {
  const lat = latDeg * DEG_TO_RAD;
  const lon = lonDeg * DEG_TO_RAD;
  return new THREE.Vector3(
    r * Math.cos(lat) * Math.cos(lon),
    r * Math.sin(lat),
    -r * Math.cos(lat) * Math.sin(lon)
  );
}

function buildEarthCitiesOverlay() {
  if (earthCitiesGroup || !threeEarthMesh) return;
  earthCitiesGroup = new THREE.Group();
  const r = 3.215;

  // קווי קואורדינטות עדינים על הגלובוס להכוונה בזום
  const gridMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14 });
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 6) pts.push(latLonToEarthLocal(lat, lon, r));
    earthCitiesGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }
  for (let lon = -180; lon < 180; lon += 30) {
    const pts = [];
    for (let lat = -84; lat <= 84; lat += 6) pts.push(latLonToEarthLocal(lat, lon, r));
    earthCitiesGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), gridMat));
  }

  const dotGeo = new THREE.SphereGeometry(0.032, 8, 8);
  WORLD_CITIES_3D.forEach(city => {
    const pos = latLonToEarthLocal(city.lat, city.lon, r);
    const isSelected = activeLocationKey === city.id;

    const dotMat = new THREE.MeshBasicMaterial({
      color: isSelected ? 0xfbbf24 : 0x38bdf8
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.copy(pos);
    dot.userData = { city };
    earthCitiesGroup.add(dot);

    const label = createHebrewLabelSprite(`${city.name}`, city.country, false);
    label.position.copy(pos.clone().multiplyScalar(1.015));
    label.scale.set(0.52, 0.2, 1);
    label.visible = false;
    earthCitiesGroup.add(label);

    cityPickMarkers.push({ city, dot, dotMat, label });
  });

  buildEarthCountriesOverlay(earthCitiesGroup, r);
  threeEarthMesh.add(earthCitiesGroup);
}

const WORLD_COUNTRIES_3D = [
  { name: "ישראל", lat: 31.4, lon: 35.0 },
  { name: "מצרים", lat: 26.8, lon: 30.8 },
  { name: "ערב הסעודית", lat: 24.0, lon: 45.0 },
  { name: "טורקיה", lat: 39.0, lon: 35.2 },
  { name: "איראן", lat: 32.4, lon: 53.7 },
  { name: "צרפת", lat: 46.6, lon: 2.2 },
  { name: "ספרד", lat: 40.4, lon: -3.7 },
  { name: "איטליה", lat: 42.8, lon: 12.6 },
  { name: "גרמניה", lat: 51.2, lon: 10.4 },
  { name: "בריטניה", lat: 54.5, lon: -2.5 },
  { name: "אוקראינה", lat: 49.0, lon: 31.2 },
  { name: "פולין", lat: 52.0, lon: 19.1 },
  { name: "רוסיה", lat: 61.5, lon: 95.0 },
  { name: "סין", lat: 35.8, lon: 104.2 },
  { name: "הודו", lat: 21.0, lon: 78.9 },
  { name: "יפן", lat: 36.2, lon: 138.3 },
  { name: "אינדונזיה", lat: -2.5, lon: 118.0 },
  { name: "אוסטרליה", lat: -25.3, lon: 133.8 },
  { name: "דרום אפריקה", lat: -29.0, lon: 24.0 },
  { name: "מרוקו", lat: 31.8, lon: -7.1 },
  { name: "ניגריה", lat: 9.1, lon: 8.7 },
  { name: "אתיופיה", lat: 9.1, lon: 40.5 },
  { name: "ארה״ב", lat: 39.8, lon: -98.6 },
  { name: "קנדה", lat: 56.1, lon: -106.3 },
  { name: "מקסיקו", lat: 23.6, lon: -102.5 },
  { name: "ברזיל", lat: -14.2, lon: -51.9 },
  { name: "ארגנטינה", lat: -38.4, lon: -63.6 }
];

let countryLabelSprites = [];
let countryBordersLoaded = false;
let countryBordersMesh = null;

function createCountryLabelSprite(name) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.font = "bold 28px 'Assistant', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
  ctx.strokeText(name, 128, 32);
  ctx.fillStyle = "#fde68a";
  ctx.fillText(name, 128, 32);

  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false
    })
  );
}

function buildEarthCountriesOverlay(parentGroup, r) {
  // 1. שמות מדינות מרכזיות בעברית
  WORLD_COUNTRIES_3D.forEach(c => {
    const pos = latLonToEarthLocal(c.lat, c.lon, r * 1.012);
    const sprite = createCountryLabelSprite(c.name);
    sprite.position.copy(pos);
    sprite.visible = false;
    parentGroup.add(sprite);
    countryLabelSprites.push(sprite);
  });

  // 2. קווי גבול של כל המדינות בעולם (נטען פעם אחת מ-world-atlas)
  if (countryBordersLoaded || typeof d3 === "undefined" || typeof topojson === "undefined") return;
  countryBordersLoaded = true;

  d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json").then(data => {
    const mesh = topojson.mesh(data, data.objects.countries);
    const positions = [];
    const borderR = r + 0.002;

    mesh.coordinates.forEach(line => {
      for (let i = 0; i < line.length - 1; i++) {
        const [lon1, lat1] = line[i];
        const [lon2, lat2] = line[i + 1];
        // דילוג על קפיצות בקו התאריך (±180°) כדי שלא יימתח קו לרוחב הכדור
        if (Math.abs(lon1 - lon2) > 90) continue;
        const p1 = latLonToEarthLocal(lat1, lon1, borderR);
        const p2 = latLonToEarthLocal(lat2, lon2, borderR);
        positions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      }
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.22
    });
    countryBordersMesh = new THREE.LineSegments(geo, mat);
    countryBordersMesh.visible = false;
    parentGroup.add(countryBordersMesh);
  }).catch(err => {
    console.warn("Country borders failed to load:", err);
  });
}

function refreshSelectedCityVisuals() {
  cityPickMarkers.forEach(({ city, dotMat }) => {
    const active = activeLocationKey === city.id || (activeLocationKey === "bneibrak" && city.id === "tel_aviv");
    dotMat.color.setHex(active ? 0xfbbf24 : 0x38bdf8);
  });
}

function selectCityAndDive(cityOrId, diveImmediately = false) {
  const city = typeof cityOrId === "string"
    ? WORLD_CITIES_3D.find(c => c.id === cityOrId)
    : cityOrId;
  if (!city) return;

  const prevTz = typeof getLocationTimezone === "function"
    ? getLocationTimezone(activeLocationKey, activeDate)
    : 2;

  if (typeof LOCATIONS === "object" && (!LOCATIONS[city.id] || city.id === "custom_pin")) {
    LOCATIONS[city.id] = {
      name: `${city.name} (${city.country})`,
      lat: city.lat,
      lon: city.lon,
      tz: Math.round(city.lon / 15)
    };
  }

  activeLocationKey = city.id;
  if (typeof fetchElevationForLocation === "function") {
    fetchElevationForLocation(city.id);
  }
  const newTz = typeof getLocationTimezone === "function"
    ? getLocationTimezone(activeLocationKey, activeDate)
    : 2;

  activeMinuteOfDay += (newTz - prevTz) * 60;
  while (activeMinuteOfDay < 0) {
    activeMinuteOfDay += 1440;
    activeDate.setDate(activeDate.getDate() - 1);
  }
  while (activeMinuteOfDay >= 1440) {
    activeMinuteOfDay -= 1440;
    activeDate.setDate(activeDate.getDate() + 1);
  }

  const locSelect = document.getElementById("selectLocation");
  if (locSelect) {
    let opt = Array.from(locSelect.options).find(o => o.value === city.id);
    if (!opt) {
      opt = document.createElement("option");
      opt.value = city.id;
      opt.textContent = `${city.name} (${city.country})`;
      locSelect.appendChild(opt);
    }
    locSelect.value = city.id;
  }

  // עדכון השעון, המחוון והתאריך בממשק לשעה המקומית של העיר החדשה
  const slider = document.getElementById("sliderTime");
  const clock = document.getElementById("textClock");
  if (slider) slider.value = Math.floor(activeMinuteOfDay);
  if (clock && typeof formatTime === "function") {
    clock.textContent = formatTime(activeMinuteOfDay, isRealTimeClock);
  }
  if (typeof updateDateDisplay === "function") updateDateDisplay();

  refreshSelectedCityVisuals();
  if (typeof refreshActiveView === "function") refreshActiveView();
  if (typeof updateHalachicTable === "function") updateHalachicTable();

  const statusEl = document.getElementById("earthZoomStatus");
  if (statusEl) {
    statusEl.textContent = `📍 נבחר: ${city.name}, ${city.country} (${city.lat.toFixed(2)}°, ${city.lon.toFixed(2)}°)`;
  }

  if (diveImmediately && typeof switchView === "function") {
    switchView("horizon");
  }
}

function bindEarthGlobeClick() {
  if (isEarthCityClickBound || !threeRenderer || !threeEarthMesh) return;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downX = 0, downY = 0;

  const dom = threeRenderer.domElement;
  dom.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });

  dom.addEventListener("pointerup", (e) => {
    if (isGroundMode || activeView !== "solar") return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;

    const rect = dom.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, threeCamera);

    // בדיקת לחיצה ישירה על נקודת עיר
    const dots = cityPickMarkers.map(m => m.dot);
    const dotHits = raycaster.intersectObjects(dots, false);
    if (dotHits.length > 0 && dotHits[0].object.userData.city) {
      selectCityAndDive(dotHits[0].object.userData.city, false);
      return;
    }

    // לחיצה על כל נקודה בגלובוס כדור הארץ מחשבת נ.צ. מדויק
    const earthHits = raycaster.intersectObject(threeEarthMesh, false);
    if (earthHits.length > 0) {
      const localPt = threeEarthMesh.worldToLocal(earthHits[0].point.clone()).normalize();
      const latDeg = Math.asin(Math.max(-1, Math.min(1, localPt.y))) * RAD_TO_DEG;
      let lonDeg = Math.atan2(-localPt.z, localPt.x) * RAD_TO_DEG;
      if (lonDeg > 180) lonDeg -= 360;
      if (lonDeg < -180) lonDeg += 360;

      const customCity = {
        id: "custom_pin",
        name: "נקודה שנבחרה",
        country: "גלובוס",
        lat: Number(latDeg.toFixed(2)),
        lon: Number(lonDeg.toFixed(2))
      };
      selectCityAndDive(customCity, false);
    }
  });

  isEarthCityClickBound = true;
}

// עדכון נראות תוויות הערים והמדינות לפי מרחק המצלמה מכדור הארץ
function updateEarthZoomLabels() {
  if (isGroundMode || !threeEarthMesh || !threeCamera) return;

  buildEarthCitiesOverlay();
  bindEarthGlobeClick();

  const earthPos = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(earthPos);
  const camDist = threeCamera.position.distanceTo(earthPos);
  const showCityLabels = camDist < 18.0;

  if (earthCitiesGroup) earthCitiesGroup.visible = camDist < 34.0;
  const distFromSurface = Math.max(0.35, camDist - 3.2);
  const labelW = Math.min(0.62, Math.max(0.11, distFromSurface * 0.11));
  const labelH = labelW * 0.38;

  cityPickMarkers.forEach(({ label }) => {
    label.visible = showCityLabels;
    if (showCityLabels) {
      label.scale.set(labelW, labelH, 1);
    }
  });

  const showCountryLabels = camDist < 26.0;
  const countryW = Math.min(0.75, Math.max(0.16, distFromSurface * 0.13));
  const countryH = countryW * 0.25;
  countryLabelSprites.forEach(sprite => {
    sprite.visible = showCountryLabels;
    if (showCountryLabels) {
      sprite.scale.set(countryW, countryH, 1);
    }
  });

  if (countryBordersMesh) {
    const showBorders = camDist < 18.0;
    countryBordersMesh.visible = showBorders;
    if (showBorders) {
      const t = Math.min(1, Math.max(0, (18.0 - camDist) / 10.0));
      countryBordersMesh.material.opacity = t * 0.24;
    }
  }
}