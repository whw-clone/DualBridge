"use strict";
const ends = [1,6,13,24,40,57,77,100];
const worlds = ["blue","orange"];
const letters = "ABCDFGHI";
function transferTarget(n) {
    return n<7 ? 4 : n<25 ? 5 : n<58 ? 6 : n<90 ? 7 : 8;
}
function size(n) {
    const difficulty = ends.findIndex(end=>end>=n)+1;
    return {difficulty,initialSolidPerWorld:8+n+3*(difficulty-1)};
}

// First solve a small graph of islands. A traveller can walk anywhere on a
// connected bank before sending, but must stand on one end of the chosen bridge.
// The partner's choice of bank also matters when an exchange splits their land.
function plan(n,seed) {
    let state = seed;
    const rand = m => {
        state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
        return Math.floor((state>>>0)*m/4294967296);
    };
    const pick = a=>a[rand(a.length)];
    function shuffle(a) {
        for (let i=a.length-1;i>0;i--) {
            const j=rand(i+1);
            [a[i],a[j]]=[a[j],a[i]];
        }
        return a;
    }
    const rows = 3, count = 3*rows;
    const rooms = Array.from({length:count},(_,i)=>i);
    const edges = [];
    for (const i of rooms) {
        if (i%3<2) edges.push([i,i+1]);
        if (i+3<count) edges.push([i,i+3]);
    }
    shuffle(edges);
    // Each world keeps one different permanent crossing. Leave two
    // boundaries closed so swapping a bridge can cut off a return trip.
    const roads = [[edges.pop()],[edges.pop()]];
    edges.length=letters.length;
    // A bank isolated even with every board present can never be visited.
    for (const fixed of roads) {
        let reachable=1;
        const all=edges.concat(fixed);
        for (let previous=0;previous!==reachable;) {
            previous=reachable;
            for (const [a,b] of all) {
                const pair=(1<<a)|(1<<b);
                if (reachable & pair) reachable |= pair;
            }
        }
        if (reachable!==(1<<count)-1) return;
    }
    const ids = edges.map((_,i)=>i);
    const owner = ids.map(i=>Number(i%2===0));
    shuffle(owner);
    const mask = owner.reduce((m,w,i)=>m|w<<i,0);
    const rules = {}, swaps = [], flips = [], toggle = [];
    for (const i of ids) {
        const rule = {};
        if (i===0 || i===2 || (i===4 && n>33)) {
            swaps[i]=pick(ids.filter(j=>owner[i]!==owner[j]));
            rule.exchangeWith=letters[swaps[i]];
        }
        if (i===1 || i===3 || (i===0 && n%3) || (i===5 && n>60)) {
            flips[i]=pick(ids.filter(j=>i!==j && swaps[i]!==j));
            rule.flipOnArrival=letters[flips[i]];
        }
        if (i===7 || (i===6 && n%3===1)) rule.manual=false;
        rules[letters[i]]=rule;
        toggle[i]=(1<<i) | (swaps[i]===undefined?0:1<<swaps[i]) | (flips[i]===undefined?0:1<<flips[i]);
    }
    const start = worlds.map(()=>pick(rooms));
    const end = start.map(r=>pick(rooms.filter(i=>i!==r)));
    const seals = [[],[]];
    for (let i=0;i<(n<19?0:n<34?1:n<78?2:3);i++) {
        const w=(n+i)%2;
        seals[w].push(pick(rooms.filter(r=>r!==start[w] && r!==end[w] && !seals[w].includes(r))));
    }
    const need=seals.map(a=>a.reduce((m,r)=>m|1<<r,0));
    const cache = [];
    function land(m,w) {
        const key=2*m+w;
        if (cache[key]) return cache[key];
        const parts=rooms.map(r=>1<<r);
        function join([a,b]) {
            const bits=parts[a]|parts[b];
            for (const r of rooms) if (bits>>r&1) parts[r]=bits;
        }
        for (const edge of roads[w]) join(edge);
        for (const i of ids) if ((m>>i&1)===w) join(edges[i]);
        return cache[key]=parts;
    }
    const limit=transferTarget(n);
    const seen=new Set(), reach=[0,0], queue=[];
    function add(m,x,y,sx,sy,seq) {
        const a=land(m,0)[x], b=land(m,1)[y];
        sx |= a & need[0]; sy |= b & need[1];
        const key=(((m*512+a)*512+b)*512+sx)*512+sy;
        if (seen.has(key)) return;
        seen.add(key);
        reach[0]|=a; reach[1]|=b;
        queue.push({m,a,b,sx,sy,seq});
    }
    add(mask,...start,0,0,"");
    const first=queue[0];
    const choices=ids.filter(i=>rules[letters[i]].manual!==false &&
        edges[i].some(r=>(owner[i]?first.b:first.a)>>r&1));
    if (choices.length<3 || new Set(choices.map(i=>owner[i])).size<2) return;
    let best;
    for (const {m,a,b,sx,sy,seq} of queue) {
        if (a>>end[0]&1 && b>>end[1]&1 && sx===need[0] && sy===need[1]) {
            if (seq.length<limit) return;
            if (!best) best=seq;
        }
        if (seq.length>=limit) continue;
        for (const i of ids) {
            const w=m>>i&1;
            if (rules[letters[i]].manual===false || (swaps[i]!==undefined && (m>>swaps[i]&1)===w)) continue;
            const own=w?b:a, other=w?a:b;
            if (!(own>>edges[i][0]&1)) continue;
            const next=m^toggle[i];
            let visited=0;
            for (const r of rooms) if (other>>r&1 && !(visited>>r&1)) {
                visited|=land(next,1-w)[r];
                for (const t of edges[i]) add(next,w?r:t,w?t:r,sx,sy,seq+i);
            }
        }
    }
    if (!best || reach.some(bits=>bits!==(1<<count)-1) || new Set(best).size<3) return;
    if (![...best].some(i=>swaps[i]!==undefined) || ![...best].some(i=>flips[i]!==undefined)) return;
    return {rows,rooms,edges,owner,roads,start,end,seals,rules,limit:best.length,rand,pick,shuffle};
}


