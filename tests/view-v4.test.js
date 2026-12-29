"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { launch } = require("../lib/view");
const { Session, storageKey, previousKey } = require("../lib/store");
const { levels } = require("../lib/levels");
const { decode } = require("../lib/routes");

function mount(data = {}, ad) {
    const labels = [];
    const gaps = [], translations = [];
    const context = new Proxy({
        translate(x,y) { translations.push([x,y]); },
        strokeRect(x,y,w,h) { gaps.push([Math.round(x+w/2), Math.round(y+h/2)]); },
        moveTo(x, y) { if (x === 0 && y === 0) labels.length = gaps.length = translations.length = 0; },
        fillText(t, x, y) { labels.push({t, x, y}); }
    }, {get: (obj, key) => obj[key] || (() => {})});
    const wx = {getStorageSync:k => data[k], setStorageSync:(k,v) => data[k] = v};
    if (ad) wx.createRewardedVideoAd = () => ad;
    const ui = launch(wx, {getContext:() => context}, 360, 700, 0, 0, 1);
    const find = text => labels.find(l => l.t === text) || labels.find(l => l.t.includes(text));
    function tap(text) {
        const label = find(text);
        assert(label, text + " missing in " + labels.map(l => l.t).join(" "));
        ui.tap(label.x, label.y);
    }
    function enter() {
        tap(find("继续") ? "继续" : "出发");
        if (find("跳过")) tap("跳过");
    }
    return {ui, data, tap, find, enter, gaps, labels, translations};
}

// Drive the canvas with touches, independently calculating cell centres at 360 × 700.
function touchCell(ui, b, w, center, target, local, timers) {
    const height = local ? 370 : 245, top = local || !w ? 100 : 355;
    const cols = Math.min(b.width, local ? 7 : Infinity);
    const rows = Math.min(b.l.maps[w].length, local ? 8 : Infinity);
    const size = Math.min(68, 308 / cols, (height - 42) / rows);
    const left = Math.min(b.width-cols, Math.max(0, center % b.width - Math.floor(cols / 2)));
    const first = Math.min(b.l.maps[w].length-rows, Math.max(0, Math.floor(center / b.width) - Math.floor(rows / 2)));
    const x = 180 + (target % b.width - left - (cols-1)/2) * size;
    const y = top + 16 + height/2 + (Math.floor(target/b.width) - first - (rows-1)/2) * size;
    ui.touchStart(x,y);
    ui.touchEnd(x,y);
    if (timers) {
        timers.tick(100);
        ui.touchStart(x,y);
        ui.touchEnd(x,y);
    }
}

test("all routes are playable through overview and local view with double-tap transfers", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const s = new Session();
    for (const [i,l] of levels.entries()) {
        s.start(i);
        const b = s.board, {ui, data, tap, find, enter} = mount({[storageKey]:s.snapshot()});
        enter();
        const large = Math.min(308/b.width,203/l.maps[0].length) < 40;
        if (large) {
            tap("点选放大");
            assert(find("回到角色"));
            tap("双界全景");
            tap("点选放大");
        }
        for (const a of decode(b,b.initial,l.solution)) {
            if (data[storageKey].w !== a.w) tap(large ? "点击切换" : a.w ? "橙界" : "蓝界");
            touchCell(ui, b, a.w, s.state.pos[a.w], a.to, large, a.give && t.mock.timers);
            if (a.give) {
                assert(!find("确认送出") && !find("等待 "));
                assert.deepEqual(data[storageKey].history.at(-1),a,l.id);
                t.mock.timers.tick(780);
            } else { t.mock.timers.tick(250); t.mock.timers.tick(260); }
            assert(s.move(a));
            assert.equal(data[storageKey].history.length, s.history.length, l.id);
        }
        assert(find("通关评价"), l.id);
        assert.equal(data[storageKey].bestStars[l.id], 3);
        if (i === 99) {
            assert(find("全部通关"));
            tap("返回选关");
            assert(find("300/300"));
        } else if ((i+1) % 20 === 0) {
            tap("下一关");
            if (find("跳过")) tap("跳过");
            tap("选关");
            assert(find((i+1)/20 + 1 + " / 5"));
        }
        ui.dispose();
    }
});

