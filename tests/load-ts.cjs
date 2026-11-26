const fs = require("node:fs");
const ts = require("typescript");
module.exports = function loadTs(file, mocks = {}) {
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const result = { exports: {} };
  const requireMock = name => {
    if (Object.prototype.hasOwnProperty.call(mocks, name)) return mocks[name];
    if (name === "server-only") return {};
    throw new Error("Unexpected import in test: " + name);
  };
  new Function("require", "module", "exports", source)(requireMock, result, result.exports);
  return result.exports;
};
