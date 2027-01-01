// Consent page for an AI that wants the MCP connector. The query string is
// the AI's OAuth request; the server checks it, then says where to go next.
(function () {
  var q = {};
  new URLSearchParams(location.search).forEach(function (v, k) { q[k] = v; });
  var $ = function (id) { return document.getElementById(id); };
  var show = function (text) { var m = $("msg"); m.textContent = text; m.hidden = false; };
  var call = function (body) {
    return fetch("/api/oauth/authorize", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        if (r.status === 401) { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search); throw new Error("login"); }
        return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || j.error || ("error " + r.status)); return j; });
      });
  };
  var go = function (action) {
    $("allow").disabled = $("deny").disabled = true;
    var scope = (document.querySelector('input[name="scope"]:checked') || {}).value || "read";
    call({ action: action, query: q, scope: scope })
      .then(function (j) { $("title").textContent = action === "approve" ? "Diizinin. Balik ke AI…" : "Ditolak. Balik ke AI…"; location.href = j.redirect; })
      .catch(function (e) { if (e.message !== "login") { show(e.message); $("allow").disabled = $("deny").disabled = false; } });
  };
  call({ action: "check", query: q })
    .then(function (j) {
      $("app").textContent = j.app; $("host").textContent = j.host;
      $("title").textContent = "Izinin " + j.app + "?";
      if (!j.ready) { show("AgenticWhale belum punya tempat nyimpen (Upstash Redis di Vercel). Sambungin dulu, baru izinin."); return; }
      $("ask").hidden = false;
      $("allow").addEventListener("click", function () { go("approve"); });
      $("deny").addEventListener("click", function () { go("deny"); });
    })
    .catch(function (e) { if (e.message !== "login") { $("title").textContent = "Gak bisa nyambung"; show(e.message); } });
})();
