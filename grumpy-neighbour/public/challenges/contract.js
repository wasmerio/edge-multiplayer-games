// The challenge contract: what a rules module declares, and the fixed wire it maps onto.
export const SLOTS = { signals: 6, player: 6, shared: 8 };
export const SIGNAL_MAX = 255;
export const PLAYER_MAX = 255;
export const SHARED_MAX = 65535;

export const LENGTH = { short: 15, medium: 30, long: 60 };
export const CATEGORIES = ["voice", "body", "fingers", "brain"];
export const KIT = { mic: 1, camera: 2, keyboard: 4 };
export const SENSOR_KIT = { tap: 0, level: KIT.mic, pitch: KIT.mic, motion: KIT.camera, arms: KIT.camera, text: KIT.keyboard, code: KIT.keyboard };

const FUNCTIONS = ["setup", "start", "step", "publish", "score", "done", "perfect"];

export function validate(def) {
  const problems = [];
  const names = (key, cap) => {
    const list = def[key];
    if (!Array.isArray(list) || list.some((name) => typeof name !== "string")) problems.push(`${key} must be a list of names`);
    else if (list.length > cap) problems.push(`${key} names ${list.length} slots, the wire has ${cap}`);
    else if (new Set(list).size !== list.length) problems.push(`${key} repeats a name`);
  };
  if (!/^[a-z][a-z0-9-]*$/.test(def.id ?? "")) problems.push("id must be a lowercase slug");
  if (!CATEGORIES.includes(def.category)) problems.push(`category must be one of ${CATEGORIES.join(", ")}`);
  if (typeof def.verb !== "string" || def.verb.split(/\s+/).length > 4) problems.push("verb must be a few words");
  if (def.cast !== "all" && !(Number.isInteger(def.cast) && def.cast >= 1 && def.cast <= 8)) problems.push('cast must be 1 to 8 or "all"');
  if (!Array.isArray(def.sensors) || def.sensors.some((name) => !(name in SENSOR_KIT))) problems.push(`sensors must be from ${Object.keys(SENSOR_KIT).join(", ")}`);
  if (!(def.length in LENGTH)) problems.push(`length must be one of ${Object.keys(LENGTH).join(", ")}`);
  if (def.timeout !== "score" && def.timeout !== "fail") problems.push('timeout must be "score" or "fail"');
  names("signals", SLOTS.signals);
  names("player", SLOTS.player);
  names("shared", SLOTS.shared);
  for (const name of FUNCTIONS) if (typeof def[name] !== "function") problems.push(`missing ${name}()`);
  if (problems.length) throw new Error(`challenge ${def.id ?? "?"}: ${problems.join("; ")}`);
  return def;
}

export const kitOf = (def) => def.sensors.reduce((mask, name) => mask | SENSOR_KIT[name], 0);
export const ticksOf = (def, tickHz) => LENGTH[def.length] * tickHz;

// A player's named values as the intent the wire carries: what a sensor, a bot or a test sends.
export function toIntent(def, named = {}) {
  const intent = {};
  if (named.act) intent.act = 1;
  def.signals.forEach((name, k) => { if (named[name]) intent[`s${k}`] = named[name]; });
  return intent;
}

// The named slots a challenge published, read back from a snapshot.
export const readShared = (def, snap) => Object.fromEntries(def.shared.map((name, k) => [name, snap.g[k]]));
export const readPlayer = (def, snap, seat) => Object.fromEntries(def.player.map((name, k) => [name, snap[`p${k}`][seat]]));
