/* =========================================================================
   sky-deepsky.js — שביל החלב, גרמי שמיים עמוקים (DSO + 674 צילומי סטלריום),
   תוויות חכמות ללא חפיפה ומנוע 44 מטרות המטאורים החיים
   ========================================================================= */
let showMilkyWayLayer = true;
let showDeepSkyLayer = true;
let showMeteorShowersLayer = true;
let showDsoLabelsLayer = false;

let milkyWayMesh = null;
let milkyWayMat = null;
let dsoGroup3D = null;
let dsoPhotoLayer3D = null;
let meteorRadiantsGroup3D = null;
let meteorStreaksGroup3D = null;

let dsoObjectsList = [];
let dsoByNormId = {};
let meteorRadiantObjects = [];
let meteorStreakPool = [];
let lastMeteorAnimMs = 0;
let lastMeteorDateKey = "";
let dsoCachedTextures = null;
let meteorRadiantTexture = null;

// מצב שכבת התוויות הדו-ממדית (Retina Canvas Overlay)
let dsoLabelsCanvas = null;
let dsoLabelsCtx = null;
let lastDeepSkyNightFactor = 0;
let lastDeepSkyLocalUp = new THREE.Vector3(0, 1, 0);
let lastDeepSkyFov = 60;
let lastDeepSkyJd = 2451545.0;

function raDecJ2000ToZodiacDir(raDeg, decDeg) {
  const raRad = raDeg * DEG_TO_RAD;
  const decRad = decDeg * DEG_TO_RAD;
  const epsJ2000 = 23.4392911 * DEG_TO_RAD;
  return new THREE.Vector3(
    Math.cos(decRad) * Math.cos(raRad),
    Math.sin(decRad),
    -Math.cos(decRad) * Math.sin(raRad)
  ).applyAxisAngle(new THREE.Vector3(1, 0, 0), -epsJ2000).normalize();
}

const FEATURED_DSO_CATALOG = [
  { id: "M31", heb: "גלקסיית אנדרומדה", eng: "Andromeda Galaxy", type: "galaxy", ra: 10.6847, dec: 41.2687, mag: 3.44, maj: 178, min: 63, pa: 35, dist: "2.54 מיליון ש״א", con: "And", featured: true },
  { id: "M33", heb: "גלקסיית המשולש", eng: "Triangulum Galaxy", type: "galaxy", ra: 23.4621, dec: 30.6599, mag: 5.72, maj: 71, min: 42, pa: 23, dist: "2.73 מיליון ש״א", con: "Tri", featured: true },
  { id: "M42", heb: "ערפילית אוריון", eng: "Orion Nebula", type: "nebula", ra: 83.8221, dec: -5.3911, mag: 4.0, maj: 85, min: 60, pa: 10, dist: "1,344 ש״א", con: "Ori", featured: true },
  { id: "M45", heb: "כימה (הפליאדות)", eng: "Pleiades", type: "open", ra: 56.75, dec: 24.1167, mag: 1.6, maj: 110, min: 110, pa: 0, dist: "444 ש״א", con: "Tau", featured: true },
  { id: "NGC7000", heb: "ערפילית צפון אמריקה", eng: "North America Nebula", type: "nebula", ra: 314.75, dec: 44.33, mag: 4.0, maj: 120, min: 100, pa: 25, dist: "2,590 ש״א", con: "Cyg", featured: true },
  { id: "IC1318", heb: "ערפילית סאדר (הפרפר)", eng: "Sadr Region Nebula", type: "nebula", ra: 306.5, dec: 40.25, mag: 5.0, maj: 150, min: 120, pa: 40, dist: "4,900 ש״א", con: "Cyg", featured: true },
  { id: "M8", heb: "ערפילית הלגונה", eng: "Lagoon Nebula", type: "nebula", ra: 270.92, dec: -24.38, mag: 6.0, maj: 90, min: 40, pa: 90, dist: "4,100 ש״א", con: "Sgr", featured: true },
  { id: "M20", heb: "ערפילית הטריפיד", eng: "Trifid Nebula", type: "nebula", ra: 270.65, dec: -23.03, mag: 6.3, maj: 28, min: 28, pa: 0, dist: "4,100 ש״א", con: "Sgr", featured: true },
  { id: "M16", heb: "ערפילית הנשר", eng: "Eagle Nebula", type: "nebula", ra: 274.7, dec: -13.81, mag: 6.0, maj: 35, min: 28, pa: 0, dist: "5,700 ש״א", con: "Ser", featured: true },
  { id: "M17", heb: "ערפילית אומגה", eng: "Omega Nebula", type: "nebula", ra: 275.2, dec: -16.18, mag: 6.0, maj: 46, min: 37, pa: 60, dist: "5,500 ש״א", con: "Sgr", featured: true },
  { id: "NGC2244", heb: "ערפילית הרוזטה", eng: "Rosette Nebula", type: "nebula", ra: 98.1, dec: 4.95, mag: 5.5, maj: 80, min: 80, pa: 0, dist: "5,200 ש״א", con: "Mon", featured: true },
  { id: "NGC3372", heb: "ערפילית קארינה", eng: "Carina Nebula", type: "nebula", ra: 161.26, dec: -59.87, mag: 1.0, maj: 120, min: 120, pa: 0, dist: "8,500 ש״א", con: "Car", featured: true },
  { id: "M13", heb: "הצביר הכדורי בהרקולס", eng: "Hercules Cluster", type: "globular", ra: 250.423, dec: 36.461, mag: 5.8, maj: 20, min: 20, pa: 0, dist: "22,200 ש״א", con: "Her", featured: true },
  { id: "NGC5139", heb: "אומגה קנטאורי", eng: "Omega Centauri", type: "globular", ra: 201.697, dec: -47.479, mag: 3.9, maj: 36, min: 36, pa: 0, dist: "17,090 ש״א", con: "Cen", featured: true },
  { id: "M44", heb: "צביר הכוורת", eng: "Beehive Cluster", type: "open", ra: 130.1, dec: 19.67, mag: 3.7, maj: 95, min: 95, pa: 0, dist: "610 ש״א", con: "Cnc", featured: true },
  { id: "M7", heb: "צביר תלמי", eng: "Ptolemy Cluster", type: "open", ra: 268.47, dec: -34.79, mag: 3.3, maj: 80, min: 80, pa: 0, dist: "980 ש״א", con: "Sco", featured: true },
  { id: "NGC869", heb: "הצביר הכפול בפרסאוס", eng: "Double Cluster", type: "open", ra: 35.1, dec: 57.13, mag: 3.8, maj: 60, min: 30, pa: 110, dist: "7,500 ש״א", con: "Per", featured: true },
  { id: "M51", heb: "גלקסיית המערבולת", eng: "Whirlpool Galaxy", type: "galaxy", ra: 202.469, dec: 47.195, mag: 8.4, maj: 14, min: 9, pa: 17, dist: "31 מיליון ש״א", con: "CVn", featured: true },
  { id: "M81", heb: "גלקסיית בודה", eng: "Bode's Galaxy", type: "galaxy", ra: 148.888, dec: 69.065, mag: 6.94, maj: 27, min: 14, pa: 157, dist: "11.8 מיליון ש״א", con: "UMa", featured: true },
  { id: "M82", heb: "גלקסיית הסיגר", eng: "Cigar Galaxy", type: "galaxy", ra: 148.968, dec: 69.679, mag: 8.41, maj: 11, min: 4.5, pa: 65, dist: "12 מיליון ש״א", con: "UMa", featured: true },
  { id: "M101", heb: "גלקסיית השבשבת", eng: "Pinwheel Galaxy", type: "galaxy", ra: 210.802, dec: 54.349, mag: 7.86, maj: 29, min: 27, pa: 0, dist: "21 מיליון ש״א", con: "UMa", featured: true },
  { id: "M104", heb: "גלקסיית הסומבררו", eng: "Sombrero Galaxy", type: "galaxy", ra: 189.997, dec: -11.623, mag: 8.0, maj: 9, min: 4, pa: 90, dist: "31 מיליון ש״א", con: "Vir", featured: true },
  { id: "M1", heb: "ערפילית הסרטן", eng: "Crab Nebula", type: "planetary", ra: 83.633, dec: 22.014, mag: 8.4, maj: 7, min: 5, pa: 135, dist: "6,500 ש״א", con: "Tau", featured: true },
  { id: "M27", heb: "ערפילית המשקולת", eng: "Dumbbell Nebula", type: "planetary", ra: 299.901, dec: 22.721, mag: 7.5, maj: 8, min: 6, pa: 125, dist: "1,360 ש״א", con: "Vul", featured: true },
  { id: "M57", heb: "ערפילית הטבעת", eng: "Ring Nebula", type: "planetary", ra: 283.396, dec: 33.029, mag: 8.8, maj: 3.5, min: 3.0, pa: 60, dist: "2,570 ש״א", con: "Lyr", featured: true }
];

