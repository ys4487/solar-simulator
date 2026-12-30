/* =========================================================================
   horizon-mode.js — צלילה לקרקע, מבט אופק 3D, מסגרת 4 פינות וזום טלסקופי
   ========================================================================= */

/* =========================================================================
   מצב צלילה לקרקע ומבט אופק 3D (פלנטריום חי מכל עיר על הגלובוס)
   ========================================================================= */
let isGroundMode = false;
let groundDiveProgress = 1;
let groundStartCamPos = new THREE.Vector3();
let groundStartCamUp = new THREE.Vector3(0, 1, 0);
let groundAzimuthDeg = 250;   // ברירת מחדל: מבט לכיוון מערב-דרום-מערב
let groundElevationDeg = 18;  // גובה מבט מעל האופק
let groundTargetFov = 48;
let lastHorizonDefaultFov = 48;

// כיול שדה ראייה (FOV) חכם מותאם ליחס המסך (Aspect Ratio):
// שומר על קו אופק ישר וחד ב-100%, מונע מתיחה ועיוות צדדים במסכים רחבים (16:9 / 21:9),
// ושומר על שדה אנכי טבעי ורחב במובייל לאורך (9:16 / 9:19)
function getHorizonViewportAspect() {
  if (threeCamera && typeof threeCamera.aspect === "number" && threeCamera.aspect > 0.1) {
    return Math.max(0.35, Math.min(3.0, threeCamera.aspect));
  }
  const container = document.getElementById("containerSolar");
  const w = (container && container.clientWidth) ? container.clientWidth : (window.innerWidth || 1280);
  const h = (container && container.clientHeight) ? container.clientHeight : (window.innerHeight || 720);
  return Math.max(0.35, Math.min(3.0, w / Math.max(1, h)));
}

function verticalFovFromHorizontalDeg(hFovDeg, aspect) {
  const halfTan = Math.tan((hFovDeg * 0.5) * DEG_TO_RAD);
  return 2.0 * Math.atan(halfTan / Math.max(0.35, aspect)) * RAD_TO_DEG;
}

// שדה ראייה טבעי (×1): עד 74° אופקי במסכים רחבים (≈46° אנכי ב-16:9) ועד 58° אנכי במובייל לאורך
function getDefaultHorizonFov() {
  const asp = getHorizonViewportAspect();
  const vFromH = verticalFovFromHorizontalDeg(74.0, asp);
  return Math.max(32.0, Math.min(58.0, vFromH));
}

// תקרת הרחקה מקסימלית: עד 90° אופקי במסכים רחבים (≈59° אנכי ב-16:9) ועד 70° אנכי במובייל לאורך
function getMaxHorizonFov() {
  const asp = getHorizonViewportAspect();
  const vFromH = verticalFovFromHorizontalDeg(90.0, asp);
  return Math.max(42.0, Math.min(70.0, vFromH));
}

function syncHorizonFovLimitsOnResize() {
  if (!isGroundMode) return;
  const newDef = getDefaultHorizonFov();
  const newMax = getMaxHorizonFov();
  const arOn = (typeof isArCameraMode !== "undefined" && isArCameraMode);
  const effMax = arOn ? Math.max(75.0, newMax) : newMax;

  // אם המשתמש נמצא כרגע בשדה הטבעי (×1) ושינה גודל חלון או סובב טלפון — מתעדכן חלק ל-×1 החדש
  if (!arOn && Math.abs(groundTargetFov - lastHorizonDefaultFov) < 1.8) {
    groundTargetFov = newDef;
    if (threeCamera) {
      threeCamera.fov = newDef;
      threeCamera.updateProjectionMatrix();
    }
  } else if (groundTargetFov > effMax) {
    groundTargetFov = effMax;
    if (threeCamera && threeCamera.fov > effMax) {
      threeCamera.fov = effMax;
      threeCamera.updateProjectionMatrix();
    }
  }
  lastHorizonDefaultFov = newDef;
  if (typeof renderHorizonZoomRailTicks === "function") renderHorizonZoomRailTicks();
  if (typeof updateHorizonZoomRailUI === "function" && threeCamera) {
    updateHorizonZoomRailUI(threeCamera.fov, null, true);
  }
}
let groundHorizonGroup = null;
let groundDiscMesh = null;
let groundHorizonRing = null;
let groundSkyDomeMesh = null;
let groundCardinalSprites = [];
let groundSkyMat = null;
let groundPolarisGroup = null;
let spacePolarisGroup = null;
let isDraggingGround = false;
let lastPointerX = 0;
let lastPointerY = 0;
let isGroundEventsBound = false;
let groundTrackedTarget = null;
let groundSelectedStar = null;
let groundTargetDir = null;
let groundDownX = 0;
let groundDownY = 0;
let isAutoZoomTransition = false;
let groundPendingAutoZoomFov = null;
let groundLockSettled = false;
let lastGroundLockTarget = null;
let lastHorizonCamMs = 0;
let lastHorizonBasis = {
  observerWorldPos: new THREE.Vector3(),
  worldUp: new THREE.Vector3(0, 1, 0),
  worldNorth: new THREE.Vector3(0, 0, -1),
  worldEast: new THREE.Vector3(1, 0, 0),
  valid: false
};

function buildGroundHorizonRig() {
  if (groundHorizonGroup) return;
  groundHorizonGroup = new THREE.Group();
  groundHorizonGroup.visible = false;

  // 1. חצי-כדור קרקע אטום מדויק ברמת הפיקסל (dir.y <= 0.0 בדיוק — אפס רצועה שחורה גם בזום קיצוני!)
  const groundGeo = new THREE.SphereGeometry(4.92, 96, 32, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52);
  const groundMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vLocalDir;
      void main() {
        if (vLocalDir.y > 0.0) discard;
        gl_FragColor = vec4(0.0196, 0.0392, 0.0784, 1.0);
      }
    `
  });
  groundDiscMesh = new THREE.Mesh(groundGeo, groundMat);
  groundDiscMesh.renderOrder = 6;
  groundDiscMesh.frustumCulled = false;
  groundHorizonGroup.add(groundDiscMesh);

  // טבעת אופק זוהרת (0.000°)
  const ringPts = [];
  for (let i = 0; i <= 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.sin(a) * 5.0, 0.0, -Math.cos(a) * 5.0));
  }
  groundHorizonRing = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(ringPts),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, depthWrite: false, depthTest: false })
  );
  groundHorizonRing.renderOrder = 8;
  groundHorizonGroup.add(groundHorizonRing);

  // סימוני רוחות השמיים מתחת לקו האופק — לחיצים להפניית המבט
  const cardinals = [
    { label: "צפון (N)", az: 0,   el: 20, color: "#38bdf8" },
    { label: "מזרח (E)", az: 90,  el: 12, color: "#fbbf24" },
    { label: "דרום (S)", az: 180, el: 28, color: "#38bdf8" },
    { label: "מערב (W)", az: 270, el: 12, color: "#f97316" }
  ];

  groundCardinalSprites = [];
  cardinals.forEach(c => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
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
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(canvas),
        transparent: true,
        depthWrite: false,
        depthTest: false
      })
    );
    const rad = c.az * DEG_TO_RAD;
    sprite.position.set(Math.sin(rad) * 4.8, -0.34, -Math.cos(rad) * 4.8);
    sprite.scale.set(1.15, 0.3, 1);
    sprite.renderOrder = 10;
    sprite.userData = { isCardinal: true, az: c.az, el: c.el };
    groundHorizonGroup.add(sprite);
    groundCardinalSprites.push(sprite);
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
      uEclipseDarkness: { value: 0.0 },
      uMoonLocalDir: { value: new THREE.Vector3(0, -1, 0) },
      uMoonGlow: { value: 0.0 },
      uBortleGlow: { value: 0.35 },
      uSunZoomFilter: { value: 0.0 },
      uMoonZoomFilter: { value: 0.0 },
      uSkyBelowHorizon: { value: 0.0 }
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
      uniform vec3 uMoonLocalDir;
      uniform float uMoonGlow;
      uniform float uBortleGlow;
      uniform float uSunZoomFilter;
      uniform float uMoonZoomFilter;
      uniform float uSkyBelowHorizon;
      varying vec3 vLocalDir;

      void main() {
        vec3 dir = normalize(vLocalDir);
        float minSkyY = (uSkyBelowHorizon > 0.5) ? -0.18 : 0.0;
        if (dir.y < minSkyY) discard;

        float h = clamp(dir.y, 0.0, 1.0);
        float sunDot = dot(dir, normalize(uSunLocalDir));
        float sunGlow = max(0.0, sunDot);
        float horizonHaze = pow(1.0 - h, 3.2);
        float eastWestGrad = smoothstep(-0.7, 0.85, sunDot);

        // מעבר טבעי בין לילה (-16°), דמדומים (-12° עד +4°) ויום
        float dayAmt = smoothstep(-0.03, 0.16, uSunAlt);
        float twilightAmt = smoothstep(-0.26, -0.02, uSunAlt) * (1.0 - smoothstep(0.0, 0.18, uSunAlt));
        float nightMask = clamp(1.0 - dayAmt - twilightAmt * 0.55, 0.0, 1.0);

        // שמי יום עם פיזור Rayleigh (זניט כחול עמוק, אופק תכלת בהיר)
        vec3 dayZenith = vec3(0.11, 0.27, 0.62);
        vec3 dayMid = vec3(0.22, 0.46, 0.82);
        vec3 dayHorizonSun = vec3(0.62, 0.82, 0.98);
        vec3 dayHorizonOpp = vec3(0.32, 0.54, 0.82);
        vec3 dayHorizon = mix(dayHorizonOpp, dayHorizonSun, eastWestGrad);
        vec3 dayCol = mix(dayMid, dayZenith, pow(h, 0.65));
        dayCol = mix(dayCol, dayHorizon, horizonHaze);

        // דמדומים (כתום-זהוב בצד השמש + רצועת ונוס סגלגלה עדינה באופק הנגדי)
        vec3 twiZenith = vec3(0.015, 0.04, 0.14);
        vec3 twiHorizonSun = vec3(0.88, 0.34, 0.08);
        vec3 twiHorizonOpp = vec3(0.16, 0.11, 0.26);
        vec3 twiHorizon = mix(twiHorizonOpp, twiHorizonSun, pow(eastWestGrad, 1.4));
        vec3 twiCol = mix(twiZenith, twiHorizon, pow(1.0 - h, 2.8));

        // פיזור Mie רך סביב השמש (נחלש אוטומטית בזום עמוק לשמש או לירח כדי לא לשטוף סהר דק בשקיעה)
        float mieFade = (1.0 - uSunZoomFilter) * (1.0 - uMoonZoomFilter * 0.90);
        vec3 mieGlow = (vec3(1.0, 0.82, 0.52) * (pow(sunGlow, 9.0) * 0.24 + pow(sunGlow, 64.0) * 0.42) * dayAmt
                     + vec3(1.0, 0.50, 0.16) * pow(sunGlow, 5.0) * 0.65 * twilightAmt) * mieFade;

        vec3 skyColor = dayCol * dayAmt + twiCol * twilightAmt + mieGlow;
        float alpha = clamp(dayAmt * (0.78 + 0.12 * horizonHaze) + twilightAmt * (0.42 + 0.42 * horizonHaze), 0.0, 0.92);

        // פיזור אור ירח באטמוספירת הלילה (נחלש בהדרגה בזום טלסקופי על הירח לחדות טבעית)
        float moonDot = max(0.0, dot(dir, normalize(uMoonLocalDir)));
        vec3 moonScatter = (vec3(0.045, 0.075, 0.15) * (0.45 + 0.55 * horizonHaze)
                          + vec3(0.16, 0.22, 0.34) * (pow(moonDot, 6.0) * 0.38 + pow(moonDot, 42.0) * 0.55))
                          * uMoonGlow * nightMask * (1.0 - uMoonZoomFilter * 0.88);

        // זוהר זיהום אור (סולם Bortle) על האופק הלילי
        vec3 bortleCol = mix(vec3(0.018, 0.025, 0.055), vec3(0.19, 0.12, 0.065), pow(1.0 - h, 2.2))
                       * uBortleGlow * nightMask;

        // בליקוי מלא: כחול-דמדומים עמוק (כמו חצי שעה אחרי שקיעה) + זוהר כתום על האופק
        vec3 eclipseSky = mix(vec3(0.075, 0.15, 0.34), vec3(0.55, 0.32, 0.14), pow(1.0 - h, 4.5));
        skyColor = mix(skyColor, eclipseSky, uEclipseDarkness * 0.82);
        alpha *= (1.0 - uEclipseDarkness * 0.12);

        float zoomSkyDim = (1.0 - uSunZoomFilter * 0.90) * (1.0 - uMoonZoomFilter * 0.78);
        vec3 outCol = (skyColor * alpha + moonScatter + bortleCol) * zoomSkyDim;
        gl_FragColor = vec4(outCol, 1.0);
      }
    `
  });
  groundSkyDomeMesh = new THREE.Mesh(skyGeo, groundSkyMat);
  groundSkyDomeMesh.renderOrder = 5;
  groundHorizonGroup.add(groundSkyDomeMesh);

  // 3. כוכב הצפון (Polaris) — הקבוצה נשמרת לחישוב, והתצוגה והתווית מגיעות מהקטלוג האמיתי
  groundPolarisGroup = new THREE.Group();
  groundHorizonGroup.add(groundPolarisGroup);

  threeScene.add(groundHorizonGroup);
}

