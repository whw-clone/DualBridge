"use strict";
const worlds = ["blue","orange"];
const coord = (b,w,p)=>[worlds[w],1+Math.floor(p/b.width),1+p%b.width];

// Add a cross-world gate at a crossing in the second half of the route.
// A real pair of positions supplies a witness that the new gate is usable.
function interlock(l,b,path,states) {
    const existing=l.gates[0];
    for (let i=Math.floor(path.length*.75);i>0;i--) {
        const {w,to,give}=path[i],v=1-w,p=states[i].pos[v];
        if (give || (existing && worlds[w]===existing.at[0]) || b.grid[w][to]!=="." ||
            b.fragile[w][to] || b.seals[w][to] || b.plates[w][to] || b.gates[w][to] ||
            b.grid[v][p]!=="." || b.gates[v][p] || b.fragile[v][p] ||
            states.slice(0,i).some(s=>s.pos[w]===to) ||
            !b.near[to].some(q=>b.boards[q])) continue;
        if (path.some((a,j)=>!a.give && a.w===w && a.to===to && states[j].pos[v]!==p)) continue;
        l.gates.push({at:coord(b,w,to),plate:coord(b,v,p)});
        return true;
    }
    return false;
}

// Close a route back to a bridge or fork once the player leaves it.
// Only use a tile that the optimum visits once, so no extra walk is needed.
function* commitments(b,path,states) {
    const candidates=[];
    for (const [i,a] of path.entries()) {
        const {w,to}=a;
        if (a.give || b.grid[w][to]!=="." || b.fragile[w][to] || b.seals[w][to] ||
            b.plates[w][to] || b.gates[w][to]) continue;
        if (path.some((m,j)=>j!==i && !m.give && m.w===w && m.to===to)) continue;
        const bridge=b.near[to].some(q=>b.boards[q]);
        const fork=b.near[to].filter(q=>b.grid[w][q]!=="#").length>=3;
        if (!bridge && !fork) continue;
        const givesHere=path.some((m,j)=>m.give && m.w===w && states[j].pos[w]===to);
        candidates.push({at:coord(b,w,to),score:4*givesHere+2*bridge+fork});
    }
    for (const c of candidates.sort((a,b)=>b.score-a.score)) yield c.at;
}

module.exports = {interlock,coord,commitments};
