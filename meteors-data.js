/* =========================================================================
 * meteors-data.js — Complete Official Stellarium Meteor Showers Catalog
 * Converted directly from Stellarium MeteorShowers.json (44 IAU showers).
 * Includes true solar longitude activity windows, daily radiant drift,
 * historical/annual ZHR profiles, and physical meteor trail colors.
 * ========================================================================= */
(function (global) {
  "use strict";

  const DEG_TO_RAD = Math.PI / 180.0;
  const SHOWERS = [{"id":"ANT","iau":"","heb":"אנטיהליון","eng":"Antihelion","ra":0.0,"dec":0.0,"dRa":0.0,"dDec":0.0,"speed":30.0,"pidx":3.0,"start":0.0,"finish":360.0,"peak":0.0,"zhr":4,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"אבק בין-פלנטרי (180° מול השמש)","colors":[],"years":{},"isAnthelion":true},{"id":"ARI","iau":"171","heb":"אריאטידים של היום","eng":"Daytime Arietids","ra":44.0,"dec":24.0,"dRa":1.05,"dDec":0.28,"speed":38.0,"pidx":2.8,"start":52.0,"finish":93.0,"peak":76.7,"zhr":30,"var":"","dist":0,"b1":0.1,"b2":0.1,"parent":"שביט 96P/Machholz","colors":[],"years":{}},{"id":"DSX","iau":"221","heb":"סקסטנטידים של היום","eng":"Daytime Sextantids","ra":152.0,"dec":0.0,"dRa":0.91,"dDec":-0.37,"speed":32.0,"pidx":2.5,"start":165.0,"finish":196.0,"peak":184.3,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"NOO","iau":"250","heb":"אוריונידים של נובמבר","eng":"November Orionids","ra":91.0,"dec":16.0,"dRa":1.03,"dDec":-0.01,"speed":41.0,"pidx":3.0,"start":231.0,"finish":254.0,"peak":246.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"ACE","iau":"102","heb":"אלפא קנטאורידים","eng":"α-Centaurids","ra":210.0,"dec":-59.0,"dRa":1.9,"dDec":-0.5,"speed":56.0,"pidx":2.0,"start":310.0,"finish":331.0,"peak":319.2,"zhr":-1,"var":"5-20","dist":0,"b1":0.18,"b2":0.18,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{"2024":{"zhr":6,"peak":319.4},"2023":{"zhr":6},"2022":{"zhr":6}}},{"id":"AMO","iau":"246","heb":"אלפא מונוסרוטידים","eng":"α-Monocerotids","ra":117.0,"dec":1.0,"dRa":0.97,"dDec":-0.09,"speed":65.0,"pidx":2.4,"start":232.0,"finish":243.0,"peak":239.32,"zhr":-1,"var":"5-400","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{"2022":{"zhr":-1,"var":"1-5"},"1995":{"zhr":500,"peak":239.322,"dist":1,"b1":0.008},"1985":{"zhr":600,"peak":239.316,"dist":1,"b1":0.003},"1935":{"zhr":1200,"peak":239.344,"dist":1,"b1":0.009},"1925":{"zhr":2300,"peak":239.384,"dist":1,"b1":0.005}}},{"id":"AND","iau":"18","heb":"אנדרומדידים","eng":"Andromedids","ra":26.0,"dec":37.0,"dRa":1.0,"dDec":0.37,"speed":19.0,"pidx":2.3,"start":213.0,"finish":235.0,"peak":223.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 3D/Biela","colors":[],"years":{"1904":{"zhr":20,"peak":240.954},"1899":{"zhr":150,"peak":243.7},"1892":{"zhr":300,"peak":243.8},"1885":{"zhr":6400,"peak":247.336,"dist":1,"b1":0.062},"1872":{"zhr":7400,"peak":247.713,"dist":1,"b1":0.062},"1847":{"zhr":150,"peak":256.3},"1838":{"zhr":150,"peak":256.7},"1830":{"zhr":1000,"peak":257.8},"1825":{"zhr":300,"peak":254.5},"1798":{"zhr":100,"peak":257.8},"1741":{"zhr":300,"peak":257.6}}},{"id":"AUR","iau":"206","heb":"אאוריגידים","eng":"Aurigids","ra":91.0,"dec":39.0,"dRa":1.24,"dDec":-0.01,"speed":66.0,"pidx":2.5,"start":154.0,"finish":163.0,"peak":158.6,"zhr":10,"var":"","dist":0,"b1":0.19,"b2":0.19,"parent":"שביט C/1911 N1 (Kiess)","colors":[],"years":{"2024":{"zhr":10,"peak":158.178},"2023":{"zhr":6},"2022":{"zhr":6},"2009":{"zhr":7}}},{"id":"CAP","iau":"1","heb":"אלפא קפריקורנידים","eng":"α-Capricornids","ra":307.0,"dec":-10.0,"dRa":0.97,"dDec":0.24,"speed":23.0,"pidx":2.5,"start":101.0,"finish":142.0,"peak":127.0,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 169P/NEAT","colors":[["white",60],["yellow",40]],"years":{"2024":{"peak":128}}},{"id":"COM","iau":"20","heb":"שערות ברניקי","eng":"Comae Berenicids","ra":175.0,"dec":18.0,"dRa":0.96,"dDec":-0.39,"speed":65.0,"pidx":3.0,"start":259.0,"finish":271.0,"peak":264.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"DAU","iau":"224","heb":"דלתא אאוריגידים של אוקטובר","eng":"October δ-Aurigids","ra":84.0,"dec":44.0,"dRa":1.1,"dDec":0.1,"speed":64.0,"pidx":3.0,"start":196.0,"finish":205.0,"peak":198.0,"zhr":2,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"DLM","iau":"32","heb":"דצמבר ליאוניס מינורידים","eng":"December Leonis Minorids","ra":161.0,"dec":30.0,"dRa":0.86,"dDec":0.43,"speed":64.0,"pidx":3.0,"start":252.0,"finish":315.0,"peak":268.0,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"DRA","iau":"9","heb":"דרקונידים","eng":"Draconids","ra":262.0,"dec":54.0,"dRa":0.34,"dDec":-0.05,"speed":20.0,"pidx":2.6,"start":192.0,"finish":197.0,"peak":195.4,"zhr":-1,"var":"20-700","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 21P/Giacobini-Zinner","colors":[["white",50],["orangeYellow",30],["yellow",20]],"years":{"2024":{"zhr":5},"2023":{"zhr":5},"2022":{"zhr":10},"1946":{"zhr":12000,"peak":196.992,"dist":0,"b1":0.035},"1933":{"zhr":10000,"peak":196.999,"dist":0,"b1":0.025}}},{"id":"EGE","iau":"23","heb":"אפסילון ג׳מינידים","eng":"ε-Geminids","ra":102.0,"dec":27.0,"dRa":1.13,"dDec":-0.03,"speed":70.0,"pidx":3.0,"start":200.0,"finish":214.0,"peak":205.0,"zhr":3,"var":"","dist":0,"b1":0.082,"b2":0.082,"parent":"שביט C/1964 N1 (Ikeya)","colors":[],"years":{}},{"id":"ELY","iau":"145","heb":"אטא לירידים","eng":"η-Lyrids","ra":291.0,"dec":43.0,"dRa":0.56,"dDec":0.14,"speed":43.0,"pidx":3.0,"start":42.0,"finish":53.0,"peak":50.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"ETA","iau":"31","heb":"אטא אקווארידים","eng":"η-Aquariids","ra":338.0,"dec":-1.0,"dRa":0.92,"dDec":0.37,"speed":66.0,"pidx":2.4,"start":28.0,"finish":66.0,"peak":45.5,"zhr":-1,"var":"40-85","dist":0,"b1":0.08,"b2":0.08,"parent":"שביט 1P/Halley","colors":[["white",70],["yellow",30]],"years":{"2024":{"zhr":50},"2023":{"zhr":50},"2022":{"zhr":50}}},{"id":"GEM","iau":"4","heb":"ג׳מינידים","eng":"Geminids","ra":112.0,"dec":33.0,"dRa":1.15,"dDec":-0.16,"speed":35.0,"pidx":2.6,"start":251.0,"finish":268.0,"peak":262.2,"zhr":120,"var":"","dist":0,"b1":0.39,"b2":0.72,"parent":"אסטרואיד (3200) Phaethon","colors":[["white",65],["yellow",25],["greenBlue",10]],"years":{"2024":{"zhr":150},"2023":{"zhr":150},"2022":{"zhr":150}}},{"id":"GNO","iau":"118","heb":"גמא נורמידים","eng":"γ-Normids","ra":239.0,"dec":-50.0,"dRa":1.3,"dDec":-0.1,"speed":56.0,"pidx":2.4,"start":335.0,"finish":8.0,"peak":354.0,"zhr":6,"var":"","dist":0,"b1":0.19,"b2":0.19,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"HYD","iau":"16","heb":"סיגמא הידרידים","eng":"σ-Hydrids","ra":125.0,"dec":2.0,"dRa":0.92,"dDec":-0.28,"speed":58.0,"pidx":3.0,"start":250.0,"finish":268.0,"peak":257.0,"zhr":7,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"JBO","iau":"170","heb":"בואוטידים של יוני","eng":"June Bootids","ra":224.0,"dec":48.0,"dRa":0.4,"dDec":-0.2,"speed":18.0,"pidx":2.2,"start":90.0,"finish":100.0,"peak":95.7,"zhr":-1,"var":"0-100","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 7P/Pons-Winnecke","colors":[],"years":{}},{"id":"KCG","iau":"12","heb":"קפא סיגנידים","eng":"κ-Cygnids","ra":286.0,"dec":59.0,"dRa":0.4,"dDec":0.05,"speed":25.0,"pidx":3.0,"start":130.0,"finish":152.0,"peak":145.0,"zhr":3,"var":"","dist":0,"b1":0.069,"b2":0.069,"parent":"אסטרואיד 2008 ED69","colors":[],"years":{"2024":{"zhr":3,"peak":144},"2023":{"zhr":3,"peak":144}}},{"id":"LEO","iau":"13","heb":"לאונידים","eng":"Leonids","ra":152.0,"dec":22.0,"dRa":0.99,"dDec":-0.36,"speed":71.0,"pidx":2.5,"start":223.0,"finish":248.0,"peak":235.27,"zhr":-1,"var":"5-20","dist":0,"b1":0.39,"b2":0.39,"parent":"שביט 55P/Tempel-Tuttle","colors":[["blueGreen",50],["white",50]],"years":{"2023":{"zhr":-1,"var":"10-15"},"2022":{"zhr":-1,"var":"10-15"},"2002":{"zhr":2200,"peak":236.898,"dist":1,"b1":0.024},"2001":{"zhr":1400,"peak":236.451,"dist":1,"b1":0.04},"2000":{"zhr":480,"peak":235.276,"dist":1,"b1":0.07},"1999":{"zhr":4200,"peak":235.282,"dist":1,"b1":0.031},"1998":{"zhr":200,"peak":234.52,"dist":1,"b1":0.8},"1966":{"zhr":150000,"peak":235.166,"dist":1,"b1":0.028},"1867":{"zhr":4300,"peak":233.41,"dist":1,"b1":0.024},"1866":{"zhr":6800,"peak":233.327,"dist":1,"b1":0.033},"1833":{"zhr":150000,"peak":233.144,"dist":1,"b1":0.033}}},{"id":"LMI","iau":"22","heb":"ליאוניס מינורידים","eng":"Leonis Minorids","ra":162.0,"dec":37.0,"dRa":1.02,"dDec":-0.38,"speed":62.0,"pidx":3.0,"start":205.0,"finish":214.0,"peak":211.0,"zhr":2,"var":"","dist":0,"b1":0.14,"b2":0.14,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"LYR","iau":"6","heb":"לירידים של אפריל","eng":"April Lyrids","ra":271.0,"dec":34.0,"dRa":0.66,"dDec":0.02,"speed":49.0,"pidx":2.1,"start":23.0,"finish":40.0,"peak":32.32,"zhr":-1,"var":"0-90","dist":0,"b1":0.22,"b2":0.22,"parent":"שביט C/1861 G1 (Thatcher)","colors":[],"years":{"2023":{"zhr":18},"2022":{"zhr":18},"1982":{"zhr":250,"peak":32.085,"dist":1,"b1":0.018},"1945":{"zhr":112,"peak":32.053},"1922":{"zhr":800,"peak":32.006,"dist":1,"b1":0.017}}},{"id":"MON","iau":"19","heb":"מונוסרוטים של דצמבר","eng":"December Monocerotids","ra":100.0,"dec":8.0,"dRa":0.97,"dDec":-0.09,"speed":41.0,"pidx":3.0,"start":252.0,"finish":268.0,"peak":257.0,"zhr":3,"var":"","dist":0,"b1":0.25,"b2":0.25,"parent":"אסטרואיד 2004 TG10","colors":[],"years":{}},{"id":"NIA","iau":"33","heb":"יוטא אקווארידים צפוניים","eng":"Northern ι-Aquariids","ra":350.0,"dec":0.0,"dRa":1.03,"dDec":0.13,"speed":35.0,"pidx":3.0,"start":133.0,"finish":160.0,"peak":148.0,"zhr":-1,"var":"5-10","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"NTA","iau":"17","heb":"טאורידים צפוניים","eng":"Northern Taurids","ra":58.0,"dec":22.0,"dRa":1.03,"dDec":0.26,"speed":29.0,"pidx":2.3,"start":206.0,"finish":258.0,"peak":230.0,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 2P/Encke","colors":[["yellow",80],["white",20]],"years":{}},{"id":"ORI","iau":"8","heb":"אוריונידים","eng":"Orionids","ra":95.0,"dec":16.0,"dRa":1.03,"dDec":-0.05,"speed":66.0,"pidx":2.5,"start":188.0,"finish":225.0,"peak":208.0,"zhr":20,"var":"","dist":0,"b1":0.12,"b2":0.12,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[["white",50],["greenBlue",30],["yellow",20]],"years":{}},{"id":"PAU","iau":"183","heb":"פיסציס אוסטרינידים","eng":"Piscis Austrinids","ra":341.0,"dec":-30.0,"dRa":0.94,"dDec":0.4,"speed":35.0,"pidx":3.2,"start":112.0,"finish":138.0,"peak":125.0,"zhr":5,"var":"","dist":0,"b1":0.26,"b2":0.26,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"PER","iau":"7","heb":"פרסאידים","eng":"Perseids","ra":48.0,"dec":58.0,"dRa":1.4,"dDec":0.26,"speed":59.0,"pidx":2.2,"start":114.0,"finish":151.0,"peak":140.0,"zhr":100,"var":"","dist":0,"b1":0.2,"b2":0.2,"parent":"שביט 109P/Swift-Tuttle","colors":[["white",70],["blueGreen",30]],"years":{}},{"id":"PHO","iau":"254","heb":"פניקיטים","eng":"Phoenicids","ra":18.0,"dec":-53.0,"dRa":0.8,"dDec":-0.2,"speed":18.0,"pidx":2.8,"start":245.0,"finish":257.0,"peak":250.0,"zhr":-1,"var":"0-100","dist":0,"b1":0.3,"b2":0.3,"parent":"שביט 289P/Blanpain","colors":[],"years":{}},{"id":"PPU","iau":"137","heb":"פאי פופידים","eng":"π-Puppids","ra":110.0,"dec":-45.0,"dRa":0.4,"dDec":-0.1,"speed":18.0,"pidx":2.0,"start":24.0,"finish":38.0,"peak":33.5,"zhr":-1,"var":"0-40","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 26P/Grigg-Skjellerup","colors":[],"years":{}},{"id":"PUP","iau":"301","heb":"פופיד-וליטים","eng":"Puppid-Velids","ra":123.0,"dec":-45.0,"dRa":0.6,"dDec":0.0,"speed":40.0,"pidx":2.9,"start":248.0,"finish":263.0,"peak":255.0,"zhr":10,"var":"","dist":0,"b1":0.034,"b2":0.034,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{"2024":{"peak":252}}},{"id":"QUA","iau":"10","heb":"קוואדרנטידים","eng":"Quadrantids","ra":230.0,"dec":49.0,"dRa":0.56,"dDec":-0.25,"speed":41.0,"pidx":2.1,"start":275.0,"finish":292.0,"peak":283.15,"zhr":-1,"var":"60-200","dist":0,"b1":1.8,"b2":1.8,"parent":"אסטרואיד 2003 EH1 ושביט C/1490 Y1","colors":[["white",70],["blueGreen",30]],"years":{"2024":{"zhr":80},"2023":{"zhr":110},"2022":{"zhr":120}}},{"id":"SDA","iau":"5","heb":"דלתא אקווארידים דרומיים","eng":"Southern δ-Aquariids","ra":340.0,"dec":-16.0,"dRa":0.75,"dDec":0.21,"speed":41.0,"pidx":3.2,"start":109.0,"finish":150.0,"peak":127.0,"zhr":25,"var":"","dist":0,"b1":0.091,"b2":0.091,"parent":"שביט 96P/Machholz","colors":[["white",60],["yellow",40]],"years":{"2024":{"peak":128}}},{"id":"SPE","iau":"208","heb":"אפסילון פרסאידים של ספטמבר","eng":"September ε-Perseids","ra":47.0,"dec":40.0,"dRa":1.17,"dDec":0.26,"speed":64.0,"pidx":3.0,"start":161.0,"finish":178.0,"peak":166.7,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"STA","iau":"2","heb":"טאורידים דרומיים","eng":"Southern Taurids","ra":52.0,"dec":15.0,"dRa":0.82,"dDec":0.29,"speed":27.0,"pidx":2.3,"start":166.0,"finish":238.0,"peak":197.0,"zhr":-1,"var":"5-10","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 2P/Encke","colors":[["yellow",80],["white",20]],"years":{"2024":{"peak":223},"2023":{"zhr":7,"peak":223}}},{"id":"TAH","iau":"61","heb":"טאו הרקולידים","eng":"τ-Herculids","ra":209.0,"dec":28.0,"dRa":-0.1,"dDec":0.9,"speed":15.0,"pidx":3.0,"start":59.0,"finish":81.0,"peak":72.0,"zhr":-1,"var":"1-72","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט 73P/Schwassmann-Wachmann 3","colors":[],"years":{"2022":{"zhr":45,"peak":69.45},"1930":{"zhr":50,"peak":78}}},{"id":"URS","iau":"15","heb":"אורסידים","eng":"Ursids","ra":217.0,"dec":76.0,"dRa":0.05,"dDec":-0.31,"speed":33.0,"pidx":2.8,"start":264.0,"finish":274.0,"peak":270.7,"zhr":-1,"var":"10-50","dist":0,"b1":0.61,"b2":0.61,"parent":"שביט 8P/Tuttle","colors":[],"years":{"2024":{"zhr":10},"2023":{"zhr":10},"2022":{"zhr":10},"2000":{"zhr":90,"peak":270.78,"dist":1,"b1":0.09},"1986":{"zhr":110,"peak":270.935,"dist":1,"b1":0.05},"1945":{"zhr":120,"peak":271.324,"dist":1,"b1":0.05}}},{"id":"ERI","iau":"191","heb":"אטא ארידנידים","eng":"η-Eridanids","ra":43.7,"dec":-11.9,"dRa":0.86,"dDec":0.29,"speed":64.5,"pidx":3.0,"start":118.0,"finish":174.0,"peak":135.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט C/1852 K1 (Chacornac)?","colors":[],"years":{}},{"id":"GUM","iau":"404","heb":"גמא אורסה מינורידים","eng":"γ-Ursae Minorids","ra":228.0,"dec":67.0,"dRa":0.97,"dDec":-0.09,"speed":31.0,"pidx":3.0,"start":289.0,"finish":302.0,"peak":298.0,"zhr":3,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}},{"id":"JPE","iau":"175","heb":"פגסידים של יולי","eng":"July Pegasids","ra":340.0,"dec":15.0,"dRa":0.9,"dDec":0.39,"speed":61.0,"pidx":3.0,"start":101.0,"finish":112.0,"peak":107.5,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"שביט C/1979 Y1 (Bradfield)","colors":[],"years":{"2024":{"zhr":3,"peak":108}}},{"id":"GDR","iau":"184","heb":"גמא דרקונידים של יולי","eng":"July γ-Draconids","ra":280.0,"dec":51.0,"dRa":0.45,"dDec":0.07,"speed":27.0,"pidx":3.0,"start":121.0,"finish":128.0,"peak":125.3,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{"2024":{"peak":125.13}}},{"id":"OCT","iau":"281","heb":"קמלופרדלידים של אוקטובר","eng":"October Camelopardalids","ra":164.0,"dec":79.0,"dRa":-0.93,"dDec":-0.13,"speed":47.0,"pidx":2.5,"start":191.0,"finish":193.0,"peak":192.58,"zhr":5,"var":"","dist":0,"b1":0.0,"b2":0.0,"parent":"זרם פסולת שביטי / לא מזוהה","colors":[],"years":{}}];

  const COLOR_MAP = {
    white:        [1.00, 0.99, 0.95],
    yellow:       [1.00, 0.88, 0.42],
    orangeYellow: [1.00, 0.68, 0.28],
    blueGreen:    [0.35, 0.95, 0.88],
    greenBlue:    [0.42, 0.96, 0.78],
    violet:       [0.78, 0.58, 1.00],
    red:          [1.00, 0.42, 0.36]
  };

  const HEB_MONTHS = [
    "בינואר", "בפברואר", "במרץ", "באפריל", "במאי", "ביוני",
    "ביולי", "באוגוסט", "בספטמבר", "באוקטובר", "בנובמבר", "בדצמבר"
  ];

  function wrap360(deg) {
    return ((deg % 360.0) + 360.0) % 360.0;
  }

  function wrap180(deg) {
    let d = ((deg + 180.0) % 360.0 + 360.0) % 360.0 - 180.0;
    return d;
  }

  // Exact apparent ecliptic longitude of the Sun (degrees 0..360)
  function getSunEclipticLonDeg(jd) {
    if (typeof Astronomy !== "undefined" && typeof Astronomy.SunPosition === "function") {
      try {
        const utcDate = new Date((jd - 2440587.5) * 86400000.0);
        const sp = Astronomy.SunPosition(utcDate);
        if (sp && typeof sp.elon === "number") return wrap360(sp.elon);
      } catch (e) {}
    }
    const n = jd - 2451545.0;
    const L = wrap360(280.460 + 0.9856474 * n);
    const g = wrap360(357.528 + 0.9856003 * n) * DEG_TO_RAD;
    return wrap360(L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2.0 * g));
  }

  function isSolarLonActive(sunLon, startLon, finishLon) {
    if (finishLon - startLon >= 359.5 || (startLon === 0 && finishLon === 360)) return true;
    const s = wrap360(sunLon);
    const a = wrap360(startLon);
    const b = wrap360(finishLon);
    if (a <= b) return s >= a && s <= b;
    return s >= a || s <= b;
  }

  function solarLonToApproxDateHeb(solLonDeg) {
    // Vernal equinox (~March 20.5) = solar longitude 0°
    const dayOffset = Math.round((wrap360(solLonDeg) / 360.0) * 365.2422);
    const dt = new Date(Date.UTC(2025, 2, 20) + dayOffset * 86400000);
    return `${dt.getUTCDate()} ${HEB_MONTHS[dt.getUTCMonth()]}`;
  }

  function formatShowerDatesHeb(sh) {
    if (sh.isAnthelion || (sh.start === 0 && sh.finish >= 360)) return "פעיל כל השנה";
    return `${solarLonToApproxDateHeb(sh.start)} – ${solarLonToApproxDateHeb(sh.finish)} (שיא: ${solarLonToApproxDateHeb(sh.peak)})`;
  }

  function getPeakZhrInfo(sh, year) {
    const yrStr = String(year || 2026);
    let peak = sh.peak;
    let zhr = sh.zhr;
    let varStr = sh.var || "";
    let b1 = sh.b1;
    let b2 = sh.b2;
    let dist = sh.dist;

    if (sh.years && sh.years[yrStr]) {
      const ov = sh.years[yrStr];
      if (typeof ov.peak === "number") peak = ov.peak;
      if (typeof ov.zhr === "number") zhr = ov.zhr;
      if (typeof ov.var === "string") varStr = ov.var;
      if (typeof ov.b1 === "number") b1 = ov.b1;
      if (typeof ov.b2 === "number") b2 = ov.b2;
      if (typeof ov.dist === "number") dist = ov.dist;
    } else if (zhr < 0 && sh.years) {
      // Fallback to most recent modern estimate (2022-2024) if generic ZHR is variable (-1)
      const latest = sh.years["2024"] || sh.years["2023"] || sh.years["2022"];
      if (latest && typeof latest.zhr === "number" && latest.zhr > 0) {
        zhr = latest.zhr;
      }
    }

    let numericPeakZhr = zhr;
    if (numericPeakZhr < 0) {
      const m = String(varStr).match(/(\d+)\s*-\s*(\d+)/);
      numericPeakZhr = m ? Math.max(2, Math.round((parseInt(m[1], 10) + parseInt(m[2], 10)) * 0.35)) : 8;
    }
    const label = (sh.zhr < 0 && varStr)
      ? `${varStr} (משתנה${zhr > 0 ? ", שיא טיפוסי ~" + zhr : ""})`
      : `~${numericPeakZhr}`;

    return { peak, numericPeakZhr, label, b1, b2, dist };
  }

  function evaluateShower(sh, sunLonDeg, year, antiRaDec) {
    const active = sh.isAnthelion ? true : isSolarLonActive(sunLonDeg, sh.start, sh.finish);
    const info = getPeakZhrInfo(sh, year);

    let raDeg = sh.ra;
    let decDeg = sh.dec;
    if (sh.isAnthelion && antiRaDec) {
      raDeg = antiRaDec.ra;
      decDeg = antiRaDec.dec;
    } else {
      // Exact Stellarium radiant drift along solar longitude from peak
      const dLon = wrap180(sunLonDeg - info.peak);
      raDeg = wrap360(sh.ra + (sh.dRa || 0) * dLon);
      decDeg = Math.max(-89.5, Math.min(89.5, sh.dec + (sh.dDec || 0) * dLon));
    }

    let currentZhr = 0;
    if (active) {
      if (sh.isAnthelion) {
        currentZhr = info.numericPeakZhr;
      } else {
        const dLon = wrap180(sunLonDeg - info.peak);
        const absD = Math.abs(dLon);
        if (info.b1 > 0) {
          const b = (dLon < 0) ? info.b1 : (info.b2 || info.b1);
          if (info.dist === 1) {
            currentZhr = info.numericPeakZhr / (1.0 + Math.pow(absD / Math.max(0.001, b), 2));
          } else {
            currentZhr = info.numericPeakZhr * Math.pow(10.0, -b * absD);
          }
        } else {
          const span = Math.max(1.0, wrap360(sh.finish - sh.start) * 0.5);
          currentZhr = info.numericPeakZhr * Math.max(0.15, Math.cos(Math.min(1.0, absD / span) * (Math.PI * 0.5)));
        }
        currentZhr = Math.max(1, Math.round(currentZhr * 10) / 10);
      }
    }

    return {
      isActive: active,
      raDeg,
      decDeg,
      currentZhr,
      peakZhr: info.numericPeakZhr,
      zhrLabel: info.label,
      datesHeb: formatShowerDatesHeb(sh),
      peakSolarLon: info.peak
    };
  }

  function pickMeteorColorRGB(sh) {
    if (!sh || !sh.colors || !sh.colors.length) return [0.92, 0.97, 1.0];
    let total = 0;
    for (let i = 0; i < sh.colors.length; i++) total += sh.colors[i][1];
    let pick = Math.random() * total;
    for (let i = 0; i < sh.colors.length; i++) {
      pick -= sh.colors[i][1];
      if (pick <= 0) {
        return COLOR_MAP[sh.colors[i][0]] || [0.95, 0.98, 1.0];
      }
    }
    return [0.95, 0.98, 1.0];
  }

  global.StellariumMeteors = {
    SHOWERS,
    count: SHOWERS.length,
    getSunEclipticLonDeg,
    isSolarLonActive,
    formatShowerDatesHeb,
    evaluateShower,
    pickMeteorColorRGB
  };
})(typeof window !== "undefined" ? window : globalThis);