test("first lesson avoids spoilers, both branches are visible and dead ends can be undone for free", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui, data, tap, find} = mount();
    tap("出发");
    assert(!find("蓝先") && !find("橙先"));
    tap("跳过");
    tap("规则");
    for (const name of ["普通地面","借地板","交换板","交换＋翻转","仅联动","终点","虚线框是空位"])
        assert(find(name),name);
    assert(!find("○ 门开") && !find("裂纹格"));
    tap("明白了");
    ui.touchStart(104,417);
    ui.touchEnd(104,417);
    t.mock.timers.tick(150);
    assert.equal(data[storageKey].history.length,0);
    ui.touchStart(104,417);
    assert.equal(data[storageKey].history.length,0);
    ui.touchEnd(104,417);
    assert(find("已送出") && !find("确认送出"));
    assert.deepEqual(data[storageKey].history,[{w:1,to:0,give:true}]);
    t.mock.timers.tick(1000);
    assert.equal(data[storageKey].history.length,1);
    tap("提示");
    tap("免费回退");
    assert.equal(data[storageKey].history.length, 0);
    ui.hide();
    const stats = data["dual:playtest:v5"][levels[0].id];
    assert.equal(stats.hints, 1);
    assert.equal(stats.undos, 1);
    assert.deepEqual(stats.lastExit, {step:0,pos:[8,1]});
});

test("old save is kept intact when loading the selection pages", () => {
    const old = {version:4, unlocked:82, id:"V4-083", bestStars:{"V4-002":3}};
    const data = {[previousKey]:JSON.parse(JSON.stringify(old))};
    const {tap, find} = mount(data);
    tap("选择关卡");
    assert(find("5 / 5") && find(levels.at(-1).name));
    assert.deepEqual(data[previousKey], old);
    assert.equal(data[storageKey].unlocked, 82);
    assert.equal(data[storageKey].bestStars[levels[1].id], 0);
});

test("single jumps reject distant and diagonal taps, switch worlds and drop rapid input", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    let saves = 0;
    const data = new Proxy({}, {set(o,k,v) { if (k===storageKey) saves++; o[k]=v; return true; }});
    const {enter,ui,tap} = mount(data);
    enter();
    const b = new Session().board;
    const cell = (w,to) => touchCell(ui,b,w,b.initial.pos[w],to,false);
    cell(1,3); // two open tiles away, along the top row
    cell(0,5);  // diagonal
    cell(0,4);  // wall
    t.mock.timers.tick(1200);
    assert.equal(data[storageKey].history.length,0);
    const before = saves;
    cell(1,2);
    assert.equal(data[storageKey].w,1);
    assert.equal(data[storageKey].history.length,1);
    cell(1,3);
    t.mock.timers.tick(259);
    ui.touchStart(256,417);
    t.mock.timers.tick(1);
    ui.touchEnd(256,417);
    t.mock.timers.tick(500);
    assert.equal(saves,before+1);
    assert.deepEqual(data[storageKey].history,[{w:1,to:2,give:false}]);
    cell(0,8);
    assert.equal(data[storageKey].w,0);
    assert.equal(data[storageKey].history.length,1);
    cell(1,3);
    ui.hide();
    t.mock.timers.tick(500);
    ui.draw();
    const restored = new Session();
    restored.restore(data[storageKey]);
    assert.deepEqual(restored.state.pos,[8,3]);
    tap("撤销");
    assert.deepEqual(data[storageKey].history,[{w:1,to:2,give:false}]);
    ui.dispose();
});

test("drag moves only the local camera and a held touch commits once on release", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const original = levels[0];
    try {
        const rows = ["S.........E", ...Array(9).fill("...........")];
        levels[0] = {...original,maps:[rows,rows],rules:{}};
        const {ui,enter,data,tap,find} = mount();
        enter();
        tap("点选放大");
        assert(!find("‹"));
        ui.touchStart(98,158);
        ui.touchMove(24,158);
        assert(find("‹"));
        ui.touchEnd(98,158);
        assert.equal(data[storageKey].history.length,0);
        tap("回到角色");
        assert(!find("‹"));
        ui.touchStart(98,158);
        t.mock.timers.tick(1000);
        assert.equal(data[storageKey].history.length,0);
        ui.touchEnd(98,158);
        t.mock.timers.tick(1000);
        assert.deepEqual(data[storageKey].history,[{w:0,to:1,give:false}]);
        ui.dispose();
    } finally { levels[0]=original; }
});

