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
})();
