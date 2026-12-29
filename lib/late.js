"use strict";

// Inline terrain keeps each puzzle's two worlds aligned. ~ breaks, * collects,
// 1/2 are gates (@/$ on exits), P/Q hold them open, p/q also carry seals.
function puzzle(blue, orange, rules = {}, clocks = [], maxActions, limit = 1) {
    const fragile = [], seals = [], gates = [], plates = [], doors = [];
    const maps = [blue, orange].map((world, w) => world.split("/").map((row, y) =>
        row.replace(/[~*12@$PQpq]/g, (tile, x) => {
            const at = [w ? "orange" : "blue", y + 1, x + 1];
            if (tile === "~") fragile.push(at);
            if ("*pq".includes(tile)) seals.push(at);
            if ("Pp".includes(tile)) plates[0] = at;
            if ("Qq".includes(tile)) plates[1] = at;
            if ("1@".includes(tile)) doors[0] = at;
            if ("2$".includes(tile)) doors[1] = at;
            return "@$".includes(tile) ? "E" : ".";
        })
    ));
    doors.forEach((at, i) => {
        const gate = {at};
        if (plates[i]) gate.plate = plates[i];
        if (clocks[i]) {
            const [period, ...openResidues] = clocks[i];
            Object.assign(gate, {period, openResidues});
        }
        gates.push(gate);
    });
    const result = {maps, limit, rules};
    if (maxActions) result.maxActions = maxActions;
    if (fragile.length) result.fragile = fragile;
    if (seals.length) result.seals = seals;
    if (gates.length) result.gates = gates;
    return result;
}

const passive = {manual: false};
const delay = delayTurns => ({A: {delayTurns}});
const flip = (delayTurns = 0) => ({A: {delayTurns, flipOnArrival: "B"}, B: passive});
const trade = (delayTurns = 0) => ({A: {delayTurns, exchangeWith: "C"}, C: passive});
const relay = (delayTurns = 2) => ({
    A: {delayTurns, exchangeWith: "C", flipOnArrival: "B"}, B: passive, C: passive
});
const sample = (blue, orange, clocks) =>
    puzzle(blue + "/#*###" + (orange.includes("1") ? "p" : "*") + "##",
        orange + "/#####*##", relay(), clocks, 25);

