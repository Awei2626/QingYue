import assert from "node:assert/strict";
import {palette,accents} from "../src/pages/appearance.ts";
assert.equal(palette("broken").color,accents.松青);
assert.equal(palette("#ffffff").primary,"rgb(99,99,99)");
assert.equal(palette("#000000").primary,"rgb(0,0,0)");
assert.notEqual(palette("#000000").bright,"rgb(0,0,0)");
assert.equal(palette("#123456").primary,"rgb(18,52,86)");
