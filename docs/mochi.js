(() => {
// Wandering Mochi: https://github.com/rajdeep564/wandering-mochi (MIT License)
// Movement and sprites adapted from oneko.js (https://github.com/adryd325/oneko.js),
// MIT License, Copyright (c) 2022 adryd.
// Mochi's game of fetch: the ball, and how she chases, catches and carries it.
// On the page x goes right and ground goes down, like a floor seen from above. z is the height over that floor.
const BALL_RADIUS = 7;
const CAT_HALF = 16;
const GRAVITY = 1500;
const BOUNCE = 0.6;
const BOUNCE_GRIP = 0.8;
const ROLL_DRAG = 1.5;
const STEP_SECONDS = 1 / 120;
const LONGEST_CHASE = 14;
const POUNCE_SECONDS = 0.3;
// How she moves, in pixels and seconds. She is 32 pixels long, so this is a quick run, not a blur.
const TOP_SPEED = 185;
const TROT_SPEED = 115;
const SPEED_UP = 420;
const SLOW_DOWN = 560;
const STRIDE = 17;
const FASTEST_JUMP = 250;
const PUSH_OFF = 150;
const HIGHEST_JUMP = 20;
const STRONGEST_LEAP = 270;
const COME_CLOSE = 48;

// Empty rows under her feet in each drawing, so she always stands on the floor.
const GAP_UNDER_FEET = { E: 5, W: 5, crouchE: 4, crouchW: 4, pounceE: 2, pounceW: 2, leapE: 0, leapW: 0 };
// Where her front paw is in each jump, from her middle and from the floor.
const PAWS = { leap: { x: 15, z: 23 }, pounce: { x: 13, z: 4 } };

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const mix = (from, to, t) => from + (to - from) * t;

function directionOf(dx, dy) {
  const distance = Math.hypot(dx, dy) || 1;
  const upDown = dy / distance < -0.5 ? "N" : dy / distance > 0.5 ? "S" : "";
  const side = dx / distance < -0.5 ? "W" : dx / distance > 0.5 ? "E" : "";
  return upDown + side;
}

function drawBallPixels() {
  const size = BALL_RADIUS * 2;
  const paths = { "#1c1512": "", "#a92f20": "", "#dc4633": "", "#f4937c": "" };
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const dx = column + 0.5 - BALL_RADIUS;
      const dy = row + 0.5 - BALL_RADIUS;
      const distance = Math.hypot(dx, dy);
      if (distance > BALL_RADIUS) continue;
      const isShine = Math.hypot(dx + 2, dy + 2.5) < 1.3;
      const isShade = Math.hypot(dx + 1.2, dy + 1.5) > BALL_RADIUS - 1.4;
      const color = distance > BALL_RADIUS - 1 ? "#1c1512" : isShine ? "#f4937c" : isShade ? "#a92f20" : "#dc4633";
      paths[color] += `M${column} ${row}h1v1h-1z`;
    }
  }
  const drawn = Object.entries(paths).map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" style="display:block">${drawn}<rect width="3" height="3" fill="#ffd9b8"/></svg>`;
}

