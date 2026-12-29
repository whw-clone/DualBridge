"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const {parse, apply, solve, won, solid} = require("../lib/core");
const {encode, decode} = require("../lib/routes");
const {size, plan, layout, transferTarget} = require("./expand");
const opening = require("./opening");
const names = require("./names");
const worlds = ["blue","orange"];
const {interlock,coord,commitments} = require("./finales");

function replay(b,path) {
    const states=[b.initial], transfers=[];
    let solution="";
    for (const a of path) {
        const s=states.at(-1);
        solution+=encode(b,s,a);
        if (a.give) transfers.push({
            step:states.length, board:b.grid[a.w][a.to].toUpperCase(), from:worlds[a.w],
            row:1+Math.floor(a.to/b.width), col:1+a.to%b.width,
            standing:coord(b,a.w,s.pos[a.w]).slice(1), maskBefore:s.mask
        });
        const next=apply(b,s,a);
        assert(next,b.l.id);
        states.push(next);
    }
    assert(won(b,states.at(-1)),b.l.id);
    return {solution,states,transfers};
}

// Search from real replay positions. Every visited tile has an actual sequence
// of legal moves. Pruning can reject a candidate but cannot invent a witness.
function coverage(b,states) {
    const missing = worlds.map((_,w)=>new Set(b.near.flatMap((_,p)=>solid(b,b.initial,w,p)?[p]:[])));
    for (const set of missing) assert.equal(set.size,b.l.initialSolidPerWorld,b.l.id);
    const queue=states.slice(), seen=new Set();
    for (const s of queue) {
        for (const w of [0,1]) missing[w].delete(s.pos[w]);
        if (!missing[0].size && !missing[1].size) return true;
        if (queue.length>16000) break;
        for (const w of [0,1]) {
            const v=1-w;
            const key=[w,s.pos[w],s.mask,s.broken,s.left,b.plates[v][s.pos[v]]?s.pos[v]:-1].join();
            if (seen.has(key)) continue;
            seen.add(key);
            const walk=[s], visited=new Set([s.pos[w]]);
            for (const t of walk) {
                const p=t.pos[w];
                missing[w].delete(p);
                for (const to of b.near[p]) {
                    if (b.boards[to] && t.left) {
                        const next=apply(b,t,{w,to,give:true});
                        if (next) queue.push(next);
                    }
                    if (visited.has(to)) continue;
                    const next=apply(b,t,{w,to,give:false});
                    if (next) {
                        visited.add(to);
                        walk.push(next);
                    }
                }
            }
        }
    }
    if (b.l.initialSolidPerWorld>30) return false;
    // In the small opening puzzles the partner may have to move before a
    // particular exchange. Exhaust the joint graph to cover those cases.
    const joint=[b.initial], keys=new Set();
    for (const s of joint) {
        for (const w of [0,1]) missing[w].delete(s.pos[w]);
        if (!missing[0].size && !missing[1].size) return true;
        for (const w of [0,1]) for (const to of b.near[s.pos[w]]) for (const give of [false,true]) {
            const t=apply(b,s,{w,to,give});
            if (!t) continue;
            const k=[t.pos,t.mask,t.left].join();
            if (!keys.has(k)) {keys.add(k);joint.push(t);}
        }
    }
    return false;
}

// Count different boards the players can legally send before their first
// transfer. Include only choices reachable without opening any closed door.
function options(b) {
    const choices=new Set();
    for (const w of [0,1]) {
        const queue=[b.initial],seen=new Set();
        for (const s of queue) {
            if (seen.has(s.pos[w])) continue;
            seen.add(s.pos[w]);
            for (const to of b.near[s.pos[w]]) {
                if (b.boards[to] && apply(b,s,{w,to,give:true})) choices.add(b.grid[w][to].toUpperCase());
                const t=apply(b,s,{w,to,give:false});
                if (t) queue.push(t);
            }
        }
    }
    return [...choices];
}

function traps(b,states,timeout) {
    const failures=[], boards=new Set();
    for (const [after,s] of states.entries()) {
        for (const w of [0,1]) for (const to of b.near[s.pos[w]]) {
            if (!b.boards[to] || boards.has(to)) continue;
            const a={w,to,give:true},next=apply(b,s,a);
            if (!next || next.mask===states[after+1].mask) continue;
            if (solve(b,next,timeout)===null) {
                boards.add(to);
                failures.push({after,move:encode(b,s,a),undo:1,reason:"no solution"});
                if (failures.length===2) return failures;
            }
        }
    }
    return failures;
}

