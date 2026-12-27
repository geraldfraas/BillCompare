/* Cameron's Toolkit shared header (back link, Night/Day Mode, paw print) and confirmation pop-up. */
(function () {
  var root = document.documentElement, own = document.getElementById("theme");
  var host = document.querySelector(".app") || document.querySelector("main");
  var bar = document.createElement("div");
  bar.className = "tk-bar";
  var home = document.createElement("a");
  home.href = "https://cameronstoolkit.com/";
  home.textContent = "\u2190 Cameron's Toolkit";
  bar.appendChild(home);
  if (own) bar.appendChild(own); // a page with its own theme button keeps its own saved choice
  else {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tk-btn";
    var dark = function () {
      return (root.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
    };
    var label = function () { btn.textContent = dark() ? "Day Mode" : "Night Mode"; };
    try {
      var saved = localStorage.getItem("toolkit-theme");
      if (saved === "dark" || saved === "light") root.setAttribute("data-theme", saved);
    } catch (e) {}
    label();
    btn.addEventListener("click", function () {
      var next = dark() ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("toolkit-theme", next); } catch (e) {}
      label();
    });
    bar.appendChild(btn);
  }
  host.insertBefore(bar, host.firstChild);
  var h1 = host.querySelector("h1");
  if (h1) h1.insertAdjacentHTML("beforeend", '<svg class="tk-paw" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g fill="currentColor"><circle cx="12" cy="29" r="6.5"/><circle cx="24" cy="14.5" r="7"/><circle cx="40" cy="14.5" r="7"/><circle cx="52" cy="29" r="6.5"/><path d="M32 29c-9 0-17 7-17 15 0 5.5 3.5 8 7.5 8 3.5 0 5.5-2.5 9.5-2.5s6 2.5 9.5 2.5c4 0 7.5-2.5 7.5-8 0-8-8-15-17-15z"/></g></svg>');
})();

// The one confirmation pop-up: "Are You Sure?", what will be lost, Cancel (preselected) and the action.
function toolkitAsk(what, action) {
  return new Promise(function (done) {
    var box = document.createElement("dialog");
    box.innerHTML = '<form method="dialog" class="dlg-form"><h2>Are You Sure?</h2><p></p><div class="dlg-actions"><button value="" autofocus>Cancel</button><button value="yes" class="danger"></button></div></form>';
    box.querySelector("p").textContent = what;
    box.querySelector(".danger").textContent = action;
    box.addEventListener("close", function () { box.remove(); done(box.returnValue === "yes"); });
    document.body.appendChild(box);
    box.showModal();
  });
}
