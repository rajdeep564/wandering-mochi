// Wandering Mochi website: smooth scrolling, copy buttons and the souvenir shelf. Plain JS.
// Everything that comes from the crawled diary is inserted with textContent.
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Pixel drawings, as [rows, [colour, path]...], by the names in crawler/sniff.js.
  const DRAWINGS = {
    "a fish": [9, [["#2f6f86", "M4 1h3v1h-3zM3 2h1v1h-1zM7 2h1v1h-1zM9 2h1v1h-1zM1 3h1v1h-1zM7 3h1v1h-1zM9 3h1v1h-1zM0 4h1v1h-1zM9 4h1v1h-1zM0 5h1v1h-1zM9 5h1v1h-1zM1 6h1v1h-1zM7 6h1v1h-1zM9 6h1v1h-1zM3 7h1v1h-1zM7 7h1v1h-1zM9 7h1v1h-1zM4 8h3v1h-3z"], ["#5aa7bd", "M4 2h3v1h-3zM2 3h5v1h-5zM8 3h1v1h-1zM1 4h1v1h-1zM3 4h1v1h-1zM5 4h4v1h-4zM1 5h4v1h-4zM6 5h3v1h-3zM6 6h1v1h-1zM8 6h1v1h-1z"], ["#1d2925", "M2 4h1v1h-1z"], ["#a9d8e2", "M4 4h1v1h-1zM5 5h1v1h-1zM2 6h4v1h-4zM4 7h3v1h-3z"]]],
    "a feather": [11, [["#6f948a", "M8 0h2v1h-2zM7 1h2v1h-2zM5 2h3v1h-3zM9 2h1v1h-1zM4 3h3v1h-3zM8 3h1v1h-1zM3 4h3v1h-3zM7 4h2v1h-2zM2 5h3v1h-3zM6 5h2v1h-2zM2 6h2v1h-2zM5 6h2v1h-2zM2 7h1v1h-1zM4 7h2v1h-2zM3 8h1v1h-1z"], ["#3c5a53", "M9 1h1v1h-1zM8 2h1v1h-1zM7 3h1v1h-1zM6 4h1v1h-1zM5 5h1v1h-1zM4 6h1v1h-1zM3 7h1v1h-1zM2 8h1v1h-1z"], ["#f3ead2", "M1 9h1v1h-1zM0 10h1v1h-1z"]]],
    "some yarn": [11, [["#2f6f86", "M3 1h4v1h-4zM2 2h1v1h-1zM7 2h1v1h-1zM1 3h1v1h-1zM8 3h1v1h-1zM1 4h1v1h-1zM8 4h1v1h-1zM1 5h1v1h-1zM8 5h1v1h-1zM1 6h1v1h-1zM8 6h1v1h-1zM1 7h1v1h-1zM8 7h1v1h-1zM2 8h1v1h-1zM7 8h1v1h-1zM3 9h4v1h-4z"], ["#4f9bb3", "M3 2h2v1h-2zM6 2h1v1h-1zM2 3h1v1h-1zM4 3h3v1h-3zM3 4h3v1h-3zM7 4h1v1h-1zM2 5h3v1h-3zM6 5h2v1h-2zM2 6h2v1h-2zM5 6h2v1h-2zM3 7h3v1h-3zM7 7h1v1h-1zM3 8h1v1h-1zM5 8h2v1h-2zM7 9h2v1h-2zM8 10h2v1h-2z"], ["#8cc6d6", "M5 2h1v1h-1zM3 3h1v1h-1zM7 3h1v1h-1zM2 4h1v1h-1zM6 4h1v1h-1zM5 5h1v1h-1zM4 6h1v1h-1zM7 6h1v1h-1zM2 7h1v1h-1zM6 7h1v1h-1zM4 8h1v1h-1z"]]],
    "an acorn": [11, [["#6b4226", "M4 0h2v1h-2zM4 1h1v1h-1zM2 2h2v1h-2zM6 2h2v1h-2zM1 3h1v1h-1zM4 3h1v1h-1zM7 3h1v1h-1zM0 4h2v1h-2zM4 4h1v1h-1zM7 4h1v1h-1zM8 5h1v1h-1zM8 6h1v1h-1zM8 7h1v1h-1z"], ["#8d5a33", "M4 2h2v1h-2zM2 3h2v1h-2zM5 3h2v1h-2zM8 3h1v1h-1zM2 4h2v1h-2zM5 4h2v1h-2zM8 4h2v1h-2z"], ["#c98a45", "M1 5h1v1h-1zM3 5h5v1h-5zM1 6h1v1h-1zM3 6h5v1h-5zM1 7h2v1h-2zM4 7h4v1h-4zM2 8h6v1h-6zM3 9h4v1h-4zM4 10h2v1h-2z"], ["#e3ab63", "M2 5h1v1h-1zM2 6h1v1h-1zM3 7h1v1h-1z"]]],
    "a shiny button": [10, [["#7b8a86", "M3 0h4v1h-4zM2 1h1v1h-1zM7 1h1v1h-1zM1 2h1v1h-1zM8 2h1v1h-1zM0 3h1v1h-1zM9 3h1v1h-1zM0 4h1v1h-1zM9 4h1v1h-1zM0 5h1v1h-1zM9 5h1v1h-1zM0 6h1v1h-1zM9 6h1v1h-1zM1 7h1v1h-1zM8 7h1v1h-1zM2 8h1v1h-1zM7 8h1v1h-1zM3 9h4v1h-4z"], ["#c9d6d1", "M3 1h4v1h-4zM2 2h1v1h-1zM5 2h3v1h-3zM1 3h1v1h-1zM3 3h6v1h-6zM1 4h1v1h-1zM3 4h1v1h-1zM6 4h3v1h-3zM1 5h8v1h-8zM1 6h3v1h-3zM6 6h3v1h-3zM2 7h6v1h-6zM3 8h4v1h-4z"], ["#ffffff", "M3 2h2v1h-2zM2 3h1v1h-1zM2 4h1v1h-1z"], ["#4b5955", "M4 4h2v1h-2zM4 6h2v1h-2z"]]],
    "one sock": [11, [["#d8432f", "M3 0h4v1h-4zM3 2h4v1h-4zM3 4h4v1h-4zM3 5h4v1h-4zM2 6h5v1h-5zM1 7h6v1h-6zM0 8h6v1h-6zM0 9h5v1h-5zM1 10h5v1h-5z"], ["#f3ead2", "M3 1h4v1h-4zM3 3h4v1h-4zM7 7h1v1h-1zM6 8h2v1h-2zM5 9h2v1h-2z"]]],
    "a leaf": [11, [["#3f6b3a", "M8 0h2v1h-2zM5 1h2v1h-2zM9 1h1v1h-1zM3 2h2v1h-2zM9 2h1v1h-1zM2 3h1v1h-1zM8 3h1v1h-1zM1 4h1v1h-1zM8 4h1v1h-1zM1 5h1v1h-1zM8 5h1v1h-1zM0 6h1v1h-1zM7 6h1v1h-1zM0 7h1v1h-1zM6 7h1v1h-1zM0 8h2v1h-2zM4 8h2v1h-2zM0 9h1v1h-1zM2 9h2v1h-2zM0 10h1v1h-1z"], ["#68994f", "M7 1h2v1h-2zM5 2h2v1h-2zM8 2h1v1h-1zM3 3h3v1h-3zM7 3h1v1h-1zM2 4h3v1h-3zM6 4h2v1h-2zM2 5h2v1h-2zM5 5h3v1h-3zM1 6h2v1h-2zM4 6h3v1h-3zM1 7h1v1h-1zM3 7h3v1h-3zM2 8h2v1h-2z"], ["#9cc46e", "M7 2h1v1h-1zM6 3h1v1h-1zM5 4h1v1h-1zM4 5h1v1h-1zM3 6h1v1h-1zM2 7h1v1h-1z"]]],
    "a friendly bug": [11, [["#1d2925", "M2 0h1v1h-1zM7 0h1v1h-1zM3 1h1v1h-1zM6 1h1v1h-1zM3 2h4v1h-4zM2 3h1v1h-1zM4 3h2v1h-2zM7 3h1v1h-1zM4 4h2v1h-2zM2 5h1v1h-1zM4 5h2v1h-2zM4 6h2v1h-2zM7 6h1v1h-1zM1 7h1v1h-1zM4 7h2v1h-2zM4 8h2v1h-2zM8 8h1v1h-1zM2 9h1v1h-1zM4 9h2v1h-2zM4 10h2v1h-2z"], ["#f3ead2", "M3 3h1v1h-1zM6 3h1v1h-1z"], ["#c63d2b", "M1 4h3v1h-3zM6 4h3v1h-3zM0 5h2v1h-2zM3 5h1v1h-1zM6 5h4v1h-4zM0 6h4v1h-4zM6 6h1v1h-1zM8 6h2v1h-2zM0 7h1v1h-1zM2 7h2v1h-2zM6 7h4v1h-4zM0 8h4v1h-4zM6 8h2v1h-2zM9 8h1v1h-1zM1 9h1v1h-1zM3 9h1v1h-1zM6 9h3v1h-3zM2 10h2v1h-2zM6 10h2v1h-2z"]]],
  };

  // Smooths the mouse wheel and menu links. Touch stays native. Lenis respects reduced motion.
  const lenis = new Lenis({ autoRaf: true });

  // Lenis's own link handling lets the browser jump first, which flashes. Keyboard visitors keep
  // the browser's jump, because it also moves their focus.
  document.addEventListener("click", (event) => {
    const isPlainClick = event.detail > 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const hash = isPlainClick && event.target.closest('a[href^="#"]')?.getAttribute("href");
    const target = hash && document.getElementById(hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (hash !== location.hash) history.pushState(null, "", hash);
    lenis.scrollTo(target);
  });

  /* ---------- Copy buttons ---------- */

  const copyStatus = document.getElementById("copy-status");

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-copy]");
    if (!button) return;
    const source = document.getElementById(button.dataset.copy);
    let copied = true;
    try {
      await navigator.clipboard.writeText(source.textContent.trim());
    } catch {
      copied = false;
      window.getSelection().selectAllChildren(source);
    }
    button.textContent = copied ? "Copied" : "Ctrl+C";
    copyStatus.textContent = copied ? "Copied to clipboard." : "Could not copy. The text is selected, so you can copy it yourself.";
    clearTimeout(button.resetTimer);
    button.resetTimer = setTimeout(() => (button.textContent = "Copy"), 2000);
  });

  /* ---------- Souvenirs ---------- */

  const shelf = document.getElementById("shelf");
  if (!shelf) return;
  const found = document.getElementById("found");

  function drawSouvenir({ name, emoji }) {
    const drawing = Object.hasOwn(DRAWINGS, name) && DRAWINGS[name];
    if (!drawing) {
      const text = document.createElement("span");
      text.className = "emoji";
      text.textContent = emoji;
      return text;
    }
    const svg = document.createElementNS(SVG_NS, "svg");
    // The drawings differ in height, so a shared box keeps them all standing on the shelf.
    svg.setAttribute("viewBox", `0 ${drawing[0] - 11} 10 11`);
    for (const [fill, d] of drawing[1]) {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("fill", fill);
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  function day(iso) {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
  }

  // One visit for each kind of souvenir, and how many times she has brought it home.
  // It is the newest visit, or the newest with a different review from its neighbour's.
  function collect(stops) {
    const kinds = new Map();
    for (const stop of stops) {
      if (!stop?.host || !stop.souvenir?.name) continue;
      const visits = kinds.get(stop.souvenir.name);
      if (visits) visits.push(stop);
      else kinds.set(stop.souvenir.name, [stop]);
    }
    let lastReview = stops[0]?.review;
    return [...kinds.values()].map((visits) => {
      const stop = visits.find(({ review }) => review !== lastReview) ?? visits[0];
      lastReview = stop.review;
      return { stop, times: visits.length };
    });
  }

  function describe({ stop, times }) {
    const name = stop.souvenir.name;
    const title = document.createElement("strong");
    title.textContent = name[0].toUpperCase() + name.slice(1);
    const host = document.createElement("a");
    host.href = `https://${stop.host}/`;
    host.rel = "noopener nofollow";
    host.textContent = stop.host;
    const often = times === 1 ? "The only one she has." : `She has brought home ${times} of these.`;
    found.replaceChildren(title, ` from `, host, `, ${day(stop.at)}. ${often}`, document.createElement("br"), `Her review: \u201c${stop.review}\u201d`);
  }

  function fillShelf(kinds) {
    const buttons = kinds.map((kind) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", kind.stop.souvenir.name);
      button.append(drawSouvenir(kind.stop.souvenir));
      button.addEventListener("click", () => choose(kind, button));
      return button;
    });
    function choose(kind, button) {
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      describe(kind);
      window.playSouvenir?.(kind.stop.souvenir.name, button);
    }
    shelf.replaceChildren(...buttons);
    found.textContent = "Pick one up.";
  }

  function showTotals(sites) {
    const visited = Object.values(sites).filter((site) => site?.visits > 0);
    const visits = visited.reduce((total, site) => total + site.visits, 0);
    const places = visited.length === 1 ? "1 website" : `${visited.length} websites`;
    document.getElementById("totals").textContent = `${visits} ${visits === 1 ? "visit" : "visits"} to ${places} so far. She is open to suggestions.`;
  }

  function showBadge(host) {
    const badge = document.getElementById("badge");
    badge.alt = `Mochi's badge for ${host}`;
    badge.addEventListener("load", () => (badge.hidden = false), { once: true });
    badge.src = `badges/${encodeURIComponent(host)}.svg`;
  }

  async function loadDiary() {
    try {
      const response = await fetch("diary.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(String(response.status));
      const diary = await response.json();
      const kinds = collect(Array.isArray(diary.stops) ? diary.stops : []);
      if (!kinds.length) {
        found.textContent = "Nothing yet, actually. She is still packing, which mostly means sitting in the bag.";
        return;
      }
      showTotals(diary.sites ?? {});
      fillShelf(kinds);
      showBadge(kinds[0].stop.host);
    } catch {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "solid";
      retry.textContent = "Try again";
      retry.addEventListener("click", loadDiary);
      found.replaceChildren("Her diary is underneath her and she will not move. ", retry);
    }
  }

  loadDiary();
})();
