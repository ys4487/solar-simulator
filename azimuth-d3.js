/* =========================================================================
   azimuth-d3.js — כוכבי רקע (Canvas) ותצוגת מצפן אזימוטלי 360° (D3.js)
   ========================================================================= */

/* =========================================================================
   2. BACKGROUND STARS CANVAS
   ========================================================================= */
const starsCanvas = document.getElementById("starsCanvas");
const starsCtx = starsCanvas.getContext("2d");
let stars = [];

function initStars() {
  starsCanvas.width = window.innerWidth;
  starsCanvas.height = window.innerHeight;
  stars = [];
  for (let i = 0; i < 180; i++) {
    stars.push({
      x: Math.random() * starsCanvas.width,
      y: Math.random() * starsCanvas.height,
      radius: Math.random() * 0.9 + 0.2,
      alpha: Math.random() * 0.2 + 0.04,
      speed: Math.random() * 0.006 + 0.002
    });
  }
}

function drawStars() {
  starsCtx.clearRect(0, 0, starsCanvas.width, starsCanvas.height);
  stars.forEach(s => {
    s.alpha += s.speed;
    if (s.alpha > 0.26 || s.alpha < 0.04) s.speed = -s.speed;
    starsCtx.beginPath();
    starsCtx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    starsCtx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
    starsCtx.fill();
  });
  requestAnimationFrame(drawStars);
}

/* =========================================================================
   5. VIEW 4: AZIMUTHAL COMPASS VIEW (360° Sky from Above)
   ========================================================================= */
