"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, apply, solid } = require("../lib/core");
const { levels } = require("../lib/levels");
const { tiles, tileStyle, legend } = require("../lib/tiles");

test("plank colours follow the rule across both worlds and transfers", () => {
    const b = parse(levels[0]), before = b.initial;
    const after = apply(b,before,{w:1,to:b.byName.B,give:true});
    assert(after);
    for (const [name,type] of Object.entries({A:"exchange",B:"both",C:"send",D:"passive"})) {
        const p = b.byName[name];
        for (const w of [0,1]) {
            assert.equal(tileStyle(b,before,w,p),tiles[type]);
            assert.equal(tileStyle(b,after,w,p),tiles[type]);
        }
        if (name!=="A") assert.notEqual(solid(b,before,0,p),solid(b,after,0,p));
    }
    const flip = parse({maps:[["SabE"],["SABE"]],limit:1,rules:{A:{flipOnArrival:"B"}}});
    assert.equal(tileStyle(flip,flip.initial,0,1),tiles.flip);
});

test("seal collection and pressure plates update colours without hiding the gate", () => {
    const b = parse({maps:[["S...E"],["S...E"]],limit:0,
        seals:[["blue",1,2]],fragile:[["orange",1,3]],
        gates:[{at:["orange",1,5],plate:["blue",1,3]}]});
    const s = b.initial, collected = apply(b,s,{w:0,to:1,give:false});
    const pressed = apply(b,collected,{w:0,to:2,give:false});
    assert.equal(tileStyle(b,s,0,1),tiles.seal);
    assert.equal(tileStyle(b,collected,0,1),tiles.floor);
    assert.equal(tileStyle(b,s,1,2),tiles.crack);
    assert.equal(tileStyle(b,s,0,2),tiles.plate);
    assert.equal(tileStyle(b,s,1,4),tiles.closed);
    assert.equal(tileStyle(b,pressed,1,4),tiles.open);
    assert.equal(tileStyle(b,s,0,4),tiles.goal);
});

test("the legend covers every initial tile on all 100 maps", () => {
    assert.equal(new Set(Object.values(tiles).map(t=>t.face)).size,Object.keys(tiles).length);
    for (const l of levels) {
        const b = parse(l), colors = legend(b);
        for (const w of [0,1]) for (let p=0;p<b.grid[w].length;p++)
            if (b.grid[w][p]!=="#") assert(colors.includes(tileStyle(b,b.initial,w,p)),l.id);
    }
});
