/* =========================================================================
   zmanim-export.js — ייצוא לוח זמנים חודשי מעוצב להדפסה / PDF ו-CSV (אקסל)
   • תמיכה מלאה בחודש עברי (כ״ט/ל׳ יום) ובחודש לועזי לכל עיר בעולם
   • מסונכרן לפרופיל הפוסק הפעיל (לוח משולב / הגר״א / מג״א / בעל התניא) ולשיטת האופק
   • כולל פרשת שבוע, הדלקת נרות, חגים ומועדים, מולד, קידוש לבנה, חמץ וספירת העומר
   ========================================================================= */

let zmanimExportUiInitialized = false;

const EXPORT_GREG_MONTHS_HEB = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
];
const EXPORT_DOW_SHORT = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "שבת"];
const EXPORT_DOW_FULL = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

function zexpEscapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function zexpFormatTime(totalMin, withSeconds = false) {
  if (totalMin === null || totalMin === undefined || isNaN(totalMin)) return "—";
  if (withSeconds) {
    return typeof formatZmanTime === "function" ? formatZmanTime(totalMin) : formatTime(totalMin, true);
  }
  // עיגול נקי לדקה הקרובה
  let totMin = Math.round(totalMin);
  totMin = ((totMin % 1440) + 1440) % 1440;
  return `${String(Math.floor(totMin / 60)).padStart(2, "0")}:${String(totMin % 60).padStart(2, "0")}`;
}

function zexpIsLocationInIsrael(locKey, loc) {
  const israelKeys = ["jerusalem", "bneibrak", "modiinilit", "haifa", "beersheba", "safed", "beitar", "tel_aviv", "eilat"];
  if (israelKeys.includes(locKey)) return true;
  if (loc && loc.lat >= 29.4 && loc.lat <= 33.4 && loc.lon >= 34.2 && loc.lon <= 35.9) return true;
  return false;
}

function zexpGetCandleOffsetMinutes(locKey, loc) {
  if (locKey === "jerusalem") return 40;
  if (zexpIsLocationInIsrael(locKey, loc)) return 20;
  return 18;
}