function initAzimuthViewD3() {
  const container = d3.select("#containerAzimuth");
  container.selectAll("*").remove();

  const width = container.node().getBoundingClientRect().width || window.innerWidth;
  const height = container.node().getBoundingClientRect().height || window.innerHeight;
  const isNarrow = width < 480;
  const cx = width / 2;
  const cy = isNarrow ? (height / 2 - 14) : (height / 2 - 6);
  const padX = isNarrow ? 58 : 74;
  const padY = isNarrow ? 66 : 62;
  const radius = Math.max(76, Math.min((width / 2) - padX, (height / 2) - padY, Math.min(width, height) * 0.38));

  const svg = container.append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("dir", "ltr");

  // ראש חץ לכיוון ירושלים
  const defs = svg.append("defs");
  defs.append("marker")
    .attr("id", "jerusalem-arrow")
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 8)
    .attr("refY", 5)
    .attr("markerWidth", 7)
    .attr("markerHeight", 7)
    .attr("orient", "auto-start-reverse")
    .append("path")
    .attr("d", "M 0 1 L 10 5 L 0 9 z")
    .attr("fill", "#10b981");

  const loc = LOCATIONS[activeLocationKey];
  const zmanim = getHalachicTimes();
  const coord = calculateAltitudeAndAzimuth(loc.lat, loc.lon, zmanim.dec, zmanim.eot, activeMinuteOfDay, zmanim.effectiveTz);
  const moonCoord = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, activeDate, activeMinuteOfDay, zmanim.effectiveTz);
  const jerusalemDir = calculateJerusalemDirection(loc.lat, loc.lon);

  const g = svg.append("g").attr("transform", `translate(${cx}, ${cy})`);

  // מעגל האופק החיצוני (0°)
  g.append("circle")
    .attr("r", radius)
    .attr("fill", "#050b16")
    .attr("stroke", "#38bdf8")
    .attr("stroke-width", 2);

  // מעגלי גובה (30°, 60°)
  [30, 60].forEach(alt => {
    const r = radius * (1 - alt / 90);
    g.append("circle")
      .attr("r", r)
      .attr("fill", "none")
      .attr("stroke", "rgba(56, 189, 248, 0.2)")
      .attr("stroke-dasharray", "3,3");
    g.append("text")
      .attr("x", 4).attr("y", -r + 12)
      .attr("fill", "#64748b")
      .attr("font-size", "9px")
      .text(`${alt}°`);
  });

  // רוחות השמיים (ב-dir="ltr": start = ימינה ממזרח, end = שמאלה ממערב — ללא חיתוך במסך צר)
  const sideGap = isNarrow ? 8 : 12;
  const directions = [
    { label: "צפון (N)", angle: 0, xOffset: 0, yOffset: -radius - 10, align: "middle" },
    { label: isNarrow ? "מזרח" : "מזרח (E)", angle: 90, xOffset: radius + sideGap, yOffset: 4, align: "start" },
    { label: "דרום (S)", angle: 180, xOffset: 0, yOffset: radius + 18, align: "middle" },
    { label: isNarrow ? "מערב" : "מערב (W)", angle: 270, xOffset: -radius - sideGap, yOffset: 4, align: "end" }
  ];

  directions.forEach(d => {
    g.append("text")
      .attr("x", d.xOffset || 0)
      .attr("y", d.yOffset || 0)
      .attr("text-anchor", d.align)
      .attr("direction", "rtl")
      .attr("fill", "#38bdf8")
      .attr("font-size", isNarrow ? "11px" : "12px")
      .attr("font-weight", "bold")
      .text(d.label);

    const rad = d.angle * DEG_TO_RAD;
    g.append("line")
      .attr("x1", 0).attr("y1", 0)
      .attr("x2", radius * Math.sin(rad)).attr("y2", -radius * Math.cos(rad))
      .attr("stroke", "rgba(56, 189, 248, 0.2)")
      .attr("stroke-width", 1);
  });

  // 1. כיוון התפילה לירושלים (המעגל הגדול)
  if (!jerusalemDir.isInJerusalem && jerusalemDir.bearing !== null) {
    const jRad = jerusalemDir.bearing * DEG_TO_RAD;
    const jx = radius * 0.94 * Math.sin(jRad);
    const jy = -radius * 0.94 * Math.cos(jRad);

    g.append("line")
      .attr("x1", 0).attr("y1", 0)
      .attr("x2", jx).attr("y2", jy)
      .attr("stroke", "#10b981")
      .attr("stroke-width", 2.4)
      .attr("stroke-dasharray", "6,3")
      .attr("marker-end", "url(#jerusalem-arrow)");

    const lblX = (radius * 0.72) * Math.sin(jRad);
    const lblY = -(radius * 0.72) * Math.cos(jRad);
    g.append("text")
      .attr("x", lblX)
      .attr("y", lblY - 8)
      .attr("text-anchor", "middle")
      .attr("fill", "#34d399")
      .attr("font-size", "11px")
      .attr("font-weight", "bold")
      .text(`🕍 ירושלים (${Math.round(jerusalemDir.bearing)}°)`);
  }

  // נקודת זניט במרכז
  g.append("circle").attr("r", 3).attr("fill", "#94a3b8");
  g.append("text").attr("y", 15).attr("text-anchor", "middle").attr("fill", "#94a3b8").attr("font-size", "9px").text("זניט");

  // 2. מסלול השמש היומי
  if (zmanim.sunrise !== null && zmanim.sunset !== null) {
    const sunPathPoints = [];
    for (let m = zmanim.sunrise; m <= zmanim.sunset; m += 15) {
      const c = calculateAltitudeAndAzimuth(loc.lat, loc.lon, zmanim.dec, zmanim.eot, m, zmanim.effectiveTz);
      const r = radius * (1 - Math.max(0, c.altitude) / 90);
      const aRad = c.azimuth * DEG_TO_RAD;
      sunPathPoints.push({ x: r * Math.sin(aRad), y: -r * Math.cos(aRad) });
    }
    g.append("path")
      .datum(sunPathPoints)
      .attr("d", d3.line().x(d => d.x).y(d => d.y).curve(d3.curveBasis))
      .attr("fill", "none")
      .attr("stroke", "rgba(251, 191, 36, 0.45)")
      .attr("stroke-width", 2);
  }

  // 3. מסלול הירח היומי (מחולק למקטעים למקרה שהירח חוצה את חצות הלילה)
  const moonSegments = [];
  let currentSeg = [];
  for (let m = 0; m <= 1440; m += 20) {
    const mc = calculateMoonAltitudeAndAzimuth(loc.lat, loc.lon, activeDate, m, zmanim.effectiveTz);
    if (mc.altitude >= 0) {
      const r = radius * (1 - mc.altitude / 90);
      const aRad = mc.azimuth * DEG_TO_RAD;
      currentSeg.push({ x: r * Math.sin(aRad), y: -r * Math.cos(aRad) });
    } else if (currentSeg.length > 0) {
      moonSegments.push(currentSeg);
      currentSeg = [];
    }
  }
  if (currentSeg.length > 0) moonSegments.push(currentSeg);

  moonSegments.forEach(seg => {
    if (seg.length < 2) return;
    g.append("path")
      .datum(seg)
      .attr("d", d3.line().x(d => d.x).y(d => d.y).curve(d3.curveBasis))
      .attr("fill", "none")
      .attr("stroke", "rgba(199, 210, 254, 0.45)")
      .attr("stroke-width", 1.8)
      .attr("stroke-dasharray", "4,4");
  });

  // 4. השמש הנוכחית
  if (coord.altitude >= 0) {
    const sunR = radius * (1 - coord.altitude / 90);
    const sunRad = coord.azimuth * DEG_TO_RAD;
    const sunX = sunR * Math.sin(sunRad);
    const sunY = -sunR * Math.cos(sunRad);

    const sunG = g.append("g").attr("transform", `translate(${sunX}, ${sunY})`);
    sunG.append("circle").attr("r", 12).attr("fill", "#f59e0b").attr("class", "sun-glow");
    sunG.append("circle").attr("r", 7).attr("fill", "#fef08a");
    sunG.append("text")
      .attr("y", -15)
      .attr("text-anchor", "middle")
      .attr("fill", "#fef08a")
      .attr("font-size", "10px")
      .attr("font-weight", "bold")
      .text(`☀️ שמש (${coord.azimuth.toFixed(0)}° | גובה ${coord.altitude.toFixed(0)}°)`);
  }

  // 5. הירח הנוכחי
  if (moonCoord.altitude >= 0) {
    const moonR = radius * (1 - moonCoord.altitude / 90);
    const moonRad = moonCoord.azimuth * DEG_TO_RAD;
    const moonX = moonR * Math.sin(moonRad);
    const moonY = -moonR * Math.cos(moonRad);

    const moonG = g.append("g").attr("transform", `translate(${moonX}, ${moonY})`);
    moonG.append("circle").attr("r", 9).attr("fill", "#e2e8f0").attr("stroke", "#818cf8").attr("stroke-width", 1.8);
    moonG.append("text")
      .attr("y", -14)
      .attr("text-anchor", "middle")
      .attr("fill", "#e0e7ff")
      .attr("font-size", "10px")
      .attr("font-weight", "bold")
      .text(`🌙 ירח (${moonCoord.azimuth.toFixed(0)}° | גובה ${moonCoord.altitude.toFixed(0)}°)`);
  }

  // 6. שורת סטטוס תחתונה (מתפצלת אוטומטית ל-2 שורות במסך צר כדי למנוע חיתוך בצדדים)
  const jLine = jerusalemDir.isInJerusalem
    ? "🕍 נמצא בירושלים"
    : `🕍 כיוון לירושלים: ${Math.round(jerusalemDir.bearing)}° (${Math.round(jerusalemDir.distanceKm).toLocaleString()} ק״מ)`;
  const belowParts = [];
  if (coord.altitude < 0) belowParts.push("☀️ השמש מתחת לאופק");
  if (moonCoord.altitude < 0) belowParts.push("🌙 הירח מתחת לאופק");

  if (isNarrow && belowParts.length > 0) {
    g.append("text")
      .attr("y", radius + 36)
      .attr("text-anchor", "middle")
      .attr("direction", "rtl")
      .attr("fill", "#6ee7b7")
      .attr("font-size", "10.5px")
      .attr("font-weight", "bold")
      .text(jLine);
    g.append("text")
      .attr("y", radius + 52)
      .attr("text-anchor", "middle")
      .attr("direction", "rtl")
      .attr("fill", "#cbd5e1")
      .attr("font-size", "10px")
      .attr("font-weight", "bold")
      .text(belowParts.join("  •  "));
  } else {
    const statusParts = [jLine, ...belowParts];
    g.append("text")
      .attr("y", radius + 40)
      .attr("text-anchor", "middle")
      .attr("direction", "rtl")
      .attr("fill", "#cbd5e1")
      .attr("font-size", isNarrow ? "10.5px" : "11px")
      .attr("font-weight", "bold")
      .text(statusParts.join("  •  "));
  }
}