const groundActivePointers = new Map();
let isPinchingGround = false;
let groundPinchLastDist = 0;
let groundPinchHadMulti = false;
let groundPrimaryPointerId = null;
let lastGroundTouchTapTime = 0;
let lastGroundTouchTapX = 0;
let lastGroundTouchTapY = 0;

function getGroundPinchDistance() {
  if (groundActivePointers.size < 2) return 0;
  const pts = Array.from(groundActivePointers.values());
  return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
}

function bindGroundControls() {
  if (isGroundEventsBound || !threeRenderer) return;
  const dom = threeRenderer.domElement;

  dom.addEventListener("pointerdown", (e) => {
    if (!isGroundMode) return;
    if (groundActivePointers.size === 0 && typeof handleAngleRulerPointerDown === "function" && handleAngleRulerPointerDown(e.clientX, e.clientY)) {
      return;
    }
    groundActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType || "mouse" });

    if (groundActivePointers.size === 1) {
      groundPrimaryPointerId = e.pointerId;
      isDraggingGround = true;
      isPinchingGround = false;
      groundPinchHadMulti = false;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      groundDownX = e.clientX;
      groundDownY = e.clientY;
    } else if (groundActivePointers.size === 2) {
      // מעבר חלק לזום צביטה ב-2 אצבעות (ללא קפיצות מצלמה)
      isPinchingGround = true;
      isDraggingGround = false;
      groundPinchHadMulti = true;
      groundPinchLastDist = getGroundPinchDistance();
      groundPendingAutoZoomFov = null;
      isAutoZoomTransition = false;
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!isGroundMode) return;
    if (groundActivePointers.size === 0 && typeof handleAngleRulerPointerMove === "function" && handleAngleRulerPointerMove(e.clientX, e.clientY)) {
      return;
    }
    if (groundActivePointers.has(e.pointerId)) {
      groundActivePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType || "mouse" });
    }

    if (isPinchingGround && groundActivePointers.size >= 2) {
      const curDist = getGroundPinchDistance();
      if (groundPinchLastDist > 8 && curDist > 8) {
        const ratio = Math.max(0.7, Math.min(1.45, groundPinchLastDist / curDist));
        groundTargetFov = Math.max(0.00003, Math.min(getMaxHorizonFov(), groundTargetFov * ratio));
      }
      groundPinchLastDist = curDist;
      return;
    }

    if (!isDraggingGround || e.pointerId !== groundPrimaryPointerId) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    // אם המשתמש גורר ידנית — שחרר מעקב אוטומטי (סף סלחני יותר לאצבע במובייל)
    const dragReleaseTol = e.pointerType === "touch" ? 10 : 4;
    if (Math.hypot(e.clientX - groundDownX, e.clientY - groundDownY) > dragReleaseTol) {
      isGroundLockActive = false;
      groundLockSettled = false;
      groundTargetDir = null;
      groundPendingAutoZoomFov = null;
    }

    const baseSensFov = getDefaultHorizonFov();
    const sens = (threeCamera ? threeCamera.fov : baseSensFov) / Math.max(20, baseSensFov);
    groundAzimuthDeg = ((groundAzimuthDeg - dx * 0.25 * sens) % 360 + 360) % 360;
    const minGroundEl = (typeof getMinGroundElevationDeg === 'function') ? getMinGroundElevationDeg() : ((typeof showGroundHorizon === 'undefined' || showGroundHorizon) ? -5 : -89);
    groundElevationDeg = Math.max(minGroundEl, Math.min(89, groundElevationDeg + dy * 0.22 * sens));
  });

  const handleGroundPointerEnd = (e) => {
    if (!isGroundMode) {
      groundActivePointers.clear();
      isDraggingGround = false;
      isPinchingGround = false;
      groundPinchHadMulti = false;
      groundPrimaryPointerId = null;
      return;
    }
    if (groundActivePointers.size === 0 && typeof handleAngleRulerPointerUp === "function" && handleAngleRulerPointerUp()) {
      return;
    }
    const wasTracked = groundActivePointers.has(e.pointerId);
    groundActivePointers.delete(e.pointerId);

    if (groundActivePointers.size >= 2) {
      groundPinchLastDist = getGroundPinchDistance();
      return;
    }
    if (groundActivePointers.size === 1) {
      // הורמת אצבע אחת אחרי צביטה — מאפסים אחיזה חלקה לאצבע שנותרה ללא קפיצה
      const [remId, remPt] = groundActivePointers.entries().next().value;
      groundPrimaryPointerId = remId;
      isPinchingGround = false;
      isDraggingGround = true;
      lastPointerX = remPt.x;
      lastPointerY = remPt.y;
      return;
    }

    const tapTol = e.pointerType === "touch" ? 12 : 5;
    const wasClick = wasTracked && e.type === "pointerup" && isDraggingGround && !groundPinchHadMulti && Math.hypot(e.clientX - groundDownX, e.clientY - groundDownY) <= tapTol;
    isDraggingGround = false;
    isPinchingGround = false;
    groundPinchHadMulti = false;
    groundPrimaryPointerId = null;
    if (!wasClick || e.button === 2) return;

    const rect = dom.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, threeCamera);

    // לחיצה על תווית רוח שמיים מתחת לאופק מפנה את המבט אליה
    const cardinalHits = raycaster.intersectObjects(groundCardinalSprites, false);
    if (cardinalHits.length > 0) {
      const cData = cardinalHits[0].object.userData;
      setGroundLookDirection(cData.az, cData.el);
      return;
    }

    // כשהקרקע דולקת — לחיצה מתחת לאופק (0°) אינה בוחרת עצמים מוסתרים מתחת לקרקע
    if (
      (typeof showGroundHorizon === "undefined" || showGroundHorizon) &&
      lastHorizonBasis.valid &&
      raycaster.ray.direction.dot(lastHorizonBasis.worldUp) < 0.0
    ) {
      groundSelectedStar = null;
      groundTrackedTarget = null;
      groundTargetDir = null;
      isGroundLockActive = false;
      return;
    }

    // איסוף כל גרמי השמיים והתוויות הגלויים במבט האופק
    const targets = [];
    if (threeSunMesh) targets.push(threeSunMesh);
    if (threeSunLabel && threeSunLabel.visible) {
      threeSunLabel.userData.targetMesh = threeSunMesh;
      targets.push(threeSunLabel);
    }
    threePlanets.forEach(p => {
      if (p.data.isEarth) {
        if (p.moon) targets.push(p.moon);
        return;
      }
      if (!p.group.visible) return;
      targets.push(p.mesh);
      if (p.skyGlow && p.skyGlow.visible) {
        p.skyGlow.userData.targetMesh = p.mesh;
        targets.push(p.skyGlow);
      }
      if (p.label && p.label.visible) {
        p.label.userData.targetMesh = p.mesh;
        targets.push(p.label);
      }
    });

    const hits = raycaster.intersectObjects(targets, false);
    const nearSunMoon = hits.length === 0
      ? findNearestSunMoonInHorizon(raycaster.ray.direction, threeCamera ? threeCamera.fov : 60)
      : null;
    if (hits.length > 0 || nearSunMoon) {
      const hitObj = hits.length > 0 ? hits[0].object : nearSunMoon;
      groundTrackedTarget = hitObj.userData.targetMesh || hitObj;
      groundTargetDir = null;
      groundSelectedStar = null;
      isGroundLockActive = true;
      if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
    } else {
      const pickedStar = findNearestCatalogStar(raycaster.ray.direction, threeCamera ? threeCamera.fov : 60);
      if (pickedStar) {
        groundSelectedStar = pickedStar;
        groundTrackedTarget = null;
        groundTargetDir = null;
        isGroundLockActive = true;
        if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
      } else {
        groundSelectedStar = null;
        groundTrackedTarget = null;
        groundTargetDir = null;
        isGroundLockActive = false;
      }
    }

    // הקשה כפולה במובייל על עצם נבחר — זום טלסקופי מהיר פנימה / חזרה לשדה רחב
    if (e.pointerType === "touch") {
      const nowTap = performance.now();
      const isDoubleTap = (nowTap - lastGroundTouchTapTime) < 340 && Math.hypot(e.clientX - lastGroundTouchTapX, e.clientY - lastGroundTouchTapY) < 28;
      if (isDoubleTap && (groundTrackedTarget || groundSelectedStar)) {
        lastGroundTouchTapTime = 0;
        if (typeof toggleGroundAutoZoom === "function") toggleGroundAutoZoom();
      } else {
        lastGroundTouchTapTime = nowTap;
        lastGroundTouchTapX = e.clientX;
        lastGroundTouchTapY = e.clientY;
      }
    }
  };
  window.addEventListener("pointerup", handleGroundPointerEnd);
  window.addEventListener("pointercancel", handleGroundPointerEnd);

  // לחיצה כפולה בכל מקום בשמיים — סיבוב חלק לנקודה שנבחרה
  dom.addEventListener("dblclick", (e) => {
    if (!isGroundMode || !threeCamera) return;
    const rect = dom.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, threeCamera);

    groundTrackedTarget = null;
    isGroundLockActive = false;
    groundTargetDir = raycaster.ray.direction.clone().normalize();
  });

  dom.addEventListener("wheel", (e) => {
    if (!isGroundMode || !threeCamera) return;
    e.preventDefault();
    // זום עדין ואיטי יותר (~6.5% לכל קליק בגלגלת, מותאם גם למשטח מגע)
    groundPendingAutoZoomFov = null;
    isAutoZoomTransition = false;
    const step = Math.max(-1, Math.min(1, e.deltaY / 100));
    const zoomFactor = Math.pow(1.065, step);
    groundTargetFov = Math.max(0.00003, Math.min(getMaxHorizonFov(), groundTargetFov * zoomFactor));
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
  const defHorFov = getDefaultHorizonFov();
  lastHorizonDefaultFov = defHorFov;
  threeCamera.fov = defHorFov;
  groundTargetFov = defHorFov;
  isAutoZoomTransition = false;
  groundPendingAutoZoomFov = null;
  groundLockSettled = false;
  lastGroundLockTarget = null;
  lastHorizonCamMs = performance.now();
  threeCamera.far = 45000;
  threeCamera.updateProjectionMatrix();
  if (threeZodiacGroup) threeZodiacGroup.scale.setScalar(8.35);
  if (threeSunDirLight) threeSunDirLight.intensity = 0.0;
  if (typeof threeSunFarDotSprite !== "undefined" && threeSunFarDotSprite) threeSunFarDotSprite.visible = false;
  if (typeof updateSpaceScaleBadgeUI === "function") updateSpaceScaleBadgeUI(null, 0);

  applySpaceRealSizes(false);
  applyHorizonCleanSky();
  if (typeof applyChazalSkyVisibility === "function") applyChazalSkyVisibility();
  if (typeof initHorizonZoomRailUI === "function") initHorizonZoomRailUI();
  if (typeof renderHorizonZoomRailTicks === "function") renderHorizonZoomRailTicks();
  if (typeof updateHorizonZoomRailUI === "function") updateHorizonZoomRailUI(defHorFov, 4.5, true);

  if (threeAmbientLight) threeAmbientLight.intensity = 0.0;
}

function exitGroundHorizonMode() {
  groundActivePointers.clear();
  isPinchingGround = false;
  groundPinchHadMulti = false;
  groundPrimaryPointerId = null;
  if (!isGroundMode) return;
  isGroundMode = false;
  isDraggingGround = false;
  isGroundLockActive = false;
  groundLockSettled = false;
  isAutoZoomTransition = false;
  groundPendingAutoZoomFov = null;
  lastGroundLockTarget = null;
  groundTrackedTarget = null;
  groundSelectedStar = null;
  groundTargetDir = null;

  if (groundHorizonGroup) groundHorizonGroup.visible = false;
  if (groundReticleEl) groundReticleEl.style.display = "none";
  resetDeepSkyForSpaceMode();
  if (typeof resetStarTilesForSpaceMode === "function") resetStarTilesForSpaceMode();
  if (typeof resetGaiaStarsForSpaceMode === "function") resetGaiaStarsForSpaceMode();
  if (typeof hideBelowHorizonBanner === "function") hideBelowHorizonBanner();
  if (typeof resetStellariumToolsForSpaceMode === "function") resetStellariumToolsForSpaceMode();
  if (typeof resetHorizonLandscapesForSpaceMode === "function") resetHorizonLandscapesForSpaceMode();
  if (typeof resetSkyAdvancedForSpaceMode === "function") resetSkyAdvancedForSpaceMode();
  if (typeof applyChazalSkyVisibility === "function") applyChazalSkyVisibility();
  const skySearchP = document.getElementById("skySearchPanel");
  if (skySearchP) skySearchP.classList.add("hidden");
  lastHorizonBasis.valid = false;
  if (threeEarthAxialGroup) threeEarthAxialGroup.visible = true;
  if (threeEarthShadowMesh) threeEarthShadowMesh.visible = true;


  threeCamera.up.set(0, 1, 0);
  threeCamera.fov = 45;
  if (typeof applySpaceCameraFarAndLimits === "function") {
    applySpaceCameraFarAndLimits();
  } else {
    threeCamera.far = isRealScaleSpace ? 450000 : 30000;
    threeCamera.updateProjectionMatrix();
  }
  if (threeSunDirLight) threeSunDirLight.intensity = 2.0;
  if (threeSunGlowSprite) {
    threeSunGlowSprite.visible = true;
    threeSunGlowSprite.material.opacity = 0.85;
  }
  if (groundSkyMat && groundSkyMat.uniforms.uSunZoomFilter) {
    groundSkyMat.uniforms.uSunZoomFilter.value = 0.0;
  }
  if (groundSkyMat && groundSkyMat.uniforms.uMoonZoomFilter) {
    groundSkyMat.uniforms.uMoonZoomFilter.value = 0.0;
  }
  if (threeSunEclipseCoronaSprite) threeSunEclipseCoronaSprite.material.opacity = 0.0;
  if (realStarsMat) {
    realStarsMat.uniforms.uMagLimit.value = 5.8;
    realStarsMat.uniforms.uIsGround.value = 0.0;
    realStarsMat.uniforms.uZoomScale.value = 1.0;
    if (realStarsMat.uniforms.uGroundMask) realStarsMat.uniforms.uGroundMask.value = 0.0;
    if (realStarsMat.uniforms.uTwinkle) realStarsMat.uniforms.uTwinkle.value = 0.0;
    if (realStarsMat.uniforms.uDeepZoomMode) realStarsMat.uniforms.uDeepZoomMode.value = 0.0;
  }

  if (threeControls) {
    threeControls.enabled = true;
    threeControls.update();
  }

  if (typeof SKY_REFRACTION_UNIFORMS !== "undefined") {
    SKY_REFRACTION_UNIFORMS.uSkyRefractActive.value = 0.0;
  }
  if (typeof threeSunVertScaleUniform !== "undefined") {
    threeSunVertScaleUniform.value = 1.0;
  }
  if (threeSunMesh) {
    threeSunMesh.position.set(0, 0, 0);
    threeSunMesh.scale.setScalar(1);
  }
  if (threeSunCorona) {
    threeSunCorona.position.set(0, 0, 0);
    threeSunCorona.scale.setScalar(1);
  }
  if (threeMoonMesh) {
    threeMoonMesh.scale.setScalar(1);
    if (threeMoonMesh.material && threeMoonMesh.material.uniforms && threeMoonMesh.material.uniforms.uBodyVertScale) {
      threeMoonMesh.material.uniforms.uBodyVertScale.value = 1.0;
    }
  }
  if (typeof threeSkyLabels !== "undefined") {
    threeSkyLabels.forEach(sp => {
      if (sp && sp.userData && sp.userData.baseLocalPos) {
        sp.position.copy(sp.userData.baseLocalPos);
      }
    });
  }
  threePlanets.forEach(pObj => {
    if (pObj.skyGlow) pObj.skyGlow.visible = false;
    if (!pObj.data.isEarth) {
      pObj.mesh.scale.setScalar(1);
      if (pObj.ringMesh) pObj.ringMesh.scale.setScalar(1);
      if (pObj.jupiterMoonsGroup) pObj.jupiterMoonsGroup.scale.setScalar(1);
      if (pObj.label) {
        pObj.label.position.set(0, pObj.data.radius + 3.6, 0);
        const labelScale = Math.max(12, pObj.data.radius * 3.2);
        pObj.label.scale.set(labelScale, labelScale * 0.26, 1);
      }
    }
  });
  if (typeof syncSpaceSkyboxTransform === "function") {
    syncSpaceSkyboxTransform();
  } else if (threeZodiacGroup) {
    threeZodiacGroup.scale.setScalar(isRealScaleSpace ? 650.0 : 45.0);
    threeZodiacGroup.position.copy(threeCamera.position);
  }
  threeZodiacStars.forEach(s => s.mesh.scale.setScalar(s.baseScale));
  if (threeZodiacEdgesMat) threeZodiacEdgesMat.opacity = 0.42;
  applySpaceRealSizes(isRealScaleSpace);
  applyHorizonCleanSky();

  if (threeAmbientLight) threeAmbientLight.intensity = 0.18;
}

function setGroundLookDirection(azDeg, elDeg = 18, instant = false) {
  groundTrackedTarget = null;
  groundSelectedStar = null;
  isGroundLockActive = false;
  groundLockSettled = false;
  const cleanAz = ((azDeg % 360) + 360) % 360;
  const minElNow = (typeof getMinGroundElevationDeg === 'function') ? getMinGroundElevationDeg() : -5;
  const cleanEl = Math.max(minElNow, Math.min(89, elDeg));
  if (instant || !lastHorizonBasis.valid) {
    groundTargetDir = null;
    groundAzimuthDeg = cleanAz;
    groundElevationDeg = cleanEl;
  } else {
    const azR = cleanAz * DEG_TO_RAD;
    const elR = cleanEl * DEG_TO_RAD;
    const horiz = lastHorizonBasis.worldNorth.clone().multiplyScalar(Math.cos(azR))
      .addScaledVector(lastHorizonBasis.worldEast, Math.sin(azR));
    groundTargetDir = horiz.multiplyScalar(Math.cos(elR))
      .addScaledVector(lastHorizonBasis.worldUp, Math.sin(elR)).normalize();
  }
}

// שבירה אטמוספרית אחידה (נוסחת Saemundsson/Bennett זהה לסטלריום ולשיידר ה-GPU)
function isSkyRefractionActive() {
  return Boolean(isGroundMode && (typeof showAtmosphere === "undefined" || showAtmosphere));
}

function getAtmosphericRefractionDeg(trueAltDeg, ignoreAtmoToggle = false) {
  if (!ignoreAtmoToggle && typeof showAtmosphere !== "undefined" && !showAtmosphere) return 0;
  if (trueAltDeg <= -5.0) return 0;
  const h = Math.max(-1.0, Math.min(90.0, trueAltDeg));
  const rArcmin = Math.max(0.0, 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * DEG_TO_RAD) + 0.0019279);
  let rDeg = rArcmin / 60.0;
  if (trueAltDeg < -1.0) {
    const t = Math.max(0.0, Math.min(1.0, (trueAltDeg + 5.0) / 4.0));
    rDeg *= t * t * (3.0 - 2.0 * t);
  }
  return rDeg;
}

