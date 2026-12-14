// Canvas colours and type: a snowy street at night, lit from the windows.
export const PALETTE = ["#e84a5f", "#2a9d8f", "#f4a261", "#4d8dff", "#c77dff", "#ffd166", "#52b788", "#ff8fab"];
export const INK = "#f4f1e8";
export const NIGHT = "#0e1730";
export const DUSK = "#27365f";
export const SNOW = "#dfe8f5";
export const SNOW_SHADE = "#b9c8de";
export const SNOW_DEEP = "#8497bb";
export const HILL = "#2b3b6b";
export const FIR = "#1f4a45";
export const WOOD = "#4a3530";
export const CREAM = "#efe6d2";
export const SKIN = "#f3d9c2";
export const DARK = "#1c1f33";
export const GLASS = "#1b2440";
export const WARM = "#ffd27a";
export const GOLD = "#ffc94d";
export const PINE = "#4fd1b5";
export const GRUMPY = "#8a93a8";
export const OUTLINE = { colour: "rgba(8, 12, 28, 0.85)", width: 5 };
export const DISPLAY = '"Avenir Next", "Segoe UI Variable Display", "Segoe UI", Ubuntu, "Noto Sans Display", "Noto Sans", system-ui, sans-serif';
export const MOOD_COLOUR = ["#5a6482", GRUMPY, WARM, GOLD];
export const MOOD_WORD = ["not visited", "still grumpy", "happy", "delighted"];

// A lighter (amount above 0) or darker shade of a #rrggbb colour.
export function shade(hex, amount) {
  const to = amount > 0 ? 255 : 0;
  const part = (at) => { const v = parseInt(hex.slice(at, at + 2), 16); return Math.round(v + (to - v) * Math.abs(amount)).toString(16).padStart(2, "0"); };
  return `#${part(1)}${part(3)}${part(5)}`;
}
