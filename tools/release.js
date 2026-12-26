// Поднимает номер версии в sw.js и index.html, чтобы телефоны забрали обновление: node tools/release.js
const fs = require("fs"), path = require("path");
const at = (f) => path.join(__dirname, "..", f);
const sw = fs.readFileSync(at("sw.js"), "utf8"), v = +sw.match(/const V = (\d+);/)[1] + 1;
fs.writeFileSync(at("sw.js"), sw.replace(/const V = \d+;/, `const V = ${v};`));
fs.writeFileSync(at("index.html"), fs.readFileSync(at("index.html"), "utf8").replace(/\?v=\d+/g, "?v=" + v));
console.log("Версия " + v);
