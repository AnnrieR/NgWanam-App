import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import ts from "typescript";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import { cn } from "cn";

function load(file, mocks) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const loaded = { exports: {} };
  new Function("exports", "require", code)(loaded.exports, name => {
    if (name === "react/jsx-runtime") return jsx;
    assert(Object.hasOwn(mocks, name), `Unexpected import ${name}`); return mocks[name];
  });
  return loaded.exports;
}
const link = props => React.createElement("a", props);
const image = ({ src, ...props }) => { void src; return React.createElement("img", props); };
const common = load("src/components/landing/common.tsx", { "next/link": { default: link }, "@/lib/utils": { cn } });
const { OrderOnline } = load("src/components/landing/order-online.tsx", {
  "lucide-react": icons, "next/image": { default: image }, "@/components/landing/common": common,
  "@/components/reveal": { Reveal: ({ children, className }) => React.createElement("div", { className }, children) },
  "@/lib/utils": { cn },
});
const { Hero } = load("src/components/landing/hero.tsx", {
  "next/image": { default: image }, "next/link": { default: link },
  "@/components/ui/button": { Button: ({ render, ...props }) => { void render; return React.createElement("button", props); } },
  "./hero.module.css": { default: {} },
});
const address = "20D Evangelista St., Barangay 23, Batangas City";
const hero = renderToStaticMarkup(React.createElement(Hero, { address }));
assert(hero.indexOf("The Original and Best Pancit in Town") < hero.indexOf("Lumang Palengke, Batangas City"));
assert(hero.indexOf("Lumang Palengke, Batangas City") < hero.indexOf(address));
assert.equal(hero.split(address).length - 1, 1, "Address must be relocated, not duplicated");
const css = fs.readdirSync(".next/static/chunks", { recursive: true }).filter(file => file.endsWith(".css")).map(file => fs.readFileSync(path.join(".next/static/chunks", file), "utf8")).join("\n");
assert(css, "Build before testing layout");
const browser = process.env.SCROLL_TEST_BROWSER ?? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "opencode", "landing-align-"));
for (const width of [390, 768, 1024, 1280, 1920]) {
  const markup = renderToStaticMarkup(React.createElement(OrderOnline, { samples: [1, 2, 3].map(id => ({ id: String(id), name: "Long menu name for responsive ordering illustration", price: "₱150.00" })) }));
  const file = path.join(temp, `${width}.html`);
  fs.writeFileSync(file, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>${markup}<script>
    const art = document.querySelector('[data-order-illustration]');
    const bounds = art.getBoundingClientRect();
    const descendants = [...art.querySelectorAll('*')].map(node => node.getBoundingClientRect());
    const result = { width: innerWidth, pageFits: document.scrollingElement.scrollWidth <= innerWidth + 1,
      artOnPage: bounds.left >= 0 && bounds.right <= innerWidth,
      contained: descendants.every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.bottom <= bounds.bottom + 1),
      columns: getComputedStyle(art.parentElement.parentElement).gridTemplateColumns.split(' ').length,
      outside: [...art.querySelectorAll('*')].filter(node => { const r=node.getBoundingClientRect(); return r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.bottom > bounds.bottom + 1; }).map(node => node.className) };
    const out = document.createElement('pre'); out.id='results'; out.style.display='none'; out.textContent=JSON.stringify(result); document.body.append(out);
  </script></body></html>`);
  const result = spawnSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${path.join(temp, `profile-${width}`)}`, `--window-size=${width},900`, "--dump-dom", pathToFileURL(file).href], { encoding: "utf8", timeout: 30000, maxBuffer: 12 * 1024 * 1024 });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr.slice(-1000));
  const encoded = result.stdout.match(/<pre id="results"[^>]*>([^<]+)<\/pre>/)?.[1];
  assert(encoded, "Missing browser measurements");
  const measurements = JSON.parse(encoded.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  assert(measurements.pageFits && measurements.artOnPage && measurements.contained, `Illustration overflow: ${JSON.stringify(measurements)}`);
  assert.equal(measurements.columns, measurements.width >= 1024 ? 2 : 1);
  console.log(`PASS Order Online illustration contained/aligned at actual browser width ${measurements.width}`);
}
console.log("PASS hero location order/address uniqueness, actual SSR Order Online geometry with built CSS/mocked Reveal/Image. Not hosted or actual-phone verification.");
