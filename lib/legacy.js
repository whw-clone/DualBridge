"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.levels = void 0;
exports.levels = [
    {
        maps: [["S.E"], ["E.S"]],
        limit: 0,
        min: 0,
        par: 4,
    },
    {
        maps: [["SaE"], ["SAE"]],
        limit: 1,
        min: 1,
        par: 5,
    },
    {
        maps: [["Sa.BE"], ["SA.bE"]],
        limit: 2,
        min: 2,
        par: 10,
    },
    {
        maps: [["Sa.E"], ["EA.S"]],
        limit: 1,
        min: 1,
        par: 7,
    },
    {
        maps: [
            ["SBa.", "##.E"],
            [".bAS", "..E."],
        ],
        limit: 3,
        min: 1,
        par: 9,
    },
    {
        maps: [
            ["Sb.#", "..AE"],
            ["EB..", "S.a."],
        ],
        limit: 3,
        min: 1,
        par: 8,
    },
    {
        maps: [
            ["E#S.", ".Ba#"],
            [".##.", "SbAE"],
        ],
        limit: 3,
        min: 3,
        par: 10,
    },
    {
        maps: [
            ["#b##", "E.C.", "A#.S"],
            ["EB##", "#.cS", "a.#."],
        ],
        limit: 3,
        min: 2,
        par: 10,
    },
    {
        maps: [
            ["S.#E", "#.bC", ".a##"],
            ["##S#", "..Bc", ".A.E"],
        ],
        limit: 3,
        min: 3,
        par: 11,
    },
    {
        maps: [
            [".S..#", "#Ec#.", "bA..."],
            ["..#S.", "E#C.#", "Ba..#"],
        ],
        limit: 5,
        min: 3,
        par: 12,
    },
    {
        maps: [
            ["SA..#", ".#b.E", "C...."],
            [".a.#.", "S.B.E", "c.###"],
        ],
        limit: 5,
        min: 2,
        par: 11,
    },
    {
        maps: [
            ["a#..#", "S.cBE", "###.."],
            ["AE#.S", "#.Cb#", "..##."],
        ],
        limit: 5,
        min: 2,
        par: 13,
    },
    {
        maps: [
            ["..#.#", "S.#A.", "..cBE"],
            [".##..", "E##a.", ".SCb."],
        ],
        limit: 5,
        min: 3,
        par: 12,
    },
    {
        maps: [
            ["#.SEB", "aC#..", "#.##."],
            ["#..#b", "Ac..#", "E#.S#"],
        ],
        limit: 5,
        min: 3,
        par: 13,
    },
    {
        maps: [
            [".#..D", "c#BE#", "S.a#."],
            ["S.#.d", "C#b..", ".EA##"],
        ],
        limit: 5,
        min: 4,
        par: 13,
    },
    {
        maps: [
            [".#..S", ".Cb#.", "Ed#A#", ".#..#"],
            ["#S###", "#cB.#", ".D.a.", "E...."],
        ],
        limit: 5,
        min: 3,
        par: 13,
    },
    {
        maps: [
            ["..#E#", "..bC.", ".a...", "#D#S#"],
            ["..#..", "#EBc#", ".A###", "#d.S."],
        ],
        limit: 5,
        min: 3,
        par: 14,
    },
    {
        maps: [
            ["B##..", "#.#..", "SC..#", "E.#ad"],
            ["bS...", ".##.#", ".c##E", "#..AD"],
        ],
        limit: 5,
        min: 3,
        par: 21,
    },
    {
        maps: [
            [".SDA#", "b##..", "###E#", "..#c."],
            ["..da.", "B.#..", "E##.#", "..SC#"],
        ],
        limit: 5,
        min: 3,
        par: 20,
    },
    {
        maps: [
            ["#..#..", "S.BA.#", "..#..E", ".Cd###"],
            [".#....", "..baS.", "...##.", ".cD.E#"],
        ],
        limit: 5,
        min: 4,
        par: 22,
    },
    {
        maps: [
            ["#Da..B", "..##..", ".E.#C.", "...##S"],
            [".dAS#b", "E..#..", "#..#c.", "##...#"],
        ],
        limit: 5,
        min: 3,
        par: 16,
    },
    {
        maps: [
            [".#.Cb.", "#...D#", "..E#A#", "S.##.#"],
            [".#.cB.", "..E#d#", "#.#Sa.", "...#.#"],
        ],
        limit: 5,
        min: 3,
        par: 18,
    },
    {
        maps: [
            ["##..S#", "d#C..#", "...##.", "..aBE#"],
            ["#.....", "D#c...", "..E##S", ".#Ab##"],
        ],
        limit: 5,
        min: 4,
        par: 18,
    },
    {
        maps: [
            ["#.#.A.", "bDC#E.", "##...S", ".#...."],
            ["#...a#", "Bdc...", ".#.#..", "E#S..."],
        ],
        limit: 5,
        min: 4,
        par: 22,
    },
    {
        maps: [
            ["#.S...", "B.#E.#", ".####d", ".Ca.#."],
            ["S##.#.", "b#E..#", ".#...D", ".cA..#"],
        ],
        limit: 5,
        min: 4,
        par: 25,
    },
    {
        maps: [
            ["#..#.B", "##E.##", ".##.##", "dCA.S."],
            ["##.##b", "E#S...", ".#..##", "Dca..#"],
        ],
        limit: 5,
        min: 5,
        par: 21,
    },
    {
        maps: [
            ["C.Ba.#", "...###", "D##...", "ES...."],
            ["c.bA#.", "..#E.#", "d..###", "#S.#.."],
        ],
        limit: 5,
        min: 4,
        par: 21,
    },
    {
        maps: [
            ["E.Ad..", "##.#.#", "#.##..", ".#b.SC"],
            ["..aD#.", "###..#", "...#E.", "#SB..c"],
        ],
        limit: 5,
        min: 4,
        par: 23,
    },
    {
        maps: [
            ["a.dBS.", "###.E.", "....#.", "C##..#"],
            ["A.Db#.", ".##..#", "..E#S.", "c.#.##"],
        ],
        limit: 5,
        min: 4,
        par: 21,
    },
    {
        maps: [
            ["#bS.#.", "##.D##", "aC#E..", "#....#"],
            [".B..#.", "#.#d..", "Ac.#.S", "E##.#."],
        ],
        limit: 5,
        min: 5,
        par: 26,
    },
];
