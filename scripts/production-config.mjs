// Writes wrangler.production.json: wrangler.jsonc plus the values that are kept out of this public repo.
// They come from the PRODUCTION_CONFIG environment variable, a JSON object such as:
//   {"name":"my-worker","account_id":"…","database_id":"…","vars":{"EMAIL_FROM":"…","EMAIL_REPLY_TO":"…","PUBLIC_BASE_URL":"https://…"}}
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

let production;
try {
  production = JSON.parse(process.env.PRODUCTION_CONFIG ?? "");
} catch {
  // The parser's own message would quote the value, and the logs of a public repo are public.
  throw new Error("PRODUCTION_CONFIG is missing or is not valid JSON.");
}

const missing = ["name", "account_id", "database_id"].filter((key) => !production[key]);
for (const key of ["EMAIL_FROM", "EMAIL_REPLY_TO", "PUBLIC_BASE_URL"]) {
  if (!production.vars?.[key]) missing.push(`vars.${key}`);
}
if (missing.length > 0) throw new Error(`PRODUCTION_CONFIG lacks: ${missing.join(", ")}`);

const { config, error } = ts.parseConfigFileTextToJson("wrangler.jsonc", readFileSync("wrangler.jsonc", "utf8"));
if (error) throw new Error("wrangler.jsonc could not be parsed.");

config.name = production.name;
config.account_id = production.account_id;
config.d1_databases.find((db) => db.binding === "DB").database_id = production.database_id;
config.vars = { ...config.vars, ...production.vars };
// The app is served only from its own domain. The domain itself is attached in Cloudflare and stays as it is.
config.workers_dev = false;
config.preview_urls = false;

writeFileSync("wrangler.production.json", `${JSON.stringify(config, null, 2)}\n`);
console.log("wrangler.production.json written.");
