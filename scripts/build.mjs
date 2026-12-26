import { cp, mkdir, rm } from "node:fs/promises";

const dist = new URL("../dist/", import.meta.url);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

await Promise.all([
  cp(new URL("../index.html", import.meta.url), new URL("index.html", dist)),
  cp(new URL("../manifest.webmanifest", import.meta.url), new URL("manifest.webmanifest", dist)),
  cp(new URL("../sw.js", import.meta.url), new URL("sw.js", dist)),
  cp(new URL("../icon.svg", import.meta.url), new URL("icon.svg", dist)),
  cp(new URL("../icon-192.png", import.meta.url), new URL("icon-192.png", dist)),
  cp(new URL("../icon-512.png", import.meta.url), new URL("icon-512.png", dist)),
  cp(new URL("../src/", import.meta.url), new URL("src/", dist), { recursive: true }),
]);