function zexpGetHorizonModeLabel(mode, elevMeters) {
  const extraH = (typeof observerHeightAboveGroundM === "number" && observerHeightAboveGroundM > 0)
    ? ` (+${Math.round(observerHeightAboveGroundM)} מ׳ מעל קרקע)`
    : "";
  const wxTag = (typeof useCustomWeatherRefraction !== "undefined" && useCustomWeatherRefraction)
    ? ` • שבירה ${Number(weatherTempC).toFixed(0)}°C / ${Math.round(weatherPressureHpa)} hPa`
    : "";
  if (mode === "custom" && typeof getCustomHorizonForLoc === "function") {
    const ch = getCustomHorizonForLoc(activeLocationKey);
    const fmtA = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}°`;
    return `אופק מותאם אישית (מזרח ${fmtA(ch.eastDeg)} • מערב ${fmtA(ch.westDeg)})${wxTag}`;
  }
  if (mode === "topo") return `הנץ ושקיעה נראים טופוגרפית — פרופיל הרים${extraH}${wxTag}`;
  if (mode === "elev") return `גובה אסטרונומי (${Math.round((elevMeters || 0) + (typeof observerHeightAboveGroundM === "number" ? observerHeightAboveGroundM : 0))} מ׳)${extraH}${wxTag}`;
  return `אופק מישורי (גובה פני הים)${wxTag}`;
}

function zexpGetProfileMeta(profileKey, mgaMode = "deg") {
  if (profileKey === "combined") {
    return {
      key: "combined",
      title: "לוח משולב (מעלות השמש — גר״א, מג״א וחזו״א)",
      short: "לוח משולב",
      desc: "עלות 19.8°-/16.1°- • משיכיר 11.5°- • ק״ש 19.8°-/16.1°-/גר״א • תפילה מג״א/גר״א • צאת 8.5°-/חזו״א 9.28°-/ר״ת 72 דק׳"
    };
  }
  if (profileKey === "mga") {
    if (mgaMode === "deg") {
      return {
        key: "mga",
        title: "שיטת מג״א (מעלות — 16.1° / 19.8°)",
        short: "מג״א (מעלות)",
        desc: "שעות זמניות לפי מעלות (16.1°- / 19.8°- לחומרא) • משיכיר 11.0°- • צאת 8.5°- / חזו״א 9.28°- / ר״ת 16.1°-"
      };
    }
    if (mgaMode === "min") {
      return {
        key: "mga",
        title: "שיטת מג״א (דקות שוות — 72 / 90 דק׳)",
        short: "מג״א (דקות)",
        desc: "שעות זמניות מ-72 דק׳ לפני הנץ עד 72 דק׳ אחר שקיעה • משיכיר 11.0°- • צאת 8.5°- / חזו״א 9.28°- / ר״ת 72 דק׳"
      };
    }
    return {
      key: "mga",
      title: "שיטת מג״א (מעלות + דקות שוות)",
      short: "מג״א",
      desc: "שעות זמניות מעלות השחר (72 דק׳ / 16.1° / 19.8°) עד צאת הכוכבים • משיכיר 11.0°- • צאת 8.5°- / חזו״א 9.28°- / ר״ת"
    };
  }
  if (profileKey === "baalHatanya") {
    return {
      key: "baalHatanya",
      title: "שיטת בעל התניא (שולחן ערוך הרב)",
      short: "בעל התניא",
      desc: "הנץ ושקיעה אמיתיים (1.583°-) • עלות 16.9°- • משיכיר 10.2°- • צאת הכוכבים 6.0°-"
    };
  }
  return {
    key: "gra",
    title: "שיטת הגר״א",
    short: "הגר״א",
    desc: "שעות זמניות מהנץ עד שקיעה • עלות 16.1°- • משיכיר 11.5°- • צאת 8.5°- / חזו״א 9.28°- / ר״ת 72 דק׳"
  };
}

// איסוף מידע על מולד החודש וחלון קידוש לבנה עבור כותרת הלוח החודשי
function zexpComputeMonthMoladSummary(hYear, hMonth, locKey) {
  if (!window.hebcal || !window.hebcal.HDate || !window.hebcal.Molad) return null;
  try {
    const { HDate, Molad } = window.hebcal;
    const molad = new Molad(hYear, hMonth);
    const dow = molad.getDow();
    const mH = molad.getHour(), mM = molad.getMinutes(), mCh = molad.getChalakim();

    const rcDate = new HDate(1, hMonth, hYear).greg();
    let bestDelta = 0;
    for (const d of [0, -1, 1, -2, 2, -3, 3]) {
      if (((rcDate.getDay() + d) % 7 + 7) % 7 === dow) { bestDelta = d; break; }
    }
    const moladJmtDate = new Date(rcDate.getFullYear(), rcDate.getMonth(), rcDate.getDate() + bestDelta);
    const jmtMinutes = mH * 60 + mM + (mCh / 18);
    const moladUtcMs = Date.UTC(moladJmtDate.getFullYear(), moladJmtDate.getMonth(), moladJmtDate.getDate(), 0, 0, 0) + (jmtMinutes - 141) * 60000;

    const fmtLocDt = (utcMs) => {
      if (typeof utcMsToLocationDateAndMin === "function") {
        const res = utcMsToLocationDateAndMin(utcMs, locKey);
        const hStr = new HDate(res.date).renderGematriya(true);
        const gStr = `${String(res.date.getDate()).padStart(2, "0")}/${String(res.date.getMonth() + 1).padStart(2, "0")}`;
        return `${hStr} (${gStr}) ${zexpFormatTime(res.minuteOfDay, false)}`;
      }
      return "";
    };

    const mHebStr = new HDate(moladJmtDate).renderGematriya(true);
    const mGregStr = `${String(moladJmtDate.getDate()).padStart(2, "0")}/${String(moladJmtDate.getMonth() + 1).padStart(2, "0")}`;
    const halachicStr = `יום ${EXPORT_DOW_FULL[dow]}, ${mHebStr} (${mGregStr}), ${String(mH).padStart(2, "0")}:${String(mM).padStart(2, "0")} ו-${mCh} חלקים`;

    let astroStr = "";
    if (typeof findAstronomicalNewMoon === "function") {
      const astroMs = findAstronomicalNewMoon(moladUtcMs);
      astroStr = fmtLocDt(astroMs);
    }

    const klStart3 = fmtLocDt(moladUtcMs + 3 * 86400000);
    const klStart7 = fmtLocDt(moladUtcMs + 7 * 86400000);
    const klEnd = fmtLocDt(moladUtcMs + 14.76529 * 86400000);

    return { halachicStr, astroStr, klStart3, klStart7, klEnd };
  } catch (e) {
    return null;
  }
}

// בניית נתוני הלוח החודשי המלאים (עברי או לועזי)
function buildMonthlyZmanimDataset(calendarType = "hebrew", withSeconds = false) {
  const locKey = activeLocationKey;
  const loc = LOCATIONS[locKey] || LOCATIONS.jerusalem;
  const profileKey = (typeof activeZmanimProfile === "string") ? activeZmanimProfile : "gra";
  const mgaMode = (typeof activeMgaCalcMode === "string") ? activeMgaCalcMode : "deg";
  const profile = zexpGetProfileMeta(profileKey, mgaMode);
  const hMode = (typeof horizonCalcMode === "string") ? horizonCalcMode : "sea";
  const isIsrael = zexpIsLocationInIsrael(locKey, loc);
  const candleOffset = zexpGetCandleOffsetMinutes(locKey, loc);

  const hasHebcal = Boolean(window.hebcal && window.hebcal.HDate && window.hebcal.HebrewCalendar);
  const effectiveCalType = (calendarType === "hebrew" && hasHebcal) ? "hebrew" : "gregorian";

  let dates = [];
  let monthTitle = "";
  let fileSlug = "";
  let moladSummary = null;
  let refHebYear = activeDate.getFullYear() + 3760;
  let refHebMonth = 1;

  if (effectiveCalType === "hebrew") {
    const { HDate, gematriya } = window.hebcal;
    const curHd = new HDate(activeDate);
    const hYear = curHd.getFullYear();
    const hMonth = curHd.getMonth();
    refHebYear = hYear;
    refHebMonth = hMonth;
    const daysCount = HDate.daysInMonth(hMonth, hYear);
    const mList = (typeof HEB_MONTHS_LEAP !== "undefined" && typeof HEB_MONTHS_REGULAR !== "undefined")
      ? (HDate.isLeapYear(hYear) ? HEB_MONTHS_LEAP : HEB_MONTHS_REGULAR)
      : [];
    const mObj = mList.find(x => x.id === hMonth);
    const hebMonthName = mObj ? mObj.name : curHd.getMonthName();
    const hebYearStr = typeof gematriya === "function" ? gematriya(hYear) : String(hYear);

    for (let d = 1; d <= daysCount; d++) {
      const hd = new HDate(d, hMonth, hYear);
      const g = hd.greg();
      dates.push({
        date: new Date(g.getFullYear(), g.getMonth(), g.getDate()),
        hd
      });
    }
    const gFirst = dates[0].date;
    const gLast = dates[dates.length - 1].date;
    const gSpan = (gFirst.getMonth() === gLast.getMonth())
      ? `${EXPORT_GREG_MONTHS_HEB[gFirst.getMonth()]} ${gFirst.getFullYear()}`
      : `${EXPORT_GREG_MONTHS_HEB[gFirst.getMonth()]}–${EXPORT_GREG_MONTHS_HEB[gLast.getMonth()]} ${gLast.getFullYear()}`;
    monthTitle = `חודש ${hebMonthName} ${hebYearStr} (${gSpan})`;
    fileSlug = `zmanim-${locKey}-${hYear}-${String(hMonth).padStart(2, "0")}`;
    moladSummary = zexpComputeMonthMoladSummary(hYear, hMonth, locKey);
  } else {
    const gYear = activeDate.getFullYear();
    const gMonth = activeDate.getMonth();
    const daysCount = new Date(gYear, gMonth + 1, 0).getDate();
    for (let d = 1; d <= daysCount; d++) {
      const dt = new Date(gYear, gMonth, d);
      const hd = hasHebcal ? new window.hebcal.HDate(dt) : null;
      dates.push({ date: dt, hd });
    }
    if (hasHebcal) {
      const midHd = dates[Math.floor(dates.length / 2)].hd;
      refHebYear = midHd.getFullYear();
      refHebMonth = midHd.getMonth();
      moladSummary = zexpComputeMonthMoladSummary(refHebYear, refHebMonth, locKey);
    }
    monthTitle = `${EXPORT_GREG_MONTHS_HEB[gMonth]} ${gYear}`;
    fileSlug = `zmanim-${locKey}-${gYear}-${String(gMonth + 1).padStart(2, "0")}`;
  }

  // איסוף מפה מהירה של פרשיות שבוע לטווח החודש
  const sedraByDateKey = new Map();
  if (hasHebcal && dates.length > 0) {
    try {
      const sedraEvents = window.hebcal.HebrewCalendar.calendar({
        start: dates[0].date,
        end: dates[dates.length - 1].date,
        sedrot: true,
        il: isIsrael,
        noHolidays: true
      }) || [];
      sedraEvents.forEach(ev => {
        const g = ev.getDate().greg();
        const k = `${g.getFullYear()}-${g.getMonth()}-${g.getDate()}`;
        sedraByDateKey.set(k, ev.render("he-x-NoNikud"));
      });
    } catch (e) {}
  }

  // הגדרת העמודות בהתאם לפרופיל הפוסק
  let columns;
  if (profileKey === "combined") {
    columns = [
      { key: "alot1",     label: "עלות 19.8°" },
      { key: "alot2",     label: "עלות 16.1°" },
      { key: "misheyakir",label: "משיכיר" },
      { key: "sunrise",   label: "הנץ" },
      { key: "shema0",    label: "ק״ש 19.8°" },
      { key: "shema1",    label: "ק״ש 16.1°" },
      { key: "shema2",    label: "ק״ש גר״א" },
      { key: "tefillah1", label: "תפילה מג״א" },
      { key: "tefillah2", label: "תפילה גר״א" },
      { key: "chatzot",   label: "חצות" },
      { key: "minchaG",   label: "מנחה ג׳" },
      { key: "plag",      label: "פלג" },
      { key: "candles",   label: `נרות (${candleOffset}')` },
      { key: "sunset",    label: "שקיעה" },
      { key: "tzait",     label: "צאת 8.5°" },
      { key: "tzaitCI",   label: "חזו״א" },
      { key: "tzaitRT",   label: "ר״ת 72" }
    ];
  } else if (profileKey === "mga") {
    if (mgaMode === "deg") {
      columns = [
        { key: "alot1",     label: "עלות (19.8°)" },
        { key: "alot",      label: "עלות (16.1°)" },
        { key: "misheyakir",label: "משיכיר" },
        { key: "sunrise",   label: "הנץ החמה" },
        { key: "shema1",    label: "ק״ש (19.8°)" },
        { key: "shema2",    label: "ק״ש (16.1°)" },
        { key: "tefillah",  label: "תפילה (16.1°)" },
        { key: "chatzot",   label: "חצות" },
        { key: "minchaG",   label: "מנחה גדולה" },
        { key: "plag",      label: "פלג המנחה" },
        { key: "candles",   label: `נרות (${candleOffset}')` },
        { key: "sunset",    label: "שקיעה" },
        { key: "tzait",     label: "צאת (8.5°)" },
        { key: "tzaitCI",   label: "חזו״א (9.28°)" },
        { key: "tzaitRT",   label: "ר״ת (16.1°)" }
      ];
    } else if (mgaMode === "min") {
      columns = [
        { key: "alot1",     label: "עלות (90)" },
        { key: "alot",      label: "עלות (72)" },
        { key: "misheyakir",label: "משיכיר" },
        { key: "sunrise",   label: "הנץ החמה" },
        { key: "shema1",    label: "ק״ש (72)" },
        { key: "tefillah",  label: "תפילה (72)" },
        { key: "chatzot",   label: "חצות" },
        { key: "minchaG",   label: "מנחה גדולה" },
        { key: "plag",      label: "פלג המנחה" },
        { key: "candles",   label: `נרות (${candleOffset}')` },
        { key: "sunset",    label: "שקיעה" },
        { key: "tzait",     label: "צאת (8.5°)" },
        { key: "tzaitCI",   label: "חזו״א (9.28°)" },
        { key: "tzaitRT",   label: "ר״ת (72)" }
      ];
    } else {
      columns = [
        { key: "alot",      label: "עלות (72)" },
        { key: "alotDeg",   label: "עלות (16.1°)" },
        { key: "misheyakir",label: "משיכיר" },
        { key: "sunrise",   label: "הנץ החמה" },
        { key: "shema1",    label: "ק״ש (72)" },
        { key: "shema2",    label: "ק״ש (16.1°)" },
        { key: "tefillah",  label: "תפילה (72)" },
        { key: "chatzot",   label: "חצות" },
        { key: "minchaG",   label: "מנחה גדולה" },
        { key: "plag",      label: "פלג המנחה" },
        { key: "candles",   label: `נרות (${candleOffset}')` },
        { key: "sunset",    label: "שקיעה" },
        { key: "tzait",     label: "צאת (8.5°)" },
        { key: "tzaitCI",   label: "חזו״א (9.28°)" },
        { key: "tzaitRT",   label: "ר״ת (72)" }
      ];
    }
  } else if (profileKey === "baalHatanya") {
    columns = [
      { key: "alot",      label: "עלות (16.9°)" },
      { key: "misheyakir",label: "משיכיר" },
      { key: "sunrise",   label: "הנץ האמיתי" },
      { key: "shema1",    label: "ק״ש (ב״ה)" },
      { key: "tefillah",  label: "תפילה (ב״ה)" },
      { key: "chatzot",   label: "חצות" },
      { key: "minchaG",   label: "מנחה גדולה" },
      { key: "plag",      label: "פלג המנחה" },
      { key: "candles",   label: `נרות (${candleOffset}')` },
      { key: "sunset",    label: "שקיעה אמיתית" },
      { key: "tzait",     label: "צאת (6°)" },
      { key: "tzaitRT",   label: "צאת שבת (8.5°)" }
    ];
  } else {
    columns = [
      { key: "alot",      label: "עלות (16.1°)" },
      { key: "misheyakir",label: "משיכיר" },
      { key: "sunrise",   label: "הנץ החמה" },
      { key: "shema1",    label: "ק״ש (מג״א)" },
      { key: "shema2",    label: "ק״ש (גר״א)" },
      { key: "tefillah",  label: "תפילה (גר״א)" },
      { key: "chatzot",   label: "חצות" },
      { key: "minchaG",   label: "מנחה גדולה" },
      { key: "plag",      label: "פלג המנחה" },
      { key: "candles",   label: `נרות (${candleOffset}')` },
      { key: "sunset",    label: "שקיעה" },
      { key: "tzait",     label: "צאת (8.5°)" },
      { key: "tzaitCI",   label: "חזו״א (9.28°)" },
      { key: "tzaitRT",   label: "ר״ת (72)" }
    ];
  }

  let erevPesachSummary = null;
  const rows = [];

  for (let i = 0; i < dates.length; i++) {
    const { date, hd } = dates[i];
    const tz = getLocationTimezone(locKey, date);
    const z = getCachedDailySolarZmanim(locKey, loc, date, tz, hMode);
    const dow = date.getDay();
    const isShabbat = (dow === 6);
    const isFriday = (dow === 5);

    const dKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const parasha = sedraByDateKey.get(dKey) || "";

    let holidayLabels = [];
    let isRoshChodesh = false;
    let isYomTov = false;
    let isErevYomTov = false;
    let isErevPesach = false;
    let omerDay = 0;

    if (hasHebcal && hd) {
      const hM = hd.getMonth(), hD = hd.getDate();
      isErevPesach = (hM === 1 && hD === 14);
      if (typeof getOmerDayForHebDate === "function") {
        omerDay = getOmerDayForHebDate(hM, hD);
      }

      const evs = window.hebcal.HebrewCalendar.getHolidaysOnDate(hd, isIsrael) || [];
      evs.forEach(ev => {
        const desc = typeof ev.getDesc === "function" ? ev.getDesc() : "";
        const txt = ev.render("he-x-NoNikud");
        if (desc.includes("Rosh Chodesh")) isRoshChodesh = true;
        if (ev.getFlags && (ev.getFlags() & window.hebcal.flags.CHAG)) isYomTov = true;
        if (desc.startsWith("Erev ") && !desc.includes("Rosh Chodesh")) isErevYomTov = true;
        // סינון פריטים מיותרים/כפולים
        if (!holidayLabels.includes(txt)) holidayLabels.push(txt);
      });

      // זיהוי ערב יום טוב גם לפי מחר (למשל שביעי של פסח / שבועות / שמיני עצרת)
      const nextHd = hd.next();
      const nextEvs = window.hebcal.HebrewCalendar.getHolidaysOnDate(nextHd, isIsrael) || [];
      nextEvs.forEach(ev => {
        if (ev.getFlags && (ev.getFlags() & window.hebcal.flags.CHAG)) {
          if (!isShabbat && !isYomTov) isErevYomTov = true;
        }
      });
    }

    const noteParts = [];
    if (parasha) noteParts.push(parasha);
    if (holidayLabels.length > 0) noteParts.push(holidayLabels.slice(0, 2).join(" • "));
    if (omerDay > 0) noteParts.push(`עומר ${omerDay}`);
    if (isErevPesach) {
      const eatM = profileKey === "baalHatanya"
        ? z.achilatChametzBht
        : (profileKey === "mga" ? (mgaMode === "deg" ? z.achilatChametzMga16 : z.achilatChametzMga) : z.achilatChametzGra);
      const burnM = profileKey === "baalHatanya"
        ? z.biurChametzBht
        : (profileKey === "mga" ? (mgaMode === "deg" ? z.biurChametzMga16 : z.biurChametzMga) : z.biurChametzGra);
      noteParts.push(`חמץ: אכילה ${zexpFormatTime(eatM, false)} • ביעור ${zexpFormatTime(burnM, false)}`);
      erevPesachSummary = {
        dateStr: `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`,
        eatMga: zexpFormatTime(z.achilatChametzMga, withSeconds),
        burnMga: zexpFormatTime(z.biurChametzMga, withSeconds),
        eatGra: zexpFormatTime(z.achilatChametzGra, withSeconds),
        burnGra: zexpFormatTime(z.biurChametzGra, withSeconds),
        eatBht: zexpFormatTime(z.achilatChametzBht, withSeconds),
        burnBht: zexpFormatTime(z.biurChametzBht, withSeconds)
      };
    }

    const showCandles = (isFriday || isErevYomTov) && !isShabbat;
    const candleBaseSunset = (hMode !== "sea" && z.displaySunset !== null) ? z.displaySunset : z.sunset;
    const candleMin = (showCandles && candleBaseSunset !== null) ? (candleBaseSunset - candleOffset) : null;

    // שימוש בזמנים מותאמי גובה/טופוגרפיה אם המשתמש בחר בהם
    const eT = z.elevTimes;
    let vals;
    if (profileKey === "combined") {
      vals = {
        alot1:      z.alot19_8,
        alot2:      z.alot16,
        misheyakir: z.misheyakir11_5,
        sunrise:    z.displaySunrise,
        shema0:     z.shemaMga19_8,
        shema1:     z.shemaMga16,
        shema2:     eT ? eT.shemaGra : z.shemaGra,
        tefillah1:  z.tefillahMga16,
        tefillah2:  eT ? eT.tefillahGra : z.tefillahGra,
        chatzot:    z.chatzot,
        minchaG:    eT ? eT.minchaGedola : z.minchaGedola,
        plag:       eT ? eT.plagHaMincha : z.plagHaMincha,
        candles:    candleMin,
        sunset:     z.displaySunset,
        tzait:      z.tzait8_5,
        tzaitCI:    z.tzait9_28,
        tzaitRT:    eT ? eT.tzaitRT : z.tzaitRT
      };
    } else if (profileKey === "mga") {
      if (mgaMode === "deg") {
        vals = {
          alot1:      z.alot19_8,
          alot:       z.alot16,
          misheyakir: z.misheyakir11_0,
          sunrise:    z.displaySunrise,
          shema1:     z.shemaMga19_8,
          shema2:     z.shemaMga16,
          tefillah:   z.tefillahMga16,
          chatzot:    z.chatzot,
          minchaG:    z.minchaGedolaMga16,
          plag:       z.plagHaMinchaMga16,
          candles:    candleMin,
          sunset:     z.displaySunset,
          tzait:      z.tzait8_5,
          tzaitCI:    z.tzait9_28,
          tzaitRT:    z.tzait16_1
        };
      } else if (mgaMode === "min") {
        vals = {
          alot1:      z.alot90min,
          alot:       eT ? eT.alot72min : z.alot72min,
          misheyakir: z.misheyakir11_0,
          sunrise:    z.displaySunrise,
          shema1:     eT ? eT.shemaMga : z.shemaMga,
          tefillah:   eT ? eT.tefillahMga : z.tefillahMga,
          chatzot:    z.chatzot,
          minchaG:    eT ? eT.minchaGedolaMga : z.minchaGedolaMga,
          plag:       eT ? eT.plagHaMinchaMga : z.plagHaMinchaMga,
          candles:    candleMin,
          sunset:     z.displaySunset,
          tzait:      z.tzait8_5,
          tzaitCI:    z.tzait9_28,
          tzaitRT:    eT ? eT.tzaitRT : z.tzaitRT
        };
      } else {
        vals = {
          alot:       eT ? eT.alot72min : z.alot72min,
          alotDeg:    z.alot16,
          misheyakir: z.misheyakir11_0,
          sunrise:    z.displaySunrise,
          shema1:     eT ? eT.shemaMga : z.shemaMga,
          shema2:     z.shemaMga16,
          tefillah:   eT ? eT.tefillahMga : z.tefillahMga,
          chatzot:    z.chatzot,
          minchaG:    eT ? eT.minchaGedolaMga : z.minchaGedolaMga,
          plag:       eT ? eT.plagHaMinchaMga : z.plagHaMinchaMga,
          candles:    candleMin,
          sunset:     z.displaySunset,
          tzait:      z.tzait8_5,
          tzaitCI:    z.tzait9_28,
          tzaitRT:    eT ? eT.tzaitRT : z.tzaitRT
        };
      }
    } else if (profileKey === "baalHatanya") {
      vals = {
        alot:       z.alot16_9,
        misheyakir: z.misheyakir10_2,
        sunrise:    z.baalHatanyaSunrise,
        shema1:     z.shemaBht,
        tefillah:   z.tefillahBht,
        chatzot:    z.chatzot,
        minchaG:    z.minchaGedolaBht,
        plag:       z.plagHaMinchaBht,
        candles:    candleMin,
        sunset:     z.baalHatanyaSunset,
        tzait:      z.tzait6_0,
        tzaitRT:    z.tzait8_5
      };
    } else {
      vals = {
        alot:       z.alot16,
        misheyakir: z.misheyakir11_5,
        sunrise:    z.displaySunrise,
        shema1:     eT ? eT.shemaMga : z.shemaMga,
        shema2:     eT ? eT.shemaGra : z.shemaGra,
        tefillah:   eT ? eT.tefillahGra : z.tefillahGra,
        chatzot:    z.chatzot,
        minchaG:    eT ? eT.minchaGedola : z.minchaGedola,
        plag:       eT ? eT.plagHaMincha : z.plagHaMincha,
        candles:    candleMin,
        sunset:     z.displaySunset,
        tzait:      z.tzait8_5,
        tzaitCI:    z.tzait9_28,
        tzaitRT:    eT ? eT.tzaitRT : z.tzaitRT
      };
    }

    const formatted = {};
    columns.forEach(c => {
      formatted[c.key] = vals[c.key] !== null && vals[c.key] !== undefined
        ? zexpFormatTime(vals[c.key], withSeconds)
        : (c.key === "candles" ? "" : "—");
    });

    let hebDateCol = "";
    if (hasHebcal && hd) {
      hebDateCol = effectiveCalType === "hebrew"
        ? (typeof window.hebcal.gematriya === "function" ? window.hebcal.gematriya(hd.getDate()) : String(hd.getDate()))
        : hd.renderGematriya(true);
    }

    rows.push({
      dowLabel: EXPORT_DOW_SHORT[dow],
      hebDate: hebDateCol,
      gregDate: `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`,
      note: noteParts.join(" | "),
      isShabbat,
      isFriday,
      isRoshChodesh,
      isYomTov,
      isErevPesach,
      formatted
    });
  }

  return {
    locName: loc.name,
    lat: loc.lat,
    lon: loc.lon,
    elevation: Number(loc.elevation) || 0,
    horizonLabel: zexpGetHorizonModeLabel(hMode, loc.elevation),
    profile,
    monthTitle,
    fileSlug,
    withSeconds,
    candleOffset,
    moladSummary,
    erevPesachSummary,
    columns,
    rows
  };
}

