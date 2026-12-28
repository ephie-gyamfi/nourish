/* Fails the build if the app could contact anywhere except Open Food Facts and Claude, or if private data files sneak in. */
const test = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
test("the only outside addresses in the app are Open Food Facts and Claude", () => {
  for (const f of ["index.html", "styles.css", "app.js", "core.js", "scan.js", "ai.js", "db.js", "foods.js", "sw.js", "manifest.json"]) for (const u of read(f).match(/(?:https?|wss?):\/\/[^\s"'`;)]+/g) || []) assert.ok(/^https:\/\/(world\.openfoodfacts\.org|api\.anthropic\.com)(\/|$|;)/.test(u), `${f}: ${u}`);
  assert.match(read("index.html"), /connect-src 'self' https:\/\/world\.openfoodfacts\.org https:\/\/api\.anthropic\.com;/);
});
test("no diary exports or backups in the project", () => assert.deepEqual(fs.readdirSync(root).filter((f) => /^(nourish-\d|backup-of-)/.test(f)), []));
test("every file the offline copy needs exists", () => { for (const f of JSON.parse(read("sw.js").match(/FILES = (\[.*?\]);/s)[1])) assert.ok(fs.existsSync(path.join(root, f)), f); });
test("no Claude key in the project, and the key is never put in a backup", () => {
  for (const f of fs.readdirSync(root).filter((f) => /\.(js|html|md|json|css)$/.test(f))) assert.doesNotMatch(read(f), /sk-ant-[a-z0-9]+-[\w-]{20,}/, f);
  assert.doesNotMatch(read("app.js") + read("db.js"), /claude-key/);
});
