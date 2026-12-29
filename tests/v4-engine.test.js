"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, apply, check, solve, solid, won, shortest } = require("../lib/core");
const { Session, previousKey, v3Key, legacyKey, storageKey } = require("../lib/store");
const { decode } = require("../lib/routes");
const opening = require("../tools/opening");
const v3 = require("../lib/v3").levels;
const {levels} = require("../lib/levels");

function play(b, code) {
    return decode(b, b.initial, code).reduce((s, a) => {
        const {state, error} = check(b, s, a);
        assert(state, error);
        return state;
    }, b.initial);
}

test("opening requires positioning before a transfer and four transfers to finish", () => {
    const b = parse(opening[0]);
    for (const w of [0,1]) {
        const moves = b.near[b.initial.pos[w]].filter(to => apply(b,b.initial,{w,to,give:false}));
        assert(moves.length >= 2);
    }
    assert.equal(solve(b, {...b.initial,left:3}), null);
    assert.equal(solve(b, b.initial).length, 24);
    for (const code of ["+F", "+b", "R+b"]) assert.equal(solve(b, play(b, code)), null);
    const onBridge = play(b, "RU");
    assert.match(check(b,onBridge,{w:1,to:b.byName.B,give:true}).error, /请先离开 C/);
    assert(solve(b, play(b, "RUU+b")));
    assert(won(b, play(b, levels[0].solution)));
});

test("one-way boards restrict returns", () => {
    const pair = {maps:[["SaE"],["SAE"]],limit:2};
    const directed = parse({...pair,rules:{A:{from:"blue"}}});
    const sendBack = {w:1, to:1, give:true};
    assert.match(check(directed, play(directed,"+A"), sendBack).error, /蓝界/);
    const both = parse(pair);
    assert(apply(both, play(both,"+A"), sendBack));
    assert.throws(() => parse({...pair,rules:{A:{from:"red"}}}), /direction/);
});

test("large grid coordinates never alias board, fragile or seal bits", () => {
    const rows = ["Sa.........E", ...Array(10).fill("............"), ".........i.."];
    const b = parse({
        maps:[rows, rows.map(r=>r.toUpperCase())], limit:2,
        fragile:[["blue",1,4],["blue",9,4]],
        seals:[["orange",1,5],["orange",9,5]],
    });
    assert.equal(b.boards[1], 1);
    assert.equal(b.boards[141], 2);
    assert.notEqual(b.fragile[0][3], b.fragile[0][99]);
    assert.notEqual(b.seals[1][4], b.seals[1][100]);
    const s = play(b, "+A");
    assert(!solid(b, s, 0, 1));
    assert(solid(b, s, 0, 141));
});

test("V3 migration keeps unlocks and source records without replaying mismatched levels", () => {
    const old = {version:3, unlocked:87, id:"V3-016", bestStars:{"V3-016":3}, seen:[1,2], history:[{}]};
    const before = JSON.stringify(old), session = new Session();
    // Simulate moving the previous puzzle while replacing it at its old index.
    const original = [levels[15], levels[16]];
    try {
        levels[15] = {...v3[15], id:"V5-016", limit:v3[15].limit+1};
        levels[16] = {...v3[15], id:"V5-017"};
        session.migrate(old);
        assert.equal(session.bestStars[15], 0);
        assert.equal(session.bestStars[16], 3);
        const restored = new Session();
        restored.restore(session.snapshot());
        assert.deepEqual(restored.snapshot(), session.snapshot());
    } finally {
        [levels[15], levels[16]] = original;
    }
    assert.equal(JSON.stringify(old), before);
    assert.equal(session.index, 15);
    assert.equal(session.unlocked, 87);
    assert.equal(session.history.length, 0);
    assert.equal(session.snapshot().version, 5);
    assert.equal(new Set([storageKey, previousKey, v3Key, legacyKey]).size, 4);
});

// An exhaustive unit-cost BFS with no terrain estimate or ownership pruning.
// Compare both objectives, including states after an exchange.
function exhaustive(b, start, budget) {
    const open = [{...start, left:budget}], seen = new Set();
    for (let i=0; i<open.length; i++) {
        const s = open[i];
        if (won(b,s)) return s.actions - start.actions;
        const id = JSON.stringify({...s, actions:s.actions%b.cycle, remainingActions:null});
        if (seen.has(id)) continue;
        seen.add(id);
        function visit(a) {
            const next = apply(b,s,a);
            if (next) open.push(next);
        }
        for (const w of [0,1]) for (const to of b.near[s.pos[w]]) {
            visit({w, to, give:false});
            if (b.boards[to]) visit({w, to, give:true});
        }
    }
    return null;
}

test("A* agrees with independent breadth-first search before and after a transfer", () => {
    for (const l of opening) {
        const b = parse(l);
        const path = solve(b,b.initial);
        let s = b.initial;
        for (const a of path) {
            s = apply(b,s,a);
            if (a.give) break;
        }
        for (const start of [b.initial, s]) {
            const exact = solve(b,start);
            const min = exact.filter(a=>a.give).length;
            if (min>0) assert.equal(exhaustive(b,start,min-1),null);
            assert.equal(exact.length,exhaustive(b,start,min));
            assert.equal(shortest(b,start).length,exhaustive(b,start,start.left));
            assert.equal(solve(b,start,0),undefined);
        }
    }
});

test("revised levels preserve unlocks, current slot and scores only on unchanged maps", () => {
    const s = new Session();
    s.move({w:1,give:false,to:2});
    const data = {...s.snapshot(),version:4,id:"V4-001",unlocked:49,bestStars:{"V4-001":3,"V4-002":2}};
    const copy = new Session();
    copy.migrate(data);
    assert.deepEqual(copy.history,[]);
    assert.equal(copy.unlocked,49);
    assert.deepEqual(copy.bestStars.slice(0,2),[0,0]);
    const old = new Session();
    old.restore({...data,version:5,id:"V5-001",bestStars:{"V5-001":3,"V5-002":2}});
    assert.deepEqual(old.bestStars.slice(0,2),[0,0]);
    old.restore({...data,version:5,id:"V5-002",bestStars:{"V5-001-r2":3,"V5-002":2}});
    assert.equal(old.index,1);
    assert.deepEqual(old.bestStars.slice(0,2),[3,0]);
    old.restore({...data,version:5,id:"V5-013-r2",bestStars:{"V5-013-r2":3,"V5-014-r3":2}});
    assert.equal(old.index,12);
    assert.deepEqual(old.bestStars.slice(12,14),[0,2]);
    assert.equal(old.history.length,0);
    old.restore({...data,version:5,id:"V5-041-r2",bestStars:{"V5-001-r2":3,"V5-041-r2":3}});
    assert.equal(old.index,40);
    assert.equal(old.bestStars[0],3);
    assert.equal(old.bestStars[40],0);
    assert.equal(old.unlocked,49);
    assert.equal(old.history.length,0);
    copy.migrate({...data,id:"V4-041",history:[{w:1,give:false,wait:true}]});
    assert.equal(copy.index,40);
    assert.equal(copy.history.length,0);
    assert.equal(data.history.length,1);
});