// מילון שמות בעברית ובאנגלית לעצמי שמיים עמוקים מוכרים בקטלוג 674 הצילומים
const FAMOUS_DSO_META = {
  M4:       { heb: "צביר עין החתול (M4)", eng: "M4 Globular Cluster", type: "globular", mag: 5.6 },
  M5:       { heb: "צביר כדורי M5", eng: "M5 Globular Cluster", type: "globular", mag: 5.7 },
  M6:       { heb: "צביר הפרפר", eng: "Butterfly Cluster", type: "open", mag: 4.2 },
  M11:      { heb: "צביר ברווז הבר", eng: "Wild Duck Cluster", type: "open", mag: 5.8 },
  M15:      { heb: "צביר פגסוס", eng: "Great Pegasus Cluster", type: "globular", mag: 6.2 },
  M22:      { heb: "צביר הקשת", eng: "Sagittarius Cluster", type: "globular", mag: 5.1 },
  M24:      { heb: "ענן הכוכבים בקשת", eng: "Sagittarius Star Cloud", type: "open", mag: 4.6 },
  M35:      { heb: "צביר M35", eng: "Shoe-Buckle Cluster", type: "open", mag: 5.1 },
  M37:      { heb: "צביר M37", eng: "Salt and Pepper Cluster", type: "open", mag: 5.6 },
  M41:      { heb: "צביר הכוורת הקטנה", eng: "Little Beehive Cluster", type: "open", mag: 4.5 },
  M46:      { heb: "צביר M46", eng: "M46 Open Cluster", type: "open", mag: 6.1 },
  M47:      { heb: "צביר M47", eng: "M47 Open Cluster", type: "open", mag: 4.4 },
  M63:      { heb: "גלקסיית החמנייה", eng: "Sunflower Galaxy", type: "galaxy", mag: 8.6 },
  M64:      { heb: "גלקסיית העין השחורה", eng: "Black Eye Galaxy", type: "galaxy", mag: 8.5 },
  M65:      { heb: "שלישיית האריה (M65)", eng: "Leo Triplet (M65)", type: "galaxy", mag: 9.3 },
  M66:      { heb: "שלישיית האריה (M66)", eng: "Leo Triplet (M66)", type: "galaxy", mag: 8.9 },
  M74:      { heb: "גלקסיית הפנטום", eng: "Phantom Galaxy", type: "galaxy", mag: 9.4 },
  M76:      { heb: "ערפילית המשקולת הקטנה", eng: "Little Dumbbell Nebula", type: "planetary", mag: 10.1 },
  M78:      { heb: "ערפילית M78", eng: "M78 Reflection Nebula", type: "nebula", mag: 8.3 },
  M83:      { heb: "גלקסיית השבשבת הדרומית", eng: "Southern Pinwheel Galaxy", type: "galaxy", mag: 7.5 },
  M97:      { heb: "ערפילית הינשוף", eng: "Owl Nebula", type: "planetary", mag: 9.9 },
  M106:     { heb: "גלקסיית M106", eng: "M106 Spiral Galaxy", type: "galaxy", mag: 8.4 },
  NGC253:   { heb: "גלקסיית הפסל", eng: "Sculptor Galaxy", type: "galaxy", mag: 7.2, featured: true },
  NGC281:   { heb: "ערפילית פקמן", eng: "Pacman Nebula", type: "nebula", mag: 7.4 },
  NGC891:   { heb: "גלקסיית המחט הכסופה", eng: "Silver Sliver Galaxy", type: "galaxy", mag: 10.0 },
  NGC1365:  { heb: "גלקסיית הכבשן הגדולה", eng: "Great Barred Spiral Galaxy", type: "galaxy", mag: 9.5 },
  NGC1499:  { heb: "ערפילית קליפורניה", eng: "California Nebula", type: "nebula", mag: 5.0, featured: true },
  NGC2174:  { heb: "ערפילית ראש הקוף", eng: "Monkey Head Nebula", type: "nebula", mag: 6.8 },
  NGC2261:  { heb: "ערפילית האבל המשתנה", eng: "Hubble's Variable Nebula", type: "nebula", mag: 9.0 },
  NGC2264:  { heb: "ערפילית החרוט ועץ האשוח", eng: "Cone & Christmas Tree Nebula", type: "nebula", mag: 3.9, featured: true },
  NGC2359:  { heb: "קסדת תור", eng: "Thor's Helmet", type: "nebula", mag: 11.4 },
  NGC2392:  { heb: "ערפילית האסקימו", eng: "Eskimo Nebula", type: "planetary", mag: 9.2 },
  NGC2403:  { heb: "גלקסיית NGC 2403", eng: "NGC 2403", type: "galaxy", mag: 8.5 },
  NGC2736:  { heb: "ערפילית העיפרון", eng: "Pencil Nebula", type: "planetary", mag: 12.0 },
  NGC2808:  { heb: "צביר כדורי NGC 2808", eng: "NGC 2808", type: "globular", mag: 6.2 },
  NGC3132:  { heb: "ערפילית הטבעת הדרומית", eng: "Southern Ring Nebula", type: "planetary", mag: 9.4 },
  NGC3242:  { heb: "רוח הרפאים של צדק", eng: "Ghost of Jupiter", type: "planetary", mag: 7.8 },
  NGC3532:  { heb: "צביר באר המשאלות", eng: "Wishing Well Cluster", type: "open", mag: 3.0, featured: true },
  NGC3628:  { heb: "גלקסיית ההמבורגר", eng: "Hamburger Galaxy", type: "galaxy", mag: 9.5 },
  NGC4038:  { heb: "גלקסיות האנטנות", eng: "Antennae Galaxies", type: "galaxy", mag: 10.3 },
  NGC4565:  { heb: "גלקסיית המחט", eng: "Needle Galaxy", type: "galaxy", mag: 9.6 },
  NGC4631:  { heb: "גלקסיית הלווייתן", eng: "Whale Galaxy", type: "galaxy", mag: 9.2 },
  NGC4656:  { heb: "גלקסיית מקל ההוקי", eng: "Hockey Stick Galaxy", type: "galaxy", mag: 10.5 },
  NGC4755:  { heb: "צביר תיבת התכשיטים", eng: "Jewel Box Cluster", type: "open", mag: 4.2, featured: true },
  NGC5128:  { heb: "גלקסיית קנטאורוס A", eng: "Centaurus A", type: "galaxy", mag: 6.8, featured: true },
  NGC6188:  { heb: "דרקוני המזבח", eng: "Fighting Dragons of Ara", type: "nebula", mag: 7.0 },
  NGC6302:  { heb: "ערפילית החרק (הפרפר)", eng: "Bug Nebula", type: "planetary", mag: 9.6 },
  NGC6334:  { heb: "ערפילית כף החתול", eng: "Cat's Paw Nebula", type: "nebula", mag: 5.5, featured: true },
  NGC6357:  { heb: "ערפילית הלובסטר", eng: "Lobster Nebula", type: "nebula", mag: 6.5 },
  NGC6543:  { heb: "ערפילית עין החתול", eng: "Cat's Eye Nebula", type: "planetary", mag: 8.1 },
  NGC6752:  { heb: "צביר כדורי NGC 6752", eng: "NGC 6752", type: "globular", mag: 5.4 },
  NGC6822:  { heb: "גלקסיית ברנרד", eng: "Barnard's Galaxy", type: "galaxy", mag: 8.8 },
  NGC6826:  { heb: "הערפילית הממצמצת", eng: "Blinking Planetary", type: "planetary", mag: 8.8 },
  NGC6888:  { heb: "ערפילית הסהר", eng: "Crescent Nebula", type: "nebula", mag: 7.4 },
  NGC6946:  { heb: "גלקסיית הזיקוקים", eng: "Fireworks Galaxy", type: "galaxy", mag: 9.0 },
  NGC6960:  { heb: "ערפילית הצעיף", eng: "Veil Nebula", type: "planetary", mag: 7.0, featured: true },
  NGC7009:  { heb: "ערפילית שבתאי", eng: "Saturn Nebula", type: "planetary", mag: 8.0 },
  NGC7023:  { heb: "ערפילית האירוס", eng: "Iris Nebula", type: "nebula", mag: 6.8 },
  NGC7293:  { heb: "ערפילית הסליל", eng: "Helix Nebula", type: "planetary", mag: 7.6, featured: true },
  NGC7318:  { heb: "חמישיית סטפן", eng: "Stephan's Quintet", type: "galaxy", mag: 13.0 },
  NGC7331:  { heb: "גלקסיית NGC 7331", eng: "Deer Lick Group", type: "galaxy", mag: 9.5 },
  NGC7380:  { heb: "ערפילית הקוסם", eng: "Wizard Nebula", type: "nebula", mag: 7.2 },
  NGC7635:  { heb: "ערפילית הבועה", eng: "Bubble Nebula", type: "nebula", mag: 10.0 },
  NGC7662:  { heb: "ערפילית כדור השלג הכחול", eng: "Blue Snowball Nebula", type: "planetary", mag: 8.3 },
  NGC7789:  { heb: "הורד של קרוליין", eng: "Caroline's Rose Cluster", type: "open", mag: 6.7 },
  NGC7822:  { heb: "ערפילית סימן השאלה", eng: "NGC 7822 Nebula", type: "nebula", mag: 7.5 },
  IC342:    { heb: "הגלקסיה הנסתרת", eng: "Hidden Galaxy", type: "galaxy", mag: 8.4 },
  IC405:    { heb: "ערפילית הכוכב הבוער", eng: "Flaming Star Nebula", type: "nebula", mag: 6.0 },
  IC410:    { heb: "ערפילית הראשנים", eng: "Tadpoles Nebula", type: "nebula", mag: 7.5 },
  IC434:    { heb: "ערפילית ראש הסוס", eng: "Horsehead Nebula", type: "nebula", mag: 6.8, featured: true },
  IC443:    { heb: "ערפילית המדוזה (בתאומים)", eng: "Jellyfish Nebula", type: "planetary", mag: 7.0 },
  IC1396:   { heb: "ערפילית חדק הפיל", eng: "Elephant's Trunk Nebula", type: "nebula", mag: 3.5, featured: true },
  IC1805:   { heb: "ערפילית הלב", eng: "Heart Nebula", type: "nebula", mag: 6.5, featured: true },
  IC1848:   { heb: "ערפילית הנשמה", eng: "Soul Nebula", type: "nebula", mag: 6.5, featured: true },
  IC2177:   { heb: "ערפילית השחף", eng: "Seagull Nebula", type: "nebula", mag: 6.0, featured: true },
  IC2944:   { heb: "ערפילית התרנגולת הרצה", eng: "Running Chicken Nebula", type: "nebula", mag: 4.5, featured: true },
  IC4592:   { heb: "ערפילית ראש הסוס הכחול", eng: "Blue Horsehead Nebula", type: "nebula", mag: 6.0 },
  IC5146:   { heb: "ערפילית הפקעת", eng: "Cocoon Nebula", type: "nebula", mag: 7.2 },
  "SH2-101":{ heb: "ערפילית הצבעוני", eng: "Tulip Nebula", type: "nebula", mag: 9.0 },
  "SH2-129":{ heb: "ערפילית העטלף והדיונון", eng: "Flying Bat & Squid Nebula", type: "nebula", mag: 8.5 },
  "SH2-155":{ heb: "ערפילית המערה", eng: "Cave Nebula", type: "nebula", mag: 7.7 },
  "SH2-240":{ heb: "ערפילית הספגטי", eng: "Spaghetti Nebula", type: "planetary", mag: 7.5 },
  "SH2-264":{ heb: "טבעת למדא אוריון", eng: "Lambda Orionis Ring", type: "nebula", mag: 5.5, featured: true },
  "SH2-308":{ heb: "ערפילית ראש הדולפין", eng: "Dolphin Head Nebula", type: "nebula", mag: 8.5 },
  B72:      { heb: "ערפילית הנחש", eng: "Snake Nebula", type: "nebula", mag: 8.5 },
  B142:     { heb: "ערפילית ה-E האפלה", eng: "Barnard's E Nebula", type: "nebula", mag: 8.0 }
};

const MOSAIC_TILE_GROUPS = [
  { prefix: "lmc_",         normId: "LMC",     id: "LMC",      heb: "הענן המגלני הגדול",       eng: "Large Magellanic Cloud",     type: "galaxy",    mag: 0.9, dist: "163,000 ש״א", con: "Dor", featured: true },
  { prefix: "smc",          normId: "SMC",     id: "SMC",      heb: "הענן המגלני הקטן",        eng: "Small Magellanic Cloud",     type: "galaxy",    mag: 2.7, dist: "200,000 ש״א", con: "Tuc", featured: true },
  { prefix: "barnard_loop", normId: "SH2-276", id: "Sh2-276",  heb: "לולאת ברנרד",             eng: "Barnard's Loop",             type: "nebula",    mag: 5.0, dist: "1,450 ש״א",   con: "Ori", featured: true },
  { prefix: "rho-a",        normId: "IC4604",  id: "IC 4604",  heb: "ענן רו-אופיוקי",          eng: "Rho Ophiuchi Cloud Complex", type: "nebula",    mag: 4.6, dist: "460 ש״א",     con: "Oph", featured: true },
  { prefix: "velasnr",      normId: "VELASNR", id: "Vela SNR", heb: "שארית הסופרנובה במפרש",   eng: "Vela Supernova Remnant",     type: "planetary", mag: 5.0, dist: "815 ש״א",     con: "Vel", featured: true },
  { prefix: "ic2118",       normId: "IC2118",  id: "IC 2118",  heb: "ערפילית ראש המכשפה",      eng: "Witch Head Nebula",          type: "nebula",    mag: 6.0, dist: "900 ש״א",     con: "Eri", featured: true }
];

