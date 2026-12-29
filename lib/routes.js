"use strict";
// One character per move, two per transfer. Case selects the traveller.
function encode(b, s, a) {
    if (a.wait) throw Error("invalid action");
    const step = a.give ? "+" + b.grid[a.w][a.to].toUpperCase()
        : ["U", "D", "L", "R"][[-b.width, b.width, -1, 1].indexOf(a.to - s.pos[a.w])];
    return a.w ? step.toLowerCase() : step;
}
function decode(b, start, code) {
    const pos = start.pos.slice(), path = [];
    for (let i = 0; i < code.length; i++) {
        const give = code[i] === "+";
        const ch = code[give ? ++i : i];
        const letter = ch.toUpperCase();
        const w = Number(ch !== letter);
        if (give ? b.byName[letter] === undefined : !"UDLR".includes(letter)) throw Error("invalid route");
        const to = give ? b.byName[letter] : pos[w] += [-b.width, b.width, -1, 1]["UDLR".indexOf(letter)];
        path.push({ w, give, to });
    }
    return path;
}
module.exports = { encode, decode };
