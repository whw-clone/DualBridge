"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.launch = launch;
const core_1 = require("./core");
const store_1 = require("./store");
const reward_1 = require("./reward");
const ink = "#19394a", muted = "#536f79", cream = "#fffdf5", dark = ["#195d83", "#9d462a"], mid = ["#388dbc", "#df7844"], names = ["蓝界", "橙界"];
const { levels } = require("./levels");
const { tiles, tileStyle, legend } = require("./tiles");
const { drawJump } = require("./jump");
const { encode, decode } = require("./routes");
const pageSize = 20, pages = Math.ceil(levels.length / pageSize);
const lessons = {
    1: "轻点任一旅人上下左右的邻格，跳一格。|双击身旁的板送出，长按预览，松手还原。|交换和翻转同时生效，走错可撤销。|两人同时到旗即通关。"
};
for (const [matches, text] of [
    [l => l.fragile?.length, "裂纹格离开就会碎，切人和借地不会使它破碎。"],
    [l => l.seals?.length, "走到印记格收取印记，两界共享收集进度。"],
    [l => l.gates?.some(g=>g.plate), "踩住压板，同伴才能进入对应的门。关门后仍可离开。"],
    [l => l.gates?.some(g=>g.period), "周期门按行动序号开门，○ 开放，× 关闭。|从左到右为本步及后四步，压板也要满足。"]
]) {
    const n = levels.findIndex(matches) + 1;
    if (n) lessons[n] = [lessons[n], text].filter(Boolean).join("|");
}