const SPECIAL_TILE_META = {
  "pleiades.png":             { normId: "M45",        id: "M45",          heb: "כימה (הפליאדות)",                 eng: "Pleiades",                      type: "open",      mag: 1.6, featured: true },
  "virgo_cluster.png":        { normId: "VIRGO",      id: "M84/M86",      heb: "צביר הגלקסיות בבתולה",           eng: "Virgo Galaxy Cluster",          type: "galaxy",    mag: 7.5, featured: true },
  "etaCarinae.png":           { normId: "NGC3372",    id: "NGC 3372",     heb: "ערפילית קארינה",                 eng: "Carina Nebula",                 type: "nebula",    mag: 1.0, featured: true },
  "GammaCygni-vasey.png":     { normId: "IC1318",     id: "IC 1318",      heb: "ערפילית סאדר (הפרפר)",           eng: "Sadr Region Nebula",            type: "nebula",    mag: 5.0, featured: true },
  "cassiopeia_a.png":         { normId: "CASA",       id: "Cas A",        heb: "שארית סופרנובה קסיופאה A",        eng: "Cassiopeia A",                  type: "planetary", mag: 6.0 },
  "calabash.png":             { normId: "OH231",      id: "OH 231.8",     heb: "ערפילית הדלעת",                  eng: "Calabash Nebula",               type: "planetary", mag: 9.5 },
  "frosty_leo.png":           { normId: "FROSTYLEO",  id: "IRAS 09371",   heb: "ערפילית אריה הקפוא",             eng: "Frosty Leo Nebula",             type: "planetary", mag: 11.0 },
  "Jones-Emberson1-vasey.png":{ normId: "PK164",      id: "PK 164+31",    heb: "ערפילית האוזניות",               eng: "Headphone Nebula",              type: "planetary", mag: 12.1 },
  "Medusa-vasey.png":         { normId: "ABELL21",    id: "Abell 21",     heb: "ערפילית המדוזה",                 eng: "Medusa Nebula",                 type: "planetary", mag: 10.2 },
  "necklace.png":             { normId: "NECKLACE",   id: "PN G054.2",    heb: "ערפילית המחרוזת",                eng: "Necklace Nebula",               type: "planetary", mag: 13.0 },
  "red_rectangle.png":        { normId: "REDRECT",    id: "HD 44179",     heb: "ערפילית המלבן האדום",            eng: "Red Rectangle Nebula",          type: "planetary", mag: 9.0 },
  "darkshark-vasey.png":      { normId: "LDN1235",    id: "LDN 1235",     heb: "ערפילית הכריש האפל",             eng: "Dark Shark Nebula",             type: "nebula",    mag: 8.5 },
  "jones1.png":               { normId: "JONES1",     id: "PK 104-29",    heb: "ערפילית ג׳ונס 1",                eng: "Jones 1",                       type: "planetary", mag: 12.1 },
  "westerlund-1.png":         { normId: "WESTERLUND1",id: "Westerlund 1", heb: "צביר וסטרלונד 1",                eng: "Westerlund 1 Cluster",          type: "open",      mag: 10.0 },
  "wilds.png":                { normId: "ARP248",     id: "Arp 248",      heb: "שלישיית ויילד",                  eng: "Wild's Triplet",                type: "galaxy",    mag: 13.5 },
  "wr134.png":                { normId: "WR134",      id: "WR 134",       heb: "ערפילית הטבעת WR 134",           eng: "WR 134 Ring Nebula",            type: "nebula",    mag: 8.5 },
  "cas.png":                  { normId: "IC63",       id: "IC 63",        heb: "רוח הרפאים של קסיופאה",          eng: "Ghost of Cassiopeia",           type: "nebula",    mag: 8.0 },
  "ced211.png":               { normId: "CED211",     id: "Ced 211",      heb: "ערפילית Ced 211",                eng: "Cederblad 211",                 type: "nebula",    mag: 9.5 },
  "dwb20.png":                { normId: "DWB20",      id: "DWB 20",       heb: "ערפילית DWB 20",                 eng: "DWB 20",                        type: "nebula",    mag: 9.0 },
  "dwb111.png":               { normId: "DWB111",     id: "DWB 111",      heb: "ערפילית המדחף",                  eng: "Propeller Nebula",              type: "nebula",    mag: 8.0 },
  "coma_cluster.png":         { normId: "ABELL1656",  id: "Abell 1656",   heb: "צביר הגלקסיות בשערות ברניקי",    eng: "Coma Galaxy Cluster",           type: "galaxy",    mag: 10.5 },
  "fornax_cluster.png":       { normId: "FORNAX",     id: "Fornax",       heb: "צביר הגלקסיות בכבשן",            eng: "Fornax Galaxy Cluster",         type: "galaxy",    mag: 8.5 },
  "hercules_cluster.png":     { normId: "ABELL2151",  id: "Abell 2151",   heb: "צביר הגלקסיות בהרקולס",          eng: "Hercules Galaxy Cluster",       type: "galaxy",    mag: 11.5 },
  "hydra_cluster.png":        { normId: "ABELL1060",  id: "Abell 1060",   heb: "צביר הגלקסיות בהידרה",           eng: "Hydra Galaxy Cluster",          type: "galaxy",    mag: 10.5 },
  "leo_cluster.png":          { normId: "ABELL1367",  id: "Abell 1367",   heb: "צביר הגלקסיות באריה",            eng: "Leo Galaxy Cluster",            type: "galaxy",    mag: 11.0 },
  "perseus_cluster.png":      { normId: "ABELL426",   id: "Abell 426",    heb: "צביר הגלקסיות בפרסאוס",          eng: "Perseus Galaxy Cluster",        type: "galaxy",    mag: 10.0 }
};

const METEOR_SHOWERS_CATALOG = [
  { id: "QUA", heb: "קוואדרנטידים", eng: "Quadrantids", ra: 230, dec: 49, start: 362, peak: 3, end: 12, zhr: 120, speed: 41, parent: "אסטרואיד 2003 EH1", dates: "28 בדצמבר – 12 בינואר" },
  { id: "LYR", heb: "לירידים", eng: "Lyrids", ra: 271, dec: 34, start: 104, peak: 112, end: 120, zhr: 18, speed: 49, parent: "שביט C/1861 G1 (תאצ׳ר)", dates: "14–30 באפריל" },
  { id: "ETA", heb: "אטא אקווארידים", eng: "Eta Aquariids", ra: 338, dec: -1, start: 109, peak: 126, end: 148, zhr: 50, speed: 66, parent: "שביט האלי (1P/Halley)", dates: "19 באפריל – 28 במאי" },
  { id: "SDA", heb: "דלתא אקווארידים דרומיים", eng: "Southern Delta Aquariids", ra: 340, dec: -16, start: 193, peak: 211, end: 235, zhr: 25, speed: 41, parent: "שביט 96P/Machholz", dates: "12 ביולי – 23 באוגוסט" },
  { id: "PER", heb: "פרסאידים", eng: "Perseids", ra: 48, dec: 58, start: 198, peak: 224, end: 236, zhr: 100, speed: 59, parent: "שביט 109P/Swift-Tuttle", dates: "17 ביולי – 24 באוגוסט" },
  { id: "DRA", heb: "דרקונידים", eng: "Draconids", ra: 262, dec: 54, start: 279, peak: 281, end: 283, zhr: 10, speed: 20, parent: "שביט 21P/Giacobini-Zinner", dates: "6–10 באוקטובר" },
  { id: "ORI", heb: "אוריונידים", eng: "Orionids", ra: 95, dec: 16, start: 275, peak: 294, end: 311, zhr: 20, speed: 66, parent: "שביט האלי (1P/Halley)", dates: "2 באוקטובר – 7 בנובמבר" },
  { id: "STA", heb: "טאורידים דרומיים", eng: "Southern Taurids", ra: 52, dec: 15, start: 253, peak: 309, end: 324, zhr: 5, speed: 27, parent: "שביט 2P/Encke", dates: "10 בספטמבר – 20 בנובמבר" },
  { id: "NTA", heb: "טאורידים צפוניים", eng: "Northern Taurids", ra: 58, dec: 22, start: 293, peak: 316, end: 344, zhr: 5, speed: 29, parent: "שביט 2P/Encke", dates: "20 באוקטובר – 10 בדצמבר" },
  { id: "LEO", heb: "לאונידים", eng: "Leonids", ra: 152, dec: 22, start: 310, peak: 321, end: 334, zhr: 15, speed: 71, parent: "שביט 55P/Tempel-Tuttle", dates: "6–30 בנובמבר" },
  { id: "NOO", heb: "אוריונידים של נובמבר", eng: "November Orionids", ra: 91, dec: 16, start: 317, peak: 332, end: 340, zhr: 3, speed: 44, parent: "זרם פסולת שביטי", dates: "13 בנובמבר – 6 בדצמבר" },
  { id: "MON", heb: "מונוסרוטים של דצמבר", eng: "December Monocerotids", ra: 100, dec: 8, start: 331, peak: 343, end: 354, zhr: 3, speed: 41, parent: "שביט C/1917 F1 (Mellish)", dates: "27 בנובמבר – 20 בדצמבר" },
  { id: "HYD", heb: "סיגמא-הידרידים", eng: "σ-Hydrids", ra: 125, dec: 2, start: 337, peak: 345, end: 354, zhr: 7, speed: 58, parent: "זרם פסולת שביטי", dates: "3–20 בדצמבר" },
  { id: "DLM", heb: "דצמבר ליאוניס מינורידים", eng: "December Leonis Minorids", ra: 161, dec: 30, start: 339, peak: 353, end: 35, zhr: 5, speed: 64, parent: "זרם פסולת שביטי", dates: "5 בדצמבר – 4 בפברואר" },
  { id: "GEM", heb: "ג׳מינידים", eng: "Geminids", ra: 112, dec: 33, start: 338, peak: 348, end: 354, zhr: 150, speed: 35, parent: "אסטרואיד 3200 Phaethon", dates: "4–20 בדצמבר" },
  { id: "URS", heb: "אורסידים", eng: "Ursids", ra: 217, dec: 76, start: 351, peak: 356, end: 360, zhr: 10, speed: 33, parent: "שביט 8P/Tuttle", dates: "17–26 בדצמבר" },
  { id: "ANT", heb: "אנטיהליון", eng: "Anthelion", ra: 0, dec: 0, start: 1, peak: 180, end: 366, zhr: 4, speed: 30, parent: "אבק בין-פלנטרי (180° מהשמש)", dates: "פעיל כל השנה", isAnthelion: true }
];

function isDoyActive(doy, startDoy, endDoy) {
  if (startDoy <= endDoy) return doy >= startDoy && doy <= endDoy;
  return doy >= startDoy || doy <= endDoy;
}

function getDsoTypeLabel(t) {
  if (t === "galaxy") return "גלקסיה";
  if (t === "nebula") return "ערפילית פליטה";
  if (t === "planetary") return "ערפילית פלנטרית / שארית סופרנובה";
  if (t === "globular") return "צביר כוכבים כדורי";
  return "צביר כוכבים פתוח";
}

