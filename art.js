(function () {
  "use strict";

  // 同一幅画可能同时用作缩略图、原图、调色预览。每个实例都要有自己的渐变 ID。
  let instance = 0;
  function svg(viewBox, content, fit = "xMidYMid slice") {
    const markup = content.replaceAll("art-", `nr-art-${++instance}-`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true" focusable="false" viewBox="${viewBox}" preserveAspectRatio="${fit}">${markup}</svg>`;
  }

  function gradient(name, stops) {
    return `<linearGradient id="art-${name}" x2="0" y2="1">` +
      stops.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join("") +
      "</linearGradient>";
  }

  function logo() {
    return svg("0 0 36 36", `
      <rect width="36" height="36" rx="10" fill="#623bc1"/>
      <path d="m6 21 12 7 12-7v4l-12 7-12-7Z" fill="#ad98ff"/>
      <path d="m6 15 12 7 12-7v4l-12 7-12-7Z" fill="#d5c6ff"/>
      <path d="m6 11 12-7 12 7-12 7Z" fill="#fff"/>`, "xMidYMid meet");
  }

  // 用一条复合路径绘制每层松林。树根按岸线插值，避免长在水面上。
  function forest(banks, spacing, color) {
    let trunks = "";
    for (const points of banks) {
      for (let i = 1; i < points.length; i++) {
        const [x0, y0, h0] = points[i - 1];
        const [x1, y1, h1] = points[i];
        for (let x = x0; x < x1; x += spacing) {
          const t = (x - x0) / (x1 - x0);
          const y = Math.round(y0 + (y1 - y0) * t) + 2;
          const h = Math.round((h0 + (h1 - h0) * t) * (.49 + .51 * Math.cos(29 * x) ** 2));
          const branch = (start, size, width) => {
            const w = Math.max(2, Math.round(width * h));
            return `M${x} ${y - Math.round(h * start)}l${w} ${Math.round(h * size)}h-${2 * w}Z`;
          };
          const r = Math.max(1, Math.round(h * .016));
          trunks += branch(1, .36, .09) + branch(.85, .41, .14) + branch(.69, .46, .17) +
            branch(.49, .39, .19) + `M${x - r} ${y}v-${Math.round(h * .22)}h${2 * r}V${y}Z`;
        }
      }
    }
    return `<path d="${trunks}" fill="${color}"/>`;
  }

  function repeat(n, produce) {
    return Array.from({length: n}, (_, i) => produce(i)).join("");
  }

  function scene(mobile = false) {
    const trees = forest([
      [[280, 112, 55], [552, 158, 40], [692, 177, 7]],
      [[821, 175, 10], [917, 154, 40], [1008, 96, 65]],
    ], 6, "#33295f");
    const pines = forest([
      [[290, 137, 66], [437, 145, 115], [568, 183, 52], [632, 195, 14]],
      [[867, 192, 18], [932, 164, 90], [1014, 130, 115]],
    ], 16, "#1f1947");

    return svg(mobile ? "306 0 660 240" : "0 0 1000 240", `
      <defs>
        ${gradient("sky", [[0, "#4d46ad"], [.31, "#bf8dd5"], [.57, "#ffb286"], [.8, "#f99d88"]])}
        ${gradient("lake", [[0, "#ffbf9a"], [.38, "#ae75bf"], [1, "#4b3a8a"]])}
        ${gradient("mountain", [[0, "#6252aa"], [1, "#9865ac"]])}
        <radialGradient id="art-glow">
          <stop stop-color="#ffe49c" stop-opacity=".96"/>
          <stop offset="1" stop-color="#ff9874" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <path fill="url(#art-sky)" d="M0 0H1000V240H0Z"/>
      <circle cx="779" cy="100" r="157" fill="url(#art-glow)"/>
      <circle cx="779" cy="101" r="45" fill="#fff1bd"/>
      <path d="${repeat(42, i => `M${275 + i * 113 % 715} ${3 + i * 19 % 63}h${i % 5 ? 1 : 2}`)}" stroke="#fff" stroke-opacity=".55" stroke-linecap="round"/>
      <path d="M722 18v8m-3-4h6m165 9v6m-3-3h6" stroke="#fff" stroke-opacity=".7"/>
      <path fill="#ffe0c7" opacity=".53" d="m539 75 112-8 45 2 18 3 60 1-140 4Z M822 59l67-8 13 2 85-2-53 5Z M699 92l55-5 18 2 45 1-76 4Z M766 102l63-5h47Z"/>
      <path fill="#be75ab" d="M0 126 512 40 620 103 670 83 698 105 725 101 746 119 767 113 789 117 853 81 867 86 928 16 1000 56V180H0Z"/>
      <path fill="#f9afac" d="m670 83 28 22-21-12-4 6-2-11-20 12Z M928 16l-61 70 39-35-5 12 25-33 21 12Z"/>
      <path fill="url(#art-mountain)" d="M0 130 373 109 438 67 469 75 508 42 531 23 549 42 572 44 611 84 629 88 656 110 675 106 714 125 747 128 776 142 803 133 840 101 854 102 921 48 946 64 1000 34V180H0Z"/>
      <path fill="#573f94" d="m531 23-10 26-22 26 5 8-40 35-59-14 70-29 36-35Z M543 55l78 67-67-21 12-2-23-27Z M921 48l-8 35-40 50 6-28 20-26Z"/>
      <path fill="#ffb7bb" d="M531 23l18 19 23 2 39 40 18 4 27 22-43-17-28-22 2 10-38-29 6 15-24-19-28 30 13-29-47 26Z M921 48l-18 31 1-12-51 35Z M574 88l49 25-16-3Z"/>
      <path fill="#ffe1cf" d="M531 23l-15 26-35 33 5-17-38 25 21-15 39-33Z M531 23l18 19 20 11-22-4-5-10-5 3Z M921 48l-3 12-11 7Z"/>
      <path fill="#59428c" d="M0 62 424 78l120 52 45-18 76 27 42-2 66 20 55-31 33 2 92-45 47 6v93H0Z"/>
      <path fill="#41347c" d="M0 112 395 70l136 48 33 4 82 31 49-3 57 15 75-11 91-30 82-17v75H0Z"/>
      <path fill="url(#art-lake)" d="M0 166H1000V240H0Z"/>
      <path d="M568 166h154l-51 7 58 2-79 16H568Z M878 166h-83l59 7-45 4 20 8h89Z" fill="#744580" opacity=".53"/>
      <path d="${repeat(51, i => `M${559 + i * 87 % 327} ${167 + i * 19 % 72}h${8 + i * 7 % 77}`)}" fill="none" stroke="#f9bbce" stroke-opacity=".42"/>
      <path d="${repeat(18, i => `M${753 + i * 7 % 29} ${168 + i * 3}h${5 + i * 11 % 33}`)}" fill="none" stroke="#ffe0a8" stroke-width="1.5" stroke-linecap="round"/>
      ${trees}
      <path fill="#33295f" d="M0 91 280 112 552 158 692 177 715 182 558 185H0Z M1000 101 917 154 821 175 801 180 1000 186Z"/>
      <path fill="#392761" opacity=".65" d="M595 181h119l-88 4 30 1-36 4Z M809 179h166v29l-127-13 83-8-88-3 19-2Z"/>
      ${pines}
      <path fill="#1f1947" d="M0 118 290 137 437 145 568 183 632 195 652 199 533 207 686 240H0Z M1000 135 932 164 867 192 845 197 933 203 777 240H1000Z"/>
      <path fill="#ffe0c7" opacity=".6" d="M617 202h67l-34 2Z M791 198h65l-35 2Z M785 224h28l-24 1Z"/>
      <path d="M649 41q7-1 11 3 2-5 9-6m14 12q4 0 7 3 2-4 7-5m-25-18q4-1 7 2 3-4 7-5" fill="none" stroke="#403267" stroke-width="1.8" stroke-linecap="round"/>`, "none");
  }

  function city() {
    // 让小图只保留天际线的轮廓，在原尺寸下还能看到窗灯和湿地反光。
    const towers = [
      [-6, 57, 30], [21, 30, 28], [51, 74, 21], [71, 44, 27], [96, 83, 16],
      [112, 64, 17], [128, 97, 15], [145, 102, 14], [159, 111, 12], [172, 82, 15],
      [187, 95, 13], [198, 52, 20], [216, 71, 20], [234, 32, 26], [256, 60, 26],
      [278, 75, 16], [293, 43, 30],
    ];
    const skyline = towers.map(([x, y, w]) => `M${x} 122V${y}h${w}V122Z`).join("");
    const windowLight = towers.map(([x, y, w], i) =>
      repeat(Math.floor((116 - y) / 5), row =>
        row % 6 === i % 5 ? "" : `M${x + 3} ${y + 4 + row * 5}h${row % 3 === 0 ? 3 : w - 6}`)
    ).join("");
    const signs = repeat(12, i => `M${(i * 37) % 300} ${128 + (17 * i % 32)}h${5 + (27 * i % 23)}`);

    return `
      <defs>
        ${gradient("sky", [[0, "#4c35a9"], [.45, "#eb7ec8"], [.74, "#ffa476"]])}
        ${gradient("sun", [[0, "#ffe295"], [1, "#fc89ab"]])}
        ${gradient("pavement", [[0, "#ff9bb1"], [.28, "#9655aa"], [1, "#513b89"]])}
      </defs>
      <path d="M0 0h320v160H0Z" fill="url(#art-sky)"/>
      <circle cx="165" cy="68" r="50" fill="url(#art-sun)"/>
      <path fill="#fc96bf" opacity=".76" d="M112 63h97v3h-97ZM115 74h99v4h-99ZM116 86h96v6h-96Z"/>
      <path fill="#98489b" d="${repeat(25, i => `M${13 * i} 120v-${18 + Math.round(29 * Math.cos(i * 31) ** 2)}h15v52Z`)}"/>
      <path fill="#3b276b" d="${skyline}"/>
      <path stroke="#ffa8d1" opacity=".78" stroke-width="1.5" d="${windowLight}"/>
      <path stroke="#261355" stroke-width="1.4" d="M25 31V17m3 15v-9M81 44V13m3 31V24M205 52V28M246 32V9m4 24V24M306 44V24"/>
      <path fill="#19143e" d="M0 76h44v20h22V62h22v56h18V91h15v13h19v16h45v-12h21V86h20V47h18v63h22V80h32V60h22v100H0Z"/>
      <path d="M0 117h139 M189 117h131 M90 45v47 M242 53v25 M74 68v38 M281 83v20 M19 86h15" stroke="#f164da" stroke-width="3"/>
      <path d="M16 87v25 M20 95h13 M72 88V67 M119 69v17 M202 61v15 M229 46v40 M274 84v30 M303 65v24" stroke="#72e8ff" stroke-width="2.5"/>
      <path d="M29 62Q49 83 77 73M75 73q26 19 44 1M210 73q35 15 110-14" stroke="#38245c" fill="none"/>
      <path d="M0 125h320v35H0Z" fill="#2d2057"/>
      <path d="M140 119h45l85 41H47Z" fill="url(#art-pavement)"/>
      <path d="M106 119h33l-92 41H0ZM193 119h17l110 36v5h-32Z" fill="#582e7c"/>
      <path d="M82 160l66-40-55 40ZM112 160l43-40-37 40ZM215 160l-39-41 50 41Z" fill="#ef82d2" opacity=".74"/>
      <path d="M161 123h2l-1 7h-3ZM157 139h4l-3 21h-10Z" fill="#ffe4ad"/>
      <path d="${signs}" stroke="#ff83d2" opacity=".62"/>
      <path d="M11 143h30m-34 5h20m192-4h21m43-13h31m-21 8h19m-49 14h37" stroke="#6bd9ff" opacity=".84"/>
      <path d="M190 120h5m-52 1h7m-57 2h7m193 0h7" stroke="#ffcef9" stroke-width="2.5" stroke-linecap="round"/>`;
  }

  function pagoda() {
    const roofs = repeat(5, i => {
      const w = 15 + 4 * i;
      const y = 47 + 13 * i;
      return `<path fill="#103441" d="M${192 - w} ${y - 4}q${w * .2} 6 ${w} -6q${w * .8} 12 ${w} 6l-5 6h-${2 * w - 10}Z"/>`;
    });
    return `
      <defs>${gradient("sky", [[0, "#226973"], [.66, "#c4ddbd"], [1, "#ffdaa2"]])}</defs>
      <path fill="url(#art-sky)" d="M0 0h320v160H0Z"/>
      <circle cx="192" cy="58" r="40" fill="#fff3c6"/>
      <path d="M0 72 36 8l9 2 17 48 30 32 12-14 8-25 11-6 6 17 7 4 8 34 50 20 22-25 17-7 20-38 15 4 23 44 29-5v67H0Z" fill="#65a38f"/>
      <path d="M0 41 17 17 25 16 40 43 54 85 71 95 80 67 92 61 96 66 100 95 110 99 120 125 214 120 230 100 242 49 259 30 269 35 280 78 320 92v68H0Z" fill="#3a7d76"/>
      <path d="M0 92q125 35 320-5v20Q160 133 0 100M100 81l55-8 40 5Z" fill="#f6efd2" opacity=".47"/>
      <path d="M0 14 33 40 47 83 61 108 96 129 123 145 206 125 218 121 244 127 279 98 304 42 320 32v128H0Z" fill="#21525a"/>
      <path d="M176 126V96h3V82h3V68h2V56h2V44h4l2-21 2 21h4v12h2v12h2v14h3v14h3v30Z" fill="#103441"/>
      ${roofs}
      <path d="M184 90h2v4h-2Zm7 0h2v4h-2Zm7 0h2v4h-2Zm-16 14h3v6h-3Zm15 0h3v6h-3Zm-8 0h4v6h-4Z" fill="#ffcd80"/>
      <path d="M0 89l69 30 48 21 47-22 55-4 27 12 43-11 31-26v71H0Z" fill="#103441"/>
      ${forest([[[0, 91, 58], [69, 121, 47], [112, 140, 14]], [[245, 128, 14], [296, 117, 62], [320, 93, 51]]], 8, "#103441")}
      <path d="M0 143l64-7 75 11 46-3 87-7-91 16-105 2Z" fill="#367174" opacity=".54"/>
      <path d="M103 37q6 0 9 4 3-5 8-6m-34-8q5 0 8 3 2-3 6-5m28 0q4 0 7 3 2-3 7-4" fill="none" stroke="#153845" stroke-width="1.6"/>`;
  }

  function highway() {
    return `
      <defs>${gradient("sky", [[0, "#cc505d"], [.68, "#ffbc68"], [1, "#ff9b56"]])}</defs>
      <path fill="url(#art-sky)" d="M0 0h320v160H0Z"/>
      <circle cx="175" cy="68" r="47" fill="#ffe79d"/>
      <path d="M52 39l113 7-78-1ZM190 60l99-7-74 11ZM111 75l53 4H89Z" fill="#ffcc78" opacity=".8"/>
      <path fill="#bf5151" d="M0 46 35 75l32-9 6-25 20 3 9 34 66 24 45-21 27 3 23-47 44-4 13 12v109H0Z"/>
      <path fill="#973e56" d="M0 60 28 76l40-2 4-32 9 8 4 32 24 14 91 8 40-20 24-46 16 8-9 34 49 1v76H0Z"/>
      <path fill="#783454" d="M0 34 35 87l75 4 68 17 69-18 73-20v90H0Z"/>
      <path fill="#d06559" d="M0 110h320v50H0Z"/>
      <path fill="#502450" d="M0 117l152-6L0 147ZM320 121l-132-9 132 31ZM0 154l80-14-22 20H0ZM246 147l74 12v1H225Z"/>
      <path fill="#3a2650" d="M165 108h12l94 52H31Z"/>
      <path fill="#54325b" d="M166 108h9l62 52H59Z"/>
      <path d="M166 108l-100 52h9Zm8 0 57 52h7Z" fill="#f7a46f"/>
      <path fill="#ffe09a" d="M170 112h2l-4 10h-4Zm-12 22h5l-9 26h-16Z"/>
      <path fill="#2c1d42" d="M37 127V60a3 3 0 0 1 6 0v20h8V68h6v19H43v40ZM280 125V80h5v17h6v-9h4v14h-10v23ZM106 113V91h3v8h5v-5h2v8h-7v11Z"/>
      <path d="M0 160v-6l31-7 13-7 26 5-18 15ZM235 147l27-9 43-6 15 6v22h-67Z" fill="#311b40"/>`;
  }

  // 所有题材都按同一画幅绘制，将主要轮廓放在中央，兼顾竖版裁剪和窄屏缩略图。
  const shape = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
  const line = (stroke, width, d) => `<path fill="none" stroke="${stroke}" stroke-width="${width}" d="${d}"/>`;
  const orb = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const at = (x, y, s, markup) => `<g transform="translate(${x} ${y}) scale(${s})">${markup}</g>`;
  const stars = line("#fff6dd", 1.4, repeat(45, i => `M${37 * i % 317} ${i * 69 % 109}h${i % 6 ? 1 : 2}`));
  const birds = line("#344262", 1.6, "M0 4q5 0 8 4 3-5 8-6m7 9q4 0 6 3 2-4 6-5m-22-12q4 0 6 3 2-4 6-5");
  const cloud = "M0 0q9-9 23-8Q32-29 57-24q12-22 33-3 18-2 23 16 19-1 27 8Z";
  const mist = shape("#ffefce", "M9 39l64-4 42 4-50 2ZM217 73l68-7 45 2ZM127 49l35-4 49 2Z");
  function vista(top, horizon, ...layers) {
    return `<defs>${gradient("sky", [[0, top], [.76, horizon]])}</defs>` +
      shape("url(#art-sky)", "M0 0H320V160H0Z") + layers.join("");
  }

  function castle() {
    const tower = shape("#272247", "M-12 0v-59h24V0ZM-17-59 0-97 17-59Z") +
      shape("#464073", "M-12-59H0V0h-12ZM-17-59 0-97-3-59Z") +
      line("#ffe39b", 3, "M-5-51v7M4-51v7M-5-29v6M4-29v6");
    return vista("#262760", "#a791ed", stars, orb(127, 59, 48, "#fff5d9"),
      shape("#786cbd", "M0 53 48 88 87 75 148 97 222 67 252 84 320 36V160H0Z"),
      shape("#484280", "M0 89l45 8 29-6 69 39 113-26 64-21v77H0Z"),
      at(117, 126, .7, tower), at(193, 118, .85, tower), at(159, 127, 1.21, tower),
      shape("#191a39", "M120 128V85l28-19 26 19v41ZM163 130V92h49v38Z"),
      line("#fbcf87", 4, repeat(5, i => `M${130 + i * 9} 90v11`)),
      at(92, 137, .64, tower), at(210, 134, .65, tower), at(180, 124, .49, tower),
      shape("#191733", "M0 137l42-5 39-15 30-4 99-6 42 21 20-5 48 13v24H0Z"),
      forest([[[0, 139, 58], [55, 131, 20]], [[258, 132, 8], [320, 135, 52]]], 7, "#191733"));
  }

  function river() {
    const pavilion = shape("#654633", "M-25 0v-23h50V0ZM-34-26Q-21-21 0-42 19-22 34-26l-6 6h-56Z") +
      line("#ffdb91", 5, "M-16-17V-4M-7-17V-4M7-17V-4M16-17V-4");
    return vista("#79bdba", "#ffdfa4", orb(200, 55, 28, "#ff975c"), mist,
      shape("#779e8d", "M0 37l24-9 17 35 18-20 19 43 47 3 24-18 15 11 26-14 26 13 22-33 13-5 23 25 46-41v90H0Z"),
      shape("#e1deb3", "M0 83l86 9 183-10 51 7-227 8Z"),
      shape("#3e7470", "M0 77l49 8 49 18 41 2 79-9 42-19 60 10v32H0Z"),
      shape("#8ecabe", "M0 111H320V160H0Z"), at(222, 98, 1.03, pavilion), at(222, 71, .73, pavilion),
      at(72, 101, .74, pavilion), at(112, 51, 1, birds),
      line("#fff1ba", 2, "M150 115h66m-36 5h42m-20 6h10m-32 7h32m-9 6h17"),
      shape("#254c50", "M0 96h89Q157 68 203 94l117-5v36l-111-12-13-7-19-1q-26-31-56 4l-57 9L0 146Z"),
      line("#604833", 1.5, "M111 107V146"),
      shape("#fff1c9", "M108 110q-21 11-23 26l23 3Z"),
      shape("#3e393a", "M74 139l18 3h40l8-3-6 9H83ZM243 139l29-9 48 1v29h-98Z"));
  }

  function arena() {
    return vista("#241943", "#dc5833",
      shape("#ff913d", "M0 14 143 112 49 7ZM320 0 171 111 279 5Z"),
      shape("#352452", "M0 56 124 91h75l121-41v96H0Z"),
      line("#ffbd94", 3, "M0 78 125 103h73l122-31M0 84 123 109h75l122-31"),
      shape("#b8432c", "M0 121h320v39H0Z"),
      line("#ffb689", 2, "M0 130H320M88 160l48-30h46l49 30M119 156q43-17 83 0"),
      shape("#152043", "M97 17h122v72H97Z"),
      shape("#79bac9", "M103 23h110v60H103Z"),
      line("#e1f7ff", 4, "M106 26H210V80H106ZM133 77V49H183V77"),
      line("#243456", 3, "M130 76l10 38h34l11-38"),
      line("#fff0d5", 2, "M129 77l36 37m-23-37 33 33m-18-33 21 22m-8-22 11 11m4-11-36 37m24-37-33 33m19-33-23 22m10-22-13 11"),
      line("#ff3c1c", 7, "M124 76h67"),
      orb(111, 52, 22, "#171535"), orb(111, 52, 19, "#fb892f"),
      line("#442039", 2, "M94 42l33 20m-26 7 19-34M92 56q15-2 22-23m-8 38q4-14 23-21"));
  }

  function sky() {
    const haze = shape("#ebf2f6", cloud);
    const plane = shape("#202e49", "M-62-2l42-6 20-1-24-38 13 1L19-9l19 4q10 2 10 5t-10 4L17 8l-30 34-11 1L-1 7l-55-4-7 8h-9l4-12-4-14h8Z") +
      line("#a8c1c4", 1.5, "M48-14v28M-49-3l35-3m-4-36 25 31");
    return vista("#235587", "#9cd2dd", orb(213, 47, 22, "#fff3ca"),
      at(-54, 74, 1.31, haze), at(185, 84, 1.6, haze),
      shape("#72a4c6", "M0 106l208-35L0 117Z"),
      at(47, 121, 1.8, haze), at(-86, 120, 2, haze), at(201, 141, 2.2, haze),
      shape("#a0c1de", "M0 76l57 32 65 13 65 10 81-27 52-9v65H0Z"),
      at(-41, 177, 1.4, haze), at(134, 178, 1.8, haze),
      `<g transform="translate(153 70) rotate(-12)">${plane}</g>`,
      `<g transform="translate(236 92) rotate(-10) scale(.37)">${plane}</g>`);
  }

  function space() {
    return vista("#101637", "#403064", stars,
      `<defs>${gradient("planet", [[0, "#fff2c2"], [.4, "#f4987b"], [.8, "#ad4d86"], [1, "#542958"]])}</defs>`,
      `<g transform="rotate(-21 163 75)">
        <ellipse cx="163" cy="75" rx="120" ry="14" fill="none" stroke="#ab98e9" stroke-width="6"/>
        ${orb(163, 75, 57, "url(#art-planet)")}
        ${shape("#fdb67d", "M117 41Q152 57 213 48l4 8q-71 12-104-7ZM107 65q56 12 112 0v10q-51 12-113 0Z")}
        ${line("#ffead7", 6, "M43 75a120 14 0 0 0 240 0")}
        ${line("#c588da", 1.5, "M30 75a133 21 0 0 0 266 0")}
      </g>`,
      orb(69, 42, 12, "#ae9def"), orb(65, 39, 11, "#413879"),
      shape("#a577c6", "M0 118Q160 105 320 161H0Z"),
      shape("#191338", "M0 123l42-4 72 14 38-6 79 12 40 14 49-3v10H0Z"));
  }

  function shrine() {
    return vista("#ea6751", "#ffda88", orb(152, 59, 44, "#fff7c2"),
      shape("#e8874c", "M0 57l63 17 39-20 58 38 78-44 82 29v81H0Z"),
      shape("#984346", "M0 57l125 52 89-18 106-43v112H0Z"),
      shape("#50253a", "M0 14l67 55 41 48h93l47-44 72-50v137H0Z"),
      shape("#f4964b", "M127 113h65l49 47H77Z"),
      line("#8c3943", 4, "M117 122h88m-99 9h109m-123 11h136M82 155h154"),
      shape("#c82e24", "M114 47h13l-5 78h-16ZM194 47h13l8 78h-16ZM92 64h136v10H92ZM88 34q72 11 144 0l-9 15H97Z"),
      shape("#412338", "M77 26q83 14 166 0l-10 12Q160 49 87 38ZM151 44h18v23h-18ZM107 106h16v20h-18ZM198 106h16l2 20h-17Z"),
      shape("#ab2436", "M0 0h89l-7 19-34 15 9 19L0 77ZM320 0h-64l-9 17 16 12-15 25 72 6Z"),
      shape("#ff7a24", "M0 15l58 24-28 1 3 16L0 39ZM320 4l-51 23 19 4-21 23 53-19Z"),
      line("#ffc151", 3, "M74 80l7 4m-31-24 4 2m163 38 7-4m23-30 6-5M84 133l-4 4"));
  }

  function pines() {
    return vista("#4c6887", "#fad0a1", orb(200, 67, 29, "#ffeaba"),
      shape("#757e90", "M0 37l63 16 51-23 71 55 69-26 66-41v88H0Z"),
      shape("#7ca2a7", "M0 90h320v70H0Z"),
      forest([[[0, 99, 84], [125, 98, 32], [203, 95, 20], [320, 93, 66]]], 6, "#285162"),
      shape("#285162", "M0 92h179l141-8v11l-97 3-84 7L0 109Z"),
      shape("#934738", "M114 99V73l27-25 31 24v27Z"),
      shape("#51343d", "M170 99V71h29v28ZM106 76l35-33h35l31 33h-37L141 54l-25 22Z"),
      line("#ffc35e", 9, "M131 77v12m17-12v12m33-8v8"),
      line("#ffe0a9", 2, "M121 114h34m-22 5h27m-37 5h13m55-20h19m-19 8h34m-32 11h39m-33 9h18"),
      shape("#162e40", "M0 99l118 21-78 8 24 32H0ZM320 84l-73 21 17 15-48 40h104Z"),
      forest([[[0, 100, 100], [95, 120, 35]], [[251, 107, 32], [320, 87, 99]]], 14, "#162e40"));
  }

  function ruins() {
    const arch = shape("#665975", "M-33 0v-75h66V0H20v-39a20 20 0 0 0-40 0V0Z") +
      shape("#efd097", "M-37-80h74v7h-74ZM-33-73h6V0h-6ZM20-41h6V0h-6Z");
    return vista("#4f9ec0", "#ffda88", orb(140, 64, 31, "#fff7c9"), mist,
      shape("#7d9d84", "M0 74l87-17 33 39 73-17 23 9 104-18v90H0Z"),
      shape("#a2b553", "M0 97q128-25 320 21v42H0Z"), at(264, 105, .68, arch),
      at(183, 124, 1.3, arch), at(113, 119, .9, arch),
      shape("#56794e", "M0 100l53 7 68 18 88-13 53 11 58-11v48H0ZM138 20l-8-9 46 1 6 11-23 3-8 20-4-24Z"),
      shape("#f3cb79", "M183 119q-55 11-28 41h-53q-15-31 81-41Z"),
      at(57, 26, 1, birds), line("#ffe98c", 4, "M77 131l3-4m-8 18 4-2m153-15 3 4m19 7 4-2m29-11 4-4"));
  }  function desert() {
    return vista("#d35e45", "#ffdc84", orb(139, 60, 44, "#ffe4aa"), mist,
      shape("#cb6740", "M0 88l87-12 8-19 18-1 9 28 77 11 61-45 60 30v80H0Z"),
      shape("#8f4342", "M0 129l165-43 19-18 5-47 28-3 4 52 19 21 80 8v61H0Z"),
      shape("#f38c4a", "M165 86l19-18 5-47 15-2-6 50-9 18Z"),
      shape("#f7b55e", "M0 74Q110 91 320 137v23H0Z"),
      shape("#af4830", "M0 74q80 2 109 44L0 149Z"),
      shape("#773041", "M320 96Q151 112 69 160h251Z"),
      shape("#ea7635", "M320 96Q151 112 69 160l109-13q16-23 142-51Z"));
  }

  function snow() {
    return vista("#1f5182", "#a9dcf0", orb(203, 58, 33, "#fff2d2"), mist,
      shape("#6193b6", "M0 62l36-25 77 58 45-26 61 4 40-47 61 44v90H0Z"),
      shape("#386090", "M0 87 48 56l27 12 41-20 28-39 19 24 22 8 47 56 34-28 54 15v76H0Z"),
      shape("#effcfc", "M75 68l41-20 28-39 19 24 22 8 47 56-55-41 5 20-33-44-10 16-8-4-49 46 19-30Z"),
      shape("#92d5e2", "M144 9l-5 39-10 12-2 23-34 24 25-51Z M259 26l28 20-24-8-21 25Z"),
      shape("#dff8fa", "M0 90l79 29 89-21 88 15 64-30v77H0Z"),
      shape("#54afcf", "M165 99l-29 22 88 14-52 25h-72l74-21-65-16Z"),
      shape("#153768", "M0 83l74 42 49 10L0 160ZM320 52l-86 81 86-9Z"));
  }

  function ocean() {
    return vista("#258cc5", "#fff4b5", orb(204, 65, 31, "#fff6c6"),
      at(17, 59, .72, shape("#fff5dd", cloud)), at(207, 48, .89, shape("#fff5dd", cloud)),
      shape("#0ba6ba", "M0 88h320v72H0Z"),
      shape("#367687", "M9 91l58-13 8-28 35 5 15 23 19 10ZM219 90l57-29 35 9 9 22Z"),
      shape("#58dac9", "M0 123l121 6 120-16 79 6v41H0Z"),
      line("#fff9c1", 2, "M180 94h44m-32 6h23m-38 6h45M136 133h65m-83 5h63m-19 6h9M61 117h54"),
      shape("#fff", "M171 57l-35 53h35ZM176 65v45h23Z"),
      shape("#233f64", "M132 113h76l-17 10h-48ZM0 118l92 19 42 23H0Z"),
      shape("#114a51", "M34 138Q24 69 58 42h7q-28 27-21 96ZM58 46Q28 30 9 62q12-31 39-26Q26 20 15 21q28-10 46 11 26-28 53-13-32 5-42 20 29-17 48 12-28-10-52-3 15 4 18 37Q66 48 58 46Z"),
      at(146, 27, .9, birds));
  }

  function manor() {
    return vista("#26233a", "#ae705c", orb(210, 59, 33, "#efd798"), stars,
      shape("#3c3041", "M0 66l183 53 137-69v110H0Z"),
      shape("#1b1a2b", "M61 137V84l31-24 22 14V45l30-33 36 41h36l5-20h8v33l27 26h-13v52Z"),
      shape("#473340", "M121 128V55l25-31 25 31v73ZM178 128V92l25-27 25 27v36Z"),
      line("#fcab54", 6, "M137 57v14m18-14v14m-18 13v16m18-16v16m39-8v12m15-12v12M84 89v17"),
      shape("#110e1c", "M0 160v-43l123 8 13-14h20l11 12 153-18v55Z"),
      shape("#8f5551", "M136 120h20l45 40h-79Z"),
      line("#181827", 6, "M29 128 39 61 29 13M35 73l32-31 1-23M267 116l4-59-16-42m14 57 35-46"),
      line("#181827", 2, "M29 37 9 14m57 31 30-16m-43 28 2-34M266 45l-18-15m23 31 18-43m3 24 19 2"));
  }

  function neon() {
    return vista("#171356", "#38f7ee", stars,
      `<circle cx="168" cy="70" r="51" fill="none" stroke="#ffa1ec" stroke-width="7"/>`,
      shape("#2c4b8f", repeat(24, i => `M${14 * i} 121v-${31 + i * 37 % 49}h15v90Z`)),
      shape("#14153c", "M0 31h41v49h24V16h29v51h14v31h29V67h22v29h41V30h26v41h22V54h47V20h25v140H0Z"),
      line("#fa53cb", 4, "M7 41v37m67-56v63m31 9v16m52-37v38m48-77v44m65-16v48m32-86v21"),
      line("#3bf5e3", 3, "M14 42h16m-16 7h16m118 26v20m75-39v53m-143-57h12m-12 7h12m170 9v10m-70 24h7"),
      shape("#603791", "M0 116h320v44H0Z"),
      shape("#15b9c3", "M0 116h320l-102 4-48 40h-60l42-39Z"),
      shape("#2e245a", "M0 121h127l-79 39H0ZM219 120h101v40h-84Z"),
      line("#f863d2", 3, "M27 132h68m-61 9h39m68-10h33m59 1h36m-30 12h51"));
  }

  function village() {
    const house = shape("#ffddae", "M0 0v-27h33V0Z") +
      shape("#ae513a", "M-4-27 14-44 37-27ZM19-27h14V0H19Z") +
      line("#673c44", 4, "M6-21v6m7-6v6m-3 4v11");
    return vista("#f18d6b", "#fff3ad", orb(139, 62, 38, "#fff0b0"), mist,
      shape("#a36a70", "M0 87l86-42 71 34 46-26 30 7 87-34v134H0Z"),
      shape("#635574", "M0 60l37 14 39-3 41 27 60-26 95 16 48-25v97H0Z"),
      shape("#ffe3ad", "M163 96V49h23v47Z"), shape("#703e49", "M158 49l16-30 17 30Z"),
      orb(175, 60, 5, "#a56248"),
      repeat(9, i => at(16 + i * 34, 112 + Math.round(17 * Math.cos(i * .81)), .87, house)),
      repeat(8, i => at(-10 + i * 44, 144 + Math.round(12 * Math.cos(i)), 1.25, house)),
      shape("#2c4451", "M0 133l71-4 121 12 40-6 88-9v34H0Z"),
      forest([[[0, 138, 75], [80, 134, 18]], [[240, 138, 21], [320, 132, 76]]], 9, "#2c4451"));
  }

  function blocks() {
    const tree = shape("#633d42", "M-5 0h10v-48H-5Z") + shape("#106758", "M-15-22v-25h7v-12H8v12h8v25Z") +
      shape("#319661", "M-15-22v-25h7v-12h8v37Z");
    return vista("#3588ce", "#bdf1fa",
      shape("#fff6b0", "M138 24h32v32h-32Z"),
      shape("#fcffff", "M27 44h19V32h22v5h18v7h13v8H27ZM207 28h31V14h21v14h23v8h-75Z"),
      shape("#5b99bb", "M0 53h75v26h59v18h39V71h32V52h70V41h45v119H0Z"),
      shape("#5fbf54", "M0 72h71v22h47v20h66v-8h47V81h89v79H0Z"),
      shape("#358c53", "M0 83h71v23h47v18h66v-8h47V93h89v67H0Z"),
      shape("#3da5eb", "M118 114h66v10h32v16h50v20H99v-13h29v-16h-10Z"),
      shape("#88e5ff", "M118 114h66v4h-66ZM128 133h29v5h-29Z"),
      at(57, 74, 1, tree), at(89, 96, .75, tree), at(252, 84, 1, tree), at(217, 109, .68, tree),
      shape("#6c4944", "M0 117h53v18h27v25H0ZM258 137h21v-20h41v43h-62Z"),
      shape("#9ee544", "M0 110h53v12H0ZM53 127h27v12H53ZM258 129h21v12h-21ZM279 110h41v12h-41Z"));
  }

  function portal() {
    return vista("#18304c", "#87c9d2",
      shape("#dbe7ea", "M0 0h320l-97 43H99Z"),
      shape("#4c657d", "M65 0h190l-50 35h-91Z"),
      shape("#fffbdc", "M90 0h140l-5 4H95ZM115 20h90l-6 4h-78Z"),
      shape("#8598ab", "M0 0l99 43v63L0 160ZM320 0l-97 43v63l97 54Z"),
      shape("#31405f", "M0 0l52 23v109L0 160ZM320 0l-51 23v109l51 28Z"),
      shape("#182b45", "M0 160l99-54h124l97 54Z"),
      line("#688ca6", 1.5, "M97 106h127M78 118h164M45 135h230M80 160l49-54m31 0v54m80 0-49-54"),
      line("#e4f7fc", 4, "M50 23v89M75 34v69M245 34v69M270 23v89"),
      shape("#102344", "M99 106V43h124v63Z"),
      shape("#399cbd", "M106 160l40-54h30l36 54Z"),
      shape("#416280", "M116 80l22-37h44l22 37-22 36h-44Z"),
      shape("#81f9ff", "M122 80l19-32h38l19 32-19 32h-38Z"),
      shape("#152954", "M130 80l15-26h30l15 26-15 26h-30Z"),
      shape("#50c7e2", "M137 80l11-19h23l12 19-12 19h-23Z"),
      shape("#fffedc", "M143 80l8-14h17l9 14-9 14h-17Z"),
      shape("#ff9451", "M45 160l16-16h20l12-10h10l-26 26ZM270 160l-16-16h-20l-12-10h-10l26 26Z"),
      line("#e5fcf6", 3, "M102 160l33-42m82 42-32-42M38 58l-32-12m276 12 32-12"));
  }

  function urban() {
    const tower = (x, y, w) =>
      shape("#4c5356", `M${x} 123V${y}l${w} -5V123Z`) +
      shape("#908377", `M${x + w} ${y - 5}l11 4V123h-11Z`) +
      line("#aaa091", 1.7, repeat(Math.floor((112 - y) / 6), i => `M${x + 3} ${y + 5 + i * 6}l${w - 7} -2`));
    return vista("#827e7d", "#ffc395", orb(185, 71, 37, "#ffdaa2"),
      shape("#b69982", repeat(25, i => `M${i * 14} 120v-${31 + i * 37 % 45}h15v81Z`)),
      shape("#9b867a", "M0 68h76v22h58v-9h23v19h43V67h15V29h8v39h7V43h9v22h57v47H0Z"),
      at(215, 31, .42, shape("#928581", cloud)), at(232, 44, .69, shape("#ab9385", cloud)),
      tower(48, 30, 34), tower(102, 55, 24), tower(252, 26, 29), tower(218, 79, 22),
      line("#444449", 2, "M69 31V11m6 20V18M266 26V3m6 29V10"),
      shape("#d6ab85", "M0 128l153-27 167 25v34H0Z"),
      shape("#282f39", "M0 62h48v45l91 1-139 46ZM320 47h-29v48l-96 16 125 32Z"),
      shape("#5b5b59", "M0 160l145-54h36l139 54Z"),
      shape("#323843", "M24 160l125-54h24l101 54Z"),
      line("#ffe3af", 2.5, "M13 141l102-24m198 19-106-22m-54 26-2 16m3-28 1-7"),
      shape("#555155", "M110 93h104v5H110Zm25 4h5v17h-5Zm51 0h5v17h-5Z"));
  }

  function fuji() {
    const blooms = repeat(18, i => orb(2 + i * 43 % 94, 8 + i * 71 % 38, 8 + i * 13 % 12, i % 3 ? "#f6a4bd" : "#ffdfdb"));
    return vista("#6daed9", "#fee6c6", orb(197, 54, 36, "#fb776f"),
      shape("#485c97", "M31 100Q94 83 142 21h17Q201 76 275 101Z"),
      shape("#6579a8", "M31 100Q94 83 142 21h10l-29 74Z"),
      shape("#fff5e9", "M105 61Q123 44 142 21h17q17 22 40 39l-20-9 6 10-21-16 2 10-15-15-9 18-1-11-21 19 7-13Z"),
      shape("#43657b", "M0 57l81 22 57 11 39-11 44 3 99-31v61H0Z"),
      shape("#81a972", "M0 81l65 5 77 14 98-10 80-18v88H0Z"),
      shape("#25535d", "M0 79l116 27L0 129ZM320 76l-113 36 113 14ZM0 142l72 18H0Z"),
      shape("#faf3cb", "M165 95C50 121 258 100 67 160H211C227 100 85 121 165 95Z"),
      shape("#373d57", "M165 95C50 121 248 100 76 160H201C216 100 85 121 165 95Z"),
      line("#ffbe75", 3, "M151 117l7 3m5 6q3 3 1 7m-3 6-20 20"),
      shape("#593448", "M0 151V35l12 5 13 22 34-24 5 2-36 34-14 18V139l16 9ZM320 139l-22-5 4-34-31-31 5-3 31 23 5-51-20-15 5-2 23 7Z"),
      blooms, at(320, 35, -.67, blooms), at(256, 41, .83, blooms),
      line("#ffd7e4", 3, "M71 74l6 3m14-17 4-3m-36 52 5 2m155-25 5 4m14-24 8-1"));
  }

  // 每种题材按需绘制一次，再为每份 SVG 分配独立 ID。
  const drawings = {
    0: city, 1: pagoda, 2: highway,
    castle, river, arena, sky, space, shrine, pines, ruins,
    desert, snow, ocean, manor, neon, village, blocks, portal, urban, fuji
  };
  const covers = new Map();
  function cover(index) {
    const draw = Object.hasOwn(drawings, index) ? drawings[index] : city;
    if (!covers.has(draw)) covers.set(draw, draw());
    return svg("0 0 320 160", covers.get(draw));
  }

  window.NRArt = Object.freeze({ scene, cover, logo });
})();
