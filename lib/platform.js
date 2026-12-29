"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mount = mount;
const view_1 = require("./view");
function mount(wx, canvas, width, height) {
    var _a;
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const menu = (_a = wx.getMenuButtonBoundingClientRect) === null || _a === void 0 ? void 0 : _a.call(wx);
    const top = Math.max((menu === null || menu === void 0 ? void 0 : menu.bottom) || 0, (info.statusBarHeight || 0) + 36) + 6;
    const bottom = info.safeArea
        ? Math.max(0, info.screenHeight - info.safeArea.bottom)
        : 8;
    return (0, view_1.launch)(wx, canvas, width || info.windowWidth, height || info.windowHeight, top, bottom, Math.min(3, info.pixelRatio || 1));
}
