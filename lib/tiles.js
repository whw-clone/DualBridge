"use strict";
const { gateOpen } = require("./core");

// Both worlds and the rules panel share the same tile identities.
const tiles = {
    floor:    {name:"普通地面", face:"#fffdf5", ink:"#889fa7"},
    send:     {name:"借地板", face:"#ffca69", ink:"#834914"},
    exchange: {name:"交换板", face:"#c9adff", ink:"#563394"},
    flip:     {name:"翻转板", face:"#6fdfca", ink:"#095c53"},
    both:     {name:"交换＋翻转", face:"#f69bcd", ink:"#89265e"},
    passive:  {name:"仅联动", face:"#b6c3d0", ink:"#394e63"},
    crack:    {name:"裂纹格", face:"#ffac87", ink:"#913c21"},
    seal:     {name:"印记", face:"#f6ed72", ink:"#756006"},
    plate:    {name:"压板", face:"#89cbff", ink:"#155383"},
    open:     {name:"○ 门开", face:"#a7e584", ink:"#266020"},
    closed:   {name:"× 门关", face:"#ff8989", ink:"#81232b"},
    goal:     {name:"终点", face:"#d4f4ae", ink:"#376920"},
};

function plankStyle(rule = {}) {
    if (rule.manual === false) return tiles.passive;
    if (rule.exchangeWith) return rule.flipOnArrival ? tiles.both : tiles.exchange;
    return rule.flipOnArrival ? tiles.flip : tiles.send;
}

function tileStyle(b, st, w, p) {
    if (b.boards[p]) return plankStyle(b.rules[b.grid[w][p].toUpperCase()]);
    if (b.gates[w][p]) return gateOpen(b,st,w,p) ? tiles.open : tiles.closed;
    if (b.plates[w][p]) return tiles.plate;
    if (b.seals[w][p] && !(b.seals[w][p] & st.seals)) return tiles.seal;
    if (b.fragile[w][p]) return tiles.crack;
    return p === b.end[w] ? tiles.goal : tiles.floor;
}

function legend(b) {
    const used = new Set([tiles.floor,tiles.goal]);
    for (const name of Object.keys(b.byName)) used.add(plankStyle(b.rules[name]));
    if (b.l.fragile?.length) used.add(tiles.crack);
    if (b.l.seals?.length) used.add(tiles.seal);
    if (b.l.gates?.some(g=>g.plate)) used.add(tiles.plate);
    if (b.l.gates?.length) {
        used.add(tiles.open);
        used.add(tiles.closed);
    }
    return Object.values(tiles).filter(t=>used.has(t));
}

module.exports = { tiles, tileStyle, legend };