function parseStellariumTileMeta(url) {
  const low = String(url || "").toLowerCase();
  for (let i = 0; i < MOSAIC_TILE_GROUPS.length; i++) {
    if (low.startsWith(MOSAIC_TILE_GROUPS[i].prefix)) {
      return Object.assign({ isMosaic: true }, MOSAIC_TILE_GROUPS[i]);
    }
  }
  if (SPECIAL_TILE_META[url]) {
    return Object.assign({}, SPECIAL_TILE_META[url]);
  }
  let m;
  let normId = "", id = "", defaultType = "nebula", eng = url;
  if ((m = low.match(/^m(\d+)/))) {
    normId = `M${m[1]}`; id = `M${m[1]}`; eng = `Messier ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^n(\d+)/))) {
    normId = `NGC${m[1]}`; id = `NGC ${m[1]}`; eng = `NGC ${m[1]}`; defaultType = "galaxy";
  } else if ((m = low.match(/^ic(\d+)/))) {
    normId = `IC${m[1]}`; id = `IC ${m[1]}`; eng = `IC ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^sh2-(\d+)/))) {
    normId = `SH2-${m[1]}`; id = `Sh2-${m[1]}`; eng = `Sharpless ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^rcw(\d+)/))) {
    normId = `RCW${m[1]}`; id = `RCW ${m[1]}`; eng = `RCW ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^barnard(\d+)/))) {
    normId = `B${m[1]}`; id = `Barnard ${m[1]}`; eng = `Barnard ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^ldn(\d+)/))) {
    normId = `LDN${m[1]}`; id = `LDN ${m[1]}`; eng = `LDN ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^lbn(\d+)/))) {
    normId = `LBN${m[1]}`; id = `LBN ${m[1]}`; eng = `LBN ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^vdb(\d+)/))) {
    normId = `VDB${m[1]}`; id = `vdB ${m[1]}`; eng = `vdB ${m[1]}`; defaultType = "nebula";
  } else if ((m = low.match(/^abell(\d+)/))) {
    normId = `ABELL${m[1]}`; id = `Abell ${m[1]}`; eng = `Abell ${m[1]}`; defaultType = "planetary";
  } else if ((m = low.match(/^u(\d+)/))) {
    normId = `UGC${m[1]}`; id = `UGC ${m[1]}`; eng = `UGC ${m[1]}`; defaultType = "galaxy";
  } else if ((m = low.match(/^p(\d+)/))) {
    normId = `PGC${m[1]}`; id = `PGC ${m[1]}`; eng = `PGC ${m[1]}`; defaultType = "galaxy";
  } else {
    normId = low.replace(/\.png$/, "").toUpperCase();
    id = normId;
  }

  const famous = FAMOUS_DSO_META[normId];
  return {
    normId,
    id,
    heb: famous ? famous.heb : "",
    eng: famous ? famous.eng : eng,
    type: famous ? famous.type : defaultType,
    mag: famous && typeof famous.mag === "number" ? famous.mag : null,
    featured: Boolean(famous && famous.featured)
  };
}

function createDsoTextureSet() {
  if (dsoCachedTextures) return dsoCachedTextures;

  const makeTex = (drawFn) => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    drawFn(c.getContext("2d"));
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  };

  // 1. גלקסיה ספירלית (ליבה זהובה-חמה + זרועות ספירליות רכות)
  const galaxy = makeTex((ctx) => {
    const bg = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
    bg.addColorStop(0.0, "rgba(255, 245, 220, 0.95)");
    bg.addColorStop(0.14, "rgba(255, 232, 195, 0.72)");
    bg.addColorStop(0.35, "rgba(195, 210, 240, 0.32)");
    bg.addColorStop(0.72, "rgba(145, 175, 230, 0.08)");
    bg.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(128, 128);
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 65; i++) {
        const t = i / 65;
        const ang = arm * Math.PI + t * Math.PI * 2.4;
        const r = 10 + t * 98;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        const sz = (1.0 - t * 0.65) * 18 + 6;
        const g = ctx.createRadialGradient(x, y, 0, x, y, sz);
        g.addColorStop(0, `rgba(185, 212, 255, ${(1 - t) * 0.16})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  });

  // 2. ערפילית פליטה (גז מימן ורדרד-אדמדם + אזורי אבק וזוהר תכלת במרכז)
  const nebula = makeTex((ctx) => {
    const patches = [
      [128, 128, 118, "rgba(215, 78, 122, 0.34)"],
      [108, 114, 78, "rgba(235, 95, 138, 0.30)"],
      [150, 140, 74, "rgba(180, 62, 112, 0.28)"],
      [118, 146, 62, "rgba(140, 110, 210, 0.20)"],
      [130, 124, 38, "rgba(190, 225, 255, 0.34)"],
      [142, 102, 48, "rgba(225, 105, 130, 0.22)"]
    ];
    patches.forEach(([x, y, r, col]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(0.55, col.replace(/[\d.]+\)$/, "0.09)"));
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
  });

  // 3. ערפילית פלנטרית (טבעת תכלת-ירקרקה עם שוליים ורודים)
  const planetary = makeTex((ctx) => {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 108);
    g.addColorStop(0.0, "rgba(165, 240, 245, 0.26)");
    g.addColorStop(0.45, "rgba(80, 220, 215, 0.55)");
    g.addColorStop(0.68, "rgba(225, 105, 130, 0.42)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });

  // 4. צביר כדורי (ליבה צפופה מוקפת מאות נקודות כוכבים)
  const globular = makeTex((ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 110);
    g.addColorStop(0.0, "rgba(255, 248, 225, 0.95)");
    g.addColorStop(0.22, "rgba(255, 238, 198, 0.55)");
    g.addColorStop(0.55, "rgba(215, 222, 245, 0.14)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    let seed = 42;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 180; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = Math.pow(rnd(), 1.9) * 102;
      const x = 128 + Math.cos(ang) * dist;
      const y = 128 + Math.sin(ang) * dist;
      const a = (1 - dist / 110) * 0.75;
      ctx.fillStyle = `rgba(255, 246, 225, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + rnd() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 5. צביר פתוח (הילת השתקפות כחולה עדינה + כוכבים צעירים)
  const open = makeTex((ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 118);
    g.addColorStop(0.0, "rgba(135, 195, 255, 0.28)");
    g.addColorStop(0.55, "rgba(105, 165, 245, 0.10)");
    g.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    let seed = 137;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 45; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = Math.pow(rnd(), 0.75) * 95;
      const x = 128 + Math.cos(ang) * dist;
      const y = 128 + Math.sin(ang) * dist;
      const r = 1.1 + rnd() * 1.6;
      const sg = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5);
      sg.addColorStop(0, "rgba(230, 245, 255, 0.92)");
      sg.addColorStop(0.35, "rgba(130, 195, 255, 0.35)");
      sg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  dsoCachedTextures = { galaxy, nebula, planetary, globular, open };
  return dsoCachedTextures;
}

function createMeteorRadiantTexture() {
  if (meteorRadiantTexture) return meteorRadiantTexture;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  const core = ctx.createRadialGradient(128, 128, 0, 128, 128, 32);
  core.addColorStop(0.0, "rgba(215, 255, 255, 1.0)");
  core.addColorStop(0.28, "rgba(34, 211, 238, 0.85)");
  core.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.08;
    const len = 72 + (i % 4) * 14;
    ctx.save();
    ctx.rotate(ang);
    const rg = ctx.createLinearGradient(6, 0, len, 0);
    rg.addColorStop(0.0, "rgba(45, 235, 230, 0.72)");
    rg.addColorStop(0.45, "rgba(34, 211, 238, 0.25)");
    rg.addColorStop(1.0, "rgba(34, 211, 238, 0.0)");
    ctx.strokeStyle = rg;
    ctx.lineWidth = (i % 2 === 0) ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  meteorRadiantTexture = new THREE.CanvasTexture(c);
  meteorRadiantTexture.needsUpdate = true;
  return meteorRadiantTexture;
}

function addDsoMeshToSky(item, parentRadius, celNorthDir, createFallbackMesh = true) {
  if (!dsoGroup3D) return null;
  const normId = String(item.normId || item.id || "").toUpperCase().replace(/\s+/g, "");
  if (normId && dsoByNormId[normId]) return dsoByNormId[normId];

  const dir = raDecJ2000ToZodiacDir(item.ra, item.dec);
  const majDeg = Math.max(0.02, (item.maj || 12) / 60);
  const minDeg = Math.max(0.02, (item.min || item.maj || 10) / 60);

  let mesh = null;
  let mat = null;
  if (createFallbackMesh) {
    const texSet = createDsoTextureSet();
    const skyR = parentRadius * 0.965;
    const visMajDeg = Math.max(0.18, majDeg);
    const visMinDeg = Math.max(0.14, minDeg);
    const w = 2 * skyR * Math.tan((visMinDeg * 0.5) * DEG_TO_RAD);
    const h = 2 * skyR * Math.tan((visMajDeg * 0.5) * DEG_TO_RAD);

    const geo = new THREE.PlaneGeometry(w, h);
    mat = new THREE.MeshBasicMaterial({
      map: texSet[item.type] || texSet.nebula,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(mat, "dsoFallback", true);

    mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(dir).multiplyScalar(skyR);

    // יישור המישור להיות משיק לכיפת השמיים בזווית העמדה (PA) האמיתית
    let tNorth = celNorthDir.clone().addScaledVector(dir, -celNorthDir.dot(dir));
    if (tNorth.lengthSq() < 1e-6) tNorth.set(1, 0, 0);
    tNorth.normalize();
    const tEast = tNorth.clone().cross(dir).normalize();
    const paRad = (item.pa || 0) * DEG_TO_RAD;
    const vAxis = tNorth.clone().multiplyScalar(Math.cos(paRad)).addScaledVector(tEast, Math.sin(paRad)).normalize();
    const uAxis = vAxis.clone().cross(dir).normalize();
    const basisMat = new THREE.Matrix4().makeBasis(uAxis, vAxis, dir);
    mesh.quaternion.setFromRotationMatrix(basisMat);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;

    dsoGroup3D.add(mesh);
  }

  const shortLabel = item.heb ? `${item.heb} (${item.id})` : item.id;
  const displayName = item.heb ? `${item.heb} (${item.id})` : (item.eng && item.eng !== item.id ? `${item.eng} (${item.id})` : item.id);
  const entry = {
    dir,
    mag: typeof item.mag === "number" ? item.mag : 9.8,
    name: displayName,
    shortLabel,
    raDeg: item.ra,
    decDeg: item.dec,
    birthJD: item.birthJD || 0,
    isFeatured: Boolean(item.featured),
    isDSO: true,
    pickableNow: false,
    dsoData: {
      id: item.id,
      heb: item.heb || "",
      eng: item.eng || item.id,
      type: item.type,
      typeLabel: getDsoTypeLabel(item.type),
      majArcmin: item.maj || 12,
      minArcmin: item.min || item.maj || 10,
      angRadiusDeg: majDeg * 0.5,
      dist: item.dist || "",
      con: item.con || ""
    },
    mesh,
    mat
  };

  dsoObjectsList.push(entry);
  if (normId) dsoByNormId[normId] = entry;
  return entry;
}

function registerStellariumPhotoCatalogEntries(parentRadius, celNorthDir) {
  if (typeof window === "undefined" || !window.StellariumDsoTextures || !Array.isArray(window.StellariumDsoTextures.TILES)) return;
  const tiles = window.StellariumDsoTextures.TILES;
  const grouped = {};

  for (let i = 0; i < tiles.length; i++) {
    const row = tiles[i];
    const url = row[0];
    const meta = parseStellariumTileMeta(url);
    const c0 = raDecJ2000ToZodiacDir(row[1], row[2]);
    const c1 = raDecJ2000ToZodiacDir(row[3], row[4]);
    const c2 = raDecJ2000ToZodiacDir(row[5], row[6]);
    const c3 = raDecJ2000ToZodiacDir(row[7], row[8]);
    const center = c0.clone().add(c1).add(c2).add(c3).normalize();
    const wDeg = Math.acos(Math.max(-1, Math.min(1, c0.dot(c1)))) * RAD_TO_DEG;
    const hDeg = Math.acos(Math.max(-1, Math.min(1, c1.dot(c2)))) * RAD_TO_DEG;

    let g = grouped[meta.normId];
    if (!g) {
      g = {
        meta,
        sumVec: new THREE.Vector3(),
        corners: [],
        maxB: row[9] || 13.5,
        birthJD: row.length > 10 ? row[10] : 0,
        wDeg,
        hDeg,
        count: 0
      };
      grouped[meta.normId] = g;
    }
    g.sumVec.add(center);
    g.corners.push(c0, c1, c2, c3);
    g.maxB = Math.min(g.maxB, row[9] || 13.5);
    if (row.length > 10 && row[10] > 0) g.birthJD = row[10];
    g.count++;
  }

  // ממיר וקטור יחידה במערכת המילקה חזרה ל-RA/Dec (J2000) עבור פאנל המידע
  const epsJ2000 = 23.4392911 * DEG_TO_RAD;
  const xAxis = new THREE.Vector3(1, 0, 0);

  Object.keys(grouped).forEach(normId => {
    const g = grouped[normId];
    const meta = g.meta;
    const centerDir = g.sumVec.clone().normalize();

    let majDeg = Math.max(g.wDeg, g.hDeg);
    let minDeg = Math.min(g.wDeg, g.hDeg);
    if (g.count > 1) {
      let maxRadDeg = 0;
      for (let i = 0; i < g.corners.length; i++) {
        const d = Math.acos(Math.max(-1, Math.min(1, centerDir.dot(g.corners[i])))) * RAD_TO_DEG;
        if (d > maxRadDeg) maxRadDeg = d;
      }
      majDeg = maxRadDeg * 1.7;
      minDeg = maxRadDeg * 1.4;
    }

    // אם העצם כבר נטען ב-FEATURED_DSO_CATALOG — מעדכנים רק birthJD וגודל אם צריך
    if (dsoByNormId[normId]) {
      const existing = dsoByNormId[normId];
      if (g.birthJD > 0) existing.birthJD = g.birthJD;
      if (majDeg * 0.5 > existing.dsoData.angRadiusDeg) {
        existing.dsoData.angRadiusDeg = majDeg * 0.5;
      }
      return;
    }

    // מונע כפילות אם יש עצם כמעט זהה (פחות מ-0.12°) שכבר רשום (כגון כינויי משנה)
    const cosDup = Math.cos(0.12 * DEG_TO_RAD);
    for (let i = 0; i < dsoObjectsList.length; i++) {
      if (dsoObjectsList[i].dir.dot(centerDir) >= cosDup) {
        if (g.birthJD > 0 && !dsoObjectsList[i].birthJD) dsoObjectsList[i].birthJD = g.birthJD;
        return;
      }
    }

    const eqVec = centerDir.clone().applyAxisAngle(xAxis, epsJ2000);
    const decDeg = Math.asin(Math.max(-1, Math.min(1, eqVec.y))) * RAD_TO_DEG;
    const raDeg = ((Math.atan2(-eqVec.z, eqVec.x) * RAD_TO_DEG) % 360 + 360) % 360;

    // הערכת בהירות ממוצעת לתעדוף חשיפה הדרגתית (עצמים רחבים/בהירים נחשפים מוקדם יותר)
    const estMag = typeof meta.mag === "number"
      ? meta.mag
      : Math.max(5.5, Math.min(13.2, (g.maxB - 2.6) - Math.min(3.0, Math.log2(Math.max(1, majDeg * 4.0)) * 0.85)));

    addDsoMeshToSky({
      normId,
      id: meta.id,
      heb: meta.heb || "",
      eng: meta.eng || meta.id,
      type: meta.type || "nebula",
      ra: raDeg,
      dec: decDeg,
      mag: estMag,
      maj: Math.max(0.5, majDeg * 60),
      min: Math.max(0.5, minDeg * 60),
      pa: 0,
      dist: meta.dist || "",
      con: meta.con || "",
      birthJD: g.birthJD,
      featured: Boolean(meta.featured)
    }, parentRadius, celNorthDir, false);
  });
}

function initDeepSkyAndMeteors3D(parentGroup, radius) {
  if (!parentGroup || milkyWayMesh) return;

  // 1. שביל החלב — שיידר מדויק לפי הקואורדינטות הגלקטיות (קשת, ברבור, בקע האבק הגדול וענני מגלן)
  const gCenter = raDecJ2000ToZodiacDir(266.405, -28.936);
  const gNorth = raDecJ2000ToZodiacDir(192.85948, 27.12825);
  const gL90 = gNorth.clone().cross(gCenter).normalize();

  const mwGeo = new THREE.SphereGeometry(radius * 0.99, 64, 40);
  milkyWayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uGalCenter: { value: gCenter },
      uGalNorth: { value: gNorth },
      uGalL90: { value: gL90 },
      uLocalUp: { value: new THREE.Vector3(0, 1, 0) },
      uIsGround: { value: 0.0 },
      uGroundMask: { value: 1.0 },
      uOpacity: { value: 0.35 },
      uRefractActive: (typeof SKY_REFRACTION_UNIFORMS !== "undefined") ? SKY_REFRACTION_UNIFORMS.uSkyRefractActive : { value: 0.0 }
    },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uGalCenter;
      uniform vec3 uGalNorth;
      uniform vec3 uGalL90;
      uniform vec3 uLocalUp;
      uniform float uIsGround;
      uniform float uGroundMask;
      uniform float uOpacity;
      uniform float uRefractActive;
      varying vec3 vLocalDir;
      ${typeof GLSL_SKY_REFRACT_FUNCS !== "undefined" ? GLSL_SKY_REFRACT_FUNCS : "vec3 skyUnrefractDir(vec3 d, vec3 up) { return d; }"}

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0.0,0.0,0.0));
        float n100 = hash31(i + vec3(1.0,0.0,0.0));
        float n010 = hash31(i + vec3(0.0,1.0,0.0));
        float n110 = hash31(i + vec3(1.0,1.0,0.0));
        float n001 = hash31(i + vec3(0.0,0.0,1.0));
        float n101 = hash31(i + vec3(1.0,0.0,1.0));
        float n011 = hash31(i + vec3(0.0,1.0,1.0));
        float n111 = hash31(i + vec3(1.0,1.0,1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
      }
      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(11.3, 7.1, 5.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        #include <logdepthbuf_fragment>
        if (uOpacity <= 0.005) discard;
        vec3 d = normalize(vLocalDir);

        float horizonFade = 1.0;
        if (uIsGround > 0.5) {
          vec3 upN = normalize(uLocalUp);
          if (uGroundMask > 0.5) {
            float sinAlt = dot(d, upN);
            if (sinAlt < -0.02) discard;
            horizonFade = smoothstep(-0.01, 0.16, sinAlt);
          }
          if (uRefractActive > 0.5) {
            d = skyUnrefractDir(d, upN);
          }
        }

        float gx = dot(d, uGalCenter);
        float gy = dot(d, uGalL90);
        float gz = dot(d, uGalNorth);
        vec3 gDir = vec3(gx, gy, gz);

        float b = asin(clamp(gz, -1.0, 1.0));
        float l = atan(gy, gx);

        // רצועת שביל החלב (רחבה ובהירה יותר לכיוון מרכז הגלקסיה בקשת, עדינה יותר בכיוון אוריגה)
        float centerFactor = 0.5 + 0.5 * cos(l);
        float bandWidth = mix(0.11, 0.22, pow(centerFactor, 1.3));
        float band = exp(-(b * b) / (2.0 * bandWidth * bandWidth));

        // הבליטה המרכזית בקשת + ענן הכוכבים בברבור (ליד דנב) + קארינה
        float bulge = exp(-((l * l) / 0.26 + (b * b) / 0.045)) * 0.95;
        float cygnus = exp(-(pow(l - 1.32, 2.0) / 0.14 + (b * b) / 0.018)) * 0.45;
        float carina = exp(-(pow(l + 1.28, 2.0) / 0.12 + (b * b) / 0.016)) * 0.40;

        // מרקם ענני כוכבים + הבקע האפל הגדול (Great Rift)
        float clouds = fbm3(gDir * 6.5);
        float fineDust = fbm3(gDir * 16.0 + vec3(3.1));
        float riftMask = smoothstep(-0.5, 0.1, l) * (1.0 - smoothstep(1.35, 1.85, l));
        float riftCore = exp(-pow((b - 0.018 - (clouds - 0.5) * 0.07) / 0.045, 2.0));
        float dustAbsorb = clamp(riftMask * riftCore * (0.45 + 0.65 * fineDust), 0.0, 0.78);

        // העננים המגלניים (LMC / SMC — לשמי חצי הכדור הדרומי)
        float lmc = exp(-(pow(l + 1.39, 2.0) + pow(b + 0.57, 2.0)) / 0.0055) * 0.52;
        float smc = exp(-(pow(l + 0.99, 2.0) + pow(b + 0.77, 2.0)) / 0.0022) * 0.36;

        float rawGlow = (band * (0.36 + 0.64 * centerFactor) + bulge + cygnus + carina) * (0.58 + 0.78 * clouds);
        rawGlow = rawGlow * (1.0 - dustAbsorb) + (lmc + smc) * (0.7 + 0.5 * fineDust);

        vec3 warmCore = vec3(0.86, 0.78, 0.68);
        vec3 coolArms = vec3(0.56, 0.68, 0.90);
        vec3 col = mix(coolArms, warmCore, clamp(bulge * 1.2 + centerFactor * 0.32, 0.0, 1.0));
        col += vec3(0.42, 0.14, 0.22) * cygnus * fineDust * 0.38; // נגיעת H-alpha עדינה בברבור

        float finalAlpha = clamp(rawGlow * uOpacity * horizonFade * 0.52, 0.0, 0.55);
        gl_FragColor = vec4(col * finalAlpha, finalAlpha);
      }
    `
  });

  milkyWayMesh = new THREE.Mesh(mwGeo, milkyWayMat);
  milkyWayMesh.renderOrder = -2;
  milkyWayMesh.frustumCulled = false;
  milkyWayMesh.visible = showMilkyWayLayer;
  parentGroup.add(milkyWayMesh);

  // 2. שכבת גלקסיות, ערפיליות וצבירי כוכבים (DSO)
  dsoGroup3D = new THREE.Group();
  dsoGroup3D.visible = showDeepSkyLayer;
  parentGroup.add(dsoGroup3D);
  if (typeof window !== "undefined" && window.StellariumDsoTextures && typeof window.StellariumDsoTextures.createLayer === "function") {
    dsoPhotoLayer3D = window.StellariumDsoTextures.createLayer(parentGroup, radius, raDecJ2000ToZodiacDir);
    dsoPhotoLayer3D.setVisible(showDeepSkyLayer);
  }

  const celNorthDir = raDecJ2000ToZodiacDir(0, 90);
  FEATURED_DSO_CATALOG.forEach(item => {
    addDsoMeshToSky(item, radius, celNorthDir, true);
  });

  // רישום כל 646 העצמים הייחודיים מ-674 צילומי האסטרו-צילום (תוויות + ריחוף + לחיצה + זום)
  registerStellariumPhotoCatalogEntries(radius, celNorthDir);

  // העשרה ברקע של 110 עצמי מסייה (בהירות מדויקת, קבוצת כוכבים וסוג) — מקומי עם גיבוי CDN
  (typeof fetchJsonLocalFirst === "function"
    ? fetchJsonLocalFirst("./stars/messier.json", "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/messier.json")
    : fetch("https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/messier.json").then(r => r.json()))
    .then(data => {
      if (!data || !Array.isArray(data.features)) return;
      data.features.forEach(f => {
        const desig = String(f.properties?.desig || f.id || "").toUpperCase().replace(/\s+/g, "");
        if (!desig) return;

        const [ra, dec] = f.geometry.coordinates;
        const tRaw = String(f.properties?.type || "").toLowerCase();
        let type = "open";
        if (tRaw === "g" || tRaw === "s" || tRaw === "e" || tRaw === "i") type = "galaxy";
        else if (tRaw === "gc") type = "globular";
        else if (tRaw === "pn" || tRaw === "snr") type = "planetary";
        else if (tRaw === "en" || tRaw === "rn" || tRaw === "bn" || tRaw === "dn") type = "nebula";

        let maj = 10, min = 8;
        if (f.properties?.dim) {
          const parts = String(f.properties.dim).split(/[x×]/i).map(parseFloat).filter(n => !isNaN(n) && n > 0);
          if (parts.length >= 1) { maj = parts[0]; min = parts[1] || parts[0]; }
        }
        const exactMag = typeof f.properties?.mag === "number" ? f.properties.mag : 8.5;

        if (dsoByNormId[desig]) {
          const ex = dsoByNormId[desig];
          if (!ex.isFeatured) {
            ex.mag = exactMag;
            ex.dsoData.type = type;
            ex.dsoData.typeLabel = getDsoTypeLabel(type);
          }
          if (!ex.dsoData.con && f.properties?.con) ex.dsoData.con = f.properties.con;
          if (f.properties?.name && ex.dsoData.eng === `Messier ${desig.slice(1)}`) {
            ex.dsoData.eng = f.properties.name;
          }
          return;
        }

        const famous = FAMOUS_DSO_META[desig];
        addDsoMeshToSky({
          normId: desig,
          id: desig,
          heb: famous ? famous.heb : "",
          eng: famous ? famous.eng : (f.properties?.name || desig),
          type: famous ? famous.type : type,
          ra,
          dec,
          mag: exactMag,
          maj,
          min,
          pa: 0,
          dist: "",
          con: f.properties?.con || ""
        }, radius, celNorthDir, true);
      });
    })
    .catch(() => {});

  // 3. מוקדי הקרנה למטרות מטאורים (Radiants בצבע תכלת-ניאון) + מטאורים חיים
  meteorRadiantsGroup3D = new THREE.Group();
  meteorRadiantsGroup3D.visible = false;
  parentGroup.add(meteorRadiantsGroup3D);

  const radTex = createMeteorRadiantTexture();
  const activeMeteorCatalog = (typeof window !== "undefined" && window.StellariumMeteors && Array.isArray(window.StellariumMeteors.SHOWERS))
    ? window.StellariumMeteors.SHOWERS
    : METEOR_SHOWERS_CATALOG;
  activeMeteorCatalog.forEach(sh => {
    const dir = raDecJ2000ToZodiacDir(sh.ra, sh.dec);
    const mat = new THREE.SpriteMaterial({
      map: radTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(dir).multiplyScalar(radius * 0.95);
    sprite.renderOrder = 2;
    sprite.visible = false;
    meteorRadiantsGroup3D.add(sprite);

    meteorRadiantObjects.push({
      dir,
      mag: 0.5,
      name: `☄️ ${sh.heb} (${sh.eng})`,
      shortLabel: `${sh.heb} (${sh.id})`,
      raDeg: sh.ra,
      decDeg: sh.dec,
      isMeteorRadiant: true,
      meteorData: sh,
      sprite,
      mat,
      isActiveNow: false,
      skyRadius: radius * 0.95
    });
  });

  // בריכת מטאורים חיים (כוכבים נופלים בזמן אמת מהרדיאנטים הפעילים)
  meteorStreaksGroup3D = new THREE.Group();
  meteorStreaksGroup3D.visible = false;
  parentGroup.add(meteorStreaksGroup3D);

  for (let i = 0; i < 6; i++) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(6);
    const cols = new Float32Array([1.0, 1.0, 1.0, 0.1, 0.65, 0.85]);
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    if (typeof attachSkyRefractionToMaterial === "function") attachSkyRefractionToMaterial(mat, "meteorStreak");
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    line.frustumCulled = false;
    line.renderOrder = 3;
    meteorStreaksGroup3D.add(line);
    meteorStreakPool.push({
      line, geo, mat,
      active: false,
      age: 0, duration: 0.5,
      radDir: new THREE.Vector3(),
      tangentDir: new THREE.Vector3(),
      startAngle: 0.3,
      speedRad: 0.45,
      skyRadius: radius * 0.94
    });
  }
}

function clearDsoLabelsCanvas() {
  if (dsoLabelsCtx && dsoLabelsCanvas) {
    dsoLabelsCtx.clearRect(0, 0, dsoLabelsCanvas.width, dsoLabelsCanvas.height);
  }
}

function ensureDsoLabelsCanvas() {
  if (dsoLabelsCanvas && dsoLabelsCtx) return dsoLabelsCanvas;
  const host = document.getElementById("containerSolar");
  if (!host) return null;

  const canvas = document.createElement("canvas");
  canvas.id = "dsoLabelsOverlayCanvas";
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:15;";
  host.appendChild(canvas);
  dsoLabelsCanvas = canvas;
  dsoLabelsCtx = canvas.getContext("2d");
  return canvas;
}

function setMilkyWayVisible(v) {
  showMilkyWayLayer = Boolean(v);
  if (milkyWayMesh) milkyWayMesh.visible = showMilkyWayLayer;
}

function setDeepSkyVisible(v) {
  showDeepSkyLayer = Boolean(v);
  if (dsoGroup3D) dsoGroup3D.visible = showDeepSkyLayer;
  if (dsoPhotoLayer3D) dsoPhotoLayer3D.setVisible(showDeepSkyLayer);
  if (!showDeepSkyLayer) clearDsoLabelsCanvas();
}

function setMeteorShowersVisible(v) {
  showMeteorShowersLayer = Boolean(v);
  if (!showMeteorShowersLayer) {
    if (meteorRadiantsGroup3D) meteorRadiantsGroup3D.visible = false;
    if (meteorStreaksGroup3D) meteorStreaksGroup3D.visible = false;
  }
}

function setDsoLabelsVisible(v) {
  showDsoLabelsLayer = Boolean(v);
  if (!showDsoLabelsLayer) clearDsoLabelsCanvas();
}

function resetDeepSkyForSpaceMode() {
  if (milkyWayMat) {
    milkyWayMat.uniforms.uIsGround.value = 0.0;
    milkyWayMat.uniforms.uOpacity.value = 0.35;
  }
  if (milkyWayMesh) milkyWayMesh.visible = showMilkyWayLayer;
  if (dsoGroup3D) dsoGroup3D.visible = false;
  if (meteorRadiantsGroup3D) meteorRadiantsGroup3D.visible = false;
  if (meteorStreaksGroup3D) meteorStreaksGroup3D.visible = false;
  if (dsoPhotoLayer3D) dsoPhotoLayer3D.setVisible(false);
  clearDsoLabelsCanvas();
}

function updateDeepSkyAndMeteors3D(effectiveDaylight, fovNow, worldUp, moonSkyGlow = 0.0) {
  if (!milkyWayMat || !threeZodiacGroup) return;

  const gndOn = (typeof showGroundHorizon === "undefined") ? true : showGroundHorizon;
  const atmoOn = (typeof showAtmosphere === "undefined") ? true : showAtmosphere;
  const bortleF = (typeof getBortleSkyGlowFactor === "function") ? getBortleSkyGlowFactor() : 0.35;

  const nightFactor = Math.max(0, Math.min(1, 1.0 - effectiveDaylight * 1.45));
  const mwContrast = atmoOn ? Math.max(0.18, 1.0 - bortleF * 0.72 - moonSkyGlow * 0.42) : 1.0;
  const invZQuat = threeZodiacGroup.quaternion.clone().invert();
  const localUp = worldUp.clone().applyQuaternion(invZQuat).normalize();
  const activeTz = getLocationTimezone(activeLocationKey, activeDate);
  const { jd: currentJd } = getUtcJulianData(activeDate, activeMinuteOfDay, activeTz);

  lastDeepSkyNightFactor = nightFactor;
  lastDeepSkyLocalUp.copy(localUp);
  lastDeepSkyFov = fovNow;
  lastDeepSkyJd = currentJd;

  // 1. עדכון שביל החלב (מגיב לזיהום אור ולאור ירח!)
  if (milkyWayMesh) {
    milkyWayMesh.visible = showMilkyWayLayer && nightFactor > 0.02;
    milkyWayMat.uniforms.uIsGround.value = 1.0;
    if (milkyWayMat.uniforms.uGroundMask) milkyWayMat.uniforms.uGroundMask.value = gndOn ? 1.0 : 0.0;
    milkyWayMat.uniforms.uLocalUp.value.copy(localUp);
    milkyWayMat.uniforms.uOpacity.value = nightFactor * 0.88 * mwContrast;
  }
  if (typeof updateConstellationExtras3D === "function") {
    updateConstellationExtras3D(nightFactor, localUp);
  }

  // 2. עדכון שכבת 674 צילומי האסטרו-צילום האמיתיים של סטלריום
  if (dsoPhotoLayer3D && threeCamera) {
    const camFwdWorld = new THREE.Vector3();
    threeCamera.getWorldDirection(camFwdWorld);
    const localCamFwd = camFwdWorld.applyQuaternion(invZQuat).normalize();
    dsoPhotoLayer3D.update(localUp, localCamFwd, fovNow, nightFactor, currentJd, showDeepSkyLayer);
  }

  // 2ב. עדכון כל ~650 עצמי ה-DSO ללחיצה וגיבוי פרוצדורלי כשאין צילום אמיתי טעון
  if (dsoGroup3D) {
    const showNow = showDeepSkyLayer && nightFactor > 0.04;
    dsoGroup3D.visible = showNow;
    if (showNow) {
      const zoomBoost = Math.min(1.0, Math.max(0, Math.log2(60 / Math.max(0.05, fovNow)) / 5.0));
      const invFov = 1.0 / Math.max(0.001, fovNow);
      for (let i = 0; i < dsoObjectsList.length; i++) {
        const dso = dsoObjectsList[i];
        if (dso.birthJD > 0 && currentJd > 0 && currentJd < dso.birthJD) {
          if (dso.mesh) dso.mesh.visible = false;
          dso.pickableNow = false;
          continue;
        }
        const sinAlt = dso.dir.dot(localUp);
        if (gndOn && sinAlt < -0.032) {
          if (dso.mesh) dso.mesh.visible = false;
          dso.pickableNow = false;
          continue;
        }
        const horizonFade = gndOn ? Math.min(1, Math.max(0, (sinAlt + 0.01) / 0.14)) : 1.0;
        const magCutoff = 6.2 + zoomBoost * 7.8;
        const magVis = Math.max(0, Math.min(1, (magCutoff - dso.mag) / 2.6));
        const fovZoomT = Math.max(0, Math.min(1, Math.log2(60 / Math.max(1.2, fovNow)) / 4.2));
        const op = nightFactor * horizonFade * magVis * (0.10 + 0.62 * Math.pow(fovZoomT, 0.90));
        const screenFrac = (dso.dsoData.angRadiusDeg * 2.0) * invFov;
        const hasRealPhoto = Boolean(dsoPhotoLayer3D && dsoPhotoLayer3D.isTileLoadedNear(dso.dir));
        dso.pickableNow = op > 0.04 || hasRealPhoto || screenFrac >= 0.012;
        if (dso.mesh && dso.mat) {
          dso.mesh.visible = !hasRealPhoto && op > 0.015;
          dso.mat.opacity = op;
        }
      }
    }
  }

  // 3. עדכון 44 מוקדי מטרות המטאורים לפי אורך השמש האקליפטי + תנועת רדיאנט יומית
  const dateKey = `${activeDate.getFullYear()}-${activeDate.getMonth()}-${activeDate.getDate()}`;
  const doy = getDayOfYear(activeDate);

  if (meteorRadiantsGroup3D) {
    const showRad = showMeteorShowersLayer && nightFactor > 0.05;
    meteorRadiantsGroup3D.visible = showRad;

    if (dateKey !== lastMeteorDateKey) {
      lastMeteorDateKey = dateKey;
      let antiRaDec = null;
      if (typeof Astronomy !== "undefined") {
        const utcDate = new Date((currentJd - 2440587.5) * 86400000.0);
        const sunVec = Astronomy.GeoVector("Sun", utcDate, false);
        const oppVec = new Astronomy.Vector(-sunVec.x, -sunVec.y, -sunVec.z, sunVec.t);
        const sp = Astronomy.SphereFromVector(oppVec);
        antiRaDec = { ra: sp.lon, dec: sp.lat };
      }

      const smApi = (typeof window !== "undefined") ? window.StellariumMeteors : null;
      const sunLonDeg = smApi ? smApi.getSunEclipticLonDeg(currentJd) : 0;
      const yr = activeDate.getFullYear();

      meteorRadiantObjects.forEach(m => {
        if (smApi && typeof smApi.evaluateShower === "function") {
          const ev = smApi.evaluateShower(m.meteorData, sunLonDeg, yr, antiRaDec);
          m.evalInfo = ev;
          m.isActiveNow = ev.isActive;
          m.raDeg = ev.raDeg;
          m.decDeg = ev.decDeg;
          m.dir.copy(raDecJ2000ToZodiacDir(ev.raDeg, ev.decDeg));
          m.sprite.position.copy(m.dir).multiplyScalar(m.skyRadius);
        } else {
          if (m.meteorData.isAnthelion && antiRaDec) {
            m.dir.copy(raDecJ2000ToZodiacDir(antiRaDec.ra, antiRaDec.dec));
            m.raDeg = antiRaDec.ra;
            m.decDeg = antiRaDec.dec;
            m.sprite.position.copy(m.dir).multiplyScalar(m.skyRadius);
          }
          m.isActiveNow = isDoyActive(doy, m.meteorData.start, m.meteorData.end);
        }
      });
    }

    const activeAboveHorizon = [];
    if (showRad) {
      const spriteWorldScale = Math.max(4, (fovNow / 60) * 68);
      const _radAppDir = new THREE.Vector3();
      meteorRadiantObjects.forEach(m => {
        const appDir = (typeof refractLocalDir === "function") ? refractLocalDir(m.dir, localUp, _radAppDir) : m.dir;
        const sinAlt = appDir.dot(localUp);
        const visible = m.isActiveNow && sinAlt > 0.005;
        m.sprite.visible = visible;
        if (visible) {
          m.sprite.position.copy(appDir).multiplyScalar(m.skyRadius);
          m.sprite.scale.set(spriteWorldScale, spriteWorldScale, 1);
          m.mat.opacity = nightFactor * Math.min(1, sinAlt / 0.12) * 0.88;
          activeAboveHorizon.push(m);
        }
      });
    }

    // 4. אנימציה של מטאורים חיים מהרדיאנטים הפעילים עם צבעי השובל הפיזיקליים שלהם
    if (meteorStreaksGroup3D) {
      meteorStreaksGroup3D.visible = showRad && activeAboveHorizon.length > 0;
      const nowMs = performance.now();
      const dtSec = Math.min(0.1, Math.max(0.001, (nowMs - (lastMeteorAnimMs || nowMs)) / 1000));
      lastMeteorAnimMs = nowMs;

      if (meteorStreaksGroup3D.visible) {
        let totalZhr = 0;
        activeAboveHorizon.forEach(r => {
          totalZhr += Math.max(1, r.evalInfo?.currentZhr || r.meteorData.zhr || 4);
        });
        const spawnProbPerSec = Math.min(1.8, 0.16 + totalZhr * 0.009);

        if (Math.random() < spawnProbPerSec * dtSec) {
          const slot = meteorStreakPool.find(s => !s.active);
          if (slot) {
            let pick = Math.random() * totalZhr;
            let chosen = activeAboveHorizon[0];
            for (let i = 0; i < activeAboveHorizon.length; i++) {
              pick -= Math.max(1, activeAboveHorizon[i].evalInfo?.currentZhr || activeAboveHorizon[i].meteorData.zhr || 4);
              if (pick <= 0) { chosen = activeAboveHorizon[i]; break; }
            }

            const rDir = chosen.dir.clone().normalize();
            const arb = Math.abs(rDir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
            const u = rDir.clone().cross(arb).normalize();
            const v = rDir.clone().cross(u).normalize();
            const phi = Math.random() * Math.PI * 2;
            const tang = u.multiplyScalar(Math.cos(phi)).addScaledVector(v, Math.sin(phi)).normalize();

            const startAng = (12 + Math.random() * 34) * DEG_TO_RAD;
            const testPt = rDir.clone().multiplyScalar(Math.cos(startAng)).addScaledVector(tang, Math.sin(startAng));
            if (testPt.dot(localUp) > 0.06) {
              slot.active = true;
              slot.age = 0;
              slot.duration = 0.32 + Math.random() * 0.42;
              slot.radDir.copy(rDir);
              slot.tangentDir.copy(tang);
              slot.startAngle = startAng;
              slot.speedRad = (0.28 + ((chosen.meteorData.speed || 35) / 75) * 0.35);
              slot.line.visible = true;

              const colArr = slot.geo.attributes.color.array;
              const rgb = (window.StellariumMeteors && typeof window.StellariumMeteors.pickMeteorColorRGB === "function")
                ? window.StellariumMeteors.pickMeteorColorRGB(chosen.meteorData)
                : [0.95, 0.98, 1.0];
              colArr[0] = Math.min(1.0, rgb[0] * 1.05);
              colArr[1] = Math.min(1.0, rgb[1] * 1.05);
              colArr[2] = Math.min(1.0, rgb[2] * 1.05);
              colArr[3] = rgb[0] * 0.22;
              colArr[4] = rgb[1] * 0.55;
              colArr[5] = rgb[2] * 0.78;
              slot.geo.attributes.color.needsUpdate = true;
            }
          }
        }

        meteorStreakPool.forEach(s => {
          if (!s.active) return;
          s.age += dtSec;
          const p = s.age / s.duration;
          if (p >= 1.0) {
            s.active = false;
            s.line.visible = false;
            return;
          }
          const headAng = s.startAngle + s.age * s.speedRad;
          const tailAng = Math.max(s.startAngle, headAng - (0.045 + 0.055 * Math.sin(p * Math.PI)));
          const headVec = s.radDir.clone().multiplyScalar(Math.cos(headAng)).addScaledVector(s.tangentDir, Math.sin(headAng)).multiplyScalar(s.skyRadius);
          const tailVec = s.radDir.clone().multiplyScalar(Math.cos(tailAng)).addScaledVector(s.tangentDir, Math.sin(tailAng)).multiplyScalar(s.skyRadius);

          const arr = s.geo.attributes.position.array;
          arr[0] = headVec.x; arr[1] = headVec.y; arr[2] = headVec.z;
          arr[3] = tailVec.x; arr[4] = tailVec.y; arr[5] = tailVec.z;
          s.geo.attributes.position.needsUpdate = true;
          s.mat.opacity = Math.sin(p * Math.PI) * nightFactor * 0.95;
        });
      }
    }
  }
}

/* =========================================================================
   שכבת תוויות חכמה בסגנון סטלריום (ללא חפיפה + חשיפה הדרגתית לפי זום)
   ========================================================================= */
const DSO_LABEL_STYLES = {
  galaxy:    { stroke: "#fb923c", text: "#fed7aa" },
  nebula:    { stroke: "#f472b6", text: "#fbcfe8" },
  planetary: { stroke: "#2dd4bf", text: "#99f6e4" },
  globular:  { stroke: "#fbbf24", text: "#fef08a" },
  open:      { stroke: "#fde047", text: "#fef9c3" },
  meteor:    { stroke: "#22d3ee", text: "#a5f3fc" },
  planet:        { stroke: "#38bdf8", text: "#7dd3fc" },
  moon:          { stroke: "#a5b4fc", text: "#c7d2fe" },
  star:          { stroke: "#e2e8f0", text: "#e2e8f0" },
  constellation: { stroke: "#93c5fd", text: "#93c5fd" },
  constZodiac:   { stroke: "#fbbf24", text: "#fde68a" },
  chazal:        { stroke: "#fbbf24", text: "#fef08a" }
};

function drawDsoMarkerIcon(ctx, type, x, y, r, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.15;
  if (type === "galaxy") {
    ctx.translate(x, y);
    ctx.rotate(-0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.25, r * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === "nebula") {
    ctx.setLineDash([2.5, 2]);
    ctx.strokeRect(x - r, y - r, r * 2, r * 2);
  } else if (type === "planetary") {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 1.45, y); ctx.lineTo(x - r * 0.85, y);
    ctx.moveTo(x + r * 0.85, y); ctx.lineTo(x + r * 1.45, y);
    ctx.moveTo(x, y - r * 1.45); ctx.lineTo(x, y - r * 0.85);
    ctx.moveTo(x, y + r * 0.85); ctx.lineTo(x, y + r * 1.45);
    ctx.stroke();
  } else if (type === "globular") {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.stroke();
  } else if (type === "meteor") {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7);
      ctx.lineTo(x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55);
      ctx.stroke();
    }
  } else {
    // צביר פתוח — מעגל מקווקו
    ctx.setLineDash([2, 2.2]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

const _dsoProjVec = new THREE.Vector3();
const _dsoCamFwd = new THREE.Vector3();
const _dsoWorldDir = new THREE.Vector3();

function renderDeepSkyLabelsOverlay() {
  const canvas = ensureDsoLabelsCanvas();
  if (!canvas || !dsoLabelsCtx) return;

  const hasPlanetOrStarLabels = (typeof showPlanetLabelsLayer !== "undefined" && showPlanetLabelsLayer)
    || (typeof showStarLabelsLayer !== "undefined" && showStarLabelsLayer);
  const hasOpticalTool = (typeof activeOcularPreset !== "undefined" && activeOcularPreset !== "off")
    || (typeof isAngleRulerMode !== "undefined" && isAngleRulerMode)
    || (typeof showConstellationNames88 !== "undefined" && showConstellationNames88)
    || (typeof showSatellitesLayer !== "undefined" && showSatellitesLayer)
    || (typeof showSolarAnalemma !== "undefined" && showSolarAnalemma)
    || (typeof showChazalSkyLayer !== "undefined" && showChazalSkyLayer);
  const hasDsoLbls = showDsoLabelsLayer && (showDeepSkyLayer || showMeteorShowersLayer) && lastDeepSkyNightFactor > 0.04;

  const active = Boolean(
    isGroundMode &&
    activeView === "horizon" &&
    groundDiveProgress >= 0.92 &&
    (hasDsoLbls || hasPlanetOrStarLabels || hasOpticalTool) &&
    threeCamera &&
    threeRenderer &&
    threeZodiacGroup
  );

  if (!active) {
    clearDsoLabelsCanvas();
    return;
  }

  const dom = threeRenderer.domElement;
  const cssW = dom.clientWidth || window.innerWidth;
  const cssH = dom.clientHeight || window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = dsoLabelsCtx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  threeCamera.updateMatrixWorld();
  const camPos = threeCamera.position;
  const zQuat = threeZodiacGroup.quaternion;
  const invZQuat = zQuat.clone().invert();
  threeCamera.getWorldDirection(_dsoCamFwd);
  const localCamFwd = _dsoCamFwd.clone().applyQuaternion(invZQuat).normalize();
  const localUp = lastDeepSkyLocalUp;
  const fovNow = Math.max(0.001, threeCamera.fov || lastDeepSkyFov || 60);
  const invFov = 1.0 / fovNow;
  const nightFactor = lastDeepSkyNightFactor;
  const currentJd = lastDeepSkyJd;
  const cosViewCone = Math.cos(Math.min(89, fovNow * 0.95 + 3.0) * DEG_TO_RAD);

  // סף חשיפה דינמי לפי זום (במבט רחב ~60° מופיעים רק העצמים המפורסמים ביותר; בזום מתגלים כל 646 הצילומים)
  const zoomSteps = Math.max(0, Math.log2(60 / Math.max(0.08, fovNow)));
  const labelMagLimit = 4.6 + zoomSteps * 1.45;
  const minScreenFrac = fovNow > 32 ? 0.032 : (fovNow > 12 ? 0.017 : 0.009);

  const candidates = [];

  // 0. איסוף תוויות כוכבי לכת, ירחים וכוכבים בהירים (בסגנון סטלריום)
  if (typeof collectBrightStarAndPlanetLabelCandidates === "function") {
    collectBrightStarAndPlanetLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, candidates);
  }
  if (typeof collectAdvancedSkyLabelCandidates === "function") {
    collectAdvancedSkyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, candidates);
  }
  if (typeof collectChazalSkyLabelCandidates === "function") {
    collectChazalSkyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, candidates);
  }

  // 1. איסוף עצמי DSO מועמדים לתווית
  if (hasDsoLbls && showDeepSkyLayer && dsoObjectsList.length) {
    for (let i = 0; i < dsoObjectsList.length; i++) {
      const dso = dsoObjectsList[i];
      const isSelected = (groundSelectedStar === dso);
      if (dso.birthJD > 0 && currentJd > 0 && currentJd < dso.birthJD) continue;

      const _dsoAppLocal = (typeof refractLocalDir === "function") ? refractLocalDir(dso.dir, localUp) : dso.dir;
      const sinAlt = _dsoAppLocal.dot(localUp);
      if (sinAlt < 0.005) continue;
      if (_dsoAppLocal.dot(localCamFwd) < cosViewCone) continue;

      const angDiamDeg = dso.dsoData.angRadiusDeg * 2.0;
      const screenFrac = angDiamDeg * invFov;
      const hasPhoto = Boolean(dsoPhotoLayer3D && dsoPhotoLayer3D.isTileLoadedNear(dso.dir));

      if (!isSelected) {
        if (fovNow > 38) {
          // מבט רחב: רק עצמי דגל בהירים/גדולים כדי לשמור על שמיים נקיים
          if (!(dso.isFeatured && (dso.mag <= 5.6 || angDiamDeg >= 1.25))) continue;
        } else {
          const passMag = dso.mag <= labelMagLimit;
          const passSize = screenFrac >= minScreenFrac;
          if (!passMag && !passSize && !(hasPhoto && screenFrac >= 0.014)) continue;
        }
      }

      _dsoWorldDir.copy(_dsoAppLocal).applyQuaternion(zQuat).normalize();
      _dsoProjVec.copy(camPos).addScaledVector(_dsoWorldDir, 100).project(threeCamera);
      if (_dsoProjVec.z > 1.0 || _dsoProjVec.z < -1.0) continue;

      const sx = (_dsoProjVec.x * 0.5 + 0.5) * cssW;
      const sy = (-_dsoProjVec.y * 0.5 + 0.5) * cssH;
      if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

      const horizonFade = Math.min(1, Math.max(0, sinAlt / 0.14));
      const magBoost = Math.max(0, Math.min(1, (labelMagLimit + 1.0 - dso.mag) / 2.2));
      const sizeBoost = Math.max(0, Math.min(1, (screenFrac - minScreenFrac * 0.6) / 0.03));
      const alpha = isSelected
        ? 0.98
        : Math.min(0.90, nightFactor * horizonFade * Math.max(magBoost, sizeBoost, hasPhoto ? 0.65 : 0) * 0.88);
      if (alpha < 0.08) continue;

      // סדר עדיפות: עצם נבחר > עצמי דגל עם שם עברי > בהירים וגדולים
      const priority = (isSelected ? 1000 : 0)
        + (dso.isFeatured ? 60 : 0)
        + (dso.dsoData.heb ? 18 : 0)
        + (hasPhoto ? 12 : 0)
        + (14.0 - dso.mag) * 3.0
        + Math.min(25, screenFrac * 80);

      candidates.push({
        sx, sy,
        label: dso.shortLabel || dso.dsoData.id,
        type: dso.dsoData.type || "nebula",
        alpha,
        priority,
        isSelected,
        hideIcon: screenFrac > 0.075 && hasPhoto // כשקרובים מאוד לצילום — מסתירים את האייקון ומשאירים רק את השם
      });
    }
  }

  // 2. איסוף מוקדי מטרות מטאורים פעילים מעל האופק
  if (hasDsoLbls && showMeteorShowersLayer && meteorRadiantObjects.length) {
    for (let i = 0; i < meteorRadiantObjects.length; i++) {
      const m = meteorRadiantObjects[i];
      if (!m.isActiveNow || !m.sprite || !m.sprite.visible) continue;
      const isSelected = (groundSelectedStar === m);
      const _metAppLocal = (typeof refractLocalDir === "function") ? refractLocalDir(m.dir, localUp) : m.dir;
      const sinAlt = _metAppLocal.dot(localUp);
      if (sinAlt < 0.01) continue;
      if (_metAppLocal.dot(localCamFwd) < cosViewCone) continue;

      const zhr = m.evalInfo ? m.evalInfo.currentZhr : (m.meteorData.zhr || 4);
      const peakZhr = m.evalInfo ? m.evalInfo.peakZhr : (m.meteorData.zhr || 4);
      if (!isSelected && fovNow > 34 && peakZhr < 10 && zhr < 5 && !m.meteorData.isAnthelion) continue;

      _dsoWorldDir.copy(_metAppLocal).applyQuaternion(zQuat).normalize();
      _dsoProjVec.copy(camPos).addScaledVector(_dsoWorldDir, 100).project(threeCamera);
      if (_dsoProjVec.z > 1.0 || _dsoProjVec.z < -1.0) continue;

      const sx = (_dsoProjVec.x * 0.5 + 0.5) * cssW;
      const sy = (-_dsoProjVec.y * 0.5 + 0.5) * cssH;
      if (sx < 14 || sx > cssW - 14 || sy < 14 || sy > cssH - 14) continue;

      const horizonFade = Math.min(1, Math.max(0, sinAlt / 0.14));
      const alpha = isSelected ? 0.98 : Math.min(0.88, nightFactor * horizonFade * 0.85);
      if (alpha < 0.08) continue;

      candidates.push({
        sx, sy,
        label: `☄️ ${m.shortLabel || m.meteorData.heb}`,
        type: "meteor",
        alpha,
        priority: (isSelected ? 1000 : 0) + 45 + Math.min(35, zhr * 0.6),
        isSelected,
        hideIcon: true // לרדיאנט כבר יש אייקון זוהר ב-3D
      });
    }
  }

  // 3. איסוף תוויות שביטים פעילים, כוכבי לכת ננסיים ואסטרואידים
  if (hasDsoLbls && typeof collectMinorBodyLabelCandidates === "function") {
    collectMinorBodyLabelCandidates(camPos, localUp, localCamFwd, zQuat, cosViewCone, fovNow, nightFactor, cssW, cssH, candidates);
  }

  candidates.sort((a, b) => b.priority - a.priority);

  ctx.font = "600 11.5px 'Assistant', sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";

  const placedBoxes = [];
  const MAX_LABELS = fovNow < 15 ? 36 : 24;
  let drawn = 0;

  for (let i = 0; i < candidates.length && drawn < MAX_LABELS; i++) {
    const c = candidates[i];
    const textW = ctx.measureText(c.label).width;
    const textH = 14;
    const tx = c.sx - 9;
    const ty = c.sy;

    // מניעת חפיפה בין תוויות על המסך
    const pad = 5;
    const x0 = tx - textW - pad;
    const x1 = c.sx + 9 + pad;
    const y0 = ty - textH * 0.5 - pad;
    const y1 = ty + textH * 0.5 + pad;

    let overlaps = false;
    if (!c.isSelected) {
      for (let j = 0; j < placedBoxes.length; j++) {
        const b = placedBoxes[j];
        if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) {
          overlaps = true;
          break;
        }
      }
    }
    if (overlaps) continue;
    placedBoxes.push([x0, y0, x1, y1]);

    const style = DSO_LABEL_STYLES[c.type] || DSO_LABEL_STYLES.nebula;
    ctx.save();
    ctx.globalAlpha = c.alpha;

    if (!c.hideIcon) {
      drawDsoMarkerIcon(ctx, c.type, c.sx, c.sy, c.isSelected ? 6 : 4.5, style.stroke);
    }

    ctx.font = c.isSelected ? "700 12.5px 'Assistant', sans-serif" : "600 11.5px 'Assistant', sans-serif";
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = "rgba(2, 6, 23, 0.88)";
    ctx.strokeText(c.label, tx, ty);
    ctx.fillStyle = c.isSelected ? "#ffffff" : style.text;
    ctx.fillText(c.label, tx, ty);
    ctx.restore();

    drawn++;
  }

  // ציור תוויות חודשי האנלמה, עינית טלסקופ (Oculars) ומד זווית (Ruler)
  if (typeof renderAnalemmaOverlay2D === "function") {
    renderAnalemmaOverlay2D(ctx, cssW, cssH);
  }
  if (typeof renderStellariumToolsOverlay2D === "function") {
    renderStellariumToolsOverlay2D(ctx, cssW, cssH, camPos, fovNow);
  }
}