// Each room has its own connected footprint in each world. Only paired
// planks and permanent crossings can connect rooms across a dividing line.
function layout(n, graph) {
    const {rooms,rows,edges,owner,roads,start,end,seals,rules,limit,pick,rand,shuffle}=graph;
    const target=size(n).initialSolidPerWorld;
    // Keep crossings near the four inner corners. Only the outer banks
    // grow with the map, so extra land doesn't lengthen every bridge trip.
    const outer=Math.ceil((Math.sqrt(target*1.18)-2)/2);
    const spans=[outer,2,outer], offsets=[0,outer+1,outer+4];
    const width=2*outer+4, height=width;
    const origin=r=>offsets[r%3]+offsets[Math.floor(r/3)]*width;
    const at=(w,p)=>[worlds[w],1+Math.floor(p/width),1+p%width];
    const near=p=>[p-width,p+width,p-1,p+1];
    function portal([a,b]) {
        const step=b===a+1?1:width;
        const axis=step===1?a%3:Math.floor(a/3);
        const cross=step===1?Math.floor(a/3):a%3;
        const offset=cross===1 ? rand(2) : cross===0 ? outer-1 : 0;
        const p=origin(a)+step*spans[axis]+offset*(step===1?width:1);
        return {a,b,p,step};
    }
    const bridges=edges.map(portal);
    const result={maps:[],rules,limit,seals:[],fragile:[],gates:[]};
    const plates=[], exits=[];
    for (const w of [0,1]) {
        const grid=Array(width*height).fill("#");
        const anchors=rooms.map(()=>[]);
        const crossings=bridges.concat(roads[w].map(portal));
        crossings.forEach(({p,a,b,step},i)=>{
            grid[p]=i>=edges.length?".":owner[i]===w?letters[i].toLowerCase():letters[i];
            anchors[a].push(p-step);
            anchors[b].push(p+step);
        });
        const areas=rooms.map(r=>{
            const span=spans[r%3];
            const options=new Set(Array.from({length:span*spans[Math.floor(r/3)]},(_,i)=>origin(r)+i%span+Math.floor(i/span)*width));
            const cells=new Set([anchors[r][0] ?? pick([...options])]);
            for (const goal of anchors[r].slice(1)) {
                let p=goal;
                const distance=q=>Math.abs(q%width-goal%width)+Math.abs(Math.floor(q/width)-Math.floor(goal/width));
                const closest=[...cells].sort((x,y)=>distance(x)-distance(y))[0];
                while (p!==closest) {
                    cells.add(p);
                    const dx=closest%width-p%width, dy=Math.floor(closest/width)-Math.floor(p/width);
                    p+=dx && (!dy || rand(2)) ? Math.sign(dx) : Math.sign(dy)*width;
                }
            }
            return {cells,options};
        });
        let left=target-owner.filter(v=>v===w).length-roads[w].length-areas.reduce((t,a)=>t+a.cells.size,0);
        if (left<0) return;
        while (left-->0) {
            const available=areas.filter(a=>a.cells.size<a.options.size);
            if (!available.length) return;
            const {cells,options}=pick(available);
            const frontier=[...options].filter(p=>!cells.has(p)&&near(p).some(q=>cells.has(q)));
            cells.add(pick(frontier));
        }
        for (const area of areas) for (const p of area.cells) grid[p]=".";
        const choose=r=>pick([...new Set(anchors[r])]);
        const s=choose(start[w]), e=choose(end[w]);
        grid[s]="S"; grid[e]="E"; exits.push(at(w,e));
        for (const r of seals[w]) result.seals.push(at(w,choose(r)));
        const approaches=anchors[end[w]].filter(p=>p!==e);
        plates.push(at(w,approaches.length ? pick(approaches) : e));
        if (n>=35 && (w===n%2 || n>=80)) {
            const candidates=shuffle(anchors.flat()).filter(p=>grid[p]==="." &&
                !result.seals.some(c=>String(c)===String(at(w,p))) && String(plates[w])!==String(at(w,p)));
            if (candidates.length) result.fragile.push(at(w,candidates[0]));
        }
        result.maps.push(grid.join("").match(new RegExp(".{"+width+"}","g")));
    }
    if (n===45 || (n>45 && n%4!==1)) {
        const w=n%2;
        result.gates.push({at:exits[w],plate:plates[1-w]});
    }
    if (n>=71 && n%3!==2) {
        if (!result.gates.length) result.gates.push({at:exits[n%2]});
        Object.assign(result.gates[0],{period:3,openResidues:[rand(3)]});
    }
    // A letter should not predict which bridge exchanges, flips or returns.
    const order=shuffle([...letters.slice(0,edges.length)]);
    const rename=ch=>order[letters.indexOf(ch.toUpperCase())];
    result.maps=result.maps.map(rows=>rows.map(row=>row.replace(/[abcdfghi]/gi,
        ch=>ch===ch.toLowerCase()?rename(ch).toLowerCase():rename(ch))));
    result.rules={};
    for (const [name,rule] of Object.entries(rules)) {
        if (rule.exchangeWith) rule.exchangeWith=rename(rule.exchangeWith);
        if (rule.flipOnArrival) rule.flipOnArrival=rename(rule.flipOnArrival);
        result.rules[rename(name)]=rule;
    }
    return result;
}
module.exports={plan,size,layout,transferTarget};
