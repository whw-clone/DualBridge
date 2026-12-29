"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Reward = void 0;
const config_1 = require("./config");
class Reward {
    constructor(wx, id = config_1.rewardedUnit) {
        this.wx = wx;
        this.ledger = {
            day: "",
            last: 0,
            counts: {},
            earned: [],
        };
        this.close = (r) => this.finish((r === null || r === void 0 ? void 0 : r.isEnded) === true);
        this.fail = () => this.finish(false);
        try {
            const data = wx.getStorageSync("dual:rewards:v1");
            if (data && Array.isArray(data.earned) && data.counts)
                this.ledger = data;
            if (id && wx.createRewardedVideoAd) {
                this.ad = wx.createRewardedVideoAd({ adUnitId: id });
                this.ad.onClose(this.close);
                this.ad.onError(this.fail);
            }
        }
        catch (_a) {
            this.ad = null;
        }
    }
    finish(ok) {
        const cb = this.pending;
        this.pending = undefined;
        cb === null || cb === void 0 ? void 0 : cb(ok);
    }
    mode(i, k) {
        if (!this.ad || i < 3 || this.ledger.earned.includes(k))
            return "free";
        const d = this.ledger;
        if (d.day !== new Date().toDateString()) {
            d.day = new Date().toDateString();
            d.counts = {};
        }
        return Date.now() - d.last < 90000 ||
            d.counts[i] >= 2 ||
            Object.values(d.counts).reduce((a, b) => a + b, 0) >= 6
            ? "limit"
            : "video";
    }
    persist() {
        try {
            this.wx.setStorageSync("dual:rewards:v1", this.ledger);
        }
        catch (_a) {
            this.wx.showToast({ title: "奖励仅本次有效", icon: "none" });
        }
    }
    show(i, k, done) {
        if (this.pending || this.mode(i, k) !== "video")
            return;
        this.pending = (ok) => {
            if (ok) {
                this.ledger.earned.push(k);
                this.persist();
            }
            done(ok);
        };
        try {
            this.ad
                .show()
                .then(() => {
                const d = this.ledger;
                d.last = Date.now();
                d.counts[i] = (d.counts[i] || 0) + 1;
                this.persist();
            })
                .catch(this.fail);
        }
        catch (_a) {
            this.fail();
        }
    }
    dispose() {
        var _a, _b;
        this.pending = undefined;
        (_a = this.ad) === null || _a === void 0 ? void 0 : _a.offClose(this.close);
        (_b = this.ad) === null || _b === void 0 ? void 0 : _b.offError(this.fail);
    }
}
exports.Reward = Reward;
