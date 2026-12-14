import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];

let checked = 0;
for (const [, attributes, source] of scriptTags) {
  // External scripts are downloaded by the browser and are not part of this file.
  if (/\bsrc\s*=/i.test(attributes) || !source.trim()) continue;

  checked += 1;
  try {
    new Script(source, { filename: "index.html:inline-script-" + checked + ".js" });
  } catch (error) {
    console.error("Inline script " + checked + " in index.html failed syntax validation.");
    throw error;
  }
}

if (checked === 0) {
  throw new Error("No inline JavaScript was found in index.html.");
}

console.log("Syntax checked " + checked + " inline JavaScript block(s) in index.html.");