function refractDirByUp(trueDir, upDir, outVec = null) {
  const res = outVec ? outVec.copy(trueDir) : trueDir.clone();
  if (!isSkyRefractionActive()) return res;
  const sinAlt = Math.max(-1, Math.min(1, trueDir.dot(upDir)));
  if (Math.abs(sinAlt) >= 0.999999) return res;
  const trueAltRad = Math.asin(sinAlt);
  const rDeg = getAtmosphericRefractionDeg(trueAltRad * RAD_TO_DEG);
  if (rDeg <= 1e-6) return res;
  const hx = trueDir.x - upDir.x * sinAlt;
  const hy = trueDir.y - upDir.y * sinAlt;
  const hz = trueDir.z - upDir.z * sinAlt;
  const hLen = Math.hypot(hx, hy, hz);
  if (hLen < 1e-6) return res;
  const appAltRad = Math.min(Math.PI * 0.5, trueAltRad + rDeg * DEG_TO_RAD);
  const c = Math.cos(appAltRad) / hLen;
  const s = Math.sin(appAltRad);
  return res.set(hx * c + upDir.x * s, hy * c + upDir.y * s, hz * c + upDir.z * s);
}

function unrefractDirByUp(appDir, upDir, outVec = null) {
  const res = outVec ? outVec.copy(appDir) : appDir.clone();
  if (!isSkyRefractionActive()) return res;
  const sinAlt = Math.max(-1, Math.min(1, appDir.dot(upDir)));
  if (Math.abs(sinAlt) >= 0.999999) return res;
  const appAltDeg = Math.asin(sinAlt) * RAD_TO_DEG;
  if (appAltDeg <= -5.0) return res;
  // פתרון ניוטון-רפסון (6 איטרציות) — דיוק של 1e-13° גם ממש על קו האופק (0°)
  let h = appAltDeg - getAtmosphericRefractionDeg(appAltDeg);
  for (let k = 0; k < 6; k++) {
    const fVal = h + getAtmosphericRefractionDeg(h) - appAltDeg;
    const epsH = 1e-5;
    const dfVal = 1.0 + (getAtmosphericRefractionDeg(h + epsH) - getAtmosphericRefractionDeg(h - epsH)) / (2.0 * epsH);
    h -= fVal / Math.max(0.2, dfVal);
  }
  const hx = appDir.x - upDir.x * sinAlt;
  const hy = appDir.y - upDir.y * sinAlt;
  const hz = appDir.z - upDir.z * sinAlt;
  const hLen = Math.hypot(hx, hy, hz);
  if (hLen < 1e-6) return res;
  const trueAltRad = Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, h * DEG_TO_RAD));
  const c = Math.cos(trueAltRad) / hLen;
  const s = Math.sin(trueAltRad);
  return res.set(hx * c + upDir.x * s, hy * c + upDir.y * s, hz * c + upDir.z * s);
}

function refractWorldDir(trueDir, worldUp, outVec = null) {
  return refractDirByUp(trueDir, worldUp, outVec);
}

function unrefractWorldDir(appDir, worldUp, outVec = null) {
  return unrefractDirByUp(appDir, worldUp, outVec);
}

function refractLocalDir(trueLocalDir, localUp, outVec = null) {
  return refractDirByUp(trueLocalDir, localUp, outVec);
}

function unrefractLocalDir(appLocalDir, localUp, outVec = null) {
  return unrefractDirByUp(appLocalDir, localUp, outVec);
}

function computeBodyVerticalFlatten(trueAltDeg, realHalfDeg) {
  if (!isSkyRefractionActive() || trueAltDeg > 25.0 || trueAltDeg < -4.5) return 1.0;
  const half = Math.max(0.05, realHalfDeg || 0.267);
  const hHi = trueAltDeg + half;
  const hLo = trueAltDeg - half;
  const appSpan = (hHi + getAtmosphericRefractionDeg(hHi)) - (hLo + getAtmosphericRefractionDeg(hLo));
  return Math.max(0.78, Math.min(1.0, appSpan / (2.0 * half)));
}

function getSolarEclipseObscuration(rSun, rMoon, sepDeg) {
  if (sepDeg >= rSun + rMoon) return 0;
  if (sepDeg <= Math.abs(rMoon - rSun)) {
    return rMoon >= rSun ? 1.0 : (rMoon * rMoon) / (rSun * rSun);
  }
  const r1 = rSun, r2 = rMoon, d = sepDeg;
  const c1 = Math.max(-1, Math.min(1, (d * d + r1 * r1 - r2 * r2) / (2 * d * r1)));
  const c2 = Math.max(-1, Math.min(1, (d * d + r2 * r2 - r1 * r1) / (2 * d * r2)));
  const term = Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  const overlapArea = r1 * r1 * Math.acos(c1) + r2 * r2 * Math.acos(c2) - 0.5 * Math.sqrt(term);
  return Math.max(0, Math.min(1, overlapArea / (Math.PI * r1 * r1)));
}

function ensureGroundReticle() {
  if (groundReticleEl) return groundReticleEl;
  const el = document.createElement("div");
  el.id = "groundSelectionReticle";
  el.style.cssText = [
    "position:fixed",
    "pointer-events:none",
    "z-index:42",
    "display:none",
    "transform:translate(-50%, -50%)"
  ].join(";");

  const cBase = "position:absolute;width:9px;height:9px;border-color:#7dd3fc;border-style:solid;filter:drop-shadow(0 0 3px rgba(56,189,248,0.7));";
  el.innerHTML = `
    <span style="${cBase}top:0;left:0;border-width:2px 0 0 2px;"></span>
    <span style="${cBase}top:0;right:0;border-width:2px 2px 0 0;"></span>
    <span style="${cBase}bottom:0;left:0;border-width:0 0 2px 2px;"></span>
    <span style="${cBase}bottom:0;right:0;border-width:0 2px 2px 0;"></span>
  `;
  document.body.appendChild(el);
  groundReticleEl = el;
  return el;
}