function beforeTransfer() {
    const s = new Session();
    s.unlocked = 99;
    s.start(3);
    for (const a of decode(s.board,s.state,s.board.l.solution)) {
        if (a.give) return s;
        assert(s.move(a));
    }
    assert.fail("missing transfer");
}

test("demo at a transfer shows one action immediately, hide restores the live save", () => {
    const s = beforeTransfer();
    const {ui, data, tap, find, enter} = mount({[storageKey]:s.snapshot()});
    enter();
    const before = JSON.stringify(data[storageKey]);
    tap("提示");
    tap("演示至");
    assert(find("演示结束") && find("送出"));
    assert(!find("下一步") && !find("等待 "));
    ui.hide();
    assert.equal(JSON.stringify(data[storageKey]), before);
    assert(!find("演示结束"));
});

test("video cache uses V5 and skipping or completing an ad preserves live state", async () => {
    const s = beforeTransfer();
    const config = require("../lib/config"), previous = config.rewardedUnit;
    config.rewardedUnit = "mock";
    try {
        for (const isEnded of [false,true]) {
            let close;
            const ad = {onClose:fn=>close=fn,onError(){},show:()=>Promise.resolve(),offClose(){},offError(){}};
            const {tap, ui, find, data, enter} = mount({[storageKey]:s.snapshot()}, ad);
            enter();
            const before = JSON.stringify(data[storageKey]);
            tap("提示");
            tap("看完视频");
            await Promise.resolve();
            ui.hide();
            close({isEnded});
            assert(find(isEnded ? "结束演示" : "未完成视频"));
            ui.dispose();
            assert.equal(JSON.stringify(data[storageKey]), before);
            assert.deepEqual(data["dual:rewards:v1"].earned,
                isEnded ? ["v5:" + s.board.l.id + ":" + JSON.stringify(s.state)] : []);
        }
    } finally {
        config.rewardedUnit = previous;
    }
});

test("demo advances only on tap and stops after the first transfer", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui, data, tap, find, enter} = mount();
    enter();
    const before = JSON.stringify(data[storageKey]);
    tap("提示");
    tap("逐步演示");
    tap("下一步"); // ignored in flight
    t.mock.timers.tick(5000);
    assert(find("步数 1 "));
    tap("下一步");
    t.mock.timers.tick(5000);
    assert(find("步数 2 "));
    tap("下一步");
    t.mock.timers.tick(5000);
    assert(find("步数 3 "));
    tap("下一步");
    assert(find("演示结束"));
    assert(!find("下一步"));
    tap("结束演示");
    assert.equal(JSON.stringify(data[storageKey]),before);
    assert(find("步数 0 "));
    ui.dispose();
});

test("WeChat dispatch commits only on release and cancels stale touches", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const handlers = {}, data = {}, labels = [];
    const context = new Proxy({fillText(text,x,y){ labels.push({text,x,y}); }},
        {get:(o,k)=>o[k] || (()=>{})});
    global.wx = {
        getWindowInfo:()=>({windowWidth:360,windowHeight:750,pixelRatio:2}),
        createCanvas:()=>({getContext:()=>context}),
        getStorageSync:k=>data[k], setStorageSync:(k,v)=>data[k]=v,
    };
    for (const event of ["TouchStart","TouchMove","TouchEnd","TouchCancel","Hide","Show","WindowResize"])
        wx["on"+event] = fn=>handlers[event]=fn;
    t.after(()=>{delete global.wx; delete require.cache[require.resolve("../game")];});
    require("../game");
    function start(x,y) {
        const point = {clientX:x,clientY:y+42};
        handlers.TouchStart({touches:[point]});
        return () => handlers.TouchEnd({touches:[],changedTouches:[point]});
    }
    function button(text) {
        const {x,y} = labels.findLast(label=>label.text.includes(text));
        start(x,y)();
    }
    button("出发");
    button("跳过");
    const cancel = start(205,417);
    handlers.TouchCancel();
    cancel();
    const swipe = start(205,417);
    handlers.TouchMove({touches:[{clientX:256,clientY:459}]});
    swipe();
    assert.equal(data[storageKey].history.length,0);
    const release = start(205,417);
    assert.equal(data[storageKey].history.length,0);
    release();
    assert.deepEqual(data[storageKey].history,[{w:1,to:2,give:false}]);
    handlers.Hide();
    handlers.Show();
    start(256,417)();
    assert.equal(data[storageKey].history.length,2);
    handlers.WindowResize();
    t.mock.timers.tick(1000);
    assert.equal(data[storageKey].history.length,2);
});