// =========================================================================
// 1. ייצוא ל-CSV (קידוד UTF-8 עם BOM לתמיכה מלאה בעברית ב-Excel)
// =========================================================================
function downloadMonthlyZmanimCSV(calendarType = "hebrew", withSeconds = false) {
  const ds = buildMonthlyZmanimDataset(calendarType, withSeconds);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

  const lines = [];
  lines.push([esc(`לוח זמני היום — ${ds.monthTitle}`), esc(ds.locName), esc(`${ds.lat.toFixed(4)}°N, ${ds.lon.toFixed(4)}°E`), esc(`גובה ${ds.elevation} מ׳`)].join(","));
  lines.push([esc(ds.profile.title), esc(ds.horizonLabel)].join(","));
  if (ds.moladSummary) {
    lines.push([esc(`מולד הלכתי: ${ds.moladSummary.halachicStr}`), esc(ds.moladSummary.astroStr ? `מולד אסטרונומי: ${ds.moladSummary.astroStr}` : "")].join(","));
  }
  lines.push("");

  const header = ["יום", "תאריך עברי", "תאריך לועזי", "פרשה / מועד / הערות", ...ds.columns.map(c => c.label)];
  lines.push(header.map(esc).join(","));

  ds.rows.forEach(r => {
    const rowArr = [r.dowLabel, r.hebDate, r.gregDate, r.note, ...ds.columns.map(c => r.formatted[c.key])];
    lines.push(rowArr.map(esc).join(","));
  });

  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ds.fileSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}

