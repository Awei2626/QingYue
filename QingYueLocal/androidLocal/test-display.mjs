import assert from "node:assert/strict";
import {atNight,inBorder,preset} from "../src/pages/reader/displayRules.ts";
for(const [now,result] of [["21:59",false],["22:00",true],["00:00",true],["07:00",false]]){
 assert.equal(atNight(now,"22:00","07:00"),result);
}
assert.equal(atNight("13:00","12:00","14:00"),true);
assert.equal(atNight("13:00","12:00","12:00"),false);
for(const [x,y] of [[1,50],[98,50],[50,3],[50,96]])assert.ok(inBorder(x,y,100,100,[2,3,4,5]));
assert.ok(!inBorder(3,4,100,100,[2,3,4,5]));
assert.ok(preset(0).inset<preset(1).inset&&preset(1).line<preset(2).line);
console.log("PASS schedule, four edges, presets");
