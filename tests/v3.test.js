"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, apply, won, solid, check, gateOpen, key } = require("../lib/core");
const { levels } = require("../lib/levels");
const { decode } = require("../lib/routes");
const { Session } = require("../lib/store");


function play(b, code, state = b.initial) {
    for (const action of decode(b, state, code.replaceAll(" ", ""))) {
        const { error, state: next } = check(b, state, action);
        assert(next, b.l.id + " " + code + " " + error);
        state = next;
    }
    return state;
}
test("a single transfer commits the exchange and flip, and one undo restores all three", () => {
    const session = new Session(), b = session.board;
    const before = session.state;
    assert(session.move({w:1,to:b.byName.B,give:true}));
    const after = session.state;
    assert.equal(after.actions,1);
    assert.equal(after.left,3);
    assert(!("pending" in after));
    for (const name of ["B","C","D"]) {
        const p = b.byName[name];
        assert.notEqual(solid(b,after,0,p),solid(b,before,0,p));
    }
    assert.notEqual(key(before),key(after));
    assert(!session.move({w:0,give:false,wait:true}));
    assert.equal(session.state,after);
    assert.throws(()=>parse({...levels[0],rules:{A:{delayTurns:1}}}));
    assert.throws(()=>decode(b,before,"-"));
    session.undo();
    assert.equal(session.state,before);
});

test("cracks, seal and plate, gate closing and timed entry", () => {
    const b = parse({maps:[["S...E"],["S...E"]],limit:0,
        fragile:[["blue",1,2]],seals:[["blue",1,3]],
        gates:[{at:["orange",1,2],plate:["blue",1,3],period:3,openResidues:[0]}]});
    const plate = play(b,"RR");
    assert(!solid(b,plate,0,1));
    assert.equal(plate.seals,b.allSeals);
    assert(gateOpen(b,plate,1,1));
    assert(!gateOpen(b,plate,1,1,4));
    const closed = play(b,"rR",plate);
    assert(!gateOpen(b,closed,1,1));
    assert.equal(closed.seals,b.allSeals);
    assert(won(b,play(b,"rrrR",closed)));
    const simple = parse({maps:[["SE","#."],["SE","##"]],limit:0,seals:[["blue",2,2]]});
    assert(!won(simple, play(simple,"Rr")));
    assert(won(simple, play(simple,"RrDU")));
});

test("reject invalid maps, overlaps, periods and references", () => {
    const l = {maps:[["##ab","#.S.","E##C",".D.."],["..AB","#E#.","###c","Sd.."]],limit:2};
    for (const edits of [
        {fragile:[["blue",2,3]]}, {seals:[["orange",2,9]]},
        {gates:[{at:["blue",2,4],period:3,openResidues:[1]}],fragile:[["blue",2,4]]},
        {gates:[{at:["blue",2,4],period:4,openResidues:[4]}]},
        {gates:[{at:["blue",2,4],plate:["blue",2,2]}]},
        {rules:{A:{exchangeWith:"A"}}}, {rules:{F:{manual:false}}}
    ]) assert.throws(() => parse({...l,...edits}));
});

test("illegal flip rolls back the exchanged plank too", () => {
    const real = parse({maps:[["SbaE","###C"],["SBAE","###c"]],limit:1, rules:{A:{exchangeWith:"C",flipOnArrival:"B"}}});
    const before = play(real,"R");
    assert.match(check(real,before,{w:0,to:2,give:true}).error,/先离开/);
    assert.deepEqual(before, play(real,"R"));
    assert(solid(real,before,1,7));
});

