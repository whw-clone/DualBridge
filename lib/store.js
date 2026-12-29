"use strict";
const { levels } = require("./levels");
const { parse, apply, won, score } = require("./core");
const storageKey = "dual:v5";
const previousKey = "dual:v4";
const v3Key = "dual:v3";
const legacyKey = "dual:v1";

function unlockedIndex(value) {
    return Number.isInteger(value) ? Math.max(0, Math.min(levels.length - 1, value)) : 0;
}

function signature(level) {
    const { maps, rules = {}, limit, min, par, maxActions, fragile, seals, gates } = level;
    return JSON.stringify([maps, rules, limit, min, par, maxActions, fragile, seals, gates]);
}

class Session {
    constructor() {
        this.bestStars = levels.map(() => 0);
        this.unlocked = 0;
        this.seen = [];
        this.start(0);
    }
    get state() {
        return this.states[this.states.length - 1];
    }
    get cleared() {
        return won(this.board, this.state);
    }
    start(i) {
        if (!Number.isInteger(i) || i < 0 || i > this.unlocked)
            return;
        this.index = i;
        this.board = parse(levels[i]);
        this.states = [this.board.initial];
        this.history = [];
        this.w = 0;
    }
    move(a) {
        const s = apply(this.board, this.state, a);
        if (!s)
            return false;
        this.history.push(a);
        this.states.push(s);
        this.w = a.w;
        if (this.cleared) {
            this.bestStars[this.index] = Math.max(this.bestStars[this.index], score(this.board, s, this.history.length));
            this.unlocked = Math.max(this.unlocked, Math.min(this.index + 1, levels.length - 1));
        }
        return true;
    }
    undo() {
        const a = this.history.pop();
        if (a) {
            this.states.pop();
            this.w = a.w;
        }
    }
    snapshot() {
        const bestStars = {};
        levels.forEach((l, i) => { bestStars[l.id] = this.bestStars[i]; });
        return {
            version: 5, id: this.board.l.id, bestStars, unlocked: this.unlocked,
            seen: this.seen.slice(), w: this.w, history: this.history.slice(),
            signature: signature(this.board.l),
        };
    }
    migrate(data) {
        if (!data) return;
        if (data.version === 4) {
            this.unlocked = unlockedIndex(data.unlocked);
            const index = levels.findIndex((_, i) => data.id === "V4-" + String(i+1).padStart(3,"0"));
            this.start(index < 0 ? this.unlocked : Math.min(index, this.unlocked));
            return;
        }
        const v3 = data.version === 3;
        if (!v3 && !Array.isArray(data.stars)) return;
        // The old storage keys remain untouched. Transfer scores only when
        // both the layout and the scoring/interaction rules are unchanged.
        const old = v3 ? require("./v3").levels : require("./legacy").levels;
        const bySignature = new Map(levels.map((l, i) => [signature(l), i]));
        if (v3) this.unlocked = unlockedIndex(data.unlocked);
        for (let i = 0; i < old.length; i++) {
            const stars = v3 ? data.bestStars && data.bestStars[old[i].id] : data.stars[i];
            if (![1, 2, 3].includes(stars)) {
                if (v3) continue;
                break;
            }
            if (!v3) this.unlocked = unlockedIndex(i + 1);
            const match = bySignature.get(signature(old[i]));
            if (match !== undefined) this.bestStars[match] = Math.max(this.bestStars[match], stars);
        }
        const index = v3 ? old.findIndex(l => l.id === data.id) : -1;
        this.start(index >= 0 && index <= this.unlocked ? index : this.unlocked);
    }
    restore(data) {
        if (!data || data.version !== 5 || !data.bestStars) return;
        this.bestStars = levels.map(l => [1, 2, 3].includes(data.bestStars[l.id]) ? data.bestStars[l.id] : 0);
        this.unlocked = unlockedIndex(data.unlocked);
        this.seen = Array.isArray(data.seen) ? data.seen.slice() : [];
        // Old V5 puzzles keep their slot, but only an exact ID can restore a score or route.
        const slot = id => String(id).replace(/-r\d+$/, "");
        const index = levels.findIndex(l => slot(l.id) === slot(data.id));
        if (index < 0 || index > this.unlocked) return;
        this.start(index);
        if (data.id !== this.board.l.id || data.signature !== signature(this.board.l) || !Array.isArray(data.history)) return;
        for (const a of data.history) {
            if (!a || !this.move(a)) {
                this.start(index);
                return;
            }
        }
        this.w = data.w === 1 ? 1 : 0;
    }
}
module.exports = { Session, storageKey, previousKey, v3Key, legacyKey };
