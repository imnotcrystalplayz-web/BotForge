// Compatibility scaffold. Wrangler still uses the root worker.js.
// Switch the entry point only after backend modules are migrated and tested.
export { default } from "../worker.js";