function updateGroundReticle(observerWorldPos, sunHalfDeg, moonHalfDeg) {
  const el = ensureGroundReticle();
  if (!isGroundMode || !threeCamera || !threeRenderer || activeView !== "horizon" || groundDiveProgress < 0.95) {
    el.style.display = "none";
    return;
  }

  let targetDir = null;
  let angRadiusDeg = 0;

  if (groundSelectedStar) {
    if (groundSelectedStar.isPlanetMoon && groundSelectedStar.mesh) {
      const mPos = new THREE.Vector3();
      groundSelectedStar.mesh.getWorldPosition(mPos);
      const dist = Math.max(0.001, mPos.distanceTo(observerWorldPos));
      targetDir = mPos.clone().sub(observerWorldPos).normalize();
      const worldR = (groundSelectedStar.moonData.radR || 0.005) * (groundSelectedStar.parentBaseR || 5.6) * (groundSelectedStar.parentScale || 1);
      angRadiusDeg = Math.atan2(worldR, dist) * RAD_TO_DEG;
    } else if (threeZodiacGroup) {
      if (groundSelectedStar.isMinorBody && groundSelectedStar.mesh) {
        const mPos = new THREE.Vector3();
        groundSelectedStar.mesh.getWorldPosition(mPos);
        targetDir = mPos.sub(observerWorldPos).normalize();
        angRadiusDeg = groundSelectedStar.angRadiusDeg || 0.01;
      } else {
        if (groundSelectedStar.isSatellite && groundSelectedStar.worldDir && groundSelectedStar.worldDir.lengthSq() > 0.5) {
          targetDir = groundSelectedStar.worldDir.clone().normalize();
        } else {
          targetDir = groundSelectedStar.dir.clone().applyQuaternion(threeZodiacGroup.quaternion).normalize();
          if (!groundSelectedStar.isSatellite && lastHorizonBasis.valid) {
            refractWorldDir(targetDir, lastHorizonBasis.worldUp, targetDir);
          }
        }
        if (groundSelectedStar.isSatellite && typeof getSatelliteDisplayAngRadiusDeg === "function") {
          angRadiusDeg = getSatelliteDisplayAngRadiusDeg(groundSelectedStar);
        } else if (groundSelectedStar.isDSO && groundSelectedStar.dsoData) {
          angRadiusDeg = groundSelectedStar.dsoData.angRadiusDeg;
        }
      }
    }
  } else if (groundTrackedTarget) {
    const tPos = new THREE.Vector3();
    groundTrackedTarget.getWorldPosition(tPos);
    const dist = Math.max(0.001, tPos.distanceTo(observerWorldPos));
    targetDir = tPos.clone().sub(observerWorldPos).normalize();

    if (groundTrackedTarget === threeSunMesh) {
      angRadiusDeg = sunHalfDeg;
    } else if (groundTrackedTarget === threeMoonMesh) {
      angRadiusDeg = moonHalfDeg;
    } else {
      const pObj = threePlanets.find(p => p.mesh === groundTrackedTarget);
      if (pObj) {
        const worldR = pObj.data.radius * pObj.mesh.scale.x * (pObj.data.rings ? 2.15 : 1.0);
        angRadiusDeg = Math.atan2(worldR, dist) * RAD_TO_DEG;
      } else if (groundTrackedTarget.geometry && groundTrackedTarget.geometry.parameters?.radius) {
        const worldScale = new THREE.Vector3();
        groundTrackedTarget.getWorldScale(worldScale);
        const worldR = groundTrackedTarget.geometry.parameters.radius * worldScale.x;
        angRadiusDeg = Math.atan2(worldR, dist) * RAD_TO_DEG;
      }
    }
  }

  if (!targetDir) {
    el.style.display = "none";
    return;
  }

  threeCamera.updateMatrixWorld();
  const proj = observerWorldPos.clone().addScaledVector(targetDir, 100).project(threeCamera);
  if (proj.z > 1.0 || proj.z < -1.0) {
    el.style.display = "none";
    return;
  }

  const rect = threeRenderer.domElement.getBoundingClientRect();
  const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
  const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;

  if (sx < rect.left - 40 || sx > rect.right + 40 || sy < rect.top - 40 || sy > rect.bottom + 40) {
    el.style.display = "none";
    return;
  }

  let pxSize = 24;
  if (angRadiusDeg > 0) {
    const tanHalfFov = Math.tan((threeCamera.fov * 0.5) * DEG_TO_RAD);
    const pxRadius = (Math.tan(angRadiusDeg * DEG_TO_RAD) / tanHalfFov) * (rect.height * 0.5);
    pxSize = Math.max(24, pxRadius * 2.25 + 14);
  }

  // אם העצם ממלא כבר מעבר לכל המסך — מעלימים את המסגרת בעדינות
  const maxAllowed = Math.max(rect.width, rect.height) * 1.15;
  if (pxSize > maxAllowed) {
    el.style.display = "none";
    return;
  }

  // התאמת אורך הקווים של 4 הפינות לפי ההגדלה (ממלבן צמוד לכוכב ועד 4 פינות ארוכות סביב כוכב לכת)
  const cornerLen = Math.round(Math.max(7, Math.min(24, pxSize * 0.16)));
  for (let i = 0; i < el.children.length; i++) {
    el.children[i].style.width = `${cornerLen}px`;
    el.children[i].style.height = `${cornerLen}px`;
  }

  el.style.left = `${sx.toFixed(1)}px`;
  el.style.top = `${sy.toFixed(1)}px`;
  el.style.width = `${pxSize.toFixed(1)}px`;
  el.style.height = `${pxSize.toFixed(1)}px`;
  el.style.display = "block";
}


function getIdealGroundZoomFov() {
  if (groundSelectedStar) {
    if (groundSelectedStar.isPlanetMoon && groundSelectedStar.mesh && threeEarthMesh) {
      const obsPos = new THREE.Vector3();
      const mPos = new THREE.Vector3();
      threeEarthMesh.getWorldPosition(obsPos);
      groundSelectedStar.mesh.getWorldPosition(mPos);
      const dist = Math.max(0.001, mPos.distanceTo(obsPos));
      const worldR = (groundSelectedStar.moonData.radR || 0.005) * (groundSelectedStar.parentBaseR || 5.6) * (groundSelectedStar.parentScale || 1);
      const angDiamDeg = 2 * Math.atan2(worldR, dist) * RAD_TO_DEG;
      return Math.max(0.00004, Math.min(0.015, angDiamDeg * 3.8));
    }
    if (groundSelectedStar.isSatellite && typeof getIdealSatelliteZoomFov === "function") {
      return getIdealSatelliteZoomFov(groundSelectedStar);
    }
    if (groundSelectedStar.isDSO && groundSelectedStar.dsoData) {
      return Math.max(0.18, Math.min(10.0, groundSelectedStar.dsoData.angRadiusDeg * 4.5));
    }
    if (groundSelectedStar.isMinorBody && groundSelectedStar.minorData) {
      const md = groundSelectedStar.minorData;
      if (md.category === "comet") {
        return Math.max(0.45, Math.min(12.0, (groundSelectedStar.angRadiusDeg || 0.15) * 14.0));
      }
      if (md.id === "pluto") return 0.004;
      return Math.max(0.0004, Math.min(1.2, (groundSelectedStar.angRadiusDeg || 0.005) * 8.0));
    }
    return 2.5;
  }

  if (groundTrackedTarget) {
    if (groundTrackedTarget === threeSunMesh || groundTrackedTarget === threeMoonMesh) {
      return 1.85;
    }
    const pObj = threePlanets.find(p => p.mesh === groundTrackedTarget);
    if (pObj) {
      if (pObj.data.id === "saturn") return 0.022;
      if (pObj.data.id === "jupiter") return 0.042;
      if (pObj.data.id === "uranus" || pObj.data.id === "neptune") return 0.0045;
      if (threeEarthMesh) {
        const obsPos = new THREE.Vector3();
        const tPos = new THREE.Vector3();
        threeEarthMesh.getWorldPosition(obsPos);
        pObj.mesh.getWorldPosition(tPos);
        const dist = Math.max(0.001, tPos.distanceTo(obsPos));
        const worldR = pObj.data.radius * (pObj.mesh.scale.x || 1);
        const angDiamDeg = 2 * Math.atan2(worldR, dist) * RAD_TO_DEG;
        return Math.max(0.0015, Math.min(0.12, angDiamDeg * 4.2));
      }
      return 0.02;
    }
    return 0.0012; // ירח גליליאני של צדק
  }
  return 60;
}

function updateGroundAutoZoomButton() {
  const btn = document.getElementById("btnGroundAutoZoom");
  if (!btn) return;
  const hasTarget = Boolean(groundTrackedTarget || groundSelectedStar);
  const isZoomedIn = groundTargetFov < 25;

  if (isZoomedIn && (!hasTarget || groundTargetFov <= getIdealGroundZoomFov() * 1.35)) {
    btn.classList.add("active-nav-btn");
  } else {
    btn.classList.remove("active-nav-btn");
  }
}

// התמקדות קודם בשדה רחב ומהיר, ורק לאחר המרכוז — זום חלק אל העצם הנבחר
function focusAndZoomGroundTarget(targetFovDeg) {
  if (!isGroundMode) return;
  const defFov = getDefaultHorizonFov();
  const maxFov = getMaxHorizonFov();
  const clampedFov = Math.max(0.00003, Math.min(maxFov, Number(targetFovDeg) || 12));
  isGroundLockActive = true;
  groundLockSettled = false;
  groundTargetDir = null;
  groundPendingAutoZoomFov = clampedFov;

  // אם המצלמה כרגע בזום עמוק על עצם אחר — פותחים שדה טבעי כדי להסתובב מהר וחלק
  const curFov = threeCamera ? threeCamera.fov : groundTargetFov;
  if (curFov < Math.min(22, defFov * 0.5)) {
    groundTargetFov = defFov;
    isAutoZoomTransition = true;
  } else {
    groundTargetFov = curFov;
    isAutoZoomTransition = false;
  }
  updateGroundAutoZoomButton();
}

function toggleGroundAutoZoom(mode) {
  if (!isGroundMode) return;
  const hasTarget = Boolean(groundTrackedTarget || groundSelectedStar);
  const defFov = getDefaultHorizonFov();
  const maxFov = getMaxHorizonFov();

  if (mode === "out" || (!mode && (!hasTarget || (groundTargetFov <= getIdealGroundZoomFov() * 1.35 && groundTargetFov < 25)))) {
    groundPendingAutoZoomFov = null;
    isAutoZoomTransition = true;
    groundTargetFov = defFov;
    updateGroundAutoZoomButton();
    return;
  }

  if (!hasTarget) {
    groundPendingAutoZoomFov = null;
    isAutoZoomTransition = true;
    groundTargetFov = Math.max(0.00003, groundTargetFov * 0.4);
    updateGroundAutoZoomButton();
    return;
  }

  const idealFov = Math.max(0.00003, Math.min(maxFov, getIdealGroundZoomFov()));
  if (!groundLockSettled) {
    focusAndZoomGroundTarget(idealFov);
  } else {
    groundPendingAutoZoomFov = null;
    isAutoZoomTransition = true;
    isGroundLockActive = true;
    groundTargetFov = idealFov;
    updateGroundAutoZoomButton();
  }
}

// קיצורי מקלדת בסגנון סטלריום במבט האופק: / להגדלה לעצם, \ להרחקה, רווח למרכוז
document.addEventListener("keydown", (e) => {
  if (!isGroundMode || activeView !== "horizon") return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

  if (e.key === "/") {
    e.preventDefault();
    toggleGroundAutoZoom("in");
  } else if (e.key === "\\") {
    e.preventDefault();
    toggleGroundAutoZoom("out");
  } else if (e.code === "Space" && (groundTrackedTarget || groundSelectedStar)) {
    e.preventDefault();
    isGroundLockActive = true;
  }
});