// Walk across the same board before sending it. A legal send that now
// strands a traveller proves the side of departure matters.
function wrongBanks(b,path,states,timeout) {
    const failures=[];
    for (const [after,a] of path.entries()) {
        if (!a.give) continue;
        const s=states[after], w=a.w;
        const enter=apply(b,s,{...a,give:false});
        if (!enter) continue;
        for (const to of b.near[a.to]) {
            if (to===s.pos[w]) continue;
            const step=apply(b,enter,{w,to,give:false});
            const next=step && apply(b,step,a);
            if (next && solve(b,next,timeout)===null) {
                failures.push({after,standing:coord(b,w,to).slice(1)});
                break;
            }
        }
    }
    return failures;
}

// Count landings per world. A transfer or a switch cannot erase a backtrack.
function walkStats(b,path) {
    const pos=b.initial.pos.slice(), previous=[], streak=[0,0];
    const visited=pos.map(p=>new Set([p]));
    let revisits=0, longest=0, reversals=0;
    for (const {w,to,give} of path) {
        if (give) continue;
        if (visited[w].has(to)) {
            revisits++;
            longest=Math.max(longest,++streak[w]);
        } else {
            visited[w].add(to);
            streak[w]=0;
        }
        if (previous[w]===to) reversals++;
        previous[w]=pos[w];
        pos[w]=to;
    }
    return {revisits,longest,reversals};
}

function generate(n,seed=require("./seeds.json")[n-1],timeout=Infinity) {
    const id="V5-"+String(n).padStart(3,"0")+(n===1 ? "-r2" : "-r3");
    const graph=n>13 && plan(n,Math.imul(n*100000+seed,2654435761));
    const map=n<=13 ? opening[n-1] : graph && layout(n,graph);
    if (!map) return;
    const l={id,name:names[n-1],...size(n),...map};
    let b=parse(l);
    const path=solve(b,b.initial,timeout);
    if (!path) return;
    let {solution,states,transfers}=replay(b,path);
    if (transfers.length!==transferTarget(n) || !transfers.some(t=>l.rules[t.board]?.exchangeWith) ||
        !transfers.some(t=>l.rules[t.board]?.flipOnArrival)) return;
    if (n>=64 && n%3!==0 && interlock(l,b,path,states)) {
        // The original optimum still works. Adding a constraint cannot shorten it.
        b=parse(l);
        replay(b,path);
    }
    if (n>=35 && !states.at(-1).broken) {
        for (const tile of commitments(b,path,states)) {
            l.fragile.push(tile);
            const trial=parse(l);
            const route=replay(trial,path);
            if (options(trial).length>=3 && coverage(trial,route.states)) {
                b=trial;
                states=route.states;
                break;
            }
            l.fragile.pop();
        }
    }
    const choices=options(b);
    if (choices.length<3 || !coverage(b,states)) return;
    const failures=traps(b,states,timeout);
    if (failures.length<2 || new Set(transfers.map(t=>t.from)).size<2) return;
    const forks=new Set();
    for (const [i,a] of path.entries()) {
        const s=states[i], w=a.w;
        if (!a.give && b.near[s.pos[w]].filter(to=>apply(b,s,{w,to,give:false})).length>=3)
            forks.add(w+"-"+s.pos[w]);
    }
    if (forks.size<5) return;
    const returned=transfers.some((t,i)=>transfers.slice(0,i).some(u=>u.board===t.board && u.from!==t.from));
    if (!returned) return;
    const wrongSides=wrongBanks(b,path,states,timeout);
    const required=n===1 ? 0 : n<4 ? 1 : n<6 ? 2 : n<11 ? 3 :
        n<14 ? 4 : n<35 ? 3 : n<78 ? 4 : 5;
    if (wrongSides.length<required) return;
    const walking=walkStats(b,path);
    if (n>=2 && n<=13 && walking.revisits) return;
    if (n>13 && (path.length>54 || walking.revisits>10 || walking.longest>6 || walking.reversals>4)) return;
    const result={...l,min:transfers.length,par:path.length,solution};
    const report={id,min:result.min,par:result.par,solution,transfers,choices,forks:forks.size,wrongSides,failures,walking,reachablePerWorld:l.initialSolidPerWorld};
    return {result,report};
}

if (require.main===module) {
    const seeds=require("./seeds.json");
    const rows=names.map((name,i)=>{
        const row=generate(i+1,seeds[i]);
        assert(row,"rejected level "+(i+1));
        return row;
    });
    assert.equal(rows.length,100);
    fs.writeFileSync(__dirname+"/../lib/levels.js",
        '"use strict";\n// Generated by node tools/generate.js\nexports.levels = [\n    '+rows.map(r=>JSON.stringify(r.result)).join(",\n    ")+"\n];\n");
    fs.writeFileSync(__dirname+"/verification.jsonl",rows.map(r=>JSON.stringify(r.report)).join("\n")+"\n");
}
module.exports={generate};
