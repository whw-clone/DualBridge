const { mount } = require("./lib/platform");
const canvas = wx.createCanvas();
let ui = mount(wx, canvas);
wx.onTouchStart(({ touches }) => {
  if (touches.length !== 1) return ui.touchCancel();
  ui.touchStart(touches[0].clientX, touches[0].clientY);
});
wx.onTouchMove(({ touches }) => {
  if (touches.length !== 1) return ui.touchCancel();
  ui.touchMove(touches[0].clientX, touches[0].clientY);
});
wx.onTouchEnd(({ changedTouches, touches }) => {
  if (touches.length || !changedTouches.length) return ui.touchCancel();
  ui.touchEnd(changedTouches[0].clientX, changedTouches[0].clientY);
});
wx.onTouchCancel(() => ui.touchCancel());
wx.onHide(() => ui.hide());
wx.onShow(() => ui.draw());
if (wx.onWindowResize)
  wx.onWindowResize(() => {
    ui.dispose();
    ui = mount(wx, canvas);
  });
