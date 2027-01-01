import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sprite = await readFile(join(root, "docs", "oneko.gif"));
const spriteUrl = `data:image/gif;base64,${sprite.toString("base64")}`;
// Git may check files out with Windows line endings, so settle on one kind first.
const readSource = async (name) => (await readFile(join(root, "src", name), "utf8")).replaceAll("\r\n", "\n");

function swap(text, from, to) {
  if (!text.includes(from)) throw new Error(`The build expected to find ${from.trim()}`);
  return text.replace(from, () => to);
}

// One file to ship: the ball game takes the place of its import line.
const play = swap(await readSource("play.js"), "export function", "function");
const source = swap(
  swap(await readSource("cat.js"), 'import { createBallGame } from "./play.js";\n', play),
  "__SPRITE_URL__",
  spriteUrl,
);

await mkdir(join(root, "dist"), { recursive: true });
await writeFile(join(root, "dist", "index.js"), source);

// The script tag version reads its settings from data attributes.
const scriptVersion = `(() => {
${source.replace("export function adoptMochi", "function adoptMochi")}
const script = document.currentScript;
adoptMochi({
  name: script.dataset.name,
  owner: script.dataset.owner,
  photo: script.dataset.photo,
  home: new URL(".", script.src).href,
});
})();
`;
await writeFile(join(root, "docs", "mochi.js"), scriptVersion);
