"use strict";

const worlds = ["blue", "orange"];
function requireValid(ok, reason) {
    if (!ok) throw Error(reason);
}
function parse(l) {
    const maps = l.maps;
    requireValid(Array.isArray(maps) && maps.length === 2 &&
        maps.every(rows => Array.isArray(rows) && rows.length && rows.every(r => typeof r === "string")), "bad map");
    const width = maps[0][0].length, height = maps[0].length;
    requireValid(width && maps.every(rows => rows.length === height &&
        rows.every(r => r.length === width && !/[^S.#a-iA-I]/.test(r))), "bad map");
    requireValid(Number.isSafeInteger(l.limit) && l.limit >= 0 &&
        (l.maxActions === undefined || Number.isSafeInteger(l.maxActions) && l.maxActions >= 0), "bad budget");
    const grid = maps.map(rows => rows.join(""));
    const boards = [], byName = Object.create(null), pos = [], end = [];
    let mask = 0, boardCount = 0;
    for (let p = 0; p < grid[0].length; p++) {
        const pair = [grid[0][p], grid[1][p]];
        // Uppercase E is an exit unless paired with a lowercase e.
        if (/[a-iA-DF-I]/.test(pair.join(""))) {
            const name = pair[0].toUpperCase();
            requireValid(pair[0] !== pair[1] && name === pair[1].toUpperCase(), "unpaired");
            requireValid(byName[name] === undefined, "duplicate board");
            byName[name] = p;
            // Grid positions can exceed 31. Only actual boards occupy bits.
            boards[p] = 1 << boardCount++;
            if (pair[0] !== name) mask |= boards[p];
        } else {
            pair.forEach((ch, w) => {
                if (ch === "." || ch === "#") return;
                const targets = ch === "S" ? pos : end;
                requireValid(targets[w] === undefined, "duplicate start/exit");
                targets[w] = p;
            });
        }
    }
    requireValid([0, 1].every(w => pos[w] !== undefined && end[w] !== undefined), "missing start/exit");
    const rules = l.rules === undefined ? {} : l.rules;
    requireValid(rules && typeof rules === "object" && !Array.isArray(rules), "bad rules");
    for (const name of Object.keys(rules)) {
        const rule = rules[name];
        requireValid(rule && typeof rule === "object" && !Array.isArray(rule) &&
            Object.keys(rule).every(k => ["manual", "from", "exchangeWith", "flipOnArrival"].includes(k)),
            "bad rule " + name);
        const { manual, from, exchangeWith, flipOnArrival } = rule;
        requireValid(from === undefined || worlds.includes(from), "bad direction " + name);
        const names = [name, exchangeWith, flipOnArrival].filter(k => k !== undefined);
        requireValid(new Set(names).size === names.length &&
            names.every(k => typeof k === "string" && byName[k] !== undefined), "bad board reference " + name);
        requireValid(manual === undefined || typeof manual === "boolean", "bad rule " + name);
        if (exchangeWith) {
            const blueOwns = k => !!(mask & boards[byName[k]]);
            requireValid(blueOwns(name) !== blueOwns(exchangeWith), "bad exchange direction " + name);
        }
    }
    const near = Array.from(grid[0], (_, p) => [
        p - width, p + width, p % width ? p - 1 : -1, (p + 1) % width ? p + 1 : -1,
    ].filter(i => i >= 0 && i < grid[0].length));
    const fragile = [[], []], seals = [[], []], gates = [[], []], plates = [[], []];
    function coord(c, allowed) {
        requireValid(Array.isArray(c) && c.length === 3, "bad coordinate");
        const [world, r, col] = c, w = worlds.indexOf(world), p = (r - 1) * width + col - 1;
        requireValid(w >= 0 && Number.isInteger(r) && Number.isInteger(col) &&
            r >= 1 && r <= height && col >= 1 && col <= width &&
            !boards[p] && allowed.includes(grid[w][p]), "invalid tile " + c);
        return [w, p];
    }
    for (const type of ["fragile", "seals", "gates"])
        requireValid(l[type] === undefined || Array.isArray(l[type]), "bad " + type);
    (l.fragile || []).forEach((c, i) => {
        const [w, p] = coord(c, ".");
        requireValid(i < 31 && !fragile[w][p], "bad fragile");
        fragile[w][p] = 1 << i;
    });
    let allSeals = 0;
    (l.seals || []).forEach((c, i) => {
        const [w, p] = coord(c, ".SE");
        requireValid(i < 31 && !fragile[w][p] && !seals[w][p], "bad seal");
        seals[w][p] = 1 << i;
        allSeals |= seals[w][p];
    });
    let cycle = 1, timed = 0;
    for (const g of l.gates || []) {
        const [w, p] = coord(g.at, ".E");
        requireValid(!gates[w][p] && !plates[w][p] && !fragile[w][p] && !seals[w][p], "gate overlap");
        const { period, openResidues } = g;
        const plate = g.plate === undefined ? undefined : coord(g.plate, ".SE");
        if (plate) {
            const [v, q] = plate;
            requireValid(v !== w && !gates[v][q] && !fragile[v][q], "bad plate");
            plates[v][q] = true;
        }
        if (period !== undefined) {
            requireValid(++timed <= 2 && [2, 3, 4].includes(period) &&
                Array.isArray(openResidues) && openResidues.length && new Set(openResidues).size === openResidues.length &&
                openResidues.every(r => Number.isInteger(r) && r >= 0 && r < period), "bad gate period");
            const previous = cycle;
            while (cycle % period) cycle += previous;
        } else requireValid(plate && openResidues === undefined, "missing gate condition");
        gates[w][p] = { plate, period, openResidues };
    }
    const initial = {
        pos, mask, left: l.limit, actions: 0, remainingActions: l.maxActions === undefined ? null : l.maxActions,
        broken: 0, seals: seals[0][pos[0]] | seals[1][pos[1]],
    };
    return { initial, end, near, width, boards, byName, grid, l, rules, fragile, seals, allSeals, gates, plates, cycle };
}

function won(b, s) {
    return s.seals === b.allSeals && s.pos[0] === b.end[0] && s.pos[1] === b.end[1];
}
function solid(b, s, w, p) {
    if (b.boards[p]) return !!(s.mask & b.boards[p]) === (w === 0);
    return !!b.grid[w][p] && b.grid[w][p] !== "#" && !(s.broken & b.fragile[w][p]);
}
function gateOpen(b, s, w, p, n = s.actions + 1) {
    const g = b.gates[w][p];
    return !g || ((!g.plate || s.pos[g.plate[0]] === g.plate[1]) &&
        (!g.period || g.openResidues.includes(n % g.period)));
}
function reject(error) {
    return { state: null, error };
}
function check(b, s, a) {
    if (!a || (a.w !== 0 && a.w !== 1) || typeof a.give !== "boolean" || a.wait)
        return reject("无效操作");
    if (won(b, s)) return reject("已通关");
    if (s.remainingActions === 0) return reject("步数已用完，请撤销");
    const { w, to, give } = a;
    let { pos, mask, left, broken, seals } = s;
    if (!b.near[pos[w]].includes(to)) return reject("请选择上下左右相邻的格子");
    if (!solid(b, s, w, to)) return reject("这里没有可用地面");
    if (give) {
        if (!left) return reject("借地次数已用完");
        if (!b.boards[to]) return reject("请选择共享板");
        const board = b.grid[w][to].toUpperCase();
        const { manual, from, exchangeWith, flipOnArrival } = b.rules[board] || {};
        if (manual === false) return reject(board + " 只能被动转移");
        if (from && worlds[w] !== from) return reject(board + " 只能由" + (from === "blue" ? "蓝" : "橙") + "界送出");
        // Validate all three boards against the same pre-action layout.
        let affected = b.boards[to];
        if (exchangeWith) {
            const p = b.byName[exchangeWith];
            if (!solid(b, s, 1-w, p)) return reject(exchangeWith + " 不在接收方");
            if (pos[1-w] === p) return reject("请先离开 " + exchangeWith);
            affected |= b.boards[p];
        }
        if (flipOnArrival) {
            const p = b.byName[flipOnArrival];
            if (pos.includes(p)) return reject("请先离开 " + flipOnArrival);
            affected |= b.boards[p];
        }
        mask ^= affected;
        left--;
    } else {
        if (!gateOpen(b, s, w, to)) return reject("本步门未开启");
        broken |= b.fragile[w][pos[w]];
        seals |= b.seals[w][to];
        pos = pos.slice();
        pos[w] = to;
    }
    const remainingActions = s.remainingActions === null ? null : s.remainingActions - 1;
    return { state: { pos, mask, left, actions: s.actions + 1, remainingActions, broken, seals }, error: "" };
}
function apply(b, s, a) {
    return check(b, s, a).state;
}

function key(s) {
    return searchKey(s, s.actions) + ":" + s.remainingActions;
}
function searchKey(s, phase) {
    return [s.pos[0], s.pos[1], s.mask, s.left, s.broken, s.seals, phase].join(",");
}

// Ignore doors and let each traveller roam freely inside their current
// connected component. A loan still requires an adjacent sender and both
// positions must survive the ownership change. If this relaxed problem is
// impossible, no amount of backtracking in the full puzzle can rescue it.
function estimateCost(b, deadline) {
    const names = Object.keys(b.byName), all = (1 << names.length) - 1;
    const bit = name => b.boards[b.byName[name]] || 0;
    const controls = names.filter(name => b.rules[name]?.manual !== false).map(name => {
        const r = b.rules[name] || {};
        return {p:b.byName[name], side:worlds.indexOf(r.from), exchange:bit(r.exchangeWith),
            change:bit(name) ^ bit(r.exchangeWith) ^ bit(r.flipOnArrival)};
    });
    const regions = new Map(), plans = new Map(), terrain = new Map();
    let regionCount = 0;

    function region(w, mask, broken, at) {
        if ((b.boards[at] && !!(b.boards[at] & mask) !== (w === 0)) ||
            b.grid[w][at] === "#" || (broken & b.fragile[w][at])) return null;
        const id = (broken * 512 + mask) * 2 + w;
        let table = regions.get(id);
        if (!table) regions.set(id, table = []);
        if (table[at]) return table[at];
        const r = {id:++regionCount, cells:[at], seals:0, boards:0, end:false};
        table[at] = r;
        for (const p of r.cells) {
            r.seals |= b.seals[w][p];
            r.boards |= b.boards[p];
            if (p === b.end[w]) r.end = true;
            for (const q of b.near[p]) {
                if (table[q] || b.grid[w][q] === "#" || (broken & b.fragile[w][q])) continue;
                if (b.boards[q] && !!(b.boards[q] & mask) !== (w === 0)) continue;
                table[q] = r;
                r.cells.push(q);
            }
        }
        return r;
    }

    // Memoize by component pair, not by the order of previous transfers.
    // Keep the union of available bridges and the intersection of mandatory
    // sends across all feasible continuations within the remaining budget.
    function plan(pair, mask, broken, seals, left) {
        seals |= pair[0].seals | pair[1].seals;
        const id = [pair[0].id,pair[1].id,seals,left].join();
        if (plans.has(id)) return plans.get(id);
        const ready = pair[0].end && pair[1].end && seals === b.allSeals;
        const result = {count:ready ? 0 : Infinity, owned:[mask,all ^ mask],
            sends:ready ? [0,0] : [all,all]};
        if (left > 0) {
            if (Date.now() >= deadline) return result;
            for (const {p,side,exchange,change} of controls) {
                const w = (mask & b.boards[p]) ? 0 : 1, v = 1-w;
                if ((side !== -1 && side !== w) || !(pair[w].boards & b.boards[p])) continue;
                if (exchange && !!(exchange & mask) === (w === 0)) continue;
                const next = mask ^ change;
                const senders = new Set(), receivers = new Set();
                for (const q of b.near[p]) {
                    if (region(w,mask,broken,q) === pair[w]) {
                        const r = region(w,next,broken,q);
                        if (r) senders.add(r);
                    }
                }
                if (!senders.size) continue;
                for (const q of pair[v].cells) {
                    const r = region(v,next,broken,q);
                    if (r) receivers.add(r);
                }
                for (const a of senders) for (const z of receivers) {
                    const child = plan(w ? [z,a] : [a,z], next, broken, seals, left-1);
                    if (child.count === Infinity) continue;
                    result.count = Math.min(result.count,1+child.count);
                    result.owned[0] |= child.owned[0];
                    result.owned[1] |= child.owned[1];
                    result.sends[w] &= child.sends[w] | b.boards[p];
                    result.sends[v] &= child.sends[v];
                }
            }
        }
        plans.set(id,result);
        return result;
    }

    function distances(w, owned, broken) {
        const id = [w, owned, broken].join();
        if (terrain.has(id)) return terrain.get(id);
        const fields = new Map();
        function from(p) {
            if (fields.has(p)) return fields.get(p);
            const d = new Array(b.near.length).fill(Infinity), queue = [p];
            d[p] = 0;
            for (let i = 0; i < queue.length; i++) {
                const q = queue[i];
                for (const n of b.near[q]) {
                    if (d[n] !== Infinity || b.grid[w][n] === "#" || (b.fragile[w][n] & broken)) continue;
                    if (b.boards[n] && !(owned & b.boards[n])) continue;
                    d[n] = d[q] + 1;
                    queue.push(n);
                }
            }
            fields.set(p, d);
            return d;
        }
        const exit = from(b.end[w]), seals = [];
        b.seals[w].forEach((flag, p) => seals.push({flag, d:from(p), tail:exit[p]}));
        const result = { exit, seals, from };
        terrain.set(id, result);
        return result;
    }

    return s => {
        const pair = s.pos.map((p,w)=>region(w,s.mask,s.broken,p));
        // Very large custom budgets can cause excessive recursion. Relax all
        // boards for these states until the remaining budget is small enough.
        const route = s.left > 10 ? {count:0,owned:[all,all],sends:[0,0]} :
            plan(pair,s.mask,s.broken,s.seals,s.left);
        let cost = route.count;
        if (cost === Infinity) return cost;
        for (let w=0; w<2; w++) {
            const {exit,seals,from} = distances(w,route.owned[w],s.broken);
            const p = s.pos[w];
            let d = exit[p];
            for (const seal of seals)
                if (!(s.seals & seal.flag)) d = Math.max(d, seal.d[p] + seal.tail);
            for (const control of controls) {
                const q = control.p;
                // The traveller only needs to stand *next to* this board.
                if (route.sends[w] & b.boards[q]) d = Math.max(d, from(q)[p]+exit[q]-2);
            }
            cost += d;
        }
        return cost;
    };
}

// With identical positions, phase and resources, the earlier
// visit dominates a later one even with a step cap. Reopen if a shorter route
// appears. Integer priority buckets avoid sorting the full frontier per move.
function shortest(b, start, timeoutMs = Infinity, cachedEstimate) {
    if (won(b, start)) return [];
    if (timeoutMs <= 0) return undefined;
    const deadline = Date.now() + timeoutMs, estimate = cachedEstimate || estimateCost(b, deadline);
    const seen = new Map(), queue = [];
    let priority = Infinity, size = 0;
    function push(s, parent, a) {
        const id = searchKey(s, s.actions % b.cycle);
        if (seen.get(id) <= s.actions) return;
        const h = estimate(s);
        if (h === Infinity || (s.remainingActions !== null && h > s.remainingActions)) return;
        seen.set(id, s.actions);
        const f = s.actions - start.actions + h;
        if (!queue[f]) queue[f] = [];
        queue[f].push({ s, parent, a, id });
        priority = Math.min(priority, f);
        size++;
    }
    push(start);
    while (size) {
        if (Date.now() >= deadline) return undefined;
        while (!queue[priority] || !queue[priority].length) priority++;
        const node = queue[priority].pop(), s = node.s;
        size--;
        if (seen.get(node.id) < s.actions) continue;
        if (won(b, s)) {
            const path = [];
            for (let t = node; t.parent; t = t.parent) path.push(t.a);
            return path.reverse();
        }
        if (s.remainingActions === 0) continue;
        function visit(a) {
            const next = apply(b, s, a);
            if (next) push(next, node, a);
        }
        for (const w of [0, 1]) {
            for (const to of b.near[s.pos[w]]) {
                if (!solid(b, s, w, to)) continue;
                visit({ w, to, give: false });
                if (s.left && b.boards[to]) visit({ w, to, give: true });
            }
        }
    }
    return Date.now() >= deadline ? undefined : null;
}
function solve(b, start, timeoutMs = Infinity) {
    const deadline = Date.now() + timeoutMs, estimate = estimateCost(b, deadline);
    for (let left = 0; left <= start.left; left++) {
        const path = shortest(b, { ...start, left }, deadline - Date.now(), estimate);
        if (path !== null) return path;
    }
    return null;
}
function score(b, s, count = s.actions) {
    if (!won(b, s)) return 0;
    return b.l.limit - s.left > b.l.min ? 1 : count > b.l.par ? 2 : 3;
}

module.exports = { parse, won, solid, gateOpen, check, apply, key, shortest, solve, score };