function updateGroundHorizonCamera() {
  if (!threeEarthMesh || !groundHorizonGroup) return;
  const nowCamMs = performance.now();
  const dtCamSec = Math.min(0.05, Math.max(0.004, (nowCamMs - (lastHorizonCamMs || nowCamMs)) / 1000));
  lastHorizonCamMs = nowCamMs;

  // זום לוגריתמי איטי וחלק (מונע לחלוטין קפיצות בזום פנימה או בהרחקה החוצה)
  if (threeCamera) {
    const curFov = Math.max(0.00002, threeCamera.fov);
    const tgtFov = Math.max(0.00002, groundTargetFov);
    const logDiff = Math.log(tgtFov) - Math.log(curFov);
    if (Math.abs(logDiff) > 0.0015) {
      let step;
      if (isAutoZoomTransition) {
        const rawStep = logDiff * (1.0 - Math.exp(-2.5 * dtCamSec));
        const maxStep = 3.4 * dtCamSec;
        step = Math.sign(logDiff) * Math.min(Math.abs(rawStep), maxStep);
      } else {
        step = logDiff * (1.0 - Math.exp(-8.5 * dtCamSec));
      }
      const camMaxFov = (typeof isArCameraMode !== "undefined" && isArCameraMode) ? Math.max(75.0, getMaxHorizonFov()) : getMaxHorizonFov();
      threeCamera.fov = Math.max(0.00003, Math.min(camMaxFov, Math.exp(Math.log(curFov) + step)));
      threeCamera.updateProjectionMatrix();
    } else {
      if (threeCamera.fov !== groundTargetFov) {
        threeCamera.fov = groundTargetFov;
        threeCamera.updateProjectionMatrix();
      }
      isAutoZoomTransition = false;
    }
  }
  updateGroundAutoZoomButton();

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
  let worldUp = uLocal.clone().applyQuaternion(worldQuat).normalize();
  let worldNorth = nLocal.clone().applyQuaternion(worldQuat).normalize();
  let worldEast = eLocal.clone().applyQuaternion(worldQuat).normalize();

  // שדרוג ברמת סטלריום: מטריצת אופק אמיתית (נקיפה מלאה, נוטציה, ΔT, GAST וגובה מעל פני הים)
  if (typeof Astronomy !== "undefined") {
    const activeTz = getLocationTimezone(activeLocationKey, activeDate);
    const { jd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
    const utcDate = new Date((jd - 2440587.5) * 86400000.0);
    const tAstro = Astronomy.MakeTime(utcDate);
    const observer = new Astronomy.Observer(loc.lat, loc.lon, Math.max(0, Number(loc.elevation) || 0));
    const rot = Astronomy.Rotation_HOR_EQJ(tAstro, observer);

    const exactUp = astroEqjToThreeEcliptic(
      Astronomy.RotateVector(rot, new Astronomy.Vector(0, 0, 1, tAstro))
    ).normalize();
    const exactNorth = astroEqjToThreeEcliptic(
      Astronomy.RotateVector(rot, new Astronomy.Vector(1, 0, 0, tAstro))
    ).normalize();

    if (exactUp.dot(worldUp) < 0) exactUp.negate();
    if (exactNorth.dot(worldNorth) < 0) exactNorth.negate();

    worldUp = exactUp;
    worldNorth = exactNorth;
    worldEast = exactNorth.clone().cross(exactUp).normalize();
  }
  lastHorizonBasis.observerWorldPos.copy(observerWorldPos);
  lastHorizonBasis.worldUp.copy(worldUp);
  lastHorizonBasis.worldNorth.copy(worldNorth);
  lastHorizonBasis.worldEast.copy(worldEast);
  lastHorizonBasis.valid = true;

  // כיוון השמש הגיאומטרי האמיתי + מצב אטמוספירה וקרקע
  const earthWorldPos = new THREE.Vector3();
  threeEarthMesh.getWorldPosition(earthWorldPos);
  const dirToSunWorld = earthWorldPos.clone().negate().normalize();
  const sunAltRad = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(dirToSunWorld))));
  const sunTrueAltDeg = sunAltRad * RAD_TO_DEG;

  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;
  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const refrActive = isSkyRefractionActive();

  // עדכון מנוע השבירה האטמוספרית המשותף לכל השיידרים (כוכבים, DSO, מזלות, שביל החלב ורשת משוונית)
  if (threeZodiacGroup) {
    const invZQuatSync = threeZodiacGroup.quaternion.clone().invert();
    currentStarLocalUp.copy(worldUp).applyQuaternion(invZQuatSync).normalize();
  }
  if (typeof SKY_REFRACTION_UNIFORMS !== "undefined") {
    SKY_REFRACTION_UNIFORMS.uSkyRefractActive.value = refrActive ? 1.0 : 0.0;
    SKY_REFRACTION_UNIFORMS.uSkyObsPos.value.copy(observerWorldPos);
    SKY_REFRACTION_UNIFORMS.uSkyWorldUp.value.copy(worldUp);
    SKY_REFRACTION_UNIFORMS.uSkyLocalUp.value.copy(currentStarLocalUp);
  }

  // גודל זוויתי אמיתי של השמש + הרמה בשבירה אטמוספרית ופחיסה טבעית ליד האופק (בדיוק כמו בסטלריום)
  const earthObjForSun = threePlanets.find(p => p.data.isEarth);
  const sunDistKm = (earthObjForSun && earthObjForSun.helioAU ? earthObjForSun.helioAU.length() : 1.0) * 149597870.7;
  const realHalfDeg = Math.asin(696340 / sunDistKm) * RAD_TO_DEG;
  const displayHalfDeg = Math.max(realHalfDeg, realHalfDeg * (1 + Math.max(0, (threeCamera.fov - 10) / 50) * 1.4));
  const trueHalfAngleTan = Math.tan(displayHalfDeg * DEG_TO_RAD);
  const appSunDirWorld = refrActive ? refractWorldDir(dirToSunWorld, worldUp) : dirToSunWorld.clone();

  if (threeSunMesh) {
    const distToSun = observerWorldPos.length();
    const sunScale = (distToSun * trueHalfAngleTan) / 14.0;
    const appSunPos = observerWorldPos.clone().addScaledVector(appSunDirWorld, distToSun);
    threeSunMesh.position.copy(appSunPos);
    threeSunMesh.scale.setScalar(sunScale);
    threeSunMesh.updateMatrixWorld(true);
    if (typeof threeSunVertScaleUniform !== "undefined") {
      threeSunVertScaleUniform.value = computeBodyVerticalFlatten(sunTrueAltDeg, realHalfDeg);
    }
    if (threeSunCorona) {
      threeSunCorona.position.copy(appSunPos);
      threeSunCorona.scale.setScalar(sunScale);
      threeSunCorona.updateMatrixWorld(true);
    }
  }

  let moonRealHalfDeg = realHalfDeg;
  let moonDisplayHalfDeg = displayHalfDeg;
  let trueTopoMoonDirWorld = null;
  let appMoonDirWorld = null;
  if (threeMoonMesh) {
    const moonPos = new THREE.Vector3();
    threeMoonMesh.getWorldPosition(moonPos);
    const geoMoonDir = moonPos.clone().sub(observerWorldPos).normalize();
    const distToMoon = observerWorldPos.distanceTo(moonPos);

    // פרלקסה טופוצנטרית: הזזת נקודת המבט ממרכז כדור הארץ אל פני הקרקע (1 רדיוס כדוה"א בכיוון worldUp)
    const topoMoonVecER = geoMoonDir.multiplyScalar(lastRealMoonDistER).sub(worldUp);
    const topoMoonDistKm = topoMoonVecER.length() * 6371;
    const topoMoonDir = topoMoonVecER.normalize();
    trueTopoMoonDirWorld = topoMoonDir.clone();

    const moonTrueAltDeg = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(topoMoonDir)))) * RAD_TO_DEG;
    appMoonDirWorld = refrActive ? refractWorldDir(topoMoonDir, worldUp) : topoMoonDir.clone();

    const appMoonWorldPos = observerWorldPos.clone().addScaledVector(appMoonDirWorld, distToMoon);
    if (threeMoonMesh.parent) {
      threeMoonMesh.parent.updateWorldMatrix(true, false);
      threeMoonMesh.position.copy(threeMoonMesh.parent.worldToLocal(appMoonWorldPos.clone()));
    }

    // גודל זוויתי אמיתי של הירח לפי המרחק הטופוצנטרי + פחיסה אטמוספרית זהה לשמש בליקויי שקיעה
    moonRealHalfDeg = Math.asin(1737.4 / topoMoonDistKm) * RAD_TO_DEG;
    moonDisplayHalfDeg = Math.max(moonRealHalfDeg, moonRealHalfDeg * (1 + Math.max(0, (threeCamera.fov - 10) / 50) * 1.4));
    const moonScale = (distToMoon * Math.tan(moonDisplayHalfDeg * DEG_TO_RAD)) / 0.85;
    threeMoonMesh.scale.setScalar(moonScale);
    threeMoonMesh.updateMatrixWorld(true);
    if (threeMoonMesh.material && threeMoonMesh.material.uniforms && threeMoonMesh.material.uniforms.uBodyVertScale) {
      threeMoonMesh.material.uniforms.uBodyVertScale.value = computeBodyVerticalFlatten(moonTrueAltDeg, moonRealHalfDeg);
    }
    if (threeMoonMesh.material && threeMoonMesh.material.bumpMap) {
      threeMoonMesh.material.bumpScale = (0.85 * moonScale) * 0.0015;
    }
  }

  // שבירה אטמוספרית לכל 7 כוכבי הלכת (יחד עם הטבעות וכל 34 הירחים שבתוך pObj.group) ולגופים הקטנים (שביטים/ננסיים/אסטרואידים)
  if (refrActive) {
    const _relV = new THREE.Vector3();
    const _refV = new THREE.Vector3();
    threePlanets.forEach(pObj => {
      if (pObj.data.isEarth || !pObj.group) return;
      _relV.copy(pObj.group.position).sub(observerWorldPos);
      const dLen = _relV.length();
      if (dLen > 0.001) {
        _relV.divideScalar(dLen);
        refractWorldDir(_relV, worldUp, _refV);
        pObj.group.position.copy(observerWorldPos).addScaledVector(_refV, dLen);
        pObj.group.updateMatrixWorld(true);
      }
    });
    if (typeof minorBodiesList !== "undefined" && minorBodiesList.length) {
      for (let i = 0; i < minorBodiesList.length; i++) {
        const item = minorBodiesList[i];
        if (!item || !item.group || !item.visibleInHorizon) continue;
        _relV.copy(item.group.position).sub(observerWorldPos);
        const dLen = _relV.length();
        if (dLen > 0.001) {
          _relV.divideScalar(dLen);
          refractWorldDir(_relV, worldUp, _refV);
          item.group.position.copy(observerWorldPos).addScaledVector(_refV, dLen);
          item.group.updateMatrixWorld(true);
        }
      }
    }
  }

  lastHorizonBasis.sunDisplayHalfDeg = displayHalfDeg;
  lastHorizonBasis.moonDisplayHalfDeg = moonDisplayHalfDeg;

  // מיקום וסיבוב מערכת האופק בדיוק על נקודת התצפית (X = מזרח, Y = זניט, -Z = צפון)
  groundHorizonGroup.position.copy(observerWorldPos);
  // מרכוז גלגל המזלות על הצופה (ביטול פרלקסה) והתאמת כוכבים/קווים/תוויות לזום ולשבירה אטמוספרית
  if (threeZodiacGroup) {
    threeZodiacGroup.position.copy(observerWorldPos);
    const fovFactor = Math.max(0.08, Math.min(1.0, (threeCamera.fov || 60) / 60));
    threeZodiacStars.forEach(s => {
      s.mesh.scale.setScalar(s.baseScale * fovFactor);
    });
    if (threeZodiacEdgesMat) {
      threeZodiacEdgesMat.opacity = 0.42 * Math.min(1.0, Math.max(0.08, (threeCamera.fov || 60) / 25));
    }
    if (typeof threeSkyLabels !== "undefined" && threeSkyLabels.length) {
      const _lblDir = new THREE.Vector3();
      const _lblRef = new THREE.Vector3();
      for (let i = 0; i < threeSkyLabels.length; i++) {
        const sp = threeSkyLabels[i];
        if (!sp || sp.parent !== threeZodiacGroup) continue;
        if (!sp.userData.baseLocalPos) sp.userData.baseLocalPos = sp.position.clone();
        const baseP = sp.userData.baseLocalPos;
        if (refrActive) {
          const rLbl = baseP.length();
          if (rLbl > 0.001) {
            _lblDir.copy(baseP).divideScalar(rLbl);
            refractLocalDir(_lblDir, currentStarLocalUp, _lblRef);
            sp.position.copy(_lblRef).multiplyScalar(rLbl);
          }
        } else {
          sp.position.copy(baseP);
        }
      }
    }
  }
  const basisMat = new THREE.Matrix4().makeBasis(worldEast, worldUp, worldNorth.clone().negate());
  groundHorizonGroup.quaternion.setFromRotationMatrix(basisMat);
  groundHorizonGroup.updateMatrixWorld();

  // עדכון מיקום כוכב הצפון (Polaris) לפי קואורדינטות J2000 אמיתיות (+ שבירה אטמוספרית)
  if (groundPolarisGroup) {
    const activeTz = getLocationTimezone(activeLocationKey, activeDate);
    const { daysFromJ2000 } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);
    const lstRad = getNASA_GMST(daysFromJ2000) + lon;

    const polarisRA = 37.9545 * DEG_TO_RAD;   // 02h 31m 49s
    const polarisDec = 89.2641 * DEG_TO_RAD;  // +89° 15' 51"
    const haRad = lstRad - polarisRA;

    const sinAlt = Math.sin(lat) * Math.sin(polarisDec) + Math.cos(lat) * Math.cos(polarisDec) * Math.cos(haRad);
    const truePolAltDeg = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD_TO_DEG;
    const altRad = (truePolAltDeg + getAtmosphericRefractionDeg(truePolAltDeg)) * DEG_TO_RAD;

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

  const arActive = (typeof isArCameraMode !== "undefined" && isArCameraMode);
  const photoLandscapeActive = !arActive && (typeof isPhotoLandscapeActiveAndReady === "function") && isPhotoLandscapeActiveAndReady();
  if (groundDiscMesh) groundDiscMesh.visible = gndOn && !photoLandscapeActive && !arActive;
  if (groundHorizonRing) {
    groundHorizonRing.visible = arActive || (gndOn && (!photoLandscapeActive || (typeof showAzGrid !== "undefined" && showAzGrid)));
  }
  if (groundSkyDomeMesh) groundSkyDomeMesh.visible = atmoOn && !arActive;

  let horizonEffectiveDaylight = atmoOn ? Math.min(1, Math.max(0, (sunTrueAltDeg + 14) / 16)) : 0.0;
  if (groundSkyMat) {
    const invRigQuat = groundHorizonGroup.quaternion.clone().invert();
    const sunLocalDir = appSunDirWorld.clone().applyQuaternion(invRigQuat).normalize();
    groundSkyMat.uniforms.uSunLocalDir.value.copy(sunLocalDir);
    groundSkyMat.uniforms.uSunAlt.value = sunAltRad;
    if (groundSkyMat.uniforms.uSkyBelowHorizon) {
      groundSkyMat.uniforms.uSkyBelowHorizon.value = (gndOn && photoLandscapeActive) ? 1.0 : 0.0;
    }

    // חישוב החשכת שמיים לוגריתמית + פיזור אור הירח באטמוספירת הלילה
    let eclipseDark = 0.0;
    let totalityFactor = 0.0;
    let moonSkyGlow = 0.0;
    if (threeMoonMesh && trueTopoMoonDirWorld && appMoonDirWorld) {
      const sepDeg = dirToSunWorld.angleTo(trueTopoMoonDirWorld) * RAD_TO_DEG;

      const obscuration = getSolarEclipseObscuration(realHalfDeg, moonRealHalfDeg, sepDeg);
      const remainingFlux = Math.max(0.0005, 1.0 - obscuration);
      const logDrop = -Math.log10(remainingFlux); // ~0.7 ב-80% (ישראל), ~1.3 ב-95%, 3.3 ב-100% (לוקסור)
      eclipseDark = Math.min(1.0, Math.pow(logDrop / 3.3, 1.55));

      const marginDeg = moonRealHalfDeg - realHalfDeg;
      if (marginDeg > 0) {
        totalityFactor = Math.max(0, Math.min(1, 1 - Math.max(0, sepDeg - marginDeg) / 0.025));
      }

      // פיזור אור ירח בלילה (ממורכז על הירח הנראה לאחר שבירה)
      const moonLocalDir = appMoonDirWorld.clone().applyQuaternion(invRigQuat).normalize();
      groundSkyMat.uniforms.uMoonLocalDir.value.copy(moonLocalDir);
      const moonAltSin = Math.max(0, moonLocalDir.y);
      const moonPhaseFrac = 0.5 * (1.0 - Math.cos(sepDeg * DEG_TO_RAD));
      moonSkyGlow = Math.pow(moonPhaseFrac, 2.2) * Math.min(1.0, moonAltSin * 3.0) * (1.0 - eclipseDark);
    }
    groundSkyMat.uniforms.uEclipseDarkness.value = eclipseDark;
    groundSkyMat.uniforms.uMoonGlow.value = atmoOn ? moonSkyGlow : 0.0;
    groundSkyMat.uniforms.uBortleGlow.value = (typeof getBortleSkyGlowFactor === "function") ? getBortleSkyGlowFactor() : 0.35;

    // תאורת רקע עדינה מאוד (Earthshine / Ashen Light) כדי שיראו ברקע את קווי המתאר של הצד האפל של נוגה והירח
    // מתעמעמת בזמן ליקוי חמה מלא כדי שהירח יישאר כהה וחד מול עטרת השמש
    if (threeAmbientLight) {
      threeAmbientLight.intensity = 0.06 * (1.0 - totalityFactor * 0.85);
    }

    // פילטר שמש אוטומטי בזום עמוק: כשהשמש מתקרבת למילוי המסך, הילת האור ופיזור האטמוספירה דועכים כדי לחשוף את הכדור עצמו
    const fovForSun = threeCamera ? threeCamera.fov : 60;
    const sunScreenFrac = (2.0 * displayHalfDeg) / Math.max(0.00003, fovForSun);
    const rawZoomT = Math.max(0.0, Math.min(1.0, (sunScreenFrac - 0.32) / 0.48));
    const smoothZoomT = rawZoomT * rawZoomT * (3.0 - 2.0 * rawZoomT);
    const sunZoomFilter = smoothZoomT * (1.0 - totalityFactor);

    // מפעיל את החשכת השמיים האטמוספרית רק כשהמצלמה אכן מכוונת אל השמש
    const curAzR = groundAzimuthDeg * DEG_TO_RAD;
    const curElR = groundElevationDeg * DEG_TO_RAD;
    const curLookDir = worldNorth.clone().multiplyScalar(Math.cos(curAzR))
      .addScaledVector(worldEast, Math.sin(curAzR))
      .multiplyScalar(Math.cos(curElR))
      .addScaledVector(worldUp, Math.sin(curElR)).normalize();
    const angToSunDeg = Math.acos(Math.max(-1, Math.min(1, curLookDir.dot(appSunDirWorld)))) * RAD_TO_DEG;
    const sunInView = Math.max(0.0, Math.min(1.0, 1.0 - Math.max(0.0, angToSunDeg - Math.max(0.8, fovForSun * 0.65)) / Math.max(0.6, fovForSun * 0.55)));
    if (groundSkyMat.uniforms.uSunZoomFilter) {
      groundSkyMat.uniforms.uSunZoomFilter.value = sunZoomFilter * sunInView;
    }

    // פילטר ירח טבעי בזום עמוק (חיוני לראיית סהר המולד בשקיעה):
    // מפחית בהדרגה את הסנוור והשטיפה הכתומה/כחולה של האטמוספירה המצטברת על הירח,
    // תוך שמירה על רקע דמדומים עמוק וטבעי וסהר מואר באופן פיזיקלי טהור
    let moonZoomFilter = 0.0;
    if (threeMoonMesh && appMoonDirWorld) {
      const moonScreenFrac = (2.0 * moonDisplayHalfDeg) / Math.max(0.00003, fovForSun);
      const rawMoonT = Math.max(0.0, Math.min(1.0, (moonScreenFrac - 0.08) / 0.34));
      const smoothMoonT = rawMoonT * rawMoonT * (3.0 - 2.0 * rawMoonT);
      const angToMoonDeg = Math.acos(Math.max(-1, Math.min(1, curLookDir.dot(appMoonDirWorld)))) * RAD_TO_DEG;
      const moonInView = Math.max(0.0, Math.min(1.0, 1.0 - Math.max(0.0, angToMoonDeg - Math.max(0.8, fovForSun * 0.65)) / Math.max(0.6, fovForSun * 0.55)));
      moonZoomFilter = smoothMoonT * moonInView * (1.0 - totalityFactor);
    }
    if (groundSkyMat.uniforms.uMoonZoomFilter) {
      groundSkyMat.uniforms.uMoonZoomFilter.value = moonZoomFilter;
    }

    if (threeSunGlowSprite) {
      const glowOp = 0.85 * (1.0 - totalityFactor * 0.90) * (1.0 - sunZoomFilter);
      threeSunGlowSprite.material.opacity = glowOp;
      threeSunGlowSprite.visible = glowOp > 0.005;
    }
    if (threeSunEclipseCoronaSprite) {
      threeSunEclipseCoronaSprite.material.opacity = totalityFactor * 0.95;
    }

    if (typeof updateStellariumTools3D === "function") {
      updateStellariumTools3D(sunAltRad, eclipseDark);
    }
    if (!arActive && typeof updateHorizonLandscapes3D === "function") {
      updateHorizonLandscapes3D(sunAltRad, eclipseDark, sunLocalDir, moonSkyGlow);
    }
    if (typeof updateMotionTrail3D === "function" || typeof updateSolarAnalemma3D === "function") {
      const tzTr = getLocationTimezone(activeLocationKey, activeDate);
      const { jd: jdTr } = getUtcJulianData(activeDate, activeMinuteOfDay, tzTr);
      const utcTr = new Date((jdTr - 2440587.5) * 86400000.0);
      if (typeof updateMotionTrail3D === "function") updateMotionTrail3D(jdTr, utcTr);
      if (typeof updateSolarAnalemma3D === "function") updateSolarAnalemma3D();
    }

    if (realStarsMat) {
      const sunAltDeg = sunAltRad * RAD_TO_DEG;
      const rawDaylight = atmoOn ? Math.min(1, Math.max(0, (sunAltDeg + 14) / 16)) : 0.0;
      const effectiveDaylight = rawDaylight * (1.0 - Math.pow(eclipseDark, 1.7) * 0.42);
      horizonEffectiveDaylight = effectiveDaylight;

      const defFovNow = getDefaultHorizonFov();
      const fovNow = threeCamera ? threeCamera.fov : defFovNow;
      const zoomSteps = Math.max(0, Math.log2(defFovNow / Math.max(0.005, fovNow)));
      // עקומה הדרגתית: שמיים נקיים ורגועים בלי זום (4.45 ב-60°), ונחשפים במלוא העומק בזום (11.7 ב-2°, 15.4 בעומק)
      const zoomRamp = (zoomSteps * zoomSteps) / (zoomSteps + 1.35);
      const bortleOffset = (typeof getBortleStarMagPenalty === "function") ? getBortleStarMagPenalty(fovNow) : 0.0;
      const moonPenalty = atmoOn ? (moonSkyGlow * 0.85 * Math.min(1.0, fovNow / 25.0)) : 0.0;
      const zoomMagLimit = Math.min(15.6, Math.max(1.5, 4.45 + zoomSteps * 0.95 + zoomRamp * 0.68 + bortleOffset - moonPenalty));
      const dayMagCap = 9.2 * (1.0 - effectiveDaylight) + (-2.5) * effectiveDaylight;
      const maxNightBoost = (1.0 - Math.min(1, effectiveDaylight * 4.0)) * 6.5;
      currentStarMagLimit = Math.min(zoomMagLimit, dayMagCap + maxNightBoost);

      if (threeZodiacGroup) {
        const invZQuat = threeZodiacGroup.quaternion.clone().invert();
        currentStarLocalUp.copy(worldUp).applyQuaternion(invZQuat).normalize();
      }

      realStarsMat.uniforms.uMagLimit.value = currentStarMagLimit;
      realStarsMat.uniforms.uIsGround.value = 1.0;
      realStarsMat.uniforms.uZoomScale.value = 1.0 + Math.min(0.75, zoomSteps * 0.085);
      realStarsMat.uniforms.uLocalUp.value.copy(currentStarLocalUp);
      if (realStarsMat.uniforms.uGroundMask) realStarsMat.uniforms.uGroundMask.value = gndOn ? 1.0 : 0.0;
      if (realStarsMat.uniforms.uAtmoExt) realStarsMat.uniforms.uAtmoExt.value = atmoOn ? 0.85 : 0.0;
      if (realStarsMat.uniforms.uTime) realStarsMat.uniforms.uTime.value = nowCamMs * 0.001;
      if (realStarsMat.uniforms.uTwinkle) realStarsMat.uniforms.uTwinkle.value = atmoOn ? 1.0 : 0.0;

      updateDeepSkyAndMeteors3D(effectiveDaylight, fovNow, worldUp, moonSkyGlow);
      if (typeof updateStarTiles3D === "function") {
        updateStarTiles3D(effectiveDaylight, fovNow, worldUp, currentStarMagLimit);
      }
      if (typeof updateGaiaDeepStars3D === "function") {
        updateGaiaDeepStars3D(effectiveDaylight, fovNow, worldUp, currentStarMagLimit);
      }
      if (typeof updateHorizonZoomRailUI === "function") {
        updateHorizonZoomRailUI(fovNow, currentStarMagLimit, false);
      }
    } else if (typeof updateHorizonZoomRailUI === "function" && threeCamera) {
      updateHorizonZoomRailUI(threeCamera.fov, null, false);
    }
  }

  // סנכרון הלוויינים לאחר חישוב בסיס האופק, אור היום וסף הבהירות (0 פיגור פריימים + סינון זום כסטלריום!)
  if (typeof updateSatellites3D === "function") {
    const satTz = getLocationTimezone(activeLocationKey, activeDate);
    const { jd: satJd } = getUtcJulianData(activeDate, activeMinuteOfDay, satTz);
    const satMagLim = (typeof currentStarMagLimit === "number" && isFinite(currentStarMagLimit)) ? currentStarMagLimit : 5.5;
    updateSatellites3D(new Date((satJd - 2440587.5) * 86400000.0), horizonEffectiveDaylight, satMagLim);
  }

  // זיהוי אוטומטי של החלפת עצם נבחר כדי שהמצלמה תמיד תגלוש אליו באיטיות ללא קפיצה
  const activeLockTarget = isGroundLockActive ? (groundTrackedTarget || groundSelectedStar) : null;
  if (activeLockTarget !== lastGroundLockTarget) {
    lastGroundLockTarget = activeLockTarget;
    groundLockSettled = false;
  }

  // מעקב חלק אחר כוכב נבחר או פנייה לנקודה שנלחצה פעמיים בשמיים
  let desiredDir = null;
  if (isGroundLockActive && groundTrackedTarget) {
    const tPos = new THREE.Vector3();
    groundTrackedTarget.getWorldPosition(tPos);
    desiredDir = tPos.sub(observerWorldPos).normalize();
  } else if (isGroundLockActive && groundSelectedStar) {
    if ((groundSelectedStar.isPlanetMoon || groundSelectedStar.isMinorBody) && groundSelectedStar.mesh) {
      const mPos = new THREE.Vector3();
      groundSelectedStar.mesh.getWorldPosition(mPos);
      desiredDir = mPos.sub(observerWorldPos).normalize();
      if (threeZodiacGroup) {
        groundSelectedStar.dir.copy(desiredDir).applyQuaternion(threeZodiacGroup.quaternion.clone().invert()).normalize();
      }
    } else if (groundSelectedStar.isSatellite && groundSelectedStar.worldDir && groundSelectedStar.worldDir.lengthSq() > 0.5) {
      desiredDir = groundSelectedStar.worldDir.clone().normalize();
    } else if (threeZodiacGroup) {
      desiredDir = groundSelectedStar.dir.clone().applyQuaternion(threeZodiacGroup.quaternion).normalize();
      if (!groundSelectedStar.isSatellite) {
        refractWorldDir(desiredDir, worldUp, desiredDir);
      }
    }
  } else if (groundTargetDir) {
    desiredDir = groundTargetDir;
  }

  if (desiredDir) {
    const minElBound = (typeof getMinGroundElevationDeg === 'function') ? getMinGroundElevationDeg() : ((typeof showGroundHorizon === 'undefined' || showGroundHorizon) ? -5 : -89);
    const targetEl = Math.max(minElBound, Math.min(89, Math.asin(Math.max(-1, Math.min(1, desiredDir.dot(worldUp)))) * RAD_TO_DEG));
    const targetAz = ((Math.atan2(desiredDir.dot(worldEast), desiredDir.dot(worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
    const dAz = ((targetAz - groundAzimuthDeg + 540) % 360) - 180;
    const dEl = targetEl - groundElevationDeg;

    if (isGroundLockActive && groundLockSettled) {
      // לאחר שהגלישה הושלמה — מעקב צמוד וחלק אחר תנועת השמיים
      groundAzimuthDeg = targetAz;
      groundElevationDeg = targetEl;
      // הפעלת הזום הממתין רק לאחר שהמצלמה כבר ממורכזת והצלילה מהחלל הושלמה
      if (groundPendingAutoZoomFov !== null && groundDiveProgress >= 0.96) {
        groundTargetFov = groundPendingAutoZoomFov;
        groundPendingAutoZoomFov = null;
        isAutoZoomTransition = true;
      }
    } else {
      // גלישה חלקה אל העצם — מהירה ורחבה כשמחכים להתמקדות לפני זום (ללא "טיסה אינסופית" בזום עמוק)
      const isPendingZoom = groundPendingAutoZoomFov !== null;
      const panAlpha = 1.0 - Math.exp((isPendingZoom ? -6.2 : -3.4) * dtCamSec);
      const fovCur = threeCamera ? threeCamera.fov : 60;
      const maxDegStep = isPendingZoom
        ? Math.max(fovCur * 3.0, 140.0) * dtCamSec
        : Math.max(fovCur * 2.2, 0.35) * dtCamSec * 1.15;
      const cosEl = Math.max(0.15, Math.cos(groundElevationDeg * DEG_TO_RAD));
      const angDist = Math.hypot(dAz * cosEl, dEl);
      let stepFrac = panAlpha;
      if (angDist > 1e-6 && angDist * stepFrac > maxDegStep) {
        stepFrac = maxDegStep / angDist;
      }

      groundAzimuthDeg = ((groundAzimuthDeg + dAz * stepFrac) % 360 + 360) % 360;
      groundElevationDeg = Math.max(minElBound, Math.min(89, groundElevationDeg + dEl * stepFrac));

      const settleTol = isPendingZoom ? Math.max(0.25, fovCur * 0.01) : Math.max(0.002, fovCur * 0.004);
      if (angDist < settleTol) {
        if (isGroundLockActive) {
          groundLockSettled = true;
          groundAzimuthDeg = targetAz;
          groundElevationDeg = targetEl;
          if (groundPendingAutoZoomFov !== null && groundDiveProgress >= 0.96) {
            groundTargetFov = groundPendingAutoZoomFov;
            groundPendingAutoZoomFov = null;
            isAutoZoomTransition = true;
          }
        } else {
          groundTargetDir = null;
        }
      }
    }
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
  // נעילה אופטית מדויקת בזום עמוק — מופעלת רק לאחר שהגלישה החלקה הושלמה (ללא קפיצה!)
  if (isGroundLockActive && groundLockSettled && desiredDir && groundDiveProgress >= 0.99 && threeCamera) {
    threeCamera.up.copy(worldUp);
    threeCamera.lookAt(observerWorldPos.clone().addScaledVector(desiredDir, 100));
  }
  updateStarsDeepZoomUniforms(refrActive);
  if (typeof updateSatellitesDeepZoomUniforms === "function") updateSatellitesDeepZoomUniforms();
  refreshSaturnMoonsVisuals();
  updateGroundReticle(observerWorldPos, displayHalfDeg, moonDisplayHalfDeg);
  if (typeof renderDeepSkyLabelsOverlay === "function") {
    renderDeepSkyLabelsOverlay();
  }
  updateAstroInfoPanel();
  if (typeof updateBelowHorizonBannerLive === "function") updateBelowHorizonBannerLive();

  // עדכון טקסט ה-HUD בממשק
  const hudEl = document.getElementById("groundHudStatus");
  if (hudEl) {
    const dirs = ["צפון", "צפון-מזרח", "מזרח", "דרום-מזרח", "דרום", "דרום-מערב", "מערב", "צפון-מערב"];
    const dirName = dirs[Math.round(groundAzimuthDeg / 45) % 8];
    const sunTrueDeg = sunAltRad * RAD_TO_DEG;
    const sunDeg = (sunTrueDeg + getAtmosphericRefractionDeg(sunTrueDeg)).toFixed(1);

    let moonDegText = "--";
    if (threeMoonMesh) {
      const moonWorldPos = new THREE.Vector3();
      threeMoonMesh.getWorldPosition(moonWorldPos);
      const dirToMoonWorld = moonWorldPos.sub(observerWorldPos).normalize();
      const moonAppDeg = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(dirToMoonWorld)))) * RAD_TO_DEG;
      moonDegText = `${moonAppDeg.toFixed(1)}°`;
    }

    let selectedInfoText = "";
    if (groundSelectedStar) {
      let sDir = null;
      let alreadyRefracted = false;
      if ((groundSelectedStar.isPlanetMoon || groundSelectedStar.isMinorBody) && groundSelectedStar.mesh) {
        const mPos = new THREE.Vector3();
        groundSelectedStar.mesh.getWorldPosition(mPos);
        sDir = mPos.sub(observerWorldPos).normalize();
        alreadyRefracted = true;
      } else if (threeZodiacGroup) {
        sDir = groundSelectedStar.dir.clone().applyQuaternion(threeZodiacGroup.quaternion).normalize();
        alreadyRefracted = Boolean(groundSelectedStar.isSatellite);
      }
      if (sDir) {
        const sDegRaw = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(sDir)))) * RAD_TO_DEG;
        const sAltDeg = (alreadyRefracted ? sDegRaw : (sDegRaw + getAtmosphericRefractionDeg(sDegRaw))).toFixed(1);
        const sAzDeg = ((Math.atan2(sDir.dot(worldEast), sDir.dot(worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
        const magText = typeof groundSelectedStar.mag === "number" ? `, בהירות ${groundSelectedStar.mag.toFixed(1)}` : "";
        const prefix = (groundSelectedStar.isPlanetMoon || groundSelectedStar.isMeteorRadiant || groundSelectedStar.isMinorBody || groundSelectedStar.isSatellite) ? "" : "⭐ ";
        selectedInfoText = ` | ${prefix}${groundSelectedStar.name} (גובה ${sAltDeg}°, אזימוט ${sAzDeg.toFixed(1)}°${magText})`;
      }
    } else if (groundTrackedTarget) {
      const tPos = new THREE.Vector3();
      groundTrackedTarget.getWorldPosition(tPos);
      const tDir = tPos.sub(observerWorldPos).normalize();
      const tAppDeg = Math.asin(Math.max(-1, Math.min(1, worldUp.dot(tDir)))) * RAD_TO_DEG;
      const tAltDeg = tAppDeg.toFixed(1);
      const tName = (groundTrackedTarget.userData && groundTrackedTarget.userData.name) || "גרם שמיים";

      let distText = "";
      const pObj = threePlanets.find(p => p.mesh === groundTrackedTarget);
      const earthObj = threePlanets.find(p => p.data.isEarth);
      if (pObj && pObj.helioAU && earthObj && earthObj.helioAU) {
        const distAU = pObj.helioAU.distanceTo(earthObj.helioAU);
        distText = `, מרחק ${distAU.toFixed(2)} AU`;
      } else if (groundTrackedTarget === threeSunMesh) {
        distText = `, מרחק 1.00 AU`;
      } else if (groundTrackedTarget === threeMoonMesh) {
        distText = `, מרחק ${lastRealMoonDistKm.toLocaleString()} ק"מ`;
      }
      const icon = groundTrackedTarget === threeSunMesh ? "☀️" : (groundTrackedTarget === threeMoonMesh ? "🌙" : "🪐");
      const tAzDeg = ((Math.atan2(tDir.dot(worldEast), tDir.dot(worldNorth)) * RAD_TO_DEG) % 360 + 360) % 360;
      selectedInfoText = ` | ${icon} ${tName} (גובה ${tAltDeg}°, אזימוט ${tAzDeg.toFixed(1)}°${distText})`;
    }
    hudEl.textContent = `מבט: ${dirName} (${Math.round(groundAzimuthDeg)}°) | גובה מבט: ${Math.round(groundElevationDeg)}° | גובה שמש: ${sunDeg}° | גובה ירח: ${moonDegText}${selectedInfoText}`;
  }
}

// זיהוי זוויתי מדויק ועדין של הירח והשמש במבט האופק (זהה לנוחות הבחירה של הכוכבים וכוכבי הלכת)
function findNearestSunMoonInHorizon(rayWorldDir, fovDeg) {
  if (!isGroundMode || !threeCamera || !lastHorizonBasis.valid) return null;
  const obsPos = lastHorizonBasis.observerWorldPos;
  const tmpPos = new THREE.Vector3();
  const candidates = [];

  if (threeMoonMesh && threeMoonMesh.visible) {
    candidates.push({ mesh: threeMoonMesh, halfDeg: lastHorizonBasis.moonDisplayHalfDeg || 0.5 });
  }
  if (threeSunMesh && threeSunMesh.visible) {
    candidates.push({ mesh: threeSunMesh, halfDeg: lastHorizonBasis.sunDisplayHalfDeg || 0.5 });
  }

  let bestMesh = null;
  let bestAngDeg = Infinity;

  const checkGroundSunMoon = (typeof showGroundHorizon === "undefined" || showGroundHorizon);
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    c.mesh.getWorldPosition(tmpPos);
    const dir = tmpPos.sub(obsPos).normalize();
    if (checkGroundSunMoon) {
      const appAltDeg = Math.asin(Math.max(-1, Math.min(1, dir.dot(lastHorizonBasis.worldUp)))) * RAD_TO_DEG;
      if (appAltDeg + c.halfDeg < 0.0) continue;
    }
    const angDeg = Math.acos(Math.max(-1, Math.min(1, rayWorldDir.dot(dir)))) * RAD_TO_DEG;
    const hitTolDeg = Math.max(c.halfDeg * 1.18, Math.min(1.35, fovDeg * 0.022));
    if (angDeg <= hitTolDeg && angDeg < bestAngDeg) {
      bestAngDeg = angDeg;
      bestMesh = c.mesh;
    }
  }
  return bestMesh;
}


/* =========================================================================
   פס עומק זום אנכי ואינטראקטיבי (לוגריתמי 85° עד 0.00003°) + חיווי Gaia DR3
   ========================================================================= */
const ZOOM_RAIL_MIN_FOV = 0.00003;
function getZoomRailMaxFov() {
  return getMaxHorizonFov();
}

const _dzInvZQuat = new THREE.Quaternion();
const _dzCamRight = new THREE.Vector3();
const _dzCamUp = new THREE.Vector3();
const _dzCamApp = new THREE.Vector3();
const _dzCamTrue = new THREE.Vector3();
const _dzEAz = new THREE.Vector3();
const _dzEAltTrue = new THREE.Vector3();
const _dzEAltApp = new THREE.Vector3();

// סנכרון מסגרת ייחוס מדויקת (Float64 -> 48-bit Double-Float) לשיידר הכוכבים בזום עמוק (FOV < 0.4°)
function updateStarsDeepZoomUniforms(refrActive) {
  if (!realStarsMat || !realStarsMat.uniforms || !realStarsMat.uniforms.uDeepZoomMode) return;
  const u = realStarsMat.uniforms;
  const enableDeep = Boolean(
    isGroundMode &&
    groundDiveProgress >= 0.99 &&
    threeCamera &&
    threeCamera.fov < 0.4 &&
    threeZodiacGroup
  );
  if (!enableDeep) {
    u.uDeepZoomMode.value = 0.0;
    return;
  }

  threeCamera.updateMatrixWorld();
  const me = threeCamera.matrixWorld.elements;
  _dzInvZQuat.copy(threeZodiacGroup.quaternion).invert();

  // חילוץ ישיר של בסיס המצלמה המדויק ב-Float64 מתוך matrixWorld והמרה למערכת הכוכבים המקומית
  _dzCamRight.set(me[0], me[1], me[2]).normalize().applyQuaternion(_dzInvZQuat).normalize();
  _dzCamUp.set(me[4], me[5], me[6]).normalize().applyQuaternion(_dzInvZQuat).normalize();
  _dzCamApp.set(-me[8], -me[9], -me[10]).normalize().applyQuaternion(_dzInvZQuat).normalize();

  if (refrActive) {
    unrefractLocalDir(_dzCamApp, currentStarLocalUp, _dzCamTrue);
  } else {
    _dzCamTrue.copy(_dzCamApp);
  }

  let scaleAz = 1.0;
  let scaleAlt = 1.0;
  _dzEAz.crossVectors(currentStarLocalUp, _dzCamTrue);
  if (_dzEAz.lengthSq() > 1e-8) {
    _dzEAz.normalize();
    _dzEAltTrue.crossVectors(_dzCamTrue, _dzEAz).normalize();
    _dzEAltApp.crossVectors(_dzCamApp, _dzEAz).normalize();
    if (refrActive) {
      const trueAltDeg = Math.asin(Math.max(-1, Math.min(1, _dzCamTrue.dot(currentStarLocalUp)))) * RAD_TO_DEG;
      const appAltDeg = Math.asin(Math.max(-1, Math.min(1, _dzCamApp.dot(currentStarLocalUp)))) * RAD_TO_DEG;
      const epsH = 0.005;
      const dR = (getAtmosphericRefractionDeg(trueAltDeg + epsH) - getAtmosphericRefractionDeg(trueAltDeg - epsH)) / (2.0 * epsH);
      scaleAlt = Math.max(0.2, Math.min(1.5, 1.0 + dR));
      scaleAz = Math.cos(appAltDeg * DEG_TO_RAD) / Math.max(1e-5, Math.cos(trueAltDeg * DEG_TO_RAD));
    }
  } else {
    _dzEAz.copy(_dzCamRight);
    _dzEAltTrue.copy(_dzCamUp);
    _dzEAltApp.copy(_dzCamUp);
  }

  const rSky = 393.0;
  const cx = _dzCamTrue.x * rSky;
  const cy = _dzCamTrue.y * rSky;
  const cz = _dzCamTrue.z * rSky;
  const hx = Math.fround(cx), hy = Math.fround(cy), hz = Math.fround(cz);

  u.uRefCenterHi.value.set(hx, hy, hz);
  u.uRefCenterLo.value.set(cx - hx, cy - hy, cz - hz);
  u.uRefEAz.value.copy(_dzEAz);
  u.uRefEAltTrue.value.copy(_dzEAltTrue);
  u.uRefEAltApp.value.copy(_dzEAltApp);
  u.uRefCamRight.value.copy(_dzCamRight);
  u.uRefCamUp.value.copy(_dzCamUp);
  u.uRefScaleAz.value = scaleAz;
  u.uRefScaleAlt.value = scaleAlt;
  u.uDeepZoomMode.value = 1.0;
}

function getZoomRailLandmarks() {
  const defFov = getDefaultHorizonFov();
  return [
    { fov: defFov,       label: `עין ${Math.round(defFov)}° (×1)`, isDefault: true },
    { fov: 6.0,          label: `משקפת 6° (${formatZoomRailMult(6.0)})` },
    { fov: 1.0,          label: `טלסקופ 1° (${formatZoomRailMult(1.0)})` },
    { fov: 0.1,          label: `עומק 6′ (${formatZoomRailMult(0.1)})` },
    { fov: 0.005,        label: `פלנטרי 18″ (${formatZoomRailMult(0.005)})` },
    { fov: 1.0 / 3600.0, label: `קיצוני 1″ (${formatZoomRailMult(1.0 / 3600.0)})` }
  ];
}

let horizonZoomRailInitialized = false;
let isDraggingZoomRail = false;
let zoomRailHoldDir = 0; // +1 zoom in, -1 zoom out, 0 idle
let zoomRailHoldRaf = null;
let zoomRailHoldLastMs = 0;
let lastZoomRailPctStr = "";
let lastZoomRailFovStr = "";
let lastZoomRailZoomXStr = "";
let lastZoomRailMagStr = "";
let lastZoomRailResetVis = null;
let lastZoomRailStageIdx = -1;

function fovToZoomRailFrac(fovDeg) {
  const maxF = getZoomRailMaxFov();
  const logMax = Math.log(maxF);
  const logSpan = logMax - Math.log(ZOOM_RAIL_MIN_FOV);
  const f = Math.max(ZOOM_RAIL_MIN_FOV, Math.min(maxF, Number(fovDeg) || getDefaultHorizonFov()));
  return Math.max(0, Math.min(1, (logMax - Math.log(f)) / logSpan));
}

function zoomRailFracToFov(frac) {
  const maxF = getZoomRailMaxFov();
  const logMax = Math.log(maxF);
  const logSpan = logMax - Math.log(ZOOM_RAIL_MIN_FOV);
  const t = Math.max(0, Math.min(1, Number(frac) || 0));
  return Math.max(ZOOM_RAIL_MIN_FOV, Math.min(maxF, Math.exp(logMax - t * logSpan)));
}

function formatZoomRailFov(fovDeg) {
  if (fovDeg >= 10) return `${Math.round(fovDeg)}°`;
  if (fovDeg >= 1) return `${fovDeg.toFixed(1)}°`;
  const arcmin = fovDeg * 60.0;
  if (arcmin >= 10) return `${Math.round(arcmin)}′`;
  if (arcmin >= 1) return `${arcmin.toFixed(1)}′`;
  const arcsec = arcmin * 60.0;
  if (arcsec >= 10) return `${Math.round(arcsec)}″`;
  return `${arcsec.toFixed(1)}″`;
}

function formatZoomRailMult(fovDeg) {
  const mult = getDefaultHorizonFov() / Math.max(ZOOM_RAIL_MIN_FOV, fovDeg);
  if (mult < 1.0) return `×${mult.toFixed(1)}`;
  if (mult < 9.95) {
    const r = Math.round(mult);
    return Math.abs(mult - r) < 0.06 ? `×${r}` : `×${mult.toFixed(1)}`;
  }
  if (mult < 999.5) return `×${Math.round(mult)}`;
  if (mult < 999500) {
    const k = mult / 1000.0;
    if (k < 9.95) {
      const rk = Math.round(k);
      return Math.abs(k - rk) < 0.06 ? `×${rk}K` : `×${k.toFixed(1)}K`;
    }
    return `×${Math.round(k)}K`;
  }
  const m = mult / 1000000.0;
  const rm = Math.round(m);
  return Math.abs(m - rm) < 0.06 ? `×${rm}M` : `×${m.toFixed(1)}M`;
}

function setHorizonZoomFromRail(targetFovDeg, smoothAuto = false) {
  if (!isGroundMode) return;
  groundPendingAutoZoomFov = null;
  isAutoZoomTransition = Boolean(smoothAuto);
  groundTargetFov = Math.max(ZOOM_RAIL_MIN_FOV, Math.min(getZoomRailMaxFov(), targetFovDeg));
}

function updateHorizonZoomGaiaBadge() {
  const pill = document.getElementById("horizonGaiaStatusPill");
  if (!pill) return;
  const st = (typeof getGaiaLoadingState === "function") ? getGaiaLoadingState() : null;
  const show = Boolean(isGroundMode && activeView === "horizon" && st && st.activeFetches > 0);
  pill.classList.toggle("hidden", !show);
}

function updateHorizonZoomRailUI(fovNow, magLimitNow, force = false) {
  const rail = document.getElementById("horizonZoomRail");
  if (!rail || rail.classList.contains("hidden")) return;

  const frac = fovToZoomRailFrac(fovNow);
  const pct = (frac * 100).toFixed(2) + "%";
  if (force || pct !== lastZoomRailPctStr) {
    lastZoomRailPctStr = pct;
    const fillEl = document.getElementById("zoomRailFill");
    const thumbEl = document.getElementById("zoomRailThumb");
    const trackEl = document.getElementById("zoomRailTrack");
    if (fillEl) fillEl.style.height = pct;
    if (thumbEl) thumbEl.style.bottom = pct;
    if (trackEl) trackEl.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
  }

  const fovStr = formatZoomRailFov(fovNow);
  if (force || fovStr !== lastZoomRailFovStr) {
    lastZoomRailFovStr = fovStr;
    const fovEl = document.getElementById("zoomRailFovVal");
    if (fovEl) fovEl.textContent = fovStr;
  }

  const zoomXStr = formatZoomRailMult(fovNow);
  if (force || zoomXStr !== lastZoomRailZoomXStr) {
    lastZoomRailZoomXStr = zoomXStr;
    const zxEl = document.getElementById("zoomRailZoomXVal");
    if (zxEl) zxEl.textContent = zoomXStr;
  }

  if (typeof magLimitNow === "number" && !isNaN(magLimitNow)) {
    const magStr = magLimitNow < 1.8 ? "יום" : `m ${magLimitNow.toFixed(1)}`;
    if (force || magStr !== lastZoomRailMagStr) {
      lastZoomRailMagStr = magStr;
      const magEl = document.getElementById("zoomRailMagVal");
      if (magEl) magEl.textContent = magStr;
    }
  }

  const defFov = getDefaultHorizonFov();
  const showReset = Math.abs(fovNow - defFov) > 2.0;
  if (force || showReset !== lastZoomRailResetVis) {
    lastZoomRailResetVis = showReset;
    const btnReset = document.getElementById("btnZoomRailReset");
    if (btnReset) {
      btnReset.classList.toggle("hidden", !showReset);
      btnReset.title = `חזור לשדה ראייה טבעי (${Math.round(defFov)}° • ×1)`;
    }
  }

  // הדגשת התחנה הקרובה ביותר בשנתות
  const landmarks = getZoomRailLandmarks();
  let nearestIdx = 0;
  let bestDist = Infinity;
  const logF = Math.log(Math.max(ZOOM_RAIL_MIN_FOV, fovNow));
  for (let i = 0; i < landmarks.length; i++) {
    const d = Math.abs(logF - Math.log(landmarks[i].fov));
    if (d < bestDist) { bestDist = d; nearestIdx = i; }
  }
  if (force || nearestIdx !== lastZoomRailStageIdx) {
    lastZoomRailStageIdx = nearestIdx;
    const lblHost = document.getElementById("zoomRailTickLabels");
    if (lblHost) {
      const btns = lblHost.querySelectorAll(".zoom-rail-tick-btn");
      btns.forEach((b, idx) => b.classList.toggle("is-active-stage", idx === nearestIdx));
    }
  }

  updateHorizonZoomGaiaBadge();
}

function renderHorizonZoomRailTicks() {
  const ticksHost = document.getElementById("zoomRailTicks");
  const labelsHost = document.getElementById("zoomRailTickLabels");
  if (!ticksHost || !labelsHost) return;
  ticksHost.innerHTML = "";
  labelsHost.innerHTML = "";
  const landmarks = getZoomRailLandmarks();
  landmarks.forEach(lm => {
    const pct = (fovToZoomRailFrac(lm.fov) * 100).toFixed(2) + "%";
    const notch = document.createElement("span");
    notch.className = "zoom-rail-tick-notch";
    notch.style.bottom = pct;
    ticksHost.appendChild(notch);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "zoom-rail-tick-btn";
    btn.style.bottom = pct;
    btn.textContent = lm.label;
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setHorizonZoomFromRail(lm.isDefault ? getDefaultHorizonFov() : lm.fov, true);
    });
    labelsHost.appendChild(btn);
  });
}

