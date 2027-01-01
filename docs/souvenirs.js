// What each souvenir does when it is picked up. Plain JS, no dependencies.
// Every act borrows the drawing from its shelf button and always gives it back.
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const room = window.mochiRoom;
  const layer = document.getElementById("actors");
  const GRAVITY = 2400;
  let running = null;

  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
  const mix = (from, to, t) => from + (to - from) * t;
  const ease = (t) => t * t * (3 - 2 * t);

  /* ---------- Timing ---------- */

  // Calls step(seconds since start, seconds since last frame) until it returns true.
  function loop(act, step) {
    return new Promise((resolve, reject) => {
      let startedAt;
      let lastAt;
      requestAnimationFrame(function frame(now) {
        if (act.stopped || !room.isOut()) {
          reject(act);
          return;
        }
        startedAt ??= now;
        const passed = Math.min((now - (lastAt ?? now)) / 1000, 0.05);
        lastAt = now;
        if (step((now - startedAt) / 1000, passed)) resolve();
        else requestAnimationFrame(frame);
      });
    });
  }

  const tween = (act, seconds, draw) => loop(act, (time) => {
    draw(Math.min(time / seconds, 1), time);
    return time >= seconds;
  });
  const wait = (act, seconds) => tween(act, seconds, () => {});

  /* ---------- Things on stage ---------- */

  function add(act, node, className) {
    if (className) node.setAttribute("class", className);
    layer.append(node);
    act.props.push(node);
    return node;
  }

  // The souvenir itself, off the shelf. x and y are its middle.
  function pickUp(act) {
    const drawing = act.button.firstElementChild;
    const box = drawing.getBoundingClientRect();
    const node = add(act, document.createElement("div"), "piece");
    node.append(drawing.cloneNode(true));
    node.style.width = `${box.width}px`;
    act.button.classList.add("away");
    const piece = { node, w: box.width, h: box.height, x: box.left + box.width / 2, y: box.top + box.height / 2, turn: 0, flip: 1 };
    piece.draw = () => {
      // Turning in steps keeps it looking like pixel art.
      const turn = Math.round(piece.turn / 15) * 15;
      node.style.transform = `translate(${Math.round(piece.x - piece.w / 2)}px, ${Math.round(piece.y - piece.h / 2)}px) rotate(${turn}deg) scaleX(${piece.flip})`;
    };
    piece.draw();
    return piece;
  }

  // Things roll towards the side with more room.
  const roomySide = (piece) => (piece.x > room.size().width * 0.55 ? -1 : 1);
  const floorFor = (piece) => room.size().groundY - piece.h / 2;

  async function fall(act, piece, { vx = 0, bounce = 0.5, spin = 0, friction = 2 } = {}) {
    let vy = -260;
    await loop(act, (time, passed) => {
      const ground = floorFor(piece);
      vy += GRAVITY * passed;
      piece.y += vy * passed;
      piece.x = clamp(piece.x + vx * passed, piece.w / 2, room.size().width - piece.w / 2);
      piece.turn += spin * vx * passed;
      if (piece.y >= ground) {
        piece.y = ground;
        vy = vy > 200 ? -vy * bounce : 0;
        vx *= 0.8;
      }
      if (piece.y === ground) vx *= Math.exp(-friction * passed);
      piece.draw();
      return time > 0.3 && piece.y === ground && vy === 0 && Math.abs(vx) < 12;
    });
  }

  async function goHome(act, piece) {
    const from = { x: piece.x, y: piece.y, turn: piece.turn % 360 };
    await tween(act, 0.7, (t) => {
      const home = act.button.firstElementChild.getBoundingClientRect();
      const k = ease(t);
      piece.x = mix(from.x, home.left + home.width / 2, k);
      piece.y = mix(from.y, home.top + home.height / 2, k) - Math.sin(t * Math.PI) * 70;
      piece.turn = mix(from.turn, 0, k);
      piece.draw();
    });
  }

  // A second Mochi for short visits, because the real one is out.
  function callMochi(act, from) {
    const { pixel, groundY } = room.size();
    const size = pixel * 32;
    const node = add(act, document.createElement("div"), "cat visiting");
    const sprite = document.createElement("span");
    sprite.className = "sprite";
    node.append(sprite);
    node.style.width = node.style.height = `${size}px`;
    const cat = { x: from, size };
    cat.draw = (pose, time = 0) => {
      sprite.style.backgroundPosition = room.pose(pose, time);
      sprite.style.transform = room.onTheFloor(pose);
      node.style.transform = `translate(${Math.round(cat.x - size / 2)}px, ${Math.round(groundY - size)}px)`;
    };
    cat.say = (text) => {
      const line = add(act, document.createElement("p"), "say");
      line.textContent = text;
      const half = line.offsetWidth / 2;
      line.style.transform = `translate(${Math.round(clamp(cat.x, half + 12, room.size().width - half - 12) - half)}px, ${Math.round(groundY - size - 26)}px)`;
      return line;
    };
    cat.draw("idle");
    return cat;
  }

  const runSpeed = () => Math.max(420, room.size().width * 0.55);

  async function runTo(act, cat, goal, along = () => {}) {
    await loop(act, (time, passed) => {
      const left = goal - cat.x;
      cat.x += Math.sign(left) * Math.min(Math.abs(left), runSpeed() * passed);
      cat.draw(left > 0 ? "E" : "W", time * 12);
      along();
      return Math.abs(goal - cat.x) < 1;
    });
  }

  function pixels(rows, colors, unit) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${rows[0].length} ${rows.length}`);
    svg.setAttribute("width", rows[0].length * unit);
    svg.setAttribute("height", rows.length * unit);
    svg.setAttribute("shape-rendering", "crispEdges");
    for (const [key, fill] of Object.entries(colors)) {
      const path = document.createElementNS(SVG_NS, "path");
      let d = "";
      rows.forEach((row, y) => [...row].forEach((cell, x) => (d += cell === key ? `M${x} ${y}h1v1h-1z` : "")));
      path.setAttribute("fill", fill);
      path.setAttribute("d", d);
      svg.append(path);
    }
    return svg;
  }

  const TREE = [
    "......aaaaa......", "....aabbbbaaa....", "...abbcbbbbbba...", "..abbccbbbabbba..", ".abbbbbbbaabbbba.", ".abbcbbabbbbcbba.",
    "abbccbbbbbbccbbba", "abbbbbbabbbbbbbba", "aabbabbbbbbabbbaa", ".aabbbbaabbbbbaa.", "...aaaabdaaaaa...", "......d.dd.......",
    ".......ddd.......", "........dd.......", "........dd.......", "........dd.......", "........dd.......", ".......dddd......",
  ];

  /* ---------- The acts ---------- */

  const acts = {
    // Slow, and in no hurry to arrive.
    async "a feather"(act) {
      const piece = pickUp(act);
      const start = { x: piece.x, y: piece.y };
      const ground = floorFor(piece);
      const swing = Math.min(150, room.size().width * 0.16);
      const drift = Math.min(room.size().width * 0.3, room.size().width - start.x - swing - piece.w);
      await tween(act, 5.2, (t, time) => {
        const arc = Math.sin(time * 2.1);
        piece.x = start.x + drift * t + arc * swing * Math.min(t * 4, 1) * (1 - t * 0.5);
        piece.y = mix(start.y, ground, t) - Math.abs(arc) * 26 * (1 - t);
        piece.turn = Math.cos(time * 2.1) * 42 * (1 - t) + 45 * t;
        piece.draw();
      });
      await wait(act, 0.9);
      await goHome(act, piece);
    },

    // Plants itself.
    async "an acorn"(act) {
      const piece = pickUp(act);
      await fall(act, piece, { vx: Math.min(190, room.size().width * 0.28) * roomySide(piece), bounce: 0.55, spin: 1.4, friction: 2.4 });
      await wait(act, 0.35);
      const { pixel, groundY } = room.size();
      const tree = add(act, document.createElement("div"), "piece tree");
      tree.append(pixels(TREE, { a: "#3f6b3a", b: "#68994f", c: "#9cc46e", d: "#6b4226" }, pixel * 1.6));
      const w = tree.offsetWidth;
      tree.style.transform = `translate(${Math.round(piece.x - w / 2)}px, ${Math.round(groundY - tree.offsetHeight)}px)`;
      const grow = (t) => (tree.firstElementChild.style.transform = `scale(${Math.round(t * 9) / 9})`);
      grow(0);
      await tween(act, 1.1, (t) => {
        grow(ease(t));
        piece.node.style.opacity = t > 0.25 ? 0 : 1;
      });
      await tween(act, 2.2, (t, time) => (tree.firstElementChild.style.rotate = `${Math.round(Math.sin(time * 3) * 2)}deg`));
      await tween(act, 0.5, (t) => {
        grow(1 - ease(t));
        piece.node.style.opacity = t > 0.7 ? 1 : 0;
      });
      await goHome(act, piece);
    },

    // Keeps hold of the shelf and lets everything else go.
    async "some yarn"(act) {
      const piece = pickUp(act);
      const hook = { x: piece.x, y: piece.y + piece.h / 2 };
      const svg = add(act, document.createElementNS(SVG_NS, "svg"), "thread");
      const line = document.createElementNS(SVG_NS, "path");
      svg.append(line);
      layer.prepend(svg);
      const ground = room.size().groundY;
      const drawThread = () => {
        const x = piece.x;
        const y = piece.y + piece.h * 0.35;
        if (y < ground - piece.h * 0.5) {
          line.setAttribute("d", `M${hook.x} ${hook.y}Q${hook.x - 14} ${(hook.y + y) / 2} ${x} ${y}`);
          return;
        }
        let d = `M${hook.x} ${hook.y}C${hook.x - 22} ${mix(hook.y, ground, 0.5)} ${hook.x - 30} ${ground - 4} ${hook.x + 10} ${ground - 4}`;
        const length = x - hook.x - 10;
        for (let at = 24; at < length; at += 24) d += `L${hook.x + 10 + at} ${ground - 4 + Math.sin(at / 34) * 9}`;
        line.setAttribute("d", `${d}L${x} ${ground - 4}`);
      };
      const from = piece.y;
      await tween(act, 0.45, (t) => {
        piece.y = mix(from, floorFor(piece), t * t);
        piece.draw();
        drawThread();
      });
      const far = room.size().width - piece.w * 0.8;
      const roll = async (start, end, seconds) => tween(act, seconds, (t) => {
        piece.x = mix(start, end, ease(t));
        piece.turn = ((piece.x - hook.x) / (piece.w / 2)) * 57;
        piece.draw();
        drawThread();
      });
      await roll(hook.x, far, 2.2);
      await wait(act, 0.5);
      await roll(far, hook.x, 1.9);
      const low = piece.y;
      await tween(act, 0.6, (t) => {
        piece.y = mix(low, from, ease(t));
        piece.draw();
        drawThread();
      });
    },

    // She was not finished with it.
    async "one sock"(act) {
      const piece = pickUp(act);
      await fall(act, piece, { vx: 120 * roomySide(piece), bounce: 0.12, friction: 6 });
      const { width, pixel } = room.size();
      const cat = callMochi(act, width + pixel * 18);
      await wait(act, 0.3);
      await runTo(act, cat, piece.x + pixel * 12);
      cat.say("Mine.");
      cat.draw("idle");
      await tween(act, 0.35, () => {});
      await tween(act, 0.5, (t, time) => cat.draw("batW", time * 7));
      await runTo(act, cat, width + pixel * 26, () => {
        piece.x = cat.x + pixel * 13;
        piece.y = room.size().groundY - pixel * 9;
        piece.turn = 30;
        piece.draw();
      });
      act.props.find((node) => node.tagName === "P")?.remove();
      await wait(act, 0.5);
      // It comes back on its own. Nobody asks how.
      piece.node.remove();
    },

    // Has a look around and reads the headline.
    async "a friendly bug"(act) {
      const piece = pickUp(act);
      const home = { x: piece.x, y: piece.y };
      const title = document.querySelector("#travels h2").getBoundingClientRect();
      const { width, height } = room.size();
      const perch = { x: title.left + Math.min(title.width, width * 0.4) * 0.62, y: title.top - piece.h * 0.24 };
      const fly = async (points, seconds) => tween(act, seconds, (t, time) => {
        const at = t * (points.length - 1);
        const i = Math.min(Math.floor(at), points.length - 2);
        const p = (n) => points[clamp(n, 0, points.length - 1)];
        const k = at - i;
        const curve = (key) => 0.5 * (2 * p(i)[key] + (p(i + 1)[key] - p(i - 1)[key]) * k + (2 * p(i - 1)[key] - 5 * p(i)[key] + 4 * p(i + 1)[key] - p(i + 2)[key]) * k * k + (3 * p(i)[key] - p(i - 1)[key] - 3 * p(i + 1)[key] + p(i + 2)[key]) * k * k * k);
        const x = curve("x");
        piece.turn = clamp((x - piece.x) * 9, -45, 45);
        piece.x = x;
        piece.y = curve("y") + Math.sin(time * 22) * 2.5;
        piece.node.classList.toggle("flapping", Math.floor(time * 24) % 2 === 0);
        piece.draw();
      });
      const wings = pixels(["aa......aa", "aaa....aaa", ".aaa..aaa."], { a: "#f3ead2" }, piece.w / 7);
      wings.setAttribute("class", "wings");
      piece.node.prepend(wings);
      await fly([home, { x: width * 0.62, y: height * 0.5 }, { x: width * 0.84, y: height * 0.24 }, { x: width * 0.66, y: height * 0.14 }, perch], 3.4);
      piece.node.classList.add("landed");
      piece.turn = 90;
      piece.draw();
      await wait(act, 0.5);
      // A few careful steps along the letters.
      const from = piece.x;
      await tween(act, 1.4, (t, time) => {
        piece.x = from + Math.round(t * 12) * 4;
        piece.y = perch.y - (Math.floor(time * 10) % 2) * 2;
        piece.draw();
      });
      piece.node.classList.remove("landed");
      await fly([{ x: piece.x, y: piece.y }, { x: width * 0.55, y: height * 0.3 }, { x: home.x + 60, y: home.y - 60 }, home], 1.8);
    },

    // Finds the only water in the room.
    async "a fish"(act) {
      const piece = pickUp(act);
      const pond = document.getElementById("pond");
      const swimmer = document.getElementById("swimmer");
      const waves = document.getElementById("waves");
      act.cleanup = () => {
        document.documentElement.classList.remove("underwater");
        pond.setAttribute("opacity", 0);
        swimmer.replaceChildren();
      };
      const { height, floorY } = room.size();
      // On a narrow screen the top of the light is off the page, so the fish stays lower down.
      let top = floorY - height * 0.47;
      while (room.lightAt(top) < piece.w && top < floorY - height * 0.12) top += 10;
      const middle = (top + floorY - height * 0.1) / 2;
      const depth = middle - top;
      const dive = { y: middle };
      dive.x = room.lightAt(dive.y);
      const leap = async (from, to, lift, seconds, each = () => {}) => tween(act, seconds, (t) => {
        piece.x = mix(from.x, to.x, t);
        piece.y = mix(from.y, to.y, t) - Math.sin(t * Math.PI) * lift;
        piece.turn = (piece.x > from.x ? 1 : -1) * mix(-40, 50, t);
        piece.flip = to.x > from.x ? -1 : 1;
        piece.draw();
        each(t);
      });
      const splash = () => {
        for (let i = 0; i < 9; i += 1) {
          const drop = add(act, document.createElement("i"), "drop");
          drop.style.left = `${dive.x}px`;
          drop.style.top = `${dive.y}px`;
          drop.style.setProperty("--dx", `${(i - 4) * 17}px`);
          drop.style.setProperty("--dy", `${-50 - (i % 3) * 26}px`);
        }
      };
      const home = { x: piece.x, y: piece.y };
      document.documentElement.classList.add("underwater");
      await leap(home, dive, 150, 0.8, (t) => pond.setAttribute("opacity", ease(t) * 0.9));
      splash();
      piece.node.style.visibility = "hidden";

      const fish = act.button.firstElementChild.cloneNode(true);
      const w = piece.w * 1.25;
      fish.setAttribute("width", w);
      fish.setAttribute("height", w * 1.1);
      swimmer.append(fish);
      let lastX = dive.x;
      let facing = 1;
      await tween(act, 5.5, (t, time) => {
        const y = middle + Math.sin(time * 1.3) * depth;
        const { width, paneWidth } = room.size();
        const x = clamp(room.lightAt(y) + Math.sin(time * 2.1) * paneWidth * 0.62, w / 2, width - w / 2);
        if (Math.abs(x - lastX) > 0.4) facing = x > lastX ? -1 : 1;
        lastX = x;
        swimmer.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${facing} 1) rotate(${Math.sin(time * 9) * 5}) translate(${-w / 2} ${-w / 2})`);
        waves.setAttribute("transform", `translate(${(Math.sin(time * 1.1) * 24).toFixed(1)} ${(time * 9) % 44})`);
      });
      swimmer.replaceChildren();
      splash();
      piece.node.style.visibility = "";
      document.documentElement.classList.remove("underwater");
      await leap(dive, home, 150, 0.8, (t) => pond.setAttribute("opacity", (1 - ease(t)) * 0.9));
    },

    // Catches the sun. She notices.
    async "a shiny button"(act) {
      const piece = pickUp(act);
      const { width, height, pixel, groundY } = room.size();
      const spot = add(act, document.createElement("i"), "glint");
      const size = pixel * 15;
      spot.style.width = `${size}px`;
      spot.style.height = `${size * 0.55}px`;
      const put = (x, y, round = 0.55) => (spot.style.transform = `translate(${x - size / 2}px, ${y - size * 0.28}px) scaleY(${round / 0.55})`);
      const turnButton = (time) => {
        piece.flip = Math.cos(time * 7);
        piece.draw();
      };
      // First it dances on the wall, then it drops to the floor where she can reach it.
      const wall = { x: width * 0.72, y: height * 0.34 };
      await tween(act, 1.7, (t, time) => {
        turnButton(time);
        spot.style.opacity = Math.min(t * 5, 1);
        put(mix(piece.x + 80, wall.x, ease(t)) + Math.sin(time * 6) * 46, wall.y + Math.cos(time * 5) * 52, 1);
      });
      const cat = callMochi(act, width + pixel * 18);
      let spotX = wall.x;
      let spotY = wall.y;
      const floorSpot = groundY - pixel;
      await loop(act, (time, passed) => {
        turnButton(time);
        const goal = width * (0.5 + Math.sin(time * 2.4) * 0.28);
        spotX = mix(spotX, goal, 1 - Math.exp(-7 * passed));
        spotY = mix(spotY, floorSpot, 1 - Math.exp(-7 * passed));
        put(spotX, spotY);
        const gap = spotX - cat.x;
        if (time > 0.2) cat.x += Math.sign(gap) * Math.min(Math.abs(gap), runSpeed() * 0.95 * passed);
        cat.draw(gap > 0 ? "E" : "W", time * 13);
        return time > 4.6;
      });
      await runTo(act, cat, spotX - pixel * 6);
      await tween(act, 0.7, (t, time) => cat.draw("batE", time * 8));
      spot.style.opacity = 0;
      piece.flip = 1;
      piece.draw();
      cat.draw("alert");
      const line = cat.say("Where did it go?");
      await wait(act, 1.5);
      line.remove();
      await runTo(act, cat, width + pixel * 20);
    },

    // Brings the weather it came with.
    async "a leaf"(act) {
      const piece = pickUp(act);
      const { width, height } = room.size();
      room.gust();
      document.getElementById("shelf").classList.add("windy");
      act.cleanup = () => document.getElementById("shelf").classList.remove("windy");
      const friends = Array.from({ length: width < 700 ? 9 : 16 }, (_, i) => {
        const node = add(act, document.createElement("div"), "piece");
        node.append(act.button.firstElementChild.cloneNode(true));
        const scale = 0.45 + ((i * 37) % 50) / 100;
        node.style.width = `${piece.w * scale}px`;
        return { node, delay: (i * 0.53) % 2.1, y: height * (0.1 + ((i * 29) % 62) / 100), speed: 0.75 + ((i * 17) % 50) / 100, wave: i };
      });
      const start = { x: piece.x, y: piece.y };
      await tween(act, 4.4, (t, time) => {
        for (const { node, delay, y, speed, wave } of friends) {
          const age = time - delay;
          const x = -80 + age * speed * width * 0.62;
          node.style.visibility = age > 0 ? "visible" : "hidden";
          node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y + Math.sin(age * 3.4 + wave) * 46)}px) rotate(${Math.round((age * 190 + wave * 40) / 15) * 15}deg)`;
        }
        // It rides out on the wind and comes back in from the other side.
        const ride = t < 0.5 ? t * 2 : 0;
        const away = width - start.x + piece.w;
        piece.x = t < 0.5 ? start.x + away * ride * ride : mix(-piece.w, start.x, ease(t * 2 - 1));
        piece.y = start.y + Math.sin(time * 4) * 40 * Math.sin(t * Math.PI) - 60 * Math.sin(t * Math.PI);
        piece.turn = time * 200;
        if (t > 0.92) piece.turn = 0;
        piece.draw();
      });
    },
  };

  /* ---------- One act at a time ---------- */

  function finish(act) {
    act.stopped = true;
    act.cleanup?.();
    for (const node of act.props) node.remove();
    act.button.classList.remove("away");
    if (running === act) running = null;
  }

  // Unknown souvenirs simply stay on the shelf.
  window.playSouvenir = async (name, button) => {
    if (!room || room.still || !Object.hasOwn(acts, name) || running?.button === button) return;
    if (running) finish(running);
    const act = { button, props: [], stopped: false };
    running = act;
    try {
      await acts[name](act);
    } catch (reason) {
      if (reason !== act) throw reason;
    } finally {
      finish(act);
    }
  };
})();