// host.place(x, y, lift) moves her, host.show(name, step, gap) draws her, host.callSpot() is where to bring the ball.
// host.grabbed(), host.caught() and host.brought() tell the page how the game is going.
function createBallGame(layer, host) {
  const cat = { x: 0, ground: 0, z: 0, vx: 0, vg: 0, vz: 0, facing: "E", direction: "E", turning: 0, stride: 0, jump: null, clock: 0 };
  const ball = { x: 0, ground: 0, z: 0, vx: 0, vg: 0, vz: 0, spin: 0, spinning: 0, squash: 0, held: false };
  let stage = null;
  let stageLeft = 0;
  let hitsLeft = 0;
  let chasedFor = 0;
  let unstepped = 0;
  let wiggle = 0;
  let thrownFrom = null;
  let nodes = null;

  const ballMiddle = () => ball.z + BALL_RADIUS;
  const sideName = (side) => (side > 0 ? "E" : "W");
  const insideX = (x) => clamp(x, CAT_HALF, window.innerWidth - CAT_HALF);
  const insideGround = (ground) => clamp(ground, CAT_HALF * 2, window.innerHeight - 2);

  function setStage(name, seconds = 0) {
    stage = name;
    stageLeft = seconds;
  }

  const pose = (name, rate = 10) => host.show(name, Math.floor(cat.clock * rate), GAP_UNDER_FEET[name] ?? 3);

  function shadow(width) {
    const node = document.createElement("div");
    node.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:4px;border-radius:50%;background:rgb(0 0 0 / 0.26)`;
    return node;
  }

  function draw() {
    const { catShadow, ballShadow, ballNode, mark } = nodes;
    host.place(cat.x + wiggle, cat.ground - CAT_HALF, cat.z);
    catShadow.style.opacity = cat.z > 0 ? 1 : 0;
    catShadow.style.transform = `translate(${cat.x - 11}px, ${cat.ground - 3}px) scale(${1 - Math.min(cat.z / 60, 0.4)})`;
    ballShadow.style.transform = `translate(${ball.x - 6}px, ${ball.ground - 3}px) scale(${1 - Math.min(ball.z / 140, 0.6)})`;
    ballNode.style.transform = `translate(${Math.round(ball.x - BALL_RADIUS)}px, ${Math.round(ball.ground - ball.z - BALL_RADIUS * 2)}px) scale(${1 + ball.squash * 0.6}, ${1 - ball.squash})`;
    mark.setAttribute("x", Math.round(5.5 + 3 * Math.cos(ball.spin)));
    mark.setAttribute("y", Math.round(5.5 + 3 * Math.sin(ball.spin)));
  }

  // The floor sets the spin. In the air the ball keeps the spin it left with.
  function gripFloor() {
    ball.spinning = ((Math.sign(ball.vx) || 1) * Math.hypot(ball.vx, ball.vg)) / (BALL_RADIUS * 2);
  }

  function moveBall(seconds) {
    ball.squash *= Math.exp(-14 * seconds);
    if (ball.held) return;
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= GRAVITY * seconds;
      ball.z += ball.vz * seconds;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.squash = clamp(-ball.vz / 1800, 0, 0.25);
        ball.vz = ball.vz < -70 ? -ball.vz * BOUNCE : 0;
        ball.vx *= BOUNCE_GRIP;
        ball.vg *= BOUNCE_GRIP;
        gripFloor();
      }
    } else {
      const drag = Math.exp(-ROLL_DRAG * seconds);
      ball.vx *= drag;
      ball.vg *= drag;
      if (Math.hypot(ball.vx, ball.vg) < 4) ball.vx = ball.vg = 0;
      gripFloor();
    }
    ball.x += ball.vx * seconds;
    ball.ground += ball.vg * seconds;
    const right = window.innerWidth - BALL_RADIUS;
    if (ball.x < BALL_RADIUS || ball.x > right) {
      ball.x = clamp(ball.x, BALL_RADIUS, right);
      ball.vx *= -0.65;
    }
    if (ball.ground !== insideGround(ball.ground)) {
      ball.ground = insideGround(ball.ground);
      ball.vg *= -0.65;
    }
    ball.spin += ball.spinning * seconds;
  }

  // How far a throw goes for every pixel per second it starts with, bounces and roll included.
  function rollOut(z, lift) {
    let distance = 0;
    let speed = 1;
    let vz = lift;
    let height = z;
    while (true) {
      const seconds = (vz + Math.sqrt(vz * vz + 2 * GRAVITY * height)) / GRAVITY;
      distance += speed * seconds;
      speed *= BOUNCE_GRIP;
      const impact = GRAVITY * seconds - vz;
      if (impact <= 70) return distance + speed / ROLL_DRAG;
      vz = impact * BOUNCE;
      height = 0;
    }
  }

  // Where the ball will be after some seconds, if nothing stops it.
  function ballAfter(seconds) {
    const inAir = ball.z > 0 || ball.vz > 0;
    const travel = inAir ? seconds : (1 - Math.exp(-ROLL_DRAG * seconds)) / ROLL_DRAG;
    return {
      x: clamp(ball.x + ball.vx * travel, BALL_RADIUS, window.innerWidth - BALL_RADIUS),
      ground: insideGround(ball.ground + ball.vg * travel),
      middle: inAir ? ballMiddle() + ball.vz * seconds - (GRAVITY * seconds * seconds) / 2 : ballMiddle(),
    };
  }

  // Jumps so that her paw and the ball are in the same place at the same time.
  function jumpAt(kind, seconds) {
    const target = ballAfter(seconds);
    const side = target.x > cat.x ? 1 : -1;
    const z = Math.max(0, target.middle - PAWS[kind].z);
    return {
      kind,
      side,
      z,
      middle: target.middle,
      vx: (insideX(target.x - side * PAWS[kind].x) - cat.x) / seconds,
      vg: (target.ground - cat.ground) / seconds,
      vz: z / seconds + (GRAVITY * seconds) / 2,
    };
  }

  function takeOff(jump) {
    cat.jump = jump;
    cat.vx = jump.vx;
    cat.vg = jump.vg;
    cat.vz = jump.vz;
    cat.facing = sideName(jump.side);
  }

  // A ball in the air, close enough to reach?
  function findLeap() {
    if (ball.z < 2 && Math.abs(ball.vz) < 90) return null;
    for (let seconds = 0.14; seconds < 0.38; seconds += 0.03) {
      const jump = jumpAt(ballAfter(seconds).middle > 25 ? "leap" : "pounce", seconds);
      const canReach = jump.middle > BALL_RADIUS && jump.z < HIGHEST_JUMP && jump.vz < STRONGEST_LEAP;
      const canPushOff = Math.hypot(jump.vx - cat.vx, jump.vg - cat.vg) < PUSH_OFF;
      if (canReach && canPushOff && Math.hypot(jump.vx, jump.vg) < FASTEST_JUMP) return jump;
    }
    return null;
  }

  function hitBall() {
    const { jump } = cat;
    jump.hit = true;
    hitsLeft -= 1;
    if (jump.kind === "pounce" && (hitsLeft < 0 || chasedFor > LONGEST_CHASE)) {
      jump.caught = true;
      ball.held = true;
      ball.vx = ball.vg = ball.vz = 0;
      return;
    }
    // Near an edge she knocks it back over her own head.
    const space = jump.side > 0 ? window.innerWidth - ball.x : ball.x;
    const blocked = space < 90;
    const upDown = ball.ground < 110 ? 1 : ball.ground > window.innerHeight - 80 ? -1 : Math.random() < 0.5 ? -1 : 1;
    // A paw is light: the ball takes some of her speed and a small tap, so it stays within reach.
    const push = 55 + Math.abs(cat.vx) * 0.35 + Math.random() * 55;
    ball.vx = (blocked ? -0.8 : 1) * jump.side * push;
    ball.vg = upDown * (8 + Math.random() * 45);
    ball.vz = blocked ? 300 : jump.kind === "leap" ? 90 : 90 + Math.random() * 150;
    gripFloor();
  }

  function flyCat(seconds) {
    const { jump } = cat;
    if (!jump) return;
    cat.vz -= GRAVITY * seconds;
    cat.z += cat.vz * seconds;
    cat.x = insideX(cat.x + cat.vx * seconds);
    cat.ground = insideGround(cat.ground + cat.vg * seconds);
    const paw = PAWS[jump.kind];
    const pawX = cat.x + jump.side * paw.x;
    if (jump.caught) {
      ball.x = mix(ball.x, pawX, 0.2);
      ball.ground = mix(ball.ground, cat.ground, 0.2);
      ball.z = mix(ball.z, Math.max(0, cat.z), 0.2);
    } else if (!jump.hit) {
      const gap = Math.hypot(ball.x - pawX, ballMiddle() - cat.z - paw.z);
      if (gap < BALL_RADIUS + 1 && Math.abs(ball.ground - cat.ground) < 9) hitBall();
    }
    if (cat.z > 0 || cat.vz > 0) return;
    cat.z = 0;
    cat.jump = null;
    if (jump.caught) {
      ball.z = 0;
      setStage("hold", 1);
      host.grabbed();
    } else setStage("land", 0.2);
  }

  // She has weight: her speed changes a little at a time, so she leans into turns and runs out of a stop.
  function steer(wantX, wantG, seconds) {
    const dx = wantX - cat.vx;
    const dg = wantG - cat.vg;
    const change = Math.hypot(dx, dg);
    const isSlowing = Math.hypot(wantX, wantG) < Math.hypot(cat.vx, cat.vg);
    const most = (isSlowing ? SLOW_DOWN : SPEED_UP) * seconds;
    const part = change > most ? most / change : 1;
    cat.vx += dx * part;
    cat.vg += dg * part;
    cat.x = insideX(cat.x + cat.vx * seconds);
    cat.ground = insideGround(cat.ground + cat.vg * seconds);
  }

  // Her legs move as far as she does, so her paws don't slide.
  function showRun(seconds) {
    const speed = Math.hypot(cat.vx, cat.vg);
    cat.stride += (speed * seconds) / STRIDE;
    // At a creep she keeps facing the same side instead of spinning on the spot.
    const direction = speed > 35 ? directionOf(cat.vx, cat.vg) : cat.facing;
    cat.turning = direction === cat.direction ? 0 : cat.turning + seconds;
    if (cat.turning > 0.07) {
      cat.direction = direction;
      cat.turning = 0;
    }
    if (Math.abs(cat.vx) > 20) cat.facing = sideName(cat.vx);
    host.show(cat.direction, Math.floor(cat.stride), GAP_UNDER_FEET[cat.direction] ?? 3);
  }

  // Runs there and slows down in time to stop on the spot.
  function runTo(x, ground, seconds, speed) {
    const dx = x - cat.x;
    const dg = ground - cat.ground;
    const distance = Math.hypot(dx, dg);
    const isMoving = Math.hypot(cat.vx, cat.vg) > 14;
    if (distance < 4 && !isMoving) {
      cat.vx = cat.vg = 0;
      return true;
    }
    const want = Math.min(speed, Math.sqrt(2 * SLOW_DOWN * 0.7 * distance)) / (distance || 1);
    steer(dx * want, dg * want, seconds);
    showRun(seconds);
    return false;
  }

  function chase(seconds) {
    const leap = findLeap();
    if (leap) {
      takeOff(leap);
      return;
    }
    const low = ball.z < 8 && Math.abs(ball.vz) < 90;
    const soon = ballAfter(POUNCE_SECONDS);
    if (low && Math.abs(soon.x - cat.x) < 40 && Math.abs(soon.ground - cat.ground) < 14) {
      cat.facing = sideName(ball.x - cat.x);
      setStage("crouch", 0.3);
      return;
    }
    // Run to the side of the place where it is coming down, or where it is rolling to.
    const away = Math.hypot(ball.x - cat.x, ball.ground - cat.ground);
    const fall = low ? clamp(away / TOP_SPEED, POUNCE_SECONDS, 1.2) : (ball.vz + Math.sqrt(ball.vz ** 2 + 2 * GRAVITY * ball.z)) / GRAVITY;
    const landing = ballAfter(fall);
    let side = landing.x > cat.x ? 1 : -1;
    if (landing.x - side * 18 !== insideX(landing.x - side * 18)) side = -side;
    if (runTo(landing.x - side * 18, landing.ground, seconds, TOP_SPEED)) pose(`crouch${sideName(ball.x - cat.x)}`);
  }

  function carry(seconds) {
    const spot = host.callSpot() ?? thrownFrom;
    const goal = { x: insideX(spot.x), ground: insideGround(spot.y + CAT_HALF) };
    const isClose = Math.hypot(goal.x - cat.x, goal.ground - cat.ground) < COME_CLOSE;
    if (isClose || stageLeft <= 0 || runTo(goal.x, goal.ground, seconds, TROT_SPEED)) {
      // She puts it down in front of her.
      ball.held = false;
      ball.vx = (cat.facing === "E" ? 1 : -1) * (cat.x < 40 || cat.x > window.innerWidth - 40 ? -90 : 30);
      setStage("wait");
      host.brought();
      return;
    }
    const direction = directionOf(goal.x - cat.x, goal.ground - cat.ground);
    const side = direction.includes("E") ? 1 : direction.includes("W") ? -1 : 0;
    const follow = 1 - Math.exp(-26 * seconds);
    ball.x = mix(ball.x, cat.x + side * 15, follow);
    ball.ground = mix(ball.ground, cat.ground + (direction === "S" ? 2 : 0), follow);
    ball.z = mix(ball.z, direction.startsWith("N") ? 13 : 4 + (Math.floor(cat.stride) % 2), follow);
  }

  function moveCat(seconds) {
    cat.clock += seconds;
    stageLeft -= seconds;
    if (cat.jump) {
      const isReaching = cat.jump.kind === "leap" && !cat.jump.hit;
      pose((isReaching ? "leap" : cat.vz > 0 ? "" : "pounce") + cat.facing, 0);
      return;
    }
    const done = stageLeft <= 0;
    switch (stage) {
      case "notice":
        steer(0, 0, seconds);
        pose("alert");
        if (done) setStage("chase");
        break;
      case "chase":
        chasedFor += seconds;
        chase(seconds);
        break;
      case "crouch": {
        // A little wiggle before the pounce.
        steer(0, 0, seconds);
        pose(`crouch${cat.facing}`);
        wiggle = stageLeft < 0.2 ? Math.round(Math.sin(cat.clock * 50)) : 0;
        if (!done) break;
        wiggle = 0;
        const jump = jumpAt("pounce", POUNCE_SECONDS);
        // If it got away in the meantime she goes after it again.
        if (Math.hypot(jump.vx, jump.vg) < FASTEST_JUMP && ball.z < 14) takeOff(jump);
        else setStage("chase");
        break;
      }
      case "land":
        steer(0, 0, seconds);
        pose(`crouch${cat.facing}`);
        if (done) setStage("chase");
        break;
      case "hold":
        steer(0, 0, seconds);
        pose("idle");
        if (!done) break;
        setStage("carry", 9);
        host.caught();
        break;
      case "carry":
        carry(seconds);
        break;
      default:
        steer(0, 0, seconds);
        if (Math.hypot(cat.vx, cat.vg) > 25) showRun(seconds);
        else pose("idle");
    }
  }

  return {
    get active() {
      return stage !== null;
    },

    // Is she waiting for the next throw?
    get waiting() {
      return stage === "wait";
    },

    start(x, y) {
      if (!nodes) {
        const ballNode = document.createElement("div");
        ballNode.className = "mochi-ball";
        ballNode.style.cssText = "position:absolute;left:0;top:0;transform-origin:50% 100%";
        ballNode.innerHTML = drawBallPixels();
        nodes = { catShadow: shadow(22), ballShadow: shadow(12), ballNode, mark: ballNode.querySelector("rect") };
        layer.append(nodes.catShadow, nodes.ballShadow, ballNode);
      }
      Object.assign(cat, { x, ground: insideGround(y + CAT_HALF), z: 0, vx: 0, vg: 0, jump: null, facing: "E" });
      wiggle = 0;
      const side = x > window.innerWidth - 60 ? -1 : 1;
      Object.assign(ball, { x: x + side * 34, ground: cat.ground, z: 0, vx: 0, vg: 0, vz: 0, held: false });
      thrownFrom = { x, y };
      setStage("wait");
      draw();
    },

    // The ball bounces, rolls and comes to rest where the visitor clicked.
    throwTo(x, y) {
      const dx = clamp(x, BALL_RADIUS, window.innerWidth - BALL_RADIUS) - ball.x;
      const dg = insideGround(y + BALL_RADIUS) - ball.ground;
      const lift = clamp(230 + Math.hypot(dx, dg) * 0.4, 250, 520);
      const reach = rollOut(ball.z, lift);
      thrownFrom = { x: cat.x, y: cat.ground - CAT_HALF };
      wiggle = 0;
      ball.held = false;
      ball.vx = dx / reach;
      ball.vg = dg / reach;
      ball.vz = lift;
      gripFloor();
      hitsLeft = 1 + Math.floor(Math.random() * 3);
      chasedFor = 0;
      if (!cat.jump) setStage("notice", 0.4);
      else cat.jump.caught = false;
    },

    step(seconds) {
      if (!stage) return;
      // Small even steps, so a throw flies the same on a slow screen as on a fast one.
      for (unstepped += seconds; unstepped >= STEP_SECONDS; unstepped -= STEP_SECONDS) {
        moveBall(STEP_SECONDS);
        flyCat(STEP_SECONDS);
      }
      moveCat(seconds);
      if (stage) draw();
    },

    stop() {
      if (!stage) return;
      stage = null;
      cat.jump = null;
      host.place(cat.x, cat.ground - CAT_HALF, 0);
      for (const name of ["catShadow", "ballShadow", "ballNode"]) nodes[name].remove();
      nodes = null;
    },
  };
}

const SPRITE_URL = "data:image/gif;base64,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";
const HOME_URL = "https://mochi.is-a.bot/";

function adoptMochi({ name = "Mochi", owner = "", photo = "", home = HOME_URL } = {}) {
  if (typeof window === "undefined" || window.__wanderingMochi) return () => {};
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  window.__wanderingMochi = true;

  const PET_NAME = name;
  const OWNER_NAME = owner;
  const PHOTO_SELECTOR = photo;
  const STORAGE_KEY = "mochi-pet";
  const MODE_STORAGE_KEY = "mochi-mode";

  const WALK_SPEED = 10;
  const RUN_SPEED = 16;
  const FRAME_MS = 100;
  const POINTER_IDLE_MS = 6000;
  const WANDER_REST_FRAMES = 30;
  const PHOTO_COOLDOWN_MS = 30000;
  const THOUGHT_INTERVAL_MS = 40000;
  const PLAY_TIMEOUT_MS = 12000;
  const PLAY_THROWS = 4;
  const EAT_MS = 2200;
  const MOUTH_OFFSET = 3;
  const MAX_STEP_SECONDS = 0.05;
  const CONTROLS = "a, button, input, textarea, select, label, summary, [role='button'], [contenteditable='true']";

  const SPRITES = {
    idle: [[-3, -3]],
    eating: [[-3, -2], [-3, -3]],
    alert: [[-7, -3]],
    scratchSelf: [[-5, 0], [-6, 0], [-7, 0]],
    tired: [[-3, -2]],
    sleeping: [[-2, 0], [-2, -1]],
    N: [[-1, -2], [-1, -3]],
    NE: [[0, -2], [0, -3]],
    E: [[-3, 0], [-3, -1]],
    SE: [[-5, -1], [-5, -2]],
    S: [[-6, -3], [-7, -2]],
    SW: [[-5, -3], [-6, -1]],
    W: [[-4, -2], [-4, -3]],
    NW: [[-1, 0], [-1, -1]],
    crouchE: [[-5, -2]],
    crouchW: [[-6, -1]],
    pounceE: [[-5, -1]],
    pounceW: [[-5, -3]],
    leapE: [[0, -2]],
    leapW: [[-1, 0]],
  };

  const SHY_THOUGHTS = ["Psst... touch me!", "Hello? Click me!", "Over here! I'm friendly."];
  const THOUGHTS = ["I'm hungry...", "Pet me?", "Throw my ball!", "Don't forget me!"];
  const PET_LINES = ["Prrrrr...", "More, please!", "Right behind the ear!"];
  const FEED_LINES = ["Yum! Thank you!", "Delicious!", "Best fish ever!"];
  const PHOTO_LINES = OWNER_NAME
    ? [`I love ${OWNER_NAME}!`, `${OWNER_NAME} is my human.`]
    : ["This one is my favourite spot."];

  const STYLES = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .root {
      --card: #fffaf2; --ink: #2b2118; --muted: #6b5d4d; --line: #e8dcc8; --accent: #0f766e;
      font: 12px/1.4 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      color: var(--ink);
    }
    @media (prefers-color-scheme: dark) {
      .root { --card: #231c15; --ink: #f6eee2; --muted: #b9aa96; --line: #43372a; --accent: #5eead4; }
    }
    .pet {
      position: fixed; left: 0; top: 0; z-index: 2147483000; width: 44px; height: 44px;
      display: none; place-items: center; padding: 0; border: 0; border-radius: 50%;
      background: none; cursor: pointer;
    }
    .pet:focus-visible { outline: 2px solid var(--accent); }
    .pet.inviting::before {
      content: ""; position: absolute; inset: 0; border: 2px solid var(--accent); border-radius: 50%;
      animation: ping 1.2s ease-out infinite;
    }
    .sprite { width: 32px; height: 32px; image-rendering: pixelated; background-image: url(${SPRITE_URL}); }
    .panel {
      position: fixed; left: 0; top: 0; z-index: 2147483001; display: flex; flex-direction: column;
      gap: 8px; width: max-content; max-width: 240px; pointer-events: none;
    }
    .speech, .menu {
      background: var(--card); border: 1px solid var(--line); border-radius: 12px;
      box-shadow: 0 4px 14px rgb(0 0 0 / 0.14);
    }
    .speech { margin: 0; padding: 8px 12px; font-weight: 500; }
    .speech:empty { display: none; }
    .menu { display: none; flex-direction: column; gap: 8px; padding: 12px; pointer-events: auto; }
    .menu.open { display: flex; }
    .menu-head { display: flex; justify-content: space-between; gap: 12px; font-weight: 600; }
    .love { color: #ef4444; }
    .level { margin: 0; color: var(--muted); }
    .row { display: flex; gap: 4px; }
    .menu button, .menu a, .recall {
      font: inherit; color: var(--ink); background: none; border: 1px solid var(--line);
      border-radius: 8px; padding: 6px 8px; cursor: pointer; text-decoration: none; text-align: center;
    }
    .menu .row button { flex: 1; white-space: nowrap; }
    .menu button:hover, .menu a:hover, .recall:hover { background: var(--line); }
    .recall {
      position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; display: none;
      width: 40px; height: 40px; padding: 0; border-radius: 50%; background: var(--card);
      font-size: 18px; box-shadow: 0 4px 14px rgb(0 0 0 / 0.14);
    }
    .layer { position: fixed; inset: 0; z-index: 2147483000; overflow: hidden; pointer-events: none; }
    .food { position: absolute; left: 0; top: 0; font-size: 13px; line-height: 1; animation: eat ${EAT_MS}ms steps(5, end) forwards; }
    .heart { position: absolute; color: #ef4444; font-size: 15px; animation: float 1s ease-out forwards; }
    @keyframes float { to { transform: translateY(-48px) scale(1.2); opacity: 0; } }
    @keyframes eat { to { transform: var(--food-at) scale(0.15); opacity: 0.4; } }
    @keyframes ping { to { transform: scale(1.7); opacity: 0; } }
  `;

  const host = document.createElement("div");
  host.id = "wandering-mochi";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>${STYLES}</style>
    <div class="root">
      <button class="pet" type="button" aria-expanded="false"><div class="sprite"></div></button>
      <div class="panel">
        <p class="speech" aria-live="polite"></p>
        <div class="menu">
          <div class="menu-head"><span class="pet-name"></span><span class="love"></span></div>
          <p class="level"></p>
          <div class="row">
            <button type="button" data-action="pet">✋ Pet</button>
            <button type="button" data-action="feed">🐟 Feed</button>
            <button type="button" data-action="play">🎾 Play</button>
          </div>
          <div class="row">
            <button type="button" data-action="toggleSit" class="sit">🐾 Sit</button>
            <button type="button" data-action="hide">🙈 Hide</button>
          </div>
          <a target="_blank" rel="noopener" class="adopt-link">Add me to your site</a>
        </div>
      </div>
      <button class="recall" type="button">🐈</button>
      <div class="layer" aria-hidden="true"></div>
    </div>
  `;

  const find = (selector) => shadow.querySelector(selector);
  const button = find(".pet");
  const sprite = find(".sprite");
  const panel = find(".panel");
  const speech = find(".speech");
  const menu = find(".menu");
  const layer = find(".layer");
  const recall = find(".recall");
  const sitButton = find(".sit");
  button.setAttribute("aria-label", `${PET_NAME} the cat. Open pet menu`);
  recall.setAttribute("aria-label", `Bring ${PET_NAME} back`);
  recall.title = `Bring ${PET_NAME} back`;
  find(".pet-name").textContent = PET_NAME;
  find(".adopt-link").href = `${home}#adopt`;

  function pick(lines) {
    return lines[Math.floor(Math.random() * lines.length)];
  }

  function loveLevel(love) {
    if (love < 5) return "Curious about you";
    if (love < 15) return "Likes you";
    if (love < 30) return "Loves you";
    return "Best friends";
  }

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage can be blocked; the pet still works for this visit.
    }
  }

  function readMode() {
    try {
      return JSON.parse(readStorage(MODE_STORAGE_KEY));
    } catch {
      return null;
    }
  }

  const storedLove = readStorage(STORAGE_KEY);
  const savedMode = readMode();
  let currentLove = Number(storedLove) || 0;
  let currentMode = savedMode?.mode ?? "active";
  let x = 32;
  let y = 32;
  let targetX = x;
  let targetY = y;
  let frameCount = 0;
  let idleTime = 0;
  let idleAnimation = null;
  let idleAnimationFrame = 0;
  let lastPointerAt = -Infinity;
  let lastPointerType = "mouse";
  let lastPointer = null;
  let lastFrameAt = 0;
  let lastPhotoAt = performance.now();
  let nextThoughtAt = performance.now() + THOUGHT_INTERVAL_MS;
  let isMenuOpen = false;
  let isInviting = false;
  let touched = storedLove !== null;
  let goal = null;
  let pose = null;
  let throwsLeft = 0;
  let playDeadline = 0;
  let speechTimer;
  let introTimer;
  let animationId = 0;
  let food = null;
  let lastStepAt = 0;
  const listeners = new AbortController();
  const { signal } = listeners;

  function clampX(value) {
    return Math.min(Math.max(32, value), window.innerWidth - 32);
  }

  function clampY(value) {
    return Math.min(Math.max(32, value), window.innerHeight - 32);
  }

  function applyMode(mode) {
    currentMode = mode;
    writeStorage(MODE_STORAGE_KEY, JSON.stringify({ mode, x, y }));
    button.style.display = mode === "hidden" ? "none" : "grid";
    recall.style.display = mode === "hidden" ? "block" : "none";
    sitButton.textContent = mode === "sitting" ? "🐾 Let's go" : "🐾 Sit";
  }

  function say(text, duration = 3500) {
    window.clearTimeout(speechTimer);
    speech.textContent = text;
    speechTimer = window.setTimeout(() => {
      speech.textContent = "";
    }, duration);
  }

  function showLove() {
    find(".love").textContent = `♥ ${currentLove}`;
    find(".level").textContent = loveLevel(currentLove);
  }

  function addLove(amount) {
    currentLove += amount;
    showLove();
    writeStorage(STORAGE_KEY, String(currentLove));
  }

  function spawnHearts(count, heartX = x, heartY = y) {
    for (let index = 0; index < count; index += 1) {
      const heart = document.createElement("span");
      heart.className = "heart";
      heart.textContent = "♥";
      heart.style.left = `${heartX + (Math.random() - 0.5) * 48}px`;
      heart.style.top = `${heartY - 16 - Math.random() * 16}px`;
      heart.style.animationDelay = `${index * 90}ms`;
      heart.addEventListener("animationend", () => heart.remove());
      layer.append(heart);
    }
  }

  function clearFood() {
    food?.remove();
    food = null;
  }

  function serveFood() {
    clearFood();
    const place = `translate(${x - 9}px, ${y + MOUTH_OFFSET - 7}px)`;
    food = document.createElement("span");
    food.className = "food";
    food.textContent = "🐟";
    food.style.transform = place;
    food.style.setProperty("--food-at", place);
    layer.append(food);
  }

  // gap moves her down by the empty rows under her feet.
  function setSprite(name, frame, gap = 0) {
    const sprites = SPRITES[name];
    const [spriteX, spriteY] = sprites[frame % sprites.length];
    sprite.style.backgroundPosition = `${spriteX * 32}px ${spriteY * 32}px`;
    sprite.style.transform = gap ? `translateY(${gap}px)` : "";
  }

  function placePet(lift = 0) {
    button.style.transform = `translate(${x - 22}px, ${y - 22 - lift}px)`;
  }

  function placePanel() {
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    if (!height) return;
    const left = Math.min(Math.max(8, x - width / 2), window.innerWidth - width - 8);
    const top = y - height - 30 >= 8 ? y - height - 30 : y + 30;
    panel.style.transform = `translate(${left}px, ${top}px)`;
  }

  function setInviting(value) {
    isInviting = value;
    button.classList.toggle("inviting", value);
  }

  function closeMenu() {
    isMenuOpen = false;
    menu.classList.remove("open");
    button.setAttribute("aria-expanded", "false");
  }

  const game = createBallGame(layer, {
    place(nextX, nextY, lift) {
      x = nextX;
      y = nextY;
      placePet(lift);
    },
    show: setSprite,
    callSpot: () => (lastPointerType === "touch" ? null : lastPointer),
    grabbed: () => say("Mine.", 1500),
    caught() {
      throwsLeft -= 1;
      if (throwsLeft > 0) return;
      endPlay();
      pose = { name: "scratchSelf", until: performance.now() + 1500 };
      addLove(3);
      spawnHearts(5);
      say("That was so fun!");
    },
    brought() {
      playDeadline = performance.now() + PLAY_TIMEOUT_MS;
      say("Throw again!");
    },
  });

  function endPlay() {
    throwsLeft = 0;
    goal = null;
    game.stop();
    targetX = x;
    targetY = y;
  }

  function throwBall(nextX, nextY) {
    playDeadline = performance.now() + PLAY_TIMEOUT_MS;
    say("");
    game.throwTo(nextX, nextY);
  }

  function visitPhoto(now) {
    const photo = PHOTO_SELECTOR && document.querySelector(PHOTO_SELECTOR);
    if (!photo) return false;
    const rect = photo.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom + 40 > window.innerHeight) return false;
    lastPhotoAt = now;
    goal = {
      x: rect.left + rect.width / 2,
      y: rect.bottom + 20,
      onArrive: (arrivedAt) => {
        pose = { name: "sleeping", until: arrivedAt + 4000 };
        spawnHearts(4, rect.left + rect.width / 2, rect.top + rect.height / 2);
        spawnHearts(3);
        say(pick(PHOTO_LINES), 4000);
      },
    };
    return true;
  }

  const actions = {
    pet() {
      closeMenu();
      pose = { name: "sleeping", until: performance.now() + 2000 };
      addLove(1);
      spawnHearts(4);
      say(pick(PET_LINES));
    },
    feed() {
      closeMenu();
      endPlay();
      serveFood();
      say("Nom nom nom...", EAT_MS);
      pose = {
        name: "eating",
        until: performance.now() + EAT_MS,
        onEnd: () => {
          clearFood();
          addLove(2);
          spawnHearts(5);
          say(pick(FEED_LINES));
        },
      };
    },
    play() {
      closeMenu();
      throwsLeft = PLAY_THROWS;
      playDeadline = performance.now() + PLAY_TIMEOUT_MS;
      pose = null;
      goal = null;
      game.start(clampX(x), clampY(y));
      say("Click an empty spot to throw my ball!", 5000);
    },
    toggleSit() {
      closeMenu();
      if (currentMode === "sitting") {
        targetX = x;
        targetY = y;
        applyMode("active");
        say("Yay, I'm free!");
      } else {
        applyMode("sitting");
        say("Okay, I'll stay right here.");
      }
    },
    hide() {
      closeMenu();
      endPlay();
      clearFood();
      setInviting(false);
      pose = null;
      window.clearTimeout(speechTimer);
      speech.textContent = "";
      applyMode("hidden");
    },
  };

  function toggleMenu() {
    if (isMenuOpen) {
      closeMenu();
      return;
    }
    endPlay();
    clearFood();
    pose = null;
    setInviting(false);
    isMenuOpen = true;
    menu.classList.add("open");
    button.setAttribute("aria-expanded", "true");
    showLove();
    if (!touched) {
      touched = true;
      addLove(1);
      spawnHearts(3);
      say(`You found me! I'm ${PET_NAME}.`, 6000);
    }
  }

  function idle() {
    idleTime += 1;
    if (idleTime > 10 && idleAnimation === null && Math.random() < 0.01) {
      idleAnimation = Math.random() < 0.5 ? "sleeping" : "scratchSelf";
    }

    if (idleAnimation === "sleeping") {
      if (idleAnimationFrame < 8) {
        setSprite("tired", 0);
      } else {
        setSprite("sleeping", Math.floor(idleAnimationFrame / 4));
      }
      if (idleAnimationFrame > 192) idleAnimation = null;
    } else if (idleAnimation === "scratchSelf") {
      setSprite("scratchSelf", idleAnimationFrame);
      if (idleAnimationFrame > 9) idleAnimation = null;
    } else {
      idleAnimationFrame = 0;
      setSprite("idle", 0);
      return;
    }
    idleAnimationFrame += 1;
  }

  function frame(now) {
    frameCount += 1;
    if (currentMode === "hidden") return;
    if (isMenuOpen) {
      setSprite("idle", 0);
      return;
    }
    if (pose) {
      if (now < pose.until) {
        const step = pose.name === "sleeping" ? Math.floor(frameCount / 4) : frameCount;
        setSprite(pose.name, step);
        return;
      }
      const { onEnd } = pose;
      pose = null;
      onEnd?.();
      if (isInviting) setInviting(false);
    }

    if (game.active) {
      if (!game.waiting || now < playDeadline) return;
      endPlay();
      say("Maybe later then...");
    }
    if (currentMode === "sitting" && !goal) {
      idle();
      return;
    }
    if (!goal && now > nextThoughtAt) {
      nextThoughtAt = now + THOUGHT_INTERVAL_MS;
      say(pick(touched ? THOUGHTS : SHY_THOUGHTS));
    }

    const pointerActive = now - lastPointerAt < POINTER_IDLE_MS;
    if (goal) {
      targetX = goal.x;
      targetY = goal.y;
    } else if (!pointerActive && idleAnimation === null && idleTime > WANDER_REST_FRAMES) {
      const wantsPhoto = now - lastPhotoAt > PHOTO_COOLDOWN_MS && Math.random() < 0.25;
      if (!wantsPhoto || !visitPhoto(now)) {
        targetX = 16 + Math.random() * (window.innerWidth - 32);
        targetY = 16 + Math.random() * (window.innerHeight - 32);
      }
    }

    const diffX = x - targetX;
    const diffY = y - targetY;
    const distance = Math.hypot(diffX, diffY);
    if (distance < (goal ? 14 : 48)) {
      if (goal) {
        const { onArrive } = goal;
        goal = null;
        idleTime = 0;
        onArrive(now);
      } else {
        idle();
      }
      return;
    }

    idleAnimation = null;
    idleAnimationFrame = 0;

    if (idleTime > 1) {
      setSprite("alert", 0);
      idleTime = Math.min(idleTime, 7) - 1;
      return;
    }

    let direction = diffY / distance > 0.5 ? "N" : "";
    direction += diffY / distance < -0.5 ? "S" : "";
    direction += diffX / distance > 0.5 ? "W" : "";
    direction += diffX / distance < -0.5 ? "E" : "";
    setSprite(direction, frameCount);

    const speed = Math.min(distance, goal ? RUN_SPEED : WALK_SPEED);
    x = Math.min(Math.max(16, x - (diffX / distance) * speed), window.innerWidth - 16);
    y = Math.min(Math.max(16, y - (diffY / distance) * speed), window.innerHeight - 16);
    placePet();
  }

  function onAnimationFrame(now) {
    game.step(Math.min((now - lastStepAt) / 1000, MAX_STEP_SECONDS));
    lastStepAt = now;
    if (now - lastFrameAt > FRAME_MS) {
      lastFrameAt = now;
      frame(now);
      placePanel();
    }
    animationId = window.requestAnimationFrame(onAnimationFrame);
  }

  function followPointer({ clientX, clientY }) {
    if (throwsLeft > 0 || isMenuOpen || currentMode !== "active") return;
    targetX = clientX;
    targetY = clientY;
    lastPointerAt = performance.now();
  }

  function onPress(event) {
    if (isMenuOpen) closeMenu();
    if (throwsLeft > 0) {
      // Links, buttons and fields keep working while she plays.
      if (!isControl(event)) throwBall(event.clientX, event.clientY);
      return;
    }
    followPointer(event);
  }

  function isControl(event) {
    return event.composedPath().some((node) => node instanceof Element && node.matches(CONTROLS));
  }

  function isPet(event) {
    return event.composedPath().includes(host);
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return;
      lastPointer = { x: event.clientX, y: event.clientY };
      followPointer(event);
    },
    { signal },
  );

  // A touch may be the start of a scroll, so wait for its click.
  document.addEventListener(
    "pointerdown",
    (event) => {
      lastPointerType = event.pointerType;
      if (event.pointerType !== "touch" && event.button === 0 && !isPet(event)) onPress(event);
    },
    { signal },
  );

  document.addEventListener(
    "click",
    (event) => {
      if (lastPointerType === "touch" && !isPet(event)) onPress(event);
    },
    { capture: true, signal },
  );

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && isMenuOpen) closeMenu();
    },
    { signal },
  );

  window.addEventListener(
    "pagehide",
    () => {
      writeStorage(MODE_STORAGE_KEY, JSON.stringify({ mode: currentMode, x, y }));
    },
    { signal },
  );

  button.addEventListener("click", toggleMenu);
  menu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action) actions[action]();
  });
  recall.addEventListener("click", () => {
    targetX = x;
    targetY = y;
    applyMode("active");
    say("I'm back! Did you miss me?");
  });

  function homecomingLine(stops) {
    const here = window.location.hostname.replace(/^www\./, "");
    const stop = stops.find(({ host: stopHost }) => stopHost !== here);
    const lastHere = stops.find(({ host: stopHost }) => stopHost === here);
    if (lastHere && Math.random() < 0.5) {
      return `I sniffed this site. ${lastHere.review}`;
    }
    return stop ? `Just back from ${stop.host} with ${stop.souvenir.name} ${stop.souvenir.emoji}` : null;
  }

  async function shareTravels() {
    try {
      const response = await fetch(`${home}diary.json`);
      const { stops } = await response.json();
      const line = homecomingLine(stops);
      if (line && currentMode !== "hidden" && !game.active) say(line, 7000);
    } catch {
      // Without the diary she simply has no travel stories today.
    }
  }

  function introduce() {
    if (currentMode !== "active") return;
    if (touched) {
      shareTravels();
      return;
    }
    say("Psst... hey!", 3000);
    goal = {
      x: clampX(lastPointerAt > 0 ? targetX : window.innerWidth / 2),
      y: clampY(lastPointerAt > 0 ? targetY + 56 : window.innerHeight / 2),
      onArrive: (now) => {
        setInviting(true);
        pose = { name: "idle", until: now + 12000 };
        nextThoughtAt = now + THOUGHT_INTERVAL_MS;
        say("Hey you! Touch me, I won't bite.", 12000);
      },
    };
  }

  function start() {
    x = clampX(savedMode?.x ?? 32);
    y = clampY(savedMode?.y ?? 32);
    targetX = x;
    targetY = y;
    document.body.append(host);
    applyMode(currentMode);
    showLove();
    setSprite("idle", 0);
    placePet();
    introTimer = window.setTimeout(introduce, 2500);
    animationId = window.requestAnimationFrame(onAnimationFrame);
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { signal });

  return () => {
    listeners.abort();
    window.cancelAnimationFrame(animationId);
    window.clearTimeout(introTimer);
    window.clearTimeout(speechTimer);
    host.remove();
    window.__wanderingMochi = false;
  };
}

const script = document.currentScript;
adoptMochi({
  name: script.dataset.name,
  owner: script.dataset.owner,
  photo: script.dataset.photo,
  home: new URL(".", script.src).href,
});
})();
