// Footer "copy link" button: copies the Playverse home page address
(function () {
  const btn = document.getElementById("copyLink");
  if (!btn) return;
  const url = new URL("./", location.href).href;
  const label = btn.textContent;
  function done(ok) {
    btn.textContent = ok ? "link copied" : url;
    btn.classList.toggle("done", ok);
    setTimeout(() => { btn.textContent = label; btn.classList.remove("done"); }, 2000);
  }
  btn.addEventListener("click", () => {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(() => done(true), () => fallback());
    } else fallback();
  });
  function fallback() {
    const t = document.createElement("textarea");
    t.value = url; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    t.remove(); done(ok);
  }
})();
