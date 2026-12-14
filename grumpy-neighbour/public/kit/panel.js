// The panel: page elements for everything with words or text entry. The stylesheet owns the look.
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// A challenge's own stylesheet, beside its view: linked once, when the view first loads.
const linked = new Set();
export function sheet(url) {
  const href = String(url);
  if (linked.has(href)) return;
  linked.add(href);
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
}

// Shows one view at a time. A view is rebuilt only when its key changes, so a frame costs nothing.
export function createPanel(root) {
  let shown = null;
  return {
    root,
    show(key, build) {
      if (key === shown) return false;
      shown = key;
      root.dataset.view = String(key).split(":")[0];
      root.replaceChildren(...[build()].flat().filter(Boolean));
      return true;
    },
    clear() {
      if (shown === null) return;
      shown = null;
      root.replaceChildren();
      delete root.dataset.view;
    },
  };
}

export function card({ kicker, title, lines = [], tone }) {
  const node = el("div", "card");
  if (tone) node.dataset.tone = tone;
  if (kicker) node.append(el("p", "kicker", kicker));
  if (title) node.append(el("h2", "title", title));
  for (const line of lines) if (line) node.append(el("p", "line", line));
  return node;
}

export function chips(items) {
  const list = el("ul", "chips");
  for (const item of items) {
    const chip = el("li", "chip", item.text);
    if (item.state) chip.dataset.state = item.state;
    if (item.colour) chip.style.setProperty("--chip", item.colour);
    list.append(chip);
  }
  return list;
}

// The line under a challenge: every performer's number, or past four performers this player's alone.
export function tally(cast, mine, each) {
  const shown = cast.length > 4 ? (mine ? [mine] : []) : cast;
  return shown.map((member) => `${cast.length > 4 ? "You" : member.name} ${each(member)}`).join(" · ");
}

// A line of text that changes often: set it without rebuilding the view.
export function live(className, text = "") {
  const node = el("p", className, text);
  let last = text;
  return { node, set(next) { if (next !== last) { last = next; node.textContent = next; } } };
}