test("hold animates the exchange and flip, release restores all three boards without a move", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui,enter,data,find,gaps,labels} = mount();
    enter();
    const before = JSON.stringify(data[storageKey]);
    const original = gaps.slice();
    assert(find("双击借地") && find("长按预览"));
    assert(!find("⇄C") && !find("↗D") && !find("连"));
    ui.touchStart(104,417);
    t.mock.timers.tick(399);
    assert.deepEqual(gaps,original);
    t.mock.timers.tick(1);
    assert(find("松手还原") && find("C ⇄ 橙界") && find("D → 橙界"));
    t.mock.timers.tick(120);
    assert.equal(gaps.length,original.length+3);
    t.mock.timers.tick(120);
    assert.deepEqual(gaps,[[155,213],[205,264],[256,264],[104,417],[104,570]]);
    const positions = () => ["B","C","D","A","F"].flatMap(letter=>
        labels.filter(l=>l.t===letter).map(l=>l.y));
    const resting = positions();
    assert.equal(resting.length,10);
    const lift = () => positions().map((y,i)=>resting[i]-y);
    t.mock.timers.tick(180);
    assert.deepEqual(lift(),[6,0,0,6,0,6,0,0,0,0]);
    t.mock.timers.tick(270);
    assert.deepEqual(lift(),[1.5,0,0,1.5,0,1.5,0,0,0,0]);
    t.mock.timers.tick(150);
    assert.deepEqual(positions(),resting);
    t.mock.timers.tick(680);
    assert.equal(lift()[0],6);
    assert.equal(JSON.stringify(data[storageKey]),before);
    ui.touchEnd(104,417);
    t.mock.timers.tick(600);
    assert.deepEqual(gaps,original);
    assert.equal(JSON.stringify(data[storageKey]),before);
    assert(!find("松手还原"));
    ui.dispose();
});

test("cancel, drag, hide and a held second tap never commit a pending transfer or jump", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui,enter,data,find,tap} = mount();
    enter();
    const before = JSON.stringify(data[storageKey]);
    const press = () => ui.touchStart(104,417);
    const lift = () => ui.touchEnd(104,417);
    for (const cancel of [()=>ui.touchCancel(), ()=>ui.hide(), ()=>ui.touchMove(124,417),lift]) {
        press(); lift();
        t.mock.timers.tick(100);
        press();
        t.mock.timers.tick(400);
        cancel();
        lift();
        t.mock.timers.tick(600);
        assert(!find("松手还原"));
        assert.equal(JSON.stringify(data[storageKey]),before);
    }
    press(); lift();
    ui.hide();
    t.mock.timers.tick(600);
    assert.equal(JSON.stringify(data[storageKey]),before);
    press(); lift();
    t.mock.timers.tick(249);
    assert.equal(data[storageKey].history.length,0);
    t.mock.timers.tick(1);
    assert.deepEqual(data[storageKey].history,[{w:1,to:0,give:false}]);
    t.mock.timers.tick(260);
    tap("撤销");
    assert.equal(data[storageKey].history.length,0);
    ui.dispose();
});

test("an invalid hold or a double tap cannot move a passive plank or the traveller", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const old=levels[0];
    t.after(()=>{levels[0]=old;});
    levels[0]={...old,rules:{...old.rules,B:{manual:false}}};
    const {ui,enter,data,find}=mount();
    enter();
    const before=JSON.stringify(data[storageKey]);
    ui.touchStart(104,417);
    t.mock.timers.tick(500);
    assert(find("只能被动转移"));
    ui.touchEnd(104,417);
    ui.tap(104,417);
    ui.tap(104,417);
    t.mock.timers.tick(600);
    assert(find("只能被动转移"));
    assert.equal(JSON.stringify(data[storageKey]),before);
    ui.dispose();
});

