// Shows why the login page came back, and keeps where to go next.
(function () {
  var q = new URLSearchParams(location.search);
  var next = q.get("next") || "/";
  if (/^\/(?![\/\\])/.test(next)) document.getElementById("next").value = next;
  var text = {
    wrong: "Password salah.",
    wait: "Kebanyakan coba. Tunggu 15 menit ya.",
    setup: "Login belum disetel: AW_ADMIN_PASSWORD dan AW_SESSION_SECRET belum ada di Vercel.",
    out: "Udah keluar."
  }[q.get("e")];
  if (text) { var m = document.getElementById("msg"); m.textContent = text; m.hidden = false; }

  // Face ID: show the button only when this device has a passkey. The
  // options are fetched before the tap, so Face ID opens right on the tap.
  var btn = document.getElementById("faceid");
  var opts = null;
  var hint = document.getElementById("faceid-hint");
  var load = function () { return window.AWPasskey.ready().then(function (o) { opts = o; btn.hidden = !o; hint.hidden = !!o || !window.AWPasskey.supported(); }); };
  if (window.AWPasskey) {
    load();
    btn.addEventListener("click", function () {
      if (!opts) return;
      btn.disabled = true; btn.textContent = "Nunggu Face ID…";
      var o = opts; opts = null;
      window.AWPasskey.signIn(o)
        .then(function () { location.href = document.getElementById("next").value || "/"; })
        .catch(function (e) {
          btn.disabled = false; btn.textContent = "Masuk pakai Face ID";
          var m = document.getElementById("msg"); m.textContent = window.AWPasskey.explain(e) + " Atau masuk pakai password."; m.hidden = false;
          load();
        });
    });
  }
})();
