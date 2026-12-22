// Quiet starfield behind the inner pages (the home page draws its own in 3D)
(function () {
  const canvas = document.getElementById("stars");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const tint = ["#ffffff", "#b8d6ff", "#ffdcae", "#9cc7ff"];
  const stars = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), r: 0.4 + Math.pow(Math.random(), 4) * 1.5, c: tint[Math.random() * 4 | 0], a: 0.3 + Math.random() * 0.6 }));
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function draw() {
    const w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2), m = Math.max(w, h);
    canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    glow(w * 0.85, h * 0.1, m * 0.55, "rgba(28, 74, 140, 0.34)");
    glow(w * 0.05, h * 0.75, m * 0.5, "rgba(120, 46, 76, 0.24)");
    stars.forEach(s => { ctx.globalAlpha = s.a; ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
  }
  draw();
  window.addEventListener("resize", draw);
})();