test("double tap commits once, flies and rebounds like a hold, then keeps the landing", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui,enter,data,find,gaps,labels,tap}=mount();
    enter();
    const initial=gaps.slice();
    function sample() {
        return [120,120,180,270].map(ms=>{
            t.mock.timers.tick(ms);
            return [gaps.slice(),labels.filter(l=>/^[BCD]$/.test(l.t))];
        });
    }
    ui.touchStart(104,417);
    t.mock.timers.tick(400);
    const predicted=sample();
    t.mock.timers.tick(90);
    ui.touchEnd(104,417);
    assert(!find("松手还原"));
    t.mock.timers.tick(120);
    const midFlight=()=>[gaps.slice(),labels.filter(l=>/^[BCD]$/.test(l.t))];
    assert.deepEqual(midFlight(),predicted[0]);
    t.mock.timers.tick(120);
    assert.deepEqual(gaps,initial);
    const click=()=>{ ui.touchStart(104,417); ui.touchEnd(104,417); };
    click(); click();
    assert(find("已送出") && !find("松手还原"));
    assert.equal(data[storageKey].history.length,1);
    click(); click();
    assert.deepEqual(sample(),predicted);
    t.mock.timers.tick(90);
    assert.deepEqual(gaps,predicted[1][0]);
    t.mock.timers.tick(1500);
    assert.deepEqual(gaps,predicted[1][0]);
    assert.deepEqual(data[storageKey].history,[{w:1,to:0,give:true}]);
    tap("撤销");
    assert.equal(data[storageKey].history.length,0);
    t.mock.timers.tick(120);
    assert.deepEqual(midFlight(),predicted[0]);
    t.mock.timers.tick(120);
    assert.deepEqual(gaps,initial);
    click(); click();
    t.mock.timers.tick(100);
    ui.hide();
    t.mock.timers.tick(1000);
    ui.draw();
    assert.deepEqual(gaps,predicted[1][0]);
    assert.equal(data[storageKey].history.length,1);
    ui.dispose();
});

test("releasing halfway reverses from the current frame, hide stops a return", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui,enter,data,gaps,labels}=mount();
    enter();
    const initial=gaps.slice(), saved=JSON.stringify(data[storageKey]);
    const moving=()=>labels.filter(l=>/^[BCD]$/.test(l.t)).slice(-3);
    ui.touchStart(104,417);
    t.mock.timers.tick(400);
    t.mock.timers.tick(60);
    const outbound=moving();
    t.mock.timers.tick(60);
    const halfway=moving();
    ui.touchEnd(104,417);
    assert.deepEqual(moving(),halfway);
    t.mock.timers.tick(60);
    assert.deepEqual(moving(),outbound);
    t.mock.timers.tick(60);
    assert.deepEqual(gaps,initial);
    ui.touchStart(104,417);
    t.mock.timers.tick(400);
    t.mock.timers.tick(240);
    ui.touchEnd(104,417);
    t.mock.timers.tick(80);
    ui.hide();
    t.mock.timers.tick(500);
    assert.deepEqual(gaps,initial);
    assert.equal(JSON.stringify(data[storageKey]),saved);
    ui.dispose();
});

test("undo jumps the last traveller back across one tile even after switching worlds", t => {
    t.mock.timers.enable({apis:["setTimeout","Date"]});
    const {ui,enter,tap,data,translations}=mount();
    enter();
    const b=new Session().board;
    touchCell(ui,b,0,8,9,false);
    t.mock.timers.tick(260);
    touchCell(ui,b,1,1,2,false);
    t.mock.timers.tick(260);
    tap("蓝界");
    tap("撤销");
    assert.equal(data[storageKey].w,1);
    assert.equal(data[storageKey].history.length,1);
    const [x,y]=translations.at(-1);
    assert(x>200 && y>400);
    t.mock.timers.tick(100);
    const [midX,midY]=translations.at(-1);
    assert(midX>155 && midX<x && midY<y);
    tap("撤销");
    assert.equal(data[storageKey].history.length,1);
    t.mock.timers.tick(110);
    assert.equal(Math.round(translations.at(-1)[0]),155);
    t.mock.timers.tick(50);
    assert.equal(translations.length,0);
    tap("撤销");
    assert.equal(data[storageKey].w,0);
    assert.equal(data[storageKey].history.length,0);
    assert(translations.at(-1)[1]<300);
    ui.hide();
    t.mock.timers.tick(500);
    assert.equal(translations.length,0);
    const restored=new Session();
    restored.restore(data[storageKey]);
    assert.deepEqual(restored.state.pos,b.initial.pos);
    ui.dispose();
});