const layouts = [
    // 41–44. Crossing a crack commits the player to one side of the board.
    puzzle("S~.E/#a##", "####/SA.E"),
    puzzle("S.b~.E/###a##", "E.B.##/##.A.S", flip()),
    puzzle("S.a.#/###CE", "E.A~#/###cS", trade()),
    puzzle("S~AE", "E.aS", delay(3)),

    // 45–49. Collect before giving up the return route.
    puzzle("Sa.CE/#####", "EASc./####*", trade()),
    puzzle("S.a.E/#*#b#", "S.A.E/###B*", flip()),
    puzzle("S.a.E/#####", "E.A.S/###*#", delay(2)),
    puzzle("S.~.E/#*#*#/#a###", "#####/#####/SA..E"),
    puzzle("S.a~#/###b#/###.E", "E.A.#/###B#/###~S", flip(2)),
    sample("S.a~b.CE", "E.A.B.cS"),

    // 51. Receive C to bypass the broken entrance to the lower passage.
    puzzle("S~.*#/###a#/E.C.#", "#####/###AE/S.c.#", trade()),
    puzzle("S.a.b*/###E##", "E.A.BS/###*##", flip(4)),
    puzzle("Sa~.CE/##b###", "EA#~cS/#.B.##", relay(0)),
    puzzle("Sa~CE", "EA~cS", trade(3)),

    // 55–60. The other traveller holds a door while one crosses.
    puzzle("Sa.P#/###CE", "EA1.#/###cS", trade()),
    puzzle("S1.a.E/###b##", "SP.A##/###B.E", flip()),
    puzzle("S.~PE/#*###", "S~1.E/###*#", {}, [], undefined, 0),
    puzzle("SaP##/##..E", "SA1.E/#####", delay(3)),
    puzzle("S.a.CP/###E##/######", "E.A.cS/###1##/###*##", trade()),
    puzzle("Sb###/#a~1E", "EB###/#A.PS", flip()),

    // 61–69. Pressure handoffs and temporary access to transfer points.
    puzzle("SaP.2CE", "EAQ1.cS", trade()),
    puzzle("SP.Ea#/###b##", "E1.#A*/##.B.S", flip()),
    puzzle("Sa.##/##b1E", "EA.##/##BPS", flip(2)),
    puzzle("SP.a#E/##.C..", "E1.A.S/###c##", trade(2)),
    puzzle("S~1.*#/###a##/E2C.##", "#####E/###AP./S.c.Q#", trade()),
    puzzle("Sa.PCE/###b##", "EA#1cS/#..B##", relay(0)),
    puzzle("S~P.aE", "S.1~AE", delay(4)),
    puzzle("S.a.b.#/#####PC/######E", "E.A1B.#/#####.c/######S", relay()),
    puzzle("S.P.a.2E/#*######", "E.Q.A.1S/###*####", delay(2)),
    sample("S.a~b.CE", "E.A1B.cS"),

    // 71–79. Clock values refer to the action entering the gate.
    puzzle("Sa.E", "SA1E", delay(2), [[3, 1]]),
    puzzle("E.C.aS", "S.c1AE", trade(), [[4, 0]]),
    puzzle("S.a.E/##b##/#####", "S.A../##B#./##1E.", flip(), [[3, 2]]),
    puzzle("S..P.E", "S1..2E", {}, [[3, 1], [4, 0]], undefined, 0),
    puzzle("S.~.1E/#*####", "E..~.S/####*#", {}, [[3, 0]], undefined, 0),
    puzzle("S.a.##/###P.E", "E.A1.S/######", delay(3), [[4, 1]]),
    puzzle("S.a.b1CE", "E.A.BPcS", relay(), [[3, 2]]),
    puzzle("Sba..E/#1####/#*####", "EBA..S/###*##/######", flip(), [[4, 3]], 19),
    puzzle("S.aPC#/####.E", "E1A.cS/######", trade(), [[4, 2]]),

    // 80–89. Combine a narrow timing window with a change of responsibility.
    puzzle("S~.aE", "E1~AS", delay(3), [[4, 1]]),
    puzzle("Sa.##/##bP#/###2E", "EA.##/##BQ#/###1S", flip(2)),
    puzzle("S.a.CP/##E###", "E1A~cS/##*###", trade(), [], undefined, 2),
    puzzle("S1a.C.E/###.###", "E.A.c2S/#######", trade(), [[3, 0], [4, 1]], 19),
    puzzle("S~.PaE", "S.~1AE", {}, [[4, 2]], 14),
    puzzle("Sa.b.CPE/####d###/####*###", "EA1B.c.S/####D###/####*###", relay(), [], undefined, 2),
    puzzle("SP~ba.2E", "E.~BAQ1S", flip()),
    puzzle("Sa.f.##/####1D./######C/######E", "EA.F.##/####.d./######c/######S", {...trade(2), D:{delayTurns:2,exchangeWith:"F"}, F:passive}, [[4, 1]], undefined, 2),
    puzzle("S.~ba.E/#*#####", "E1#BA~S/#..*###", flip(), [[3, 1]], 23),
    puzzle("SaP.CE", "EA1.cS", trade(2), [[4, 2]], 12),
    sample("S.a~b.C$", "E.A1B.cS", [null, [4, 3]]),

    // 91–99. Plan the final entry first, then recover the needed boards.
    puzzle("S.ba1.#/#####CE", "E.BA.2#/#####cS", relay(0), [[3, 1], [4, 3]]),
    puzzle("SP~.##/###2.E", "E.Q~##/###1.S", {}, [[3, 2]], undefined, 0),
    puzzle("Sa.b.C.DE/#*####*##", "EA.B.c1dS/#####*###", relay(), [[4, 2]], 26, 2),
    puzzle("S.P.#/##*E#/###a#/###b#/#####", "E1..#/###.#/###A#/###B*/####S", flip(), [[3, 2]]),
    puzzle("SaP~##/###2CE", "EAQ~##/###1cS", trade(3)),
    puzzle("Sa.b~1CE/####.D..", "EA.B..cS/#####d##", relay(), [[4, 3]], undefined, 2),
    puzzle("S.aP2.E/#*#####", "E.A1..S/###*###", delay(3), [[4, 0], [3, 2]]),
    puzzle("Sa.b~.CE/##*##P##", "EA.B1.cS/#####*##", relay()),
    puzzle("Sa.b.##/####PC$", "EAQB1##/####.cS", relay(), [[3, 0]], 19),
    sample("S.a~b.C$", "EQA1B.cS", [null, [4, 2]])
];

