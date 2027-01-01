// Mochi's game of fetch: the ball, and how she chases, catches and carries it.
// On the page x goes right and ground goes down, like a floor seen from above. z is the height over that floor.
const BALL_RADIUS = 7;
const CAT_HALF = 16;
const GRAVITY = 1500;
const BOUNCE = 0.62;
const BOUNCE_GRIP = 0.7;
const ROLL_DRAG = 2.2;
const STEP_SECONDS = 1 / 120;
const HITS_BEFORE_CATCH = 3;
const LONGEST_CHASE = 9;
const POUNCE_SECONDS = 0.28;
const HIGHEST_JUMP = 20;
const STRONGEST_LEAP = 290;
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
export function createBallGame(layer, host) {
  const cat = { x: 0, ground: 0, z: 0, vx: 0, vg: 0, vz: 0, facing: "E", jump: null, clock: 0 };
  const ball = { x: 0, ground: 0, z: 0, vx: 0, vg: 0, vz: 0, spin: 0, squash: 0, held: false };
  let stage = null;
  let stageLeft = 0;
  let hits = 0;
  let chasedFor = 0;
  let unstepped = 0;
  let thrownFrom = null;
  let nodes = null;

  const ballMiddle = () => ball.z + BALL_RADIUS;
  const runSpeed = () => clamp(window.innerWidth * 0.24, 230, 360);
  const sideName = (side) => (side > 0 ? "E" : "W");
  const insideX = (x) => clamp(x, CAT_HALF, window.innerWidth - CAT_HALF);
  const insideGround = (ground) => clamp(ground, CAT_HALF * 2, window.innerHeight - 2);

  function setStage(name, seconds = 0) {
    stage = name;
    stageLeft = seconds;
  }

  const show = (name, rate = 10) => host.show(name, Math.floor(cat.clock * rate), GAP_UNDER_FEET[name] ?? 3);

  function shadow(width) {
    const node = document.createElement("div");
    node.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:4px;border-radius:50%;background:rgb(0 0 0 / 0.26)`;
    return node;
  }

  function draw() {
    const { catShadow, ballShadow, ballNode, mark } = nodes;
    host.place(cat.x, cat.ground - CAT_HALF, cat.z);
    catShadow.style.opacity = cat.z > 0 ? 1 : 0;
    catShadow.style.transform = `translate(${cat.x - 11}px, ${cat.ground - 3}px) scale(${1 - Math.min(cat.z / 60, 0.4)})`;
    ballShadow.style.transform = `translate(${ball.x - 6}px, ${ball.ground - 3}px) scale(${1 - Math.min(ball.z / 140, 0.6)})`;
    ballNode.style.transform = `translate(${Math.round(ball.x - BALL_RADIUS)}px, ${Math.round(ball.ground - ball.z - BALL_RADIUS * 2)}px) scale(${1 + ball.squash * 0.6}, ${1 - ball.squash})`;
    mark.setAttribute("x", Math.round(5.5 + 3 * Math.cos(ball.spin)));
    mark.setAttribute("y", Math.round(5.5 + 3 * Math.sin(ball.spin)));
  }

  function moveBall(seconds) {
    ball.squash *= Math.exp(-14 * seconds);
    if (ball.held) return;
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= GRAVITY * seconds;
      ball.z += ball.vz * seconds;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.squash = clamp(-ball.vz / 1500, 0, 0.3);
        ball.vz = ball.vz < -70 ? -ball.vz * BOUNCE : 0;
        ball.vx *= BOUNCE_GRIP;
        ball.vg *= BOUNCE_GRIP;
      }
    } else {
      const drag = Math.exp(-ROLL_DRAG * seconds);
      ball.vx *= drag;
      ball.vg *= drag;
      if (Math.hypot(ball.vx, ball.vg) < 4) ball.vx = ball.vg = 0;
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
    const speed = Math.hypot(ball.vx, ball.vg);
    ball.spin += ((Math.sign(ball.vx) || 1) * speed * seconds) / BALL_RADIUS;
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
      if (canReach && Math.hypot(jump.vx, jump.vg) < runSpeed() * 1.7) return jump;
    }
    return null;
  }

  function hitBall() {
    const { jump } = cat;
    jump.hit = true;
    hits += 1;
    if (jump.kind === "pounce" && (hits > HITS_BEFORE_CATCH || chasedFor > LONGEST_CHASE)) {
      jump.caught = true;
      ball.held = true;
      ball.vx = ball.vg = ball.vz = 0;
      return;
    }
    // Near an edge she knocks it back over her own head.
    const space = jump.side > 0 ? window.innerWidth - ball.x : ball.x;
    const blocked = space < 90;
    const upDown = ball.ground < 110 ? 1 : ball.ground > window.innerHeight - 80 ? -1 : Math.random() < 0.5 ? -1 : 1;
    ball.vx = (blocked ? -0.6 : 1) * jump.side * (150 + Math.random() * 110);
    ball.vg = upDown * (20 + Math.random() * 90);
    ball.vz = blocked ? 330 : jump.kind === "leap" ? 130 : [170, 330, 110][hits % 3];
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
      setStage("hold", 0.8);
      host.grabbed();
    } else setStage("land", 0.12);
  }

  function runTo(x, ground, seconds, speed) {
    const dx = x - cat.x;
    const dy = ground - cat.ground;
    const distance = Math.hypot(dx, dy);
    if (distance < 2) return true;
    const step = Math.min(distance, speed * seconds);
    cat.x += (dx / distance) * step;
    cat.ground += (dy / distance) * step;
    if (Math.abs(dx) > 2) cat.facing = sideName(dx);
    show(directionOf(dx, dy));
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
    if (low && Math.abs(soon.x - cat.x) < 36 && Math.abs(soon.ground - cat.ground) < 14) {
      cat.facing = sideName(ball.x - cat.x);
      setStage("crouch", 0.16);
      return;
    }
    // Run to the side of the place where it is coming down.
    const fall = low ? POUNCE_SECONDS : (ball.vz + Math.sqrt(ball.vz ** 2 + 2 * GRAVITY * ball.z)) / GRAVITY;
    const landing = ballAfter(fall);
    let side = landing.x > cat.x ? 1 : -1;
    if (landing.x - side * 18 !== insideX(landing.x - side * 18)) side = -side;
    if (runTo(landing.x - side * 18, landing.ground, seconds, runSpeed())) show(`crouch${sideName(ball.x - cat.x)}`);
  }

  function carry(seconds) {
    const spot = host.callSpot() ?? thrownFrom;
    const goal = { x: insideX(spot.x), ground: insideGround(spot.y + CAT_HALF) };
    const isClose = Math.hypot(goal.x - cat.x, goal.ground - cat.ground) < COME_CLOSE;
    if (isClose || stageLeft <= 0 || runTo(goal.x, goal.ground, seconds, runSpeed() * 0.75)) {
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
    ball.z = mix(ball.z, direction.startsWith("N") ? 13 : 4 + (Math.floor(cat.clock * 10) % 2), follow);
  }

  function moveCat(seconds) {
    cat.clock += seconds;
    stageLeft -= seconds;
    if (cat.jump) {
      const isReaching = cat.jump.kind === "leap" && !cat.jump.hit;
      show((isReaching ? "leap" : cat.vz > 0 ? "" : "pounce") + cat.facing, 0);
      return;
    }
    const done = stageLeft <= 0;
    switch (stage) {
      case "notice":
        show("alert");
        if (done) setStage("chase");
        break;
      case "chase":
        chasedFor += seconds;
        chase(seconds);
        break;
      case "crouch":
        show(`crouch${cat.facing}`);
        if (done) takeOff(jumpAt("pounce", POUNCE_SECONDS));
        break;
      case "land":
        show(`crouch${cat.facing}`);
        if (done) setStage("chase");
        break;
      case "hold":
        show("idle");
        if (!done) break;
        setStage("carry", 5);
        host.caught();
        break;
      case "carry":
        carry(seconds);
        break;
      default:
        show("idle");
    }
  }

  return {
    get active() {
      return stage !== null;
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
      Object.assign(cat, { x, ground: insideGround(y + CAT_HALF), z: 0, jump: null, facing: "E" });
      const side = x > window.innerWidth - 60 ? -1 : 1;
      Object.assign(ball, { x: x + side * 34, ground: cat.ground, z: 0, vx: 0, vg: 0, vz: 0, held: false });
      thrownFrom = { x, y };
      setStage("wait");
      draw();
    },

    // The ball comes down exactly where the visitor clicked.
    throwTo(x, y) {
      const landing = { x: clamp(x, BALL_RADIUS, window.innerWidth - BALL_RADIUS), ground: insideGround(y + BALL_RADIUS) };
      const distance = Math.hypot(landing.x - ball.x, landing.ground - ball.ground);
      const seconds = clamp(distance / 650, 0.45, 0.9);
      thrownFrom = { x: cat.x, y: cat.ground - CAT_HALF };
      ball.held = false;
      ball.vx = (landing.x - ball.x) / seconds;
      ball.vg = (landing.ground - ball.ground) / seconds;
      ball.vz = (GRAVITY * seconds) / 2 - ball.z / seconds;
      hits = 0;
      chasedFor = 0;
      if (!cat.jump) setStage("notice", 0.25);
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
