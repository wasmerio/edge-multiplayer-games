// How each house and street looks and is called: drawn from the seed on every peer, never sent.
import { stream } from "../kit/rng.js";

const WALLS = ["#7c4a4a", "#4f6a8a", "#6b5a86", "#4d7a68", "#8a6a45", "#5c5f7e"];
const ROOFS = ["#3a2433", "#263653", "#2f2a44", "#1f3a3a"];
const DOORS = ["#b3413f", "#2f6f5a", "#c98a2b", "#3a5fb0"];
const NEIGHBOURS = ["Mr. Frost", "Mrs. Humbug", "Old Grimble", "Ms. Sourby", "Dr. Glower", "Mr. Mutter", "Aunt Brambles", "Captain Scowl", "Mrs. Niggle", "Mr. Harrumph", "Lady Tut", "Grandpa Grouch"];
const FIRST = ["Mistletoe", "Holly", "Tinsel", "Cinnamon", "Snowdrop", "Lantern", "Gingerbread", "Chimney", "Frostbite", "Nutcracker"];
const LAST = ["Lane", "Row", "Hill", "Close", "Crescent", "Way"];

export function lookOf(seed, street, house) {
  const rng = stream(seed, `house:${street}:${house}:look`);
  return {
    wall: rng.pick(WALLS), roof: rng.pick(ROOFS), door: rng.pick(DOORS),
    name: rng.pick(NEIGHBOURS), number: 1 + street * 8 + house * 2 + rng.int(0, 1),
  };
}

export const streetName = (seed, street) => {
  const rng = stream(seed, `street:${street}:name`);
  return `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
};

export const neighbourhoodName = (seed) => {
  const rng = stream(seed, "neighbourhood:name");
  return `${rng.pick(FIRST)} ${rng.pick(["Hollow", "Heights", "Village", "Quarter", "Green"])}`;
};
