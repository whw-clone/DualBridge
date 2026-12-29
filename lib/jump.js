"use strict";

// Both endpoints are tile centres. Sample time only, so a delayed frame
// skips ahead without leaving particle state behind.
exports.drawJump = function (c, person, w, x0, y0, x1, y1, size, t) {
    const u = Math.min(1, t / .76);
    const air = 4 * u * (1 - u);
    const landing = Math.max(0, (t - .76) / .24);
    const bounce = Math.sin(Math.PI * landing);
    const groundX = x0 + (x1 - x0) * u;
    const groundY = y0 + (y1 - y0) * u;
    const x = groundX + (y1 - y0) * air * .13;
    const y = groundY - size * (.26 * air + .075 * bounce);
    const color = w ? "#ed792e" : "#168bb8";
    const radius = Math.max(4, size * .29);
    c.save();
    function ripple(cx, cy, progress) {
        if (progress < 0 || progress >= 1) return;
        c.save();
        c.translate(cx, cy + size * .18);
        c.scale(1, .55);
        c.globalAlpha = .9 * (1 - progress);
        c.strokeStyle = color;
        c.lineWidth = Math.max(1, size * .055);
        c.beginPath();
        c.arc(0, 0, size * (.24 + .32 * progress), 0, 2 * Math.PI);
        c.stroke();
        c.restore();
    }
    ripple(x0, y0, t / .7);
    if (u === 1) ripple(x1, y1, landing);
    c.save();
    c.translate(groundX, groundY + radius);
    c.scale(1, .32);
    c.fillStyle = "#19394a";
    c.globalAlpha = .2 * air;
    c.beginPath();
    c.arc(0, 0, radius * .85, 0, 2 * Math.PI);
    c.fill();
    c.restore();

    // Stagger a few sparks along the arc, alternating sides of the path.
    for (let i = 0; i < (size < 24 ? 3 : 6); i++) {
        const age = (t - i * .102) / .48;
        if (age <= 0 || age >= 1) continue;
        const side = (i % 2 ? 1 : -1) * (.16 + age * .27);
        const p = i * .13;
        const px = x0 + (x1 - x0) * p + (y1 - y0) * side;
        const py = y0 + (y1 - y0) * p - (x1 - x0) * side - size * p * (1 - p);
        c.globalAlpha = Math.sin(Math.PI * age);
        c.fillStyle = i % 3 ? color : "#ffbd48";
        c.beginPath();
        c.arc(px, py, Math.max(1, size * .045) * (1 - age * .5), 0, 2 * Math.PI);
        c.fill();
    }
    c.globalAlpha = 1;
    c.translate(x, y - Math.min(2, size * .06));
    c.scale(1 + .09 * bounce, 1 + .08 * air - .09 * bounce);
    person(0, 0, radius, w);
    c.restore();
};
