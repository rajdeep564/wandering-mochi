// The room on the home page: sunlight that moves through the day, and the cat who follows it.
// Plain JS, no dependencies. Sprites are from oneko.js (MIT License, Copyright (c) 2022 adryd).
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const $ = (id) => document.getElementById(id);
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // x: where the light lands, lean: how low the sun is, w and h: the size of one window pane.
  const LIGHTS = {
    morning: { wall: "#b4c4be", floor: "#b98558", board: "#a37147", ink: "#1d2925", sun: "#fff2c4", glow: 0.95, x: 0.68, lean: 0.34, w: 0.105, h: 0.19 },
    noon: { wall: "#c3cfc6", floor: "#c59263", board: "#ad7b4f", ink: "#1d2925", sun: "#fffbe6", glow: 0.95, x: 0.74, lean: 0.1, w: 0.1, h: 0.13 },
    late: { wall: "#c98f6b", floor: "#8f5836", board: "#7a482b", ink: "#2a1710", sun: "#ffd083", glow: 0.92, x: 0.68, lean: 0.85, w: 0.12, h: 0.15 },
    night: { wall: "#242623", floor: "#191a18", board: "#111210", ink: "#f1f1ea", sun: "#dfe8dd", glow: 0.34, x: 0.68, lean: 0.42, w: 0.095, h: 0.17 },
  };

  function lightForHour(hour) {
    if (hour >= 5 && hour < 11) return LIGHTS.morning;
    if (hour >= 11 && hour < 16) return LIGHTS.noon;
    if (hour >= 16 && hour < 19) return LIGHTS.late;
    return LIGHTS.night;
  }

  // The page opens at the visitor's own time of day. After that the day passes as they scroll.
  const scenes = [
    { section: $("home"), light: lightForHour(new Date().getHours()) },
    { section: $("adopt"), light: LIGHTS.noon },
    { section: $("travels"), light: LIGHTS.late, out: true },
    { section: $("manners"), light: LIGHTS.night },
  ];

  const SPRITES = {
    E: [[3, 0], [3, 1]],
    W: [[4, 2], [4, 3]],
    batE: [[2, 2], [2, 3]],
    batW: [[4, 0], [4, 1]],
    idle: [[3, 3]],
    alert: [[7, 3]],
    tired: [[3, 2]],
    sleep: [[2, 0], [2, 1]],
    scratch: [[5, 0], [6, 0], [7, 0]],
    crouchE: [[5, 2]],
    crouchW: [[6, 1]],
    pounceE: [[5, 1]],
    pounceW: [[5, 3]],
    leapE: [[0, 2]],
    leapW: [[1, 0]],
    beg: [[0, 0], [0, 1]],
  };
  // Empty rows under her feet in each drawing, so she always stands on the floor.
  const GAP_UNDER_FEET = { E: 5, W: 5, batE: 5, batW: 5, crouchE: 4, crouchW: 4, pounceE: 2, pounceW: 2, leapE: 0, leapW: 0, beg: 2, sleep: 2 };
  // Where her front paw is in each jump, in sprite pixels from her middle and from the floor.
  const PAWS = { leap: { x: 15, z: 23 }, pounce: { x: 13, z: 4 } };
  const MOUTH = { x: 15, z: 4 };
  const PET_LINES = ["Prrrrr.", "Continue.", "A little to the left.", "That's enough."];
  const WAKE_LINES = ["I was asleep.", "Again?", "Fine. Once."];

  const STEP = 1 / 120;
  const BOUNCE = 0.68;
  const ROLL_DRAG = 1.5;
  const AIR_DRAG = 0.12;
  const HITS_BEFORE_CATCH = 5;
  const PLAY_TIME = 14;
  const NAV_HEIGHT = 64;
  const WAIT_BEFORE_MOVING = 0.7;

  const root = document.documentElement;
  const cat = $("cat");
  const sprite = cat.firstElementChild;
  const ball = $("ball");
  const ballShadow = $("ball-shadow");
  const ballMark = $("ball-mark");
  const say = $("say");
  const navLinks = document.querySelectorAll('.top li a[href^="#"]');
  const themeColor = document.querySelector('meta[name="theme-color"]');

  let width = 0;
  let height = 0;
  let pixel = 5;
  let floorY = 0;
  let groundY = 0;
  let marks = [];
  let scene = { ...scenes[0].light, out: 0 };
  let lastProgress = -1;
  // How far the visitor has dragged the light from where the sun put it.
  let dragged = 0;
  let lightX = null;
  let drawnLight = "";

  const mochi = { x: 0, pose: null, settledFor: 99, outsideFor: 0, facing: "E", clock: 0, z: 0, vx: 0, vz: 0, jump: null, pets: 0, throws: 0 };
  const play = { stage: null, left: 0, hits: 0, time: 0 };
  const toy = { x: 0, z: 0, vx: 0, vz: 0, held: false, carried: false, spin: 0, spinning: 0, squash: 0 };

  const mix = (from, to, t) => from + (to - from) * t;
  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
  const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

  function mixColor(from, to, t) {
    const end = channels(to);
    return `rgb(${channels(from).map((value, i) => Math.round(mix(value, end[i], t))).join(" ")})`;
  }

  /* ---------- Size and time of day ---------- */

  function measure() {
    const before = width;
    width = window.innerWidth;
    height = window.innerHeight;
    pixel = width < 700 ? 4 : Math.round(clamp(Math.min(width / 240, height / 140), 4, 7));
    floorY = Math.round(height * 0.76);
    groundY = floorY + height * 0.135;
    marks = scenes.map(({ section }) => section.offsetTop);

    $("floor").setAttribute("y", floorY);
    $("floor").setAttribute("height", height - floorY);
    $("skirt").setAttribute("y", floorY - 10);
    let boards = "";
    for (let i = -9; i <= 9; i += 1) {
      boards += `M${width / 2 + i * width * 0.085} ${floorY}L${width / 2 + i * width * 0.15} ${height}`;
    }
    $("boards").setAttribute("d", boards);

    const size = pixel * 32;
    cat.style.width = cat.style.height = `${size}px`;
    ball.style.width = ball.style.height = `${pixel * 8}px`;
    ballShadow.style.width = `${pixel * 9}px`;
    ballShadow.style.height = `${pixel * 2}px`;
    if (before) {
      mochi.x *= width / before;
      toy.x *= width / before;
    }
    lastProgress = -1;
    drawnLight = "";
  }

  // The light changes while the next scene is arriving, and holds still while you read.
  function readScroll() {
    let progress = 0;
    for (let i = 1; i < marks.length; i += 1) {
      const t = clamp((window.scrollY - marks[i] + height * 0.8) / (height * 0.65), 0, 1);
      progress += t * t * (3 - 2 * t);
    }
    if (progress === lastProgress) return;
    lastProgress = progress;
    const index = Math.min(Math.floor(progress), scenes.length - 2);
    const t = progress - index;
    const from = scenes[index];
    const to = scenes[index + 1];
    for (const key of ["glow", "x", "lean", "w", "h"]) scene[key] = mix(from.light[key], to.light[key], t);
    scene.out = mix(from.out ? 1 : 0, to.out ? 1 : 0, t);
    const wall = mixColor(from.light.wall, to.light.wall, t);
    root.style.setProperty("--wall", wall);
    root.style.setProperty("--floor", mixColor(from.light.floor, to.light.floor, t));
    root.style.setProperty("--board", mixColor(from.light.board, to.light.board, t));
    root.style.setProperty("--ink", t < 0.5 ? from.light.ink : to.light.ink);
    themeColor.content = wall;
    const current = `#${scenes[Math.round(progress)].section.id}`;
    for (const link of navLinks) {
      if (link.hash === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    for (const light of [$("wall-light"), $("floor-light")]) {
      light.setAttribute("fill", mixColor(from.light.sun, to.light.sun, t));
      light.setAttribute("opacity", scene.glow);
    }
  }

  /* ---------- Light ---------- */

  const floorLean = () => scene.lean * 1.5 + 0.35;
  const warmSpot = () => lightX + height * 0.1 * floorLean();

  function pane(x, y, w, h, lean) {
    const shift = (at) => (at - floorY) * lean;
    return `M${(x + shift(y)).toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}L${(x + w + shift(y + h)).toFixed(1)} ${(y + h).toFixed(1)}h${-w.toFixed(1)}Z`;
  }

  function moveLight(seconds) {
    const middle = height * 0.1 * floorLean();
    const room = pixel * 18;
    const goal = clamp(scene.x * width + middle + dragged, room, width - room) - middle;
    lightX = lightX === null || still ? goal : mix(lightX, goal, 1 - Math.exp(-3.4 * seconds));

    const w = width * scene.w * (width < 700 ? 1.9 : 1);
    const h = height * scene.h;
    const gap = Math.max(7, width * 0.008);
    let path = "";
    let floorPath = "";
    for (const column of [-1, 0]) {
      const x = lightX + column * (w + gap);
      for (let row = 1; row <= 3; row += 1) path += pane(x, floorY - row * (h + gap) + gap, w, h, scene.lean);
      floorPath += pane(x, floorY + gap * 0.4, w, height * 0.155, floorLean());
    }
    if (path === drawnLight) return;
    drawnLight = path;
    $("wall-light").setAttribute("d", path);
    $("floor-light").setAttribute("d", floorPath);
    $("panes").setAttribute("d", path);
    $("branch").setAttribute("transform", `translate(${(lightX - scene.lean * h * 1.6).toFixed(1)} ${(floorY - h * 2.3).toFixed(1)})`);
  }

  function dragLightBy(distance) {
    const room = pixel * 18;
    const rest = scene.x * width + height * 0.1 * floorLean();
    dragged = clamp(rest + dragged + distance, room, width - room) - rest;
  }

  // The light only moves when someone takes hold of it. With a mouse that means the light itself.
  // A finger can start anywhere on the page, because up and down still scrolls.
  function setupLightDrag() {
    const START_AFTER = 8;
    let hold = null;
    const release = () => {
      hold = null;
      root.classList.remove("dragging");
    };
    window.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !event.isPrimary || event.target.closest(".actors")) return;
      if (event.pointerType !== "touch" && !event.target.closest(".light")) return;
      if (event.pointerType !== "touch") event.preventDefault();
      hold = { x: event.clientX, moving: false };
    });
    window.addEventListener("pointermove", (event) => {
      if (!hold || !event.isPrimary) return;
      const distance = event.clientX - hold.x;
      if (!hold.moving && Math.abs(distance) < START_AFTER) return;
      hold.moving = true;
      hold.x = event.clientX;
      root.classList.add("dragging");
      dragLightBy(distance);
    });
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  }

  function growLeaves() {
    for (const [x, y, turn, count] of [[-190, -120, 24, 8], [-60, -190, 52, 8], [-230, 60, -8, 6]]) {
      const twig = document.createElementNS(SVG_NS, "g");
      twig.setAttribute("transform", `translate(${x} ${y}) rotate(${turn})`);
      let d = "";
      for (let i = 0; i < count; i += 1) {
        const side = i % 2 ? 1 : -1;
        d += `M${i * 42} ${-12 + i * 1.5}q14 ${side * 34} 62 ${side * 40}q-10 ${side * -36} -62 ${side * -40}z`;
      }
      const stem = document.createElementNS(SVG_NS, "path");
      stem.setAttribute("d", `M-60 0Q120 -26 ${count * 44} 8`);
      stem.setAttribute("fill", "none");
      stem.setAttribute("stroke", "currentColor");
      stem.setAttribute("stroke-width", "6");
      const leaves = document.createElementNS(SVG_NS, "path");
      leaves.setAttribute("d", d);
      leaves.setAttribute("fill", "currentColor");
      twig.append(stem, leaves);
      $("leaves").append(twig);
    }
  }

  /* ---------- Mochi ---------- */

  let speechTimer;
  function speak(text) {
    clearTimeout(speechTimer);
    say.textContent = text;
    speechTimer = setTimeout(() => (say.textContent = ""), 2600);
  }

  function setPose(name, seconds, onEnd) {
    mochi.pose = { name, left: seconds, onEnd };
  }

  function spriteAt(name, step) {
    const frames = SPRITES[name];
    const [column, row] = frames[Math.floor(step) % frames.length];
    return `${(column / 7) * 100}% ${(row / 3) * 100}%`;
  }

  const onTheFloor = (name) => `translateY(${((GAP_UNDER_FEET[name] ?? 3) / 32) * 100}%)`;

  function show(name, rate = 1) {
    sprite.style.backgroundPosition = spriteAt(name, mochi.clock * rate);
    sprite.style.transform = onTheFloor(name);
  }

  // She thinks about it first, so a light that only brushes past doesn't wake her.
  function wantsToMove(distance, seconds) {
    if (scene.out > 0.5) return true;
    const inTheWarm = Math.abs(distance) < pixel * 14;
    mochi.outsideFor = inTheWarm ? 0 : mochi.outsideFor + seconds;
    return mochi.settledFor < 0.1 ? Math.abs(distance) > 6 : mochi.outsideFor > WAIT_BEFORE_MOVING;
  }

  const runSpeed = () => Math.max(170, width * 0.2);

  function runTowards(goal, seconds, hurry) {
    const distance = goal - mochi.x;
    mochi.facing = distance > 0 ? "E" : "W";
    mochi.x += Math.sign(distance) * Math.min(Math.abs(distance), runSpeed() * hurry * seconds);
    show(mochi.facing, hurry > 1 ? 11 : 8);
  }

  /* ---------- Mochi and the ball ---------- */

  const gravity = () => pixel * 400;
  const ballMiddle = () => toy.z + pixel * 4;

  function setStage(stage, seconds = 0) {
    play.stage = stage;
    play.left = seconds;
  }

  function startPlaying() {
    play.hits = 0;
    play.time = 0;
    if (play.stage) {
      if (!mochi.jump) setStage("chase");
      return;
    }
    mochi.pose = null;
    setStage("notice", 0.35);
    speak(WAKE_LINES[mochi.throws++ % WAKE_LINES.length]);
  }

  function stopPlaying() {
    play.stage = null;
    mochi.jump = null;
    mochi.z = 0;
    toy.carried = false;
    mochi.settledFor = 0;
  }

  // Where the ball will be after some seconds, if nothing stops it.
  function ballAfter(seconds) {
    const inAir = toy.z > 0 || toy.vz > 0;
    return {
      x: toy.x + (inAir ? toy.vx * seconds : (toy.vx / ROLL_DRAG) * (1 - Math.exp(-ROLL_DRAG * seconds))),
      z: inAir ? ballMiddle() + toy.vz * seconds - (gravity() * seconds * seconds) / 2 : ballMiddle(),
    };
  }

  // Jumps so that her paw and the ball are in the same place at the same time.
  function jumpAt(kind, seconds) {
    const target = ballAfter(seconds);
    const side = target.x > mochi.x ? 1 : -1;
    const paw = PAWS[kind];
    const x = clamp(target.x - side * paw.x * pixel, pixel * 15, width - pixel * 15);
    const z = Math.max(0, target.z - paw.z * pixel);
    return { kind, side, vx: (x - mochi.x) / seconds, vz: z / seconds + (gravity() * seconds) / 2, z, ballZ: target.z };
  }

  function takeOff(jump) {
    mochi.jump = jump;
    mochi.vx = jump.vx;
    mochi.vz = jump.vz;
    mochi.facing = jump.side > 0 ? "E" : "W";
  }

  // A ball in the air, close enough to reach?
  function findLeap() {
    if (toy.z < pixel * 2 && Math.abs(toy.vz) < pixel * 60) return null;
    for (let seconds = 0.16; seconds < 0.46; seconds += 0.03) {
      const high = ballAfter(seconds).z > pixel * 25;
      const jump = jumpAt(high ? "leap" : "pounce", seconds);
      const reachable = jump.ballZ > pixel * 5 && jump.z < pixel * 20;
      if (reachable && Math.abs(jump.vx) < runSpeed() * 2.6 && jump.vz < pixel * 145) return jump;
    }
    return null;
  }

  function hitBall() {
    const { jump } = mochi;
    jump.hit = true;
    play.hits += 1;
    const tired = play.hits >= HITS_BEFORE_CATCH || play.time > PLAY_TIME;
    if (tired && jump.kind === "pounce") {
      jump.caught = true;
      toy.carried = true;
      toy.vx = toy.vz = toy.spinning = 0;
      return;
    }
    // Near a wall she knocks it back over her own head.
    const room = jump.side > 0 ? width - toy.x : toy.x;
    const blocked = room < width * 0.22;
    const push = clamp(width * 0.34, 190, 560) * (0.8 + Math.random() * 0.4);
    const lift = blocked ? 165 : jump.kind === "leap" ? 70 : [75, 170, 40, 135][play.hits % 4];
    toy.vx = (blocked ? -0.6 : 1) * jump.side * push;
    toy.vz = lift * pixel;
    toy.spinning = toy.vx / (pixel * 4);
  }

  function flyCat(seconds) {
    const { jump } = mochi;
    if (!jump) return;
    mochi.vz -= gravity() * seconds;
    mochi.z += mochi.vz * seconds;
    mochi.x = clamp(mochi.x + mochi.vx * seconds, pixel * 15, width - pixel * 15);
    const paw = PAWS[jump.kind];
    if (jump.caught) {
      toy.x = mix(toy.x, mochi.x + jump.side * paw.x * pixel, 0.2);
      toy.z = mix(toy.z, Math.max(0, mochi.z), 0.2);
    }
    const gap = Math.hypot(toy.x - mochi.x - jump.side * paw.x * pixel, ballMiddle() - mochi.z - paw.z * pixel);
    if (!jump.hit && !toy.held && gap < pixel * 4.5) hitBall();
    if (mochi.z > 0 || mochi.vz > 0) return;
    mochi.z = 0;
    mochi.jump = null;
    if (jump.caught) {
      toy.z = 0;
      setStage("hold", 1);
      speak("Mine.");
    } else setStage("land", 0.13);
  }

  function chaseBall(seconds) {
    const leap = findLeap();
    if (leap) {
      takeOff(leap);
      return;
    }
    const low = ballMiddle() < pixel * 9 && Math.abs(toy.vz) < pixel * 60;
    const soon = ballAfter(0.3);
    const distance = soon.x - mochi.x;
    if (low && Math.abs(distance) < pixel * 36 && Math.abs(toy.vx) < runSpeed() * 1.6) {
      mochi.facing = toy.x > mochi.x ? "E" : "W";
      setStage("crouch", 0.2);
      return;
    }
    // Run to where it is coming down, not to where it is now.
    const fall = low ? 0.3 : (toy.vz + Math.sqrt(Math.max(0, toy.vz ** 2 + 2 * gravity() * toy.z))) / gravity();
    const landing = clamp(ballAfter(fall).x, pixel * 4, width - pixel * 4);
    const side = landing > mochi.x ? 1 : -1;
    const goal = clamp(landing - side * pixel * 16, pixel * 14, width - pixel * 14);
    if (Math.abs(goal - mochi.x) > pixel * 3) runTowards(goal, seconds, 2.2);
    else show(ballMiddle() > pixel * 30 ? "beg" : `crouch${toy.x > mochi.x ? "E" : "W"}`, 5);
  }

  function carryBall(seconds) {
    const goal = warmSpot();
    if (Math.abs(goal - mochi.x) > 6) runTowards(goal, seconds, 1);
    else {
      // She puts it down and lets it roll out of the way, to whichever side has room.
      const ahead = mochi.facing === "E" ? 1 : -1;
      const room = ahead > 0 ? width - mochi.x : mochi.x;
      toy.carried = false;
      toy.vx = room > pixel * 33 ? ahead * pixel * 19 : -ahead * pixel * 62;
      stopPlaying();
      return;
    }
    const side = mochi.facing === "E" ? 1 : -1;
    const step = Math.floor(mochi.clock * 8) % 2;
    const follow = 1 - Math.exp(-28 * seconds);
    toy.x = mix(toy.x, mochi.x + side * MOUTH.x * pixel, follow);
    toy.z = mix(toy.z, (MOUTH.z + (step ? 0 : 2)) * pixel, follow);
  }

  function playWithBall(seconds) {
    play.time += seconds;
    play.left -= seconds;
    mochi.settledFor = 0;
    if (mochi.jump) {
      const going = mochi.jump.kind === "leap" && !mochi.jump.hit ? "leap" : mochi.vz > 0 ? "" : "pounce";
      show(going + mochi.facing, 0);
      return;
    }
    if (toy.held && play.stage !== "notice") setStage("watch");
    const done = play.left <= 0;
    switch (play.stage) {
      case "notice":
        show("alert");
        if (done) setStage("chase");
        break;
      case "watch":
        if (!toy.held) setStage("chase");
        else if (Math.abs(toy.x - mochi.x) > pixel * (mochi.waiting ? 14 : 4)) {
          mochi.waiting = false;
          runTowards(clamp(toy.x, pixel * 14, width - pixel * 14), seconds, 1.6);
          mochi.waiting = Math.abs(clamp(toy.x, pixel * 14, width - pixel * 14) - mochi.x) < 1;
        } else {
          mochi.waiting = true;
          show(toy.z > pixel * 20 ? "beg" : "idle", 5);
        }
        break;
      case "crouch":
        show(`crouch${mochi.facing}`);
        if (done) takeOff(jumpAt("pounce", 0.34));
        break;
      case "land":
        show(`crouch${mochi.facing}`);
        if (done) setStage("chase");
        break;
      case "hold":
        show("idle");
        if (done) setStage("carry");
        break;
      case "carry":
        carryBall(seconds);
        break;
      default:
        chaseBall(seconds);
    }
  }

  function moveCat(seconds) {
    mochi.clock += seconds;
    if (play.stage && scene.out > 0.5) stopPlaying();
    if (play.stage) {
      playWithBall(seconds);
      return;
    }
    if (mochi.pose) {
      show(mochi.pose.name, 8);
      mochi.pose.left -= seconds;
      if (mochi.pose.left > 0) return;
      const { onEnd } = mochi.pose;
      mochi.pose = null;
      onEnd?.();
      return;
    }

    const isOut = scene.out > 0.5;
    if (isOut) say.textContent = "";
    const goal = isOut ? width + pixel * 24 : warmSpot();
    const distance = goal - mochi.x;

    if (still) {
      mochi.x = goal;
      show("sleep", 0);
      return;
    }

    if (Math.abs(distance) > 6 && wantsToMove(distance, seconds)) {
      if (mochi.settledFor > 1 && !isOut) {
        mochi.settledFor = 0;
        setPose("alert", 0.35);
        return;
      }
      mochi.settledFor = 0;
      runTowards(goal, seconds, isOut || Math.abs(distance) > width * 0.6 ? 2 : 1);
      return;
    }

    mochi.settledFor += seconds;
    if (mochi.settledFor < 0.9) show("idle");
    else if (mochi.settledFor < 1.8) show("tired");
    else show("sleep", 1.4);
  }

  function petCat() {
    if (still) {
      speak(PET_LINES[mochi.pets++ % PET_LINES.length]);
      return;
    }
    if (play.stage) return;
    setPose("scratch", 1, () => (mochi.settledFor = 0));
    speak(PET_LINES[mochi.pets++ % PET_LINES.length]);
  }

  /* ---------- Ball ---------- */

  function throwBall(vx, vz) {
    toy.carried = false;
    toy.vx = vx;
    toy.vz = vz;
    toy.spinning = vx / (pixel * 4);
    if (scene.out < 0.5) startPlaying();
  }

  const highest = () => groundY - NAV_HEIGHT - pixel * 8;

  function moveBall(seconds) {
    toy.squash *= Math.exp(-16 * seconds);
    if (toy.held || toy.carried) return;
    const radius = pixel * 4;
    if (toy.z > 0 || toy.vz > 0) {
      toy.vz -= gravity() * seconds;
      toy.z += toy.vz * seconds;
      toy.vx *= Math.exp(-AIR_DRAG * seconds);
      if (toy.z > highest()) {
        toy.z = highest();
        toy.vz *= -0.5;
      }
      if (toy.z <= 0) {
        toy.z = 0;
        toy.squash = clamp(-toy.vz / (pixel * 700), 0, 0.28);
        toy.vz = toy.vz < -pixel * 28 ? -toy.vz * BOUNCE : 0;
        toy.vx *= 0.92;
        toy.spinning = toy.vx / radius;
      }
    } else {
      toy.vx *= Math.exp(-ROLL_DRAG * seconds);
      if (Math.abs(toy.vx) < 5) toy.vx = 0;
      toy.spinning = toy.vx / radius;
    }
    toy.x += toy.vx * seconds;
    if (toy.x < radius || toy.x > width - radius) {
      toy.x = clamp(toy.x, radius, width - radius);
      toy.vx *= -0.7;
      toy.spinning *= -0.7;
    }
    toy.spin += toy.spinning * seconds;
  }

  let grab = null;
  ball.addEventListener("pointerdown", (event) => {
    if (still || event.button !== 0) return;
    ball.setPointerCapture(event.pointerId);
    // Hold it by the point that was touched, so it doesn't jump under the pointer.
    const offset = { x: toy.x - event.clientX, z: toy.z + event.clientY };
    grab = { startX: event.clientX, startY: event.clientY, offset, moved: false, trail: [] };
  });
  ball.addEventListener("pointermove", (event) => {
    if (!grab) return;
    if (Math.hypot(event.clientX - grab.startX, event.clientY - grab.startY) > 6) grab.moved = true;
    if (!grab.moved) return;
    if (!toy.held) {
      toy.held = true;
      toy.carried = false;
      if (scene.out < 0.5) startPlaying();
    }
    toy.x = clamp(event.clientX + grab.offset.x, pixel * 4, width - pixel * 4);
    toy.z = clamp(grab.offset.z - event.clientY, 0, highest());
    grab.trail.push({ x: toy.x, z: toy.z, at: event.timeStamp });
    grab.trail = grab.trail.filter(({ at }) => event.timeStamp - at < 90);
  });
  function letGo(event) {
    if (!grab) return;
    const { moved } = grab;
    // Only the last moment counts: a ball that was held still is dropped, not thrown.
    const trail = grab.trail.filter(({ at }) => event.timeStamp - at < 90);
    grab = null;
    toy.held = false;
    if (!moved) return;
    const first = trail[0];
    const last = trail[trail.length - 1];
    const seconds = trail.length > 1 ? Math.max((last.at - first.at) / 1000, 0.016) : 0;
    const fastest = clamp(width * 1.3, 900, 1900);
    const speed = (from, to) => (seconds ? clamp((to - from) / seconds, -fastest, fastest) : 0);
    throwBall(speed(first?.x, last?.x), speed(first?.z, last?.z));
    ball.dataset.dragged = "true";
  }
  ball.addEventListener("pointerup", letGo);
  ball.addEventListener("pointercancel", letGo);
  ball.addEventListener("click", () => {
    if (ball.dataset.dragged) {
      delete ball.dataset.dragged;
      return;
    }
    if (still) return;
    throwBall((toy.x < width / 2 ? 1 : -1) * (width * 0.3 + Math.random() * width * 0.15), pixel * 165);
  });

  /* ---------- Drawing ---------- */

  function draw() {
    const size = pixel * 32;
    cat.style.transform = `translate(${Math.round(mochi.x - size / 2)}px, ${Math.round(groundY - mochi.z - size)}px)`;
    cat.style.setProperty("--lift", `${Math.round(mochi.z)}px`);
    cat.style.visibility = scene.out > 0.5 && (still || mochi.x > width + size / 2) ? "hidden" : "visible";

    // The mark goes round in whole pixels, so the ball rolls without turning jagged.
    ballMark.setAttribute("x", Math.round(3 + 2 * Math.cos(toy.spin)));
    ballMark.setAttribute("y", Math.round(3 + 2 * Math.sin(toy.spin)));
    ball.style.transform = `translate(${Math.round(toy.x - pixel * 4)}px, ${Math.round(groundY - toy.z - pixel * 8)}px) scale(${(1 + toy.squash * 0.6).toFixed(3)}, ${(1 - toy.squash).toFixed(3)})`;
    ballShadow.style.transform = `translate(${Math.round(toy.x - pixel * 4.5)}px, ${Math.round(groundY - pixel)}px) scale(${clamp(1 - toy.z / (pixel * 90), 0.3, 1)})`;

    if (say.textContent) {
      const half = say.offsetWidth / 2;
      const left = clamp(mochi.x, half + 12, width - half - 12) - half;
      say.style.transform = `translate(${Math.round(left)}px, ${Math.round(groundY - mochi.z - size - 26)}px)`;
    }
  }

  let wind = 0;
  let unstepped = 0;
  let lastAt = 0;
  function frame(now) {
    const seconds = Math.min((now - lastAt) / 1000, 0.05);
    lastAt = now;
    readScroll();
    moveLight(seconds);
    // Small even steps, so a throw flies the same on a slow screen as on a fast one.
    for (unstepped += seconds; unstepped >= STEP; unstepped -= STEP) {
      moveBall(STEP);
      flyCat(STEP);
    }
    moveCat(seconds);
    if (!still) {
      wind *= Math.exp(-0.55 * seconds);
      const sway = Math.sin(now / 2600) * 2.2 + (Math.sin(now / 130) * 5 + Math.sin(now / 310) * 9) * wind;
      $("sway").setAttribute("transform", `rotate(${sway.toFixed(2)})`);
    }
    draw();
    if (!still) requestAnimationFrame(frame);
  }

  /* ---------- Start ---------- */

  cat.addEventListener("click", petCat);
  if (!still) {
    setupLightDrag();
    cat.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      dragLightBy((event.key === "ArrowLeft" ? -1 : 1) * width * 0.1);
    });
  }

  const redraw = () => {
    if (still) requestAnimationFrame(frame);
  };
  window.addEventListener("scroll", () => {
    // Scrolling lets time pass again, so the sun takes the light back.
    dragged = 0;
    redraw();
  }, { passive: true });
  window.addEventListener("resize", () => {
    measure();
    redraw();
  });
  new ResizeObserver(() => {
    marks = scenes.map(({ section }) => section.offsetTop);
    lastProgress = -1;
    redraw();
  }).observe($("main"));

  if (still) {
    ball.tabIndex = -1;
    ball.setAttribute("aria-hidden", "true");
    $("hint").hidden = true;
  }
  // Ripples for the fish in souvenirs.js, drawn once.
  function drawWaves() {
    const path = document.createElementNS(SVG_NS, "path");
    let d = "";
    for (let y = -44; y < 1600; y += 44) d += `M-60 ${y}q15 -12 30 0${"t30 0".repeat(95)}`;
    path.setAttribute("d", d);
    $("waves").append(path);
  }

  // What the souvenirs need to know about the room.
  window.mochiRoom = {
    still,
    isOut: () => scene.out > 0.5,
    size: () => ({ width, height, pixel, floorY, groundY, paneWidth: width * scene.w * (width < 700 ? 1.9 : 1) }),
    lightAt: (y) => lightX + (y - floorY) * scene.lean,
    pose: spriteAt,
    onTheFloor,
    gust: () => (wind = 1),
  };

  drawWaves();
  growLeaves();
  measure();
  readScroll();
  moveLight(0);
  mochi.x = scene.out > 0.5 ? width * 2 : warmSpot();
  toy.x = width * (width < 700 ? 0.14 : 0.2);
  $("actors").hidden = false;
  requestAnimationFrame((now) => {
    lastAt = now;
    frame(now);
  });
})();
