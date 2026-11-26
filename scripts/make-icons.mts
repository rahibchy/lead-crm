// Renders the Trellis logo (app/icon.svg) to PNGs: email header image and phone home-screen icon.
// Usage: npm run icons
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const svg = readFileSync("app/icon.svg", "utf8");
const render = (size: number) => new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
writeFileSync("public/email-logo.png", render(96)); // shown at 32px in emails (3x for sharp phones)
writeFileSync("app/apple-icon.png", render(180)); // iPhone/Android home-screen icon
// Browsers request /favicon.ico on their own; as a static file it is served without running the app
// (saves CPU on the free Cloudflare plan). PNG data under .ico is accepted by all current browsers.
writeFileSync("public/favicon.ico", render(32));
console.log("Wrote public/email-logo.png, public/favicon.ico and app/apple-icon.png");
