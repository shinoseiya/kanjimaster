const masks = {
  topThird: "inset(0 0 66.6667% 0)",
  topHalf: "inset(0 0 50% 0)",
};

export function renderHint(container, answer, mask) {
  const label = mask === "topThird" ? "漢字の上3分の1" : "漢字の上半分";
  const visual = document.createElement("div");
  visual.className = "hint-characters";
  visual.setAttribute("aria-hidden", "true");
  for (const char of answer) {
    const cell = document.createElement("span");
    const glyph = document.createElement("span");
    glyph.textContent = char;
    if (/\p{Script=Han}/u.test(char)) {
      cell.className = "hint-cell";
      glyph.style.clipPath = masks[mask];
    }
    cell.append(glyph);
    visual.append(cell);
  }
  container.setAttribute("aria-label", label);
  container.replaceChildren(visual);
}

