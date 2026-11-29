// Adds the phone line after a first interaction, to deter scrapers. See README.
(function () {
  var parts = [[57, 55], [48, 50, 57, 48], [55, 54, 53, 53]];
  var events = ["pointerdown", "pointermove", "touchstart", "keydown", "scroll"];
  function reveal() {
    events.forEach(function (e) { removeEventListener(e, reveal); });
    var line = document.getElementById("phone");
    if (!line) return;
    var n = String.fromCharCode.apply(null, [].concat.apply([], parts));
    var shown = [n.slice(0, 3), n.slice(3, 6), n.slice(6)].join("-");
    var link = document.createElement("a");
    link.textContent = shown;
    link.setAttribute("href", "tel:+" + 1 + n);
    link.setAttribute("aria-label", "Call Riley Rosebee, " + shown);
    line.textContent = "Prefer to talk? Call ";
    line.append(link, ".");
    line.hidden = false;
  }
  events.forEach(function (e) { addEventListener(e, reveal, { once: true, passive: true }); });
})();