// =========================================================================
// 2. לוח חודשי מעוצב להדפסה ושמירה כ-PDF (A4 Landscape — עמוד אחד חד ונקי)
// =========================================================================
function buildMonthlyZmanimPrintHTML(ds) {
  const thCols = ds.columns.map(c => `<th>${zexpEscapeHtml(c.label)}</th>`).join("");
  const trRows = ds.rows.map(r => {
    const cls = r.isShabbat
      ? "row-shabbat"
      : (r.isYomTov || r.isErevPesach
        ? "row-yomtov"
        : (r.isRoshChodesh ? "row-rc" : ""));
    const tds = ds.columns.map(c => {
      const val = r.formatted[c.key] || "";
      const isCandleCell = c.key === "candles" && val;
      const isHighlightCol = c.key === "sunrise" || c.key === "sunset" || c.key === "tzait";
      return `<td class="num${isCandleCell ? " candle-cell" : ""}${isHighlightCol ? " hl-cell" : ""}">${zexpEscapeHtml(val)}</td>`;
    }).join("");
    return `
      <tr class="${cls}">
        <td class="dow-cell">${zexpEscapeHtml(r.dowLabel)}</td>
        <td class="heb-cell">${zexpEscapeHtml(r.hebDate)}</td>
        <td class="num greg-cell">${zexpEscapeHtml(r.gregDate)}</td>
        <td class="note-cell">${zexpEscapeHtml(r.note)}</td>
        ${tds}
      </tr>
    `;
  }).join("");

  const moladHtml = ds.moladSummary ? `
    <div class="meta-strip">
      <span><strong>🌙 מולד הלכתי:</strong> ${zexpEscapeHtml(ds.moladSummary.halachicStr)}</span>
      ${ds.moladSummary.astroStr ? `<span><strong>🌑 מולד אסטרונומי:</strong> ${zexpEscapeHtml(ds.moladSummary.astroStr)}</span>` : ""}
      <span><strong>✨ קידוש לבנה:</strong> מ-${zexpEscapeHtml(ds.moladSummary.klStart3)} (7 ימים: ${zexpEscapeHtml(ds.moladSummary.klStart7)}) עד ${zexpEscapeHtml(ds.moladSummary.klEnd)}</span>
    </div>
  ` : "";

  const pesachHtml = ds.erevPesachSummary ? `
    <div class="pesach-box">
      <strong>🍞 ערב פסח (${zexpEscapeHtml(ds.erevPesachSummary.dateStr)} — י״ד בניסן):</strong>
      מג״א — אכילת חמץ <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.eatMga)}</span> • ביעור <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.burnMga)}</span>
      &nbsp;|&nbsp;
      גר״א — אכילת חמץ <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.eatGra)}</span> • ביעור <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.burnGra)}</span>
      &nbsp;|&nbsp;
      בעל התניא — אכילת חמץ <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.eatBht)}</span> • ביעור <span class="num">${zexpEscapeHtml(ds.erevPesachSummary.burnBht)}</span>
    </div>
  ` : "";

  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>לוח זמני היום — ${zexpEscapeHtml(ds.monthTitle)} — ${zexpEscapeHtml(ds.locName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Assistant:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page { size: A4 landscape; margin: 7mm 8mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0; padding: 12px 16px; background: #f8fafc; color: #0f172a;
      font-family: 'Assistant', 'Segoe UI', Tahoma, sans-serif;
    }
    .toolbar {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      background: #0f172a; color: #f8fafc; padding: 10px 14px; border-radius: 10px;
      margin-bottom: 12px; font-size: 13px;
    }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn {
      border: none; border-radius: 8px; padding: 7px 14px; font-weight: 700;
      font-family: inherit; font-size: 13px; cursor: pointer;
    }
    .btn-print { background: #f59e0b; color: #0f172a; }
    .btn-print:hover { background: #fbbf24; }
    .btn-close { background: #334155; color: #f8fafc; }
    .sheet {
      background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 10px;
      padding: 10px 12px; box-shadow: 0 8px 28px rgba(15, 23, 42, 0.08);
    }
    .header {
      display: flex; align-items: flex-end; justify-content: space-between; gap: 12px;
      border-bottom: 2px solid #0f172a; padding-bottom: 6px; margin-bottom: 6px;
    }
    .header-title { font-size: 19px; font-weight: 800; color: #0f172a; margin: 0; line-height: 1.15; }
    .header-sub { font-size: 11px; color: #334155; margin-top: 2px; }
    .header-city { text-align: left; font-size: 11.5px; color: #1e293b; line-height: 1.35; }
    .header-city strong { font-size: 14px; color: #0369a1; }
    .meta-strip {
      display: flex; flex-wrap: wrap; gap: 6px 18px; align-items: center;
      background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px;
      padding: 4px 8px; margin-bottom: 6px; font-size: 10.5px; color: #1e293b;
    }
    table {
      width: 100%; border-collapse: collapse; table-layout: auto;
      font-size: ${ds.columns.length >= 16 ? (ds.withSeconds ? "7.8px" : "8.7px") : (ds.withSeconds ? "8.6px" : "9.6px")};
    }
    thead th {
      background: #0f172a; color: #f8fafc; font-weight: 700;
      padding: 4px 3px; border: 1px solid #334155; text-align: center; white-space: nowrap;
    }
    tbody td {
      padding: 2.8px 3px; border: 1px solid #cbd5e1; text-align: center; vertical-align: middle;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tbody tr.row-shabbat { background: #fef3c7 !important; font-weight: 700; }
    tbody tr.row-yomtov { background: #ffedd5 !important; font-weight: 700; }
    tbody tr.row-rc { background: #e0f2fe !important; }
    .dow-cell { font-weight: 700; white-space: nowrap; color: #0f172a; }
    .heb-cell { font-weight: 700; white-space: nowrap; color: #0f172a; }
    .greg-cell { color: #475569; white-space: nowrap; }
    .note-cell { text-align: right; padding-right: 5px; max-width: 175px; font-size: 9.4px; color: #1e293b; }
    .num { direction: ltr; unicode-bidi: embed; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .hl-cell { font-weight: 700; color: #0f172a; }
    .candle-cell { font-weight: 800; color: #b45309; background: rgba(251, 191, 36, 0.22); }
    .pesach-box {
      margin-top: 6px; padding: 5px 8px; background: #fff7ed; border: 1px solid #fdba74;
      border-radius: 6px; font-size: 10.5px; color: #7c2d12;
    }
    .footer {
      margin-top: 6px; display: flex; justify-content: space-between; align-items: center;
      font-size: 9.5px; color: #475569; border-top: 1px solid #e2e8f0; padding-top: 4px;
    }
    @media print {
      body { padding: 0; background: #ffffff; }
      .toolbar { display: none !important; }
      .sheet { border: none; border-radius: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>🖨️ <strong>תצוגה מקדימה להדפסה / שמירת PDF (A4 לרוחב — עמוד אחד):</strong> ${zexpEscapeHtml(ds.monthTitle)} — ${zexpEscapeHtml(ds.locName)}</div>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">🖨️ הדפס / שמור כ-PDF</button>
      <button type="button" class="btn btn-close" onclick="window.close()">סגור</button>
    </div>
  </div>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="header-title">לוח זמני היום בהלכה — ${zexpEscapeHtml(ds.monthTitle)}</h1>
        <div class="header-sub"><strong>${zexpEscapeHtml(ds.profile.title)}</strong> • ${zexpEscapeHtml(ds.profile.desc)}</div>
      </div>
      <div class="header-city">
        <div><strong>📍 ${zexpEscapeHtml(ds.locName)}</strong></div>
        <div><span class="num">${ds.lat.toFixed(4)}°N, ${ds.lon.toFixed(4)}°E</span> • גובה ${ds.elevation} מ׳ • ${zexpEscapeHtml(ds.horizonLabel)}</div>
      </div>
    </div>
    ${moladHtml}
    <table>
      <thead>
        <tr>
          <th>יום</th>
          <th>עברי</th>
          <th>לועזי</th>
          <th>פרשה / מועד / עומר</th>
          ${thCols}
        </tr>
      </thead>
      <tbody>
        ${trRows}
      </tbody>
    </table>
    ${pesachHtml}
    <div class="footer">
      <span>חושב במנוע אסטרונומי מדויק (VSOP87/ELP2000) • הדלקת נרות: ${ds.candleOffset} דק׳ לפני השקיעה • כל השעות בשעון מקומי (כולל שעון קיץ/חורף אוטומטי).</span>
      <span>אין לסמוך על הדקה האחרונה ללא מרווח ביטחון הלכתי.</span>
    </div>
  </div>
</body>
</html>`;
}

function openMonthlyZmanimPrintView(calendarType = "hebrew", withSeconds = false) {
  const ds = buildMonthlyZmanimDataset(calendarType, withSeconds);
  const htmlStr = buildMonthlyZmanimPrintHTML(ds);

  const win = window.open("", "_blank");
  if (win && win.document) {
    win.document.open();
    win.document.write(htmlStr);
    win.document.close();
    win.focus();
    return;
  }

  // גיבוי אוטומטי אם הדפדפן חסם חלונות קופצים: הדפסה ישירה דרך iframe מוסתר
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "-9999px";
  iframe.style.width = "1px";
  iframe.style.height = "1px";
  document.body.appendChild(iframe);
  iframe.contentDocument.open();
  iframe.contentDocument.write(htmlStr);
  iframe.contentDocument.close();
  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (e) {}
    setTimeout(() => iframe.remove(), 2000);
  }, 350);
}

function initZmanimExportUI() {
  if (zmanimExportUiInitialized) return;
  zmanimExportUiInitialized = true;

  const getOpts = () => {
    const calSel = document.getElementById("selectZmanimExportCal");
    const secCb = document.getElementById("chkZmanimExportSec");
    return {
      calType: calSel ? calSel.value : "hebrew",
      withSec: Boolean(secCb && secCb.checked)
    };
  };

  document.getElementById("btnExportMonthlyPrint")?.addEventListener("click", () => {
    const { calType, withSec } = getOpts();
    openMonthlyZmanimPrintView(calType, withSec);
  });

  document.getElementById("btnExportMonthlyCSV")?.addEventListener("click", () => {
    const { calType, withSec } = getOpts();
    downloadMonthlyZmanimCSV(calType, withSec);
  });
}