const hints = [
    // 41–50
    "蓝站在裂纹上时，先把下方的 A 送走。",
    "蓝先过 B，在裂纹上向下送 A。",
    "橙先向左再向上，踏上裂纹后才换 C。",
    "橙过 A 后送回。蓝在裂纹上等桥到达。",
    "让橙先走过 C 取印，再回起点等 A。",
    "蓝先取近处的印，再送 A 打开橙界的 B。",
    "橙在 A 右侧下去取印，往返正好两步。",
    "先走左支路取印送板，再跨过中间的裂纹。",
    "蓝站在裂纹上送 A，连续向下走两步。",
    "蓝过裂纹前取左下的印，送板前让橙离开 C。",

    // 51–60
    "蓝取印后往下走，从下方送 A，换回 C 向左走。",
    "从 A 右侧送板，蓝有四步过 B 取印再返回。",
    "两人各走到裂纹，换完让橙从下方的 B 绕行。",
    "两人都站到裂纹上再换，蓝先走新到的 C。",
    "橙先离开 C，蓝换板后去压住开关。",
    "橙向右一步开门，等蓝过 A 送板后再撤离。",
    "蓝过裂纹前先取印，等橙穿门后再进旗。",
    "蓝在压板上送 A，可以原地等橙走过门。",
    "蓝别停在旗子，过 C 踩开关，让橙下去取印。",
    "蓝走上裂纹后送 A，橙停在开关上等蓝过门。",

    // 61–70
    "蓝先在压板上交换，橙穿门后再替蓝开门。",
    "蓝到旗子后送 A，再折回左侧的开关。",
    "橙站到压板上，蓝送 A 后下到 B，再向右过门。",
    "蓝从 A 左侧发起，再退一步开门，回程走 C。",
    "橙先踩上方开关，等蓝取印送板后改踩下方。",
    "蓝先过 A，等橙走过 C 后再交换并踩住开关。",
    "趁蓝还踩着开关，让橙先过门，再等 A 到达。",
    "蓝过 B 后向下踩开关，等橙也越过 B 再走。",
    "蓝先放橙进门，等橙取印并踩住开关再进旗。",
    "蓝过 B 后下去取印，留在印记处等橙过门。",

    // 71–80
    "A 到达后下一步才能踩上。把进门排在第七步。",
    "蓝先向左一步，让橙在第四步通过门。",
    "让橙走翻转后的 B，在第八步进入下方的门。",
    "蓝先站好，橙在第四步进第一道门，第八步进第二道。",
    "两人都先取印再过裂纹，蓝在三的倍数步入门。",
    "蓝送 A 后下去踩开关，把橙的进门排在第九步。",
    "橙走过 C 压住开关，蓝离开 B 的那一步正好进门。",
    "先借橙的移动调节节奏，蓝从 B 向下进门取印。",
    "蓝在压板上完成交换，橙到第十步才能穿门。",
    "蓝过 A 后送板，橙等桥到达再跨裂纹和周期门。",

    // 81–90
    "蓝过 B 踩开关，橙向左穿门再向上接手守门。",
    "橙过 A 取印并穿门后，把 A 送回给蓝。",
    "橙先走两步，让蓝赶上第三步的门。",
    "蓝先上压板，让橙第六步进门，再去送 A。",
    "蓝送 A 后过 B，沿 D 取印返回，再送出 D。",
    "蓝先让橙进门，橙留在开关上等蓝送 A。",
    "蓝先送 A 过 F，等橙越过 D，再由橙发起交换。",
    "蓝先取印再过裂纹，给橙留下从 B 向下的通路。",
    "蓝站在压板上，第五步交换，第六步让橙进门。",
    "橙过门后留一步给蓝，让蓝在第十九步进旗。",

    // 91–100
    "橙过 C 再通过周期门，蓝过 A 后再交换。",
    "蓝先守门，橙过裂纹接手，给蓝留出调步空间。",
    "蓝先取近印，橙送 D 后先在 C 下方取印再离开。",
    "蓝第一次进旗时向下送 A，回到压板等橙过门。",
    "蓝先让橙穿门，等橙过裂纹踩住第二块压板再走。",
    "走 C 能省一次借地。让橙移动几步来对齐蓝门。",
    "蓝送 A 后留在开关上，橙穿门取印，再让蓝过门。",
    "蓝先向下取印再送 A，过裂纹后踩住下方开关。",
    "蓝过 B 后下去开门，橙越过 B 后别急着走上 A。",
    "橙停在左起第二格，等蓝进旗再走最后一步。"
];

module.exports = layouts.map((layout, i) => ({ ...layout, hint: hints[i] }));