function transferSummary(b, st, action) {
    const letter = b.grid[action.w][action.to].toUpperCase();
    const rule = b.rules[letter] || {};
    const result = [letter + " → " + names[1-action.w]];
    if (rule.exchangeWith) result.push(rule.exchangeWith + " ⇄ " + names[action.w]);
    if (rule.flipOnArrival) {
        const q = b.byName[rule.flipOnArrival];
        result.push(rule.flipOnArrival + " → " + names[core_1.solid(b, st, 0, q) ? 1 : 0]);
    }
    return result.join("  ·  ");
}
function launch(wx, canvas, width, height, top, bottom, dpr) {
    const s = new store_1.Session(), reward = new reward_1.Reward(wx);
    try {
        const data = wx.getStorageSync(store_1.storageKey);
        if (data) s.restore(data);
        else s.migrate(wx.getStorageSync(store_1.previousKey) || wx.getStorageSync(store_1.v3Key) || wx.getStorageSync(store_1.legacyKey));
    }
    catch (_a) { }
    const c = canvas.getContext("2d"), scale = Math.min(width / 360, (height - top - bottom) / 620), H = Math.min(780, (height - top - bottom) / scale);
    const ox = (width - 360 * scale) / 2, oy = top + (height - top - bottom - H * scale) / 2;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    c.scale(dpr, dpr);
    c.translate(ox, oy);
    c.scale(scale, scale);
    let hits = [], screen = "home", modal = "", msg = "", transfer = null, route = [], rewind = 0;
    let pendingTap = null;
    const doubleMs = 250, holdMs = 400, travelMs = 240;
    let zoom = false, focus = null, jump, frame, gesture, viewport, ghost, ghostWorld, page = Math.floor(s.index / pageSize);
    // Playtest counters stay on this device, separate from progression and rewards.
    let stats = {}, since = 0;
    try { stats = wx.getStorageSync("dual:playtest:v5") || {}; } catch (_) {}
    function track(event) {
        const id = s.board.l.id;
        const row = stats[id] || (stats[id] = { activeMs:0, hints:0, undos:0 });
        const now = Date.now();
        if (since && !row.firstClear) row.activeMs += Math.max(0, now - since);
        since = event === "exit" || s.cleared ? 0 : now;
        if (event === "clear" && !row.firstClear) row.firstClear = {ms:row.activeMs, hints:row.hints, undos:row.undos};
        if (event === "hint") row.hints++;
        if (event === "undo") row.undos++;
        if (event === "exit") row.lastExit = {step:s.state.actions, pos:s.state.pos.slice()};
        if (event !== "enter") {
            try { wx.setStorageSync("dual:playtest:v5", stats); } catch (_) {}
        }
    }
    const total = () => s.bestStars.reduce((sum, v) => sum + v, 0);
    function gates() {
        const result = [];
        for (const w of [0, 1])
            s.board.gates[w].forEach((g, p) => { if (g) result.push({ w, p, g }); });
        return result;
    }
    function save() {
        try {
            wx.setStorageSync(store_1.storageKey, s.snapshot());
        }
        catch (_a) {
            wx.showToast({ title: "存档失败，请检查空间", icon: "none" });
        }
    }
    function rect(x, y, w, h, r, color) {
        r = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.fillStyle = color;
        c.fill();
    }
    function dot(x, y, r, col) {
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fillStyle = col;
        c.fill();
    }
    function label(t, x, y, z = 14, col = ink, bold = false) {
        c.fillStyle = col;
        c.font =
            (bold ? "bold " : "") +
                z +
                'px "PingFang SC", "Noto Sans CJK SC", sans-serif';
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(t, x, y);
    }
    function hit(x, y, w, h, fn, hold) {
        hits.push({ x, y, w, h, fn, hold });
    }
    function btn(t, x, y, w, fn, primary = false, h = 44) {
        rect(x, y, w, h, 14, primary ? ink : cream);
        label(t, x + w / 2, y + h / 2, 14, primary ? cream : ink, true);
        hit(x, y, w, h, fn);
    }
    function person(x, y, r, w) {
        dot(x, y + r * 0.48, r * 0.86, dark[w]);
        if (w === 0)
            dot(x, y - r * 0.16, r, mid[w]);
        else {
            c.fillStyle = mid[w];
            c.beginPath();
            c.moveTo(x, y - r * 1.5);
            c.lineTo(x + r * 1.1, y + r * 0.42);
            c.lineTo(x - r * 1.1, y + r * 0.42);
            c.fill();
        }
        rect(x - r * 0.72, y - r * 0.38, r * 1.44, r * 0.91, r * 0.43, cream);
        for (const j of [-1, 1])
            dot(x + j * r * 0.31, y, r * 0.119, ink);
    }
    function stopTransfer() {
        if (!transfer) return;
        clearTimeout(transfer.timer);
        transfer = null;
    }
    function reset() {
        stopTransfer();
        modal = "";
        msg = "";
        ghost = undefined;
    }
    function go(page) {
        reset();
        if (screen === "play" && page !== "play" && !s.cleared) track("exit");
        if (screen !== page) { zoom = false; focus = null; }
        screen = page;
        if (page === "play") track("enter");
        const n = s.index + 1;
        if (page === "play" && lessons[n] && !s.seen.includes(n)) {
            s.seen.push(n);
            modal = "help";
        }
        save();
        draw();
    }
    function start(i) {
        if (screen === "play" && !s.cleared) track("exit");
        zoom = false;
        focus = null;
        s.start(i);
        page = Math.floor(i / pageSize);
        go("play");
    }
    function act(a) {
        const before = s.state, from = before.pos[a.w];
        if (!s.move(a)) {
            msg = core_1.check(s.board, s.state, a).error;
            draw();
            return;
        }
        reset();
        focus = null;
        if (s.cleared) track("clear");
        if (a.give) msg = "已送出  " + transferSummary(s.board, before, a);
        if (from !== s.state.pos[a.w] && s.board.seals[a.w][from] &&
            gates().some(({g}) => g.plate && g.plate[0] === a.w && g.plate[1] === from))
            msg = "印已取得，压板已释放，门已关闭";
        save();
        if (a.give) showTransfer(a,before);
        else animate(a, from);
    }
    // State is already committed. Frames only draw the transition.
    function animate(a, from) {
        if (a.give) return draw();
        const started = Date.now();
        jump = { w:a.w, from, to:a.to, t:0 };
        function tick() {
            const elapsed = Math.max(0, Date.now() - started);
            if (elapsed >= 260) jump = null;
            else {
                jump.t = elapsed / 260;
                frame = setTimeout(tick, Math.min(16, 260 - elapsed));
            }
            draw();
        }
        tick();
    }
    function cancelInput() {
        cancelTouch();
        stopTransfer();
        jump = null;
        clearTimeout(frame);
    }
    function selectWorld(w, center = null) {
        reset();
        s.w = w;
        zoom = true;
        focus = center;
        save();
        draw();
    }
    function tile(w, to) {
        if (to === s.state.pos[w]) {
            reset();
            s.w = w;
            msg = "已选中" + names[w] + "旅人";
            save();
            draw();
            return;
        }
        act({ w, to, give: false });
    }
    function board(w, y, h, large, local) {
        const b = s.board, st = transfer?.state || ghost || s.state, rows = b.l.maps[w].length, active = w === (ghost ? ghostWorld : s.w);
        rect(12, y, 336, h, 20, active ? mid[w] : "#ffffff");
        rect(14, y + 2, 332, h - 4, 18, w ? "#ffe8cf" : "#d6eff6");
        const mini = local && !active, overview = large && !local;
        const centered = ghost || focus === null ? st.pos[w] : focus;
        const unit = Math.max(40, 40 / scale);
        const cols = local && active ? Math.min(b.width, Math.max(3, Math.floor(308 / unit))) : b.width;
        const visibleRows = local && active ? Math.min(rows, Math.max(3, Math.floor((h - 42) / unit))) : rows;
        const first = Math.min(b.width - cols, Math.max(0, centered % b.width - Math.floor(cols / 2)));
        const firstRow = Math.min(rows - visibleRows, Math.max(0, Math.floor(centered / b.width) - Math.floor(visibleRows / 2)));
        const size = Math.min(68, (mini ? 166 : 308) / cols, (h - (mini ? 12 : 42)) / visibleRows);
        if (local && active)
            viewport = {y:y+38, bottom:y+h, size, first, firstRow, cols, visibleRows, rows};
        if (mini) {
            label(names[w], 56, y+h/2-10, 14, dark[w], true);
            label("点击切换", 56, y+h/2+11, 12, dark[w]);
            label(st.pos[w] === b.end[w] ? "已抵达" : "缩略图", 303, y+h/2, 12, dark[w]);
            hit(12, y, 336, h, () => selectWorld(w));
        } else {
            label(names[w], 48, y + 20, 14, dark[w], true);
            hit(12, y, 336, 37, () => large ? selectWorld(w) : tile(w, st.pos[w]));
            if (local) {
                label("双界全景", 175, y+20, 13, dark[w], true);
                hit(129, y, 92, 37, () => { reset(); zoom = false; focus = null; draw(); });
                label("回到角色", 293, y+20, 13, dark[w], true);
                hit(245, y, 97, 37, () => { focus = null; draw(); });
            } else {
                if (overview) label("点选放大", 180, y+20, 12, dark[w], true);
                label(st.pos[w] === b.end[w] ? "已抵达" : active ? "行动中" : "点击切换", 296, y + 20, 12, dark[w]);
            }
            if (first > 0) label("‹", 21, y+h/2+16, 18, dark[w]);
            if (first + cols < b.width) label("›", 339, y+h/2+16, 18, dark[w]);
            if (firstRow > 0) label("⌃", 22, y+42, 13, dark[w]);
            if (firstRow + visibleRows < rows) label("⌄", 22, y+h-14, 13, dark[w]);
        }
        const doors = gates();
        const px = p => 180 + ((p % b.width) - first - (cols - 1) / 2) * size;
        const py = p => y + (mini ? 0 : 16) + h / 2 + (Math.floor(p / b.width) - firstRow - (visibleRows - 1) / 2) * size;
        for (let p = 0; p < b.grid[w].length; p++) {
            if (p < firstRow * b.width || p >= (firstRow + visibleRows) * b.width || p % b.width < first || p % b.width >= first + cols || b.grid[w][p] === "#")
                continue;
            const x = px(p), Y = py(p), a = size * .45, plank = b.boards[p];
            const moving = transfer?.moves?.get(p);
            if (moving) moving.ends[w] = {x,y:Y,size};
            const ok = (!moving || transfer.t===1) && core_1.solid(b, st, w, p);
            const adjacent = b.near[st.pos[w]].includes(p);
            const hold = plank && adjacent && ok ? { w, to:p, give:true } : undefined;
            const style = tileStyle(b,st,w,p);
            const letter = b.grid[w][p].toUpperCase();
            const door = b.gates[w][p] ? doors.findIndex(d=>d.w===w && d.p===p) : -1;
            const plate = b.plates[w][p] ? doors.findIndex(d=>d.g.plate?.[0]===w && d.g.plate[1]===p) : -1;
            const pair = door>=0 ? door : plate;
            // Keep the landing footprint and the vacated slot fixed while the board lifts.
            const lift = moving && ok ? transfer.bounce * Math.min(6,size*.12) : 0;
            const faceY = Y-lift;
            if (moving && transfer.t===1)
                rect(x-a-1,Y-a-2,2*a+2,2*a+4,Math.min(7,a*.4),
                    ok ? "rgba(25,57,74,.38)" : ink);
            if (mini) {
                if (moving && !ok && transfer.t===1) rect(x-a,Y-a,2*a,2*a,1,cream);
                if (ok) rect(x-a, faceY-a, 2*a, 2*a, 1, style.face);
                else if (plank) {
                    c.setLineDash([2, 2]);
                    c.strokeStyle = style.ink;
                    c.strokeRect(x-a*.7, Y-a*.7, a*1.4, a*1.4);
                    c.setLineDash([]);
                }
                if (p === b.end[w]) rect(x-a*.48, Y-a*.48, a*.96, a*.96, 0, ink);
                if (p === st.pos[w]) dot(x, Y, Math.max(4, a), dark[w]);
                if (adjacent)
                    hit(x-size/2, Y-size/2, size, size, () => tile(w,p), hold);
                continue;
            }
            if (b.fragile[w][p] & st.broken) {
                label("×", x, Y, Math.min(16,size*.7), muted);
                continue;
            }
            if (moving && !ok && transfer.t===1)
                rect(x-a,Y-a-1,2*a,2*a+2,5,cream);
            const radius = Math.min(8, a*.4);
            if (ok) {
                rect(x-a, faceY-a+2, 2*a, 2*a, radius, style.ink);
                rect(x-a, faceY-a-1, 2*a, 2*a-2, radius, style.face);
            }
            if (plank) {
                const col = style.ink;
                if (ok) {
                    if (size>=22) for (const j of [-1, 1])
                        rect(x-a*.76, faceY+j*a*.63-2, a*1.52, 1, 0, "rgba(0,0,0,.15)");
                } else {
                    c.setLineDash([3, 3]);
                    c.strokeStyle = col;
                    c.strokeRect(x - a * 0.75, Y - a * 0.75, a * 1.5, a * 1.5);
                    c.setLineDash([]);
                }
                if (st.pos[w] !== p || jump?.w === w)
                    label(letter,x,faceY-1,Math.max(8,size*.32),col,true);
            }
            if (b.fragile[w][p]) {
                c.beginPath();
                c.strokeStyle = tiles.crack.ink;
                c.moveTo(x-a*.7,Y-a);
                c.lineTo(x-a*.2,Y-a*.25);
                c.lineTo(x-a*.6,Y);
                c.lineTo(x+a*.45,Y+a*.88);
                c.stroke();
            }
            if (p === b.end[w] && st.pos[w] !== p) {
                rect(x - a * 0.25, Y - a * 0.61, 2, a * 1.15, 1, ink);
                rect(x - a * 0.25, Y - a * 0.61, a * 0.79, a * 0.56, 2, tiles.goal.ink);
            }
            if (st.pos[w] === p && jump?.w !== w) {
                person(x, Y - Math.min(2, size*.06), Math.max(4, size * 0.29), w);
                if (plank && size >= 18)
                    label(letter,x+a*.62,Y+a*.52,10,ink,true);
            }
            if (style===tiles.seal && st.pos[w]!==p) label("印",x,Y-1,Math.min(14,size*.45),style.ink,true);
            if (pair>=0) {
                const text = (door>=0 ? "门" : "压") + (pair+1);
                label(text,x,Y+a*.52,Math.min(12,size*.34),style.ink,true);
            }
            hit(x - size / 2, Y - size / 2, size, size, () =>
                overview && p !== st.pos[w] && !adjacent ? selectWorld(w, p) : tile(w, p), hold);
        }
        if (jump && jump.w === w && !mini)
            drawJump(c, person, w, px(jump.from), py(jump.from), px(jump.to), py(jump.to), size, jump.t);
    }
    function undoSteps(count) {
        const before = s.state;
        track("undo");
        for (let i=0; i<count; i++) s.undo();
        focus = null;
        go("play");
        if (before.mask!==s.state.mask) showTransfer(null,before,"return");
        else if (count===1 && before.pos[s.w]!==s.state.pos[s.w])
            animate({w:s.w,to:s.state.pos[s.w],give:false},before.pos[s.w]);
    }
    // Flight endpoints come from the two masks, including exchanges and flips.
    function showTransfer(action,before=s.state,mode="send",preview=null) {
        const {state,error} = mode==="hold" ? core_1.check(s.board,before,action) : {state:s.state};
        transfer = {action,state,error,mode};
        if (!state) return draw();
        const moves = transfer.moves = new Map();
        for (const [letter,p] of Object.entries(s.board.byName)) {
            if ((before.mask ^ state.mask) & s.board.boards[p])
                moves.set(p,{letter,from:core_1.solid(s.board,before,0,p)?0:1,ends:[]});
        }
        // Temporarily show both maps if a linked plank is outside the zoomed view.
        const v = viewport;
        transfer.overview = preview?.overview || v && [...moves.keys()].some(p => {
            const col=p%s.board.width-v.first, row=Math.floor(p/s.board.width)-v.firstRow;
            return col<0 || col>=v.cols || row<0 || row>=v.visibleRows;
        });
        // Mirror the last rendered position, even if released partway through a flight.
        const start = Date.now();
        const duration = Math.round(travelMs*(preview?.t ?? 1));
        transfer.startLift = preview?.bounce || 0;
        function tick() {
            const elapsed = Math.max(0,Date.now()-start);
            if ((mode==="return" && elapsed>=duration) || (mode==="send" && elapsed>=duration+540)) {
                stopTransfer();
                return draw();
            }
            transfer.t = Math.min(1,1-(duration-elapsed)/travelMs);
            // One hop, a smaller rebound and a still interval to read the grid.
            const phase = Math.max(0,elapsed-duration) % 1100;
            const u = phase<360 ? phase/360 : (phase-360)/180;
            transfer.bounce = phase<540 ? 4*u*(1-u)*(phase<360 ? 1 : .25) : 0;
            const delay = transfer.t<1 ? Math.min(16,duration-elapsed) :
                phase<540 ? Math.min(16,540-phase) : 1100-phase;
            transfer.timer=setTimeout(tick,delay);
            draw();
        }
        tick();
    }
    function drawTransfer() {
        if (transfer.t===1) return;
        const t=transfer.t, u=t*t*(3-2*t);
        for (const [p,{letter,from,ends}] of transfer.moves) {
            const a=ends[from], b=ends[1-from];
            if (!a || !b) continue;
            const lift=transfer.startLift*Math.min(6,a.size*.12);
            const x=a.x+(b.x-a.x)*u, y=a.y+(b.y-a.y)*u-lift*(1-u);
            const size=(a.size+(b.size-a.size)*u)*.9;
            const style=tileStyle(s.board,s.state,from,p);
            rect(x-size/2,y-size/2+2,size,size,6,style.ink);
            rect(x-size/2,y-size/2,size,size,6,style.face);
            label(letter,x,y,Math.max(8,size*.36),style.ink,true);
        }
    }
    function hint() {
        track("hint");
        const deadline = Date.now() + 100;
        let prefix = s.history.map((a, i) => encode(s.board, s.states[i], a)).join("");
        const code = s.board.l.solution;
        rewind = 0;
        for (let i = s.history.length; i >= 0; i--) {
            route = code.startsWith(prefix)
                ? decode(s.board, s.states[i], code.slice(prefix.length), s.w)
                : core_1.solve(s.board, s.states[i], Math.max(1, deadline - Date.now()));
            if (route === undefined || (!route && Date.now() >= deadline)) {
                msg = "求解超时，可撤销一步再试";
                draw();
                return;
            }
            if (route) {
                rewind = s.history.length - i;
                break;
            }
            if (i) prefix = prefix.slice(0, s.history[i-1].give ? -2 : -1);
        }
        if (!route || !route.length) return;
        modal = "hint";
        draw();
    }
    function showPath() {
        modal = "";
        ghostWorld = s.w;
        ghost = s.state;
        demoStep();
    }
    function demoStep() {
        const a = route.shift();
        if (!a) return;
        const from = ghost.pos[a.w];
        ghostWorld = a.w;
        ghost = core_1.apply(s.board, ghost, a);
        if (a.give) route = [];
        msg = names[a.w] + (a.give ?
            "送出 " + s.board.grid[a.w][a.to].toUpperCase() : "跳跃一格") +
            (route.length ? " · 点下一步继续" : " · 演示结束");
        animate(a, from);
    }
    function panel(title, sub, yes, fn, cancel = "返回") {
        hits = [];
        rect(0, 0, 360, H, 0, "rgba(15,40,53,.48)");
        const lines = Array.isArray(sub) ? sub : sub.split("|");
        const spacing = Math.min(23, (H - 244) / Math.max(1, lines.length - 1));
        const extra = (lines.length - 1) * spacing, y = (H - 224 - extra) / 2;
        rect(22, y, 316, 224 + extra, 24, "#f2f7f4");
        label(title, 180, y + 37, 21, ink, true);
        lines.forEach((line, i) => {
            const cy = y + 77 + i*spacing;
            if (!Array.isArray(line)) {
                label(line, 180, cy, Math.min(13, 288 / line.length), muted);
                return;
            }
            line.forEach(({name,face,ink:edge}, j) => {
                const x = 49 + 94*j;
                rect(x-7, cy-7, 14, 14, 4, edge);
                rect(x-6, cy-6, 12, 12, 3, face);
                label(name, x+44, cy, 12, ink, true);
            });
        });
        if (yes)
            btn(yes, 42, y + 104 + extra, 276, fn, true);
        btn(cancel, 42, y + 158 + extra, 276, () => {
            reset();
            draw();
        });
    }
    function draw() {
        hits = [];
        viewport = null;
        rect(-ox / scale, -oy / scale, width / scale, height / scale, 0, "#e9f3f1");
        if (screen === "home") {
            label("双界借地", 180, H * 0.17, 42, ink, true);
            label("一座桥，两段归途", 180, H * 0.17 + 47, 16, muted);
            const y = H * 0.46;
            for (const w of [0, 1]) {
                const x = w ? 266 : 94;
                dot(x, y - 22, 66, w ? "#ffdfbc" : "#c8e6f2");
                rect(x - 48, y, 96, 40, 15, dark[w]);
                rect(x - 48, y - 9, 96, 36, 14, cream);
                person(x, y - 36, 31, w);
            }
            for (let j = -1; j <= 1; j++) {
                rect(169 + j * 25, y, 22, 29, 5, "#b87b40");
                rect(169 + j * 25, y - 5, 22, 27, 5, "#ffcc72");
            }
            const n = s.cleared ? s.unlocked : s.index;
            label("已完成 " +
                s.bestStars.filter(Boolean).length +
                " / " + levels.length + "     ·     ★ " + total() + " / " + levels.length * 3, 180, H - 208, 14, muted);
            btn((s.history.length && !s.cleared ? "继续" : "出发") +
                "   ·   第 " +
                (n + 1) +
                " 关", 42, H - 166, 276, () => (s.cleared ? start(n) : go("play")), true, 54);
            btn("选择关卡", 42, H - 98, 276, () => go("levels"));
            return;
        }
        if (screen === "levels") {
            btn("首页", 16, 10, 66, () => go("home"));
            label("选择关卡", 180, 32, 22, ink, true);
            label("★ " + total() + "/" + levels.length*3, 300, 32, 12, muted);
            const dy = (H - 128) / 5;
            for (let j = 0; j < pageSize; j++) {
                const i = page * pageSize + j, l = levels[i];
                if (!l) break;
                const x = 14 + (j % 4) * 84, y = 65 + Math.floor(j/4)*dy, open = i <= s.unlocked;
                const color = open ? ink : muted;
                rect(x, y, 78, dy-7, 13, open ? cream : "#dce7e5");
                label(String(i+1), x+39, y+dy*.15, 16, color, true);
                label(l.name, x+39, y+dy*.37, 12, color, true);
                label("难度 " + l.difficulty + "/8", x+39, y+dy*.58, 11, muted);
                label(open ? "★".repeat(s.bestStars[i]) || "待挑战" : "未解锁", x+39, y+dy*.78, 11, open ? "#a25916" : muted);
                if (open) hit(x, y, 78, dy-7, () => i === s.index && !s.cleared ? go("play") : start(i));
            }
            if (page > 0) btn("上一页", 16, H-54, 92, () => { page--; draw(); });
            if (page+1 < pages) btn("下一页", 252, H-54, 92, () => { page++; draw(); });
            label((page+1) + " / " + pages, 180, H-32, 15, ink, true);
            return;
        }
        btn("选关", 12, 6, 62, () => { page = Math.floor(s.index/pageSize); go("levels"); });
        label("第 " + (s.index + 1) + " 关 · " + s.board.l.name, 180, 28, 17, ink, true);
        btn("规则", 286, 6, 62, () => {
            modal = "help";
            draw();
        });
        const st = ghost || s.state, l = s.board.l;
        const count = n => n.toString(2).replace(/0/g, "").length;
        const seals = l.seals && l.seals.length ? "   印 " + count(st.seals) + "/" + l.seals.length : "";
        label("可借 " + st.left + " 次   步数 " + st.actions + (l.maxActions ? "/" + l.maxActions : "") +
            seals + "   三星 " + l.min + " 借 / " + l.par + " 步", 180, 64, 13, muted);
        const timeline = gates().map(({w,p}, i) => "门" + (i+1) + " " +
            [1,2,3,4,5].map(d => core_1.gateOpen(s.board, st, w, p, st.actions+d) ? "○" : "×").join(""));
        label(timeline.length ? "第 " + (st.actions+1) + " 步起   " + timeline.join("   ") :
            (l.initialSolidPerWorld ? "开局每界 " + l.initialSolidPerWorld + " 格   ·   " : "") + "点任一旅人邻格跳一步", 180, 85, timeline.length > 2 ? 10 : 12, muted);
        const h = (H - 210) / 2;
        const large = Math.min(308 / s.board.width, ((H-210)/2 - 42) / l.maps[0].length) * scale < 40;
        const local = large && zoom && !transfer?.overview;
        if (local) {
            const active = ghost ? ghostWorld : s.w, miniHeight = Math.round(h * .49);
            board(active, 100, 2*h - miniHeight, true, true);
            board(1-active, 110 + 2*h - miniHeight, miniHeight, true, true);
        } else {
            board(0, 100, h, large, false);
            board(1, 110 + h, h, large, false);
        }
        const tip = st.remainingActions === 0 ? "步数已用完，可撤销或点提示回退" :
            st.left && st.pos.some((pos,w) => s.board.near[pos].some(p =>
                s.board.boards[p] && core_1.apply(s.board,st,{w,to:p,give:true}))) ?
                "单击跳跃 · 双击借地 · 长按预览" :
            large && !local ? "点邻格跳一步，点「点选放大」查看局部" :
            s.board.allSeals !== st.seals ? "收齐印记，再让两人抵达小旗" : "两位旅人同时到达各自的小旗即可过关";
        if (transfer?.moves) drawTransfer();
        const note = transfer?.mode==="hold" ? transfer.error || "预览  " + transferSummary(s.board,s.state,transfer.action) + " · 松手还原" : msg || tip;
        label(note, 180, H - 78, Math.min(13,334/note.length), ink, true);
        const actionWidth = 104;
        btn("撤销", 12, H - 52, actionWidth, () => undoSteps(1));
        btn("提示", 128, H - 52, actionWidth, hint);
        btn("重开", 348 - actionWidth, H - 52, actionWidth, () => {
            modal = "restart";
            draw();
        });
        if (ghost) {
            hits = [];
            if (route.length) btn("下一步", 190, H - 52, 158, demoStep, true);
            btn("结束演示，返回原局", 12, H - 52, route.length ? 168 : 336, () => {
                reset();
                draw();
            }, true);
            return;
        }
        if (jump || (transfer && transfer.mode!=="hold")) return;
        if (s.cleared) {
            const stars = (0, core_1.score)(s.board, s.state, s.history.length);
            const last = s.index === levels.length - 1;
            const summary = ["通关评价  " + "★".repeat(stars) + "    借地 " + (l.limit-st.left) + " 次，完成 " + st.actions + " 步"];
            if (!last && levels[s.index+1].initialSolidPerWorld) {
                const next = levels[s.index+1];
                summary.push((next.difficulty !== l.difficulty ? "进入新章" : "下一关") + " · 每界 " +
                    next.initialSolidPerWorld + " 格（+" + (next.initialSolidPerWorld - l.initialSolidPerWorld) + "）");
            }
            if (last) summary.push("已完成 " + s.bestStars.filter(Boolean).length + "/" + levels.length + " 关    ★ " + total() + "/" + levels.length*3);
            panel(last ? (s.bestStars.every(Boolean) ? "全部通关" : "终关完成") : "双双抵达", summary,
                last ? "返回选关 · 回顾成绩" : "下一关", () => last ? go("levels") : start(s.index+1), "再玩一次");
            hits[hits.length - 1].fn = () => start(s.index);
        }
        else if (modal === "restart")
            panel("重新开始？", "本关的当前路线将被清空", "重开本关", () => start(s.index));
        else if (modal === "help") {
            const lines = (lessons[s.index+1] || "让两位旅人同时抵达各自的旗子。").split("|");
            if (s.index) lines.push("单击跳跃，双击借地，长按预览，松手还原。");
            if (large) lines.push("点全景放大，点缩略图切人，拖动查看地图。");
            const colors = legend(s.board);
            for (let i=0; i<colors.length; i+=3) lines.push(colors.slice(i,i+3));
            lines.push("虚线框是空位，不能踩。");
            if (l.gates?.some(g=>g.plate)) lines.push("同号的压板和门互相对应。");
            for (const letter of Object.keys(s.board.byName).sort()) {
                const r = s.board.rules[letter] || {};
                if (r.manual === false) continue;
                const source = r.from === "blue" ? "蓝送 " : r.from === "orange" ? "橙送 " : "双向 ";
                lines.push([source + letter, r.exchangeWith && "即换 " + r.exchangeWith,
                    r.flipOnArrival && "同时翻 " + r.flipOnArrival].filter(Boolean).join(" · "));
            }
            const passive = Object.keys(l.rules || {}).filter(k => l.rules[k].manual === false);
            if (passive.length) lines.push(passive.join("、") + " 只能随其他板一起转移。");
            if (l.fragile && l.fragile.length) lines.push("裂纹格离开即碎。");
            if (l.seals && l.seals.length) lines.push("走到印记格收印，集齐才能通关。");
            gates().forEach(({g},i) => lines.push("门" + (i+1) + (g.plate ? "  需踩压" + (i+1) : "") +
                (g.period ? "  步数除以 " + g.period + " 余 " + g.openResidues.join("、") : "")));
            if (timeline.length) lines.push("按当前站位，○ 可进，× 关闭。只在进入时检查。");
            panel("第 " + (s.index+1) + " 关 · " + l.name, lines, "明白了", () => go("play"), "跳过");
        }
        else if (modal === "hint") {
            if (rewind) {
                panel("当前路线已断", "回退 " + rewind + " 步即可回到最近的可解位置", "免费回退", () => undoSteps(rewind));
                return;
            }
            const a = route[0], p = s.state.pos[a.w], delta = a.to - p;
            const k = "v5:" + l.id + ":" + JSON.stringify(s.state), mode = reward.mode(s.index, k);
            let text = names[a.w] +
                (a.give
                    ? "送出 " + s.board.grid[a.w][a.to].toUpperCase() + " 板"
                    : "先向" +
                        (delta === 1
                            ? "右"
                            : delta === -1
                                ? "左"
                                : delta > 0
                                    ? "下"
                                    : "上") +
                        "走一格");
            if (!st.actions && l.hint) {
                const hint = l.hint.length > 21 ? l.hint.replace(/([，。])(?=.{5,}$)/, "$1|") : l.hint;
                text += "|" + hint;
            }
            panel("下一步", text, mode === "limit"
                ? ""
                : mode === "free"
                    ? "逐步演示至借地或终点"
                    : "看完视频，逐步演示下一段", () => {
                if (mode === "free")
                    showPath();
                else
                    reward.show(s.index, k, (ok) => {
                        if (ok)
                            showPath();
                        else {
                            reset();
                            msg = "未完成视频，可继续游戏";
                            draw();
                        }
                    });
            });
        }
    }
    function targetAt(X, Y) {
        const x = (X - ox) / scale, y = (Y - oy) / scale;
        for (let i = hits.length - 1; i >= 0; i--) {
            const a = hits[i];
            if (x >= a.x && y >= a.y && x < a.x+a.w && y < a.y+a.h) return a;
        }
    }
    function takePending(target) {
        const first = pendingTap;
        if (!first) return false;
        clearTimeout(first.timer);
        pendingTap = null;
        return first.w===target?.hold?.w && first.to===target.hold.to &&
            Date.now()-first.time<=doubleMs;
    }
    function release(target,second) {
        if (!target?.hold) return target?.fn();
        if (second) return act(target.hold);
        pendingTap = {...target.hold,time:Date.now(),timer:setTimeout(()=>{
            pendingTap=null;
            target.fn();
        },doubleMs)};
    }
    // Protect the flight from stray taps, but let a new action cut short the rebound.
    function readyForInput() {
        if (reward.pending || jump) return false;
        if (transfer && transfer.mode!=="hold") {
            if (transfer.t<1 || transfer.overview || s.cleared) return false;
            stopTransfer();
            draw();
        }
        return true;
    }
    function tap(X,Y) {
        if (gesture || !readyForInput()) return;
        const target=targetAt(X,Y);
        release(target,takePending(target));
    }
    function cancelGesture() {
        if (gesture) clearTimeout(gesture.timer);
        gesture = null;
        if (transfer?.mode==="hold") {
            stopTransfer();
            draw();
        }
    }
    function cancelTouch() {
        takePending();
        cancelGesture();
    }
    function touchMove(X,Y) {
        if (!gesture) return;
        const dx = X-gesture.x, dy = Y-gesture.y;
        if (!gesture.drag && dx*dx+dy*dy < 64) return;
        clearTimeout(gesture.timer);
        gesture.drag = true;
        if (transfer?.mode==="hold") {
            stopTransfer();
            draw();
        }
        const v = gesture.view;
        if (!v) return;
        const width = s.board.width;
        const left = Math.max(0,Math.min(width-v.cols, v.first-Math.round(dx/(scale*v.size))));
        const top = Math.max(0,Math.min(v.rows-v.visibleRows, v.firstRow-Math.round(dy/(scale*v.size))));
        const center = (top+Math.floor(v.visibleRows/2))*width + left+Math.floor(v.cols/2);
        if (focus !== center) {
            focus = center;
            draw();
        }
    }
    draw();
    return {
        tap,
        touchStart(X,Y) {
            cancelGesture();
            if (!readyForInput()) return;
            const x = (X-ox)/scale, y = (Y-oy)/scale;
            const pan = viewport && !modal && !s.cleared && !ghost && x>=12 && x<=348 &&
                y>=viewport.y && y<viewport.bottom;
            const target=targetAt(X,Y);
            gesture = {x:X,y:Y,view:pan ? viewport : null,drag:false,target,second:takePending(target)};
            if (target?.hold) {
                gesture.timer=setTimeout(()=>{
                    gesture.held=true;
                    showTransfer(target.hold,s.state,"hold");
                },holdMs);
            }
        },
        touchMove,
        touchEnd(X,Y) {
            if (!gesture) return;
            touchMove(X,Y);
            const start = gesture;
            if (start.held && transfer?.mode==="hold" && transfer.t>0) {
                const preview=transfer;
                gesture=null;
                stopTransfer();
                return showTransfer(null,preview.state,"return",preview);
            }
            cancelGesture();
            if (!start.drag && !start.held) release(start.target,start.second);
        },
        touchCancel: cancelTouch,
        hide() {
            cancelInput();
            if (screen === "play" && !s.cleared) track("exit");
            if (ghost) reset();
            draw();
        },
        draw() {
            if (screen === "play" && !s.cleared && !since) track("enter");
            draw();
        },
        dispose() {
            if (since) track("exit");
            cancelInput();
            reward.dispose();
            save();
        },
    };
}
