// Face ID / Touch ID with a passkey. Shared by the login page and the
// dashboard. Converts between the server's JSON and WebAuthn's byte arrays,
// so it works on browsers without PublicKeyCredential.parse*FromJSON.
(function () {
  var toBytes = function (s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); var b = atob(s + "===".slice((s.length + 3) % 4)); var a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  var toB64u = function (buf) { var a = new Uint8Array(buf), s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var post = function (step, body) {
    return fetch("/api/auth/passkey?step=" + step, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : "" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, body: j }; }); });
  };
  var supported = function () { return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create); };

  // Signed in: create a passkey on this device. Safari only opens Face ID
  // when the tap calls WebAuthn directly, so the options are fetched first
  // (prepareAdd) and the tap calls addWith() with nothing awaited before it.
  function prepareAdd() {
    return post("register-options").then(function (r) {
      if (r.status !== 200) throw new Error(r.body.error || ("server jawab " + r.status));
      var o = r.body;
      o.challenge = toBytes(o.challenge);
      o.user.id = toBytes(o.user.id);
      (o.excludeCredentials || []).forEach(function (c) { c.id = toBytes(c.id); });
      o._at = Date.now();
      return o;
    });
  }
  function addWith(o) {
    var opts = Object.assign({}, o); delete opts._at;
    return navigator.credentials.create({ publicKey: opts }).then(function (cred) {
      if (!cred) throw new Error("Face ID gak ngasih hasil");
      var res = cred.response;
      return post("register", {
        id: cred.id, rawId: toB64u(cred.rawId), type: cred.type,
        clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
        authenticatorAttachment: cred.authenticatorAttachment || undefined,
        response: {
          clientDataJSON: toB64u(res.clientDataJSON), attestationObject: toB64u(res.attestationObject),
          transports: res.getTransports ? res.getTransports() : undefined,
        },
      });
    }).then(function (r) { if (r.status !== 200) throw new Error(r.body.error || ("server jawab " + r.status)); return true; });
  }
  function add() { return prepareAdd().then(addWith); }

  // Turns a WebAuthn error into a line the owner can act on.
  function explain(e) {
    var n = e && e.name;
    if (n === "NotAllowedError") return "Face ID gak kebuka atau dibatalin. Tap sekali lagi (jangan nunggu lama sebelum tap).";
    if (n === "InvalidStateError") return "Perangkat ini udah punya passkey AgenticWhale.";
    if (n === "SecurityError") return "Browser nolak: alamat situs gak cocok sama passkey.";
    if (n === "NotSupportedError") return "Browser ini gak dukung passkey.";
    if (n === "AbortError") return "Dibatalin.";
    return "Gagal: " + ((e && e.message) || e);
  }

  // Login page: is there a passkey on this device? Returns the options or null.
  function ready() {
    if (!supported()) return Promise.resolve(null);
    return post("login-options").then(function (r) { return r.status === 200 ? r.body : null; }).catch(function () { return null; });
  }

  function signIn(o) {
    o = JSON.parse(JSON.stringify(o));
    o.challenge = toBytes(o.challenge);
    (o.allowCredentials || []).forEach(function (c) { c.id = toBytes(c.id); });
    return navigator.credentials.get({ publicKey: o }).then(function (cred) {
      var res = cred.response;
      return post("login", {
        id: cred.id, rawId: toB64u(cred.rawId), type: cred.type,
        clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
        response: {
          clientDataJSON: toB64u(res.clientDataJSON), authenticatorData: toB64u(res.authenticatorData),
          signature: toB64u(res.signature), userHandle: res.userHandle ? toB64u(res.userHandle) : undefined,
        },
      });
    }).then(function (r) { if (r.status !== 200) throw new Error(r.body.error || "gagal"); return true; });
  }

  window.AWPasskey = { supported: supported, add: add, prepareAdd: prepareAdd, addWith: addWith, explain: explain, ready: ready, signIn: signIn, forget: function () { return post("forget"); } };
})();