function initHorizonZoomRailUI() {
  if (horizonZoomRailInitialized) return;
  const rail = document.getElementById("horizonZoomRail");
  const track = document.getElementById("zoomRailTrack");
  const ticksHost = document.getElementById("zoomRailTicks");
  const labelsHost = document.getElementById("zoomRailTickLabels");
  const btnIn = document.getElementById("btnZoomRailIn");
  const btnOut = document.getElementById("btnZoomRailOut");
  const btnReset = document.getElementById("btnZoomRailReset");
  if (!rail || !track) return;
  horizonZoomRailInitialized = true;

  renderHorizonZoomRailTicks();

  // מניעת זליגת אירועי מגע/גרירה אל הקנבס התלת-ממדי שמתחת לפס
  rail.addEventListener("pointerdown", (e) => e.stopPropagation());
  rail.addEventListener("click", (e) => e.stopPropagation());
  rail.addEventListener("wheel", (e) => {
    if (!isGroundMode) return;
    e.preventDefault();
    e.stopPropagation();
    groundPendingAutoZoomFov = null;
    isAutoZoomTransition = false;
    const step = Math.max(-1, Math.min(1, e.deltaY / 100));
    groundTargetFov = Math.max(ZOOM_RAIL_MIN_FOV, Math.min(getZoomRailMaxFov(), groundTargetFov * Math.pow(1.065, step)));
  }, { passive: false });

  const applyClientYToZoom = (clientY) => {
    const rect = track.getBoundingClientRect();
    if (rect.height <= 4) return;
    const frac = 1.0 - (clientY - rect.top) / rect.height;
    setHorizonZoomFromRail(zoomRailFracToFov(frac), false);
  };

  track.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingZoomRail = true;
    rail.classList.add("zoom-rail-dragging");
    try { track.setPointerCapture(e.pointerId); } catch (err) {}
    applyClientYToZoom(e.clientY);
  });

  track.addEventListener("pointermove", (e) => {
    if (!isDraggingZoomRail) return;
    e.preventDefault();
    e.stopPropagation();
    applyClientYToZoom(e.clientY);
  });

  const endRailDrag = (e) => {
    if (!isDraggingZoomRail) return;
    isDraggingZoomRail = false;
    rail.classList.remove("zoom-rail-dragging");
    try { track.releasePointerCapture(e.pointerId); } catch (err) {}
  };
  track.addEventListener("pointerup", endRailDrag);
  track.addEventListener("pointercancel", endRailDrag);

  // זום רציף בלחיצה ממושכת או צעד קבוע בלחיצה קצרה על + ו--
  const stopHoldZoom = () => {
    zoomRailHoldDir = 0;
    if (zoomRailHoldRaf) {
      cancelAnimationFrame(zoomRailHoldRaf);
      zoomRailHoldRaf = null;
    }
  };

  const startHoldZoom = (dir) => {
    if (!isGroundMode) return;
    stopHoldZoom();
    // צעד מיידי עדין בלחיצה
    setHorizonZoomFromRail(groundTargetFov * (dir > 0 ? 0.72 : 1.39), false);
    zoomRailHoldDir = dir;
    zoomRailHoldLastMs = performance.now();
    const holdStartMs = zoomRailHoldLastMs;

    const stepHold = (now) => {
      if (zoomRailHoldDir === 0 || !isGroundMode) {
        stopHoldZoom();
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - zoomRailHoldLastMs) / 1000));
      zoomRailHoldLastMs = now;
      // מתחיל האצה רציפה לאחר 220ms של לחיצה ממושכת
      if (now - holdStartMs > 220) {
        const rate = 2.1; // יחידות לוגריתם לשנייה
        const nextFov = groundTargetFov * Math.exp(-zoomRailHoldDir * rate * dt);
        setHorizonZoomFromRail(nextFov, false);
      }
      zoomRailHoldRaf = requestAnimationFrame(stepHold);
    };
    zoomRailHoldRaf = requestAnimationFrame(stepHold);
  };

  if (btnIn) {
    btnIn.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); startHoldZoom(+1); });
    btnIn.addEventListener("pointerup", stopHoldZoom);
    btnIn.addEventListener("pointercancel", stopHoldZoom);
    btnIn.addEventListener("pointerleave", stopHoldZoom);
  }
  if (btnOut) {
    btnOut.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); startHoldZoom(-1); });
    btnOut.addEventListener("pointerup", stopHoldZoom);
    btnOut.addEventListener("pointercancel", stopHoldZoom);
    btnOut.addEventListener("pointerleave", stopHoldZoom);
  }
  if (btnReset) {
    btnReset.addEventListener("click", (e) => {
      e.stopPropagation();
      setHorizonZoomFromRail(getDefaultHorizonFov(), true);
    });
  }
}
