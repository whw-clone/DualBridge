"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { apply, solve, parse } = require("../lib/core");
const { levels } = require("../lib/levels");
const { decode } = require("../lib/routes");
const { Session, storageKey, legacyKey } = require("../lib/store");
const { generate } = require("../tools/generate");
const fs = require("node:fs");

test("100 levels have verified par, score, undo and cold restore", () => {
    assert.equal(levels.length, 100);
    const s = new Session();
    levels.forEach((l, i) => {
        assert.equal(l.id, "V5-" + String(i+1).padStart(3, "0") + (i===0 ? "-r2" : "-r3"));
        assert.equal(s.unlocked, i);
        s.start(i);
        const optimal = solve(s.board, s.state);
        assert.equal(optimal.length, l.par, l.id);
        assert.equal(optimal.filter(a=>a.give).length, l.min, l.id);
        for (const a of decode(s.board, s.state, l.solution)) {
            const before = s.state;
            assert(s.move(a), l.id);
            const next = s.state;
            s.undo();
            assert.deepEqual(s.state, before);
            assert(s.move(a));
            assert.deepEqual(s.state, next);
            const copy = new Session();
            copy.restore(JSON.parse(JSON.stringify(s.snapshot())));
            assert.deepEqual(copy.state, next);
        }
        assert(s.cleared, l.id);
        assert.equal(s.bestStars[i], 3);
    });
    assert.equal(s.unlocked, 99);
    assert.equal(s.bestStars.reduce((a,b)=>a+b),300);
});

test("legacy progress preserves unlocks, maps only equivalent scores", () => {
    const s = new Session();
    s.migrate({stars:[1,3,2,1,0]});
    assert.equal(s.unlocked, 4);
    assert.equal(s.bestStars[0], 0);
    assert.equal(s.bestStars[1], 0);
    assert.notEqual(storageKey, legacyKey);
});

test("V5 growth, legal reachability, optimal replays and dead branches are reproducible", () => {
    const reports = fs.readFileSync(__dirname+"/../tools/verification.jsonl","utf8").trim().split("\n").map(JSON.parse);
    let count = 9;
    for (let n=1;n<=100;n++) {
        if (n>1) count += [2,7,14,25,41,58,78].includes(n) ? 4 : 1;
        const {result,report} = generate(n);
        assert.deepEqual(result,levels[n-1]);
        assert.deepEqual(report,reports[n-1]);
        assert.equal(result.initialSolidPerWorld,count);
        assert.equal(result.min, n<7 ? 4 : n<25 ? 5 : n<58 ? 6 : n<90 ? 7 : 8);
        assert.equal(result.limit,result.min);
        if (n>13) {
            const {revisits,longest,reversals}=report.walking;
            assert(result.par<=54 && revisits<=10 && longest<=6 && reversals<=4,result.id);
        }
        assert(report.forks >= 5);
        assert(report.transfers.some((t,i)=>report.transfers.slice(0,i)
            .some(u=>u.board===t.board && u.from!==t.from)));
        const required=n<=13 ? [0,1,1,2,2,3,3,3,3,3,4,4,4][n-1] : n<35 ? 3 : n<78 ? 4 : 5;
        assert(new Set(report.wrongSides.map(x=>x.after)).size >= required);
        const b = parse(result);
        const path = decode(b,b.initial,result.solution);
        for (const {after,standing} of report.wrongSides) {
            const send = path[after];
            assert(send.give);
            const before = path.slice(0,after).reduce((s,a)=>apply(b,s,a),b.initial);
            const to = (standing[0]-1)*b.width + standing[1]-1;
            assert.notEqual(to,before.pos[send.w]);
            const across = apply(b,apply(b,before,{...send,give:false}),{w:send.w,to,give:false});
            const stranded = apply(b,across,send);
            assert(stranded);
            assert.equal(solve(b,stranded),null,result.id);
        }
        assert(report.choices.length >= 3);
        assert.equal(new Set(report.failures.map(f=>f.move.toUpperCase())).size,2);
        assert.equal(new Set(report.transfers.map(t=>t.from)).size,2);
        assert(!result.solution.includes("-"));
        for (const {after,move} of report.failures) {
            const before = path.slice(0,after).reduce((s,a)=>apply(b,s,a),b.initial);
            const next = apply(b,before,decode(b,before,move)[0]);
            assert(next);
            assert.equal(solve(b,next),null,result.id);
        }
    }
    assert.equal(count,129);
});

test("levels 2–13 allow a clean crossing but immediate transfers strand a traveller", () => {
    for (const l of levels.slice(1,13)) {
        const b = parse(l), start = b.initial;
        const visited = start.pos.map(p=>new Set([p]));
        for (const {give,w,to} of decode(b,start,l.solution)) {
            if (give) continue;
            assert(!visited[w].has(to),l.id);
            visited[w].add(to);
        }
        const senders = new Set();
        for (const w of [0,1]) for (const to of b.near[start.pos[w]]) {
            const sent = apply(b,start,{w,to,give:true});
            if (!sent) continue;
            senders.add(w);
            assert.equal(solve(b,sent),null,l.id);
        }
        assert.equal(senders.size,2,l.id);
    }
});
