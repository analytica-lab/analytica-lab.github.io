/*
 * Analytica: phone and app behaviour shared by every page.
 * - lets the site be installed on a phone and opened offline
 * - slides the header away while reading, back on scroll up
 * - labels report table cells so they read as cards on a phone
 * - keeps the current section link in view in the header
 * Copyright (c) 2026 Analytica Medical Research Consultancy.
 */
(function () {
  "use strict";
  var root = document.documentElement;
  var path = location.pathname;
  var inAudit = /\/audit\/?/.test(path);
  var base = inAudit || /\/finder\/?/.test(path) ? "../" : "./";

  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true || /AnalyticaApp/.test(navigator.userAgent);
  if (standalone) root.classList.add("is-app");

  /* Offline copy of the site. The Audit page keeps its own copy. */
  if ("serviceWorker" in navigator && location.protocol === "https:" && !inAudit) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(base + "sw.js", { scope: base }).catch(function () {});
    });
  }

  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  ready(function () {
    /* Header that slides away while reading */
    var header = document.querySelector("header.site-header") || document.querySelector("body > header");
    if (header) {
      var phone = window.matchMedia("(max-width: 820px)");
      var lastY = window.scrollY, ticking = false;
      var onScroll = function () {
        ticking = false;
        var y = window.scrollY;
        var away = header.classList.contains("is-away");
        if (!phone.matches || y < header.offsetHeight + 40 || header.contains(document.activeElement)) {
          if (away) header.classList.remove("is-away");
        } else if (y > lastY + 6 && !away) {
          header.classList.add("is-away");
        } else if (y < lastY - 6 && away) {
          header.classList.remove("is-away");
        }
        lastY = y;
      };
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
      }, { passive: true });
      header.addEventListener("focusin", function () { header.classList.remove("is-away"); });
      phone.addEventListener && phone.addEventListener("change", onScroll);
    }

    /* Table cells carry their column name, so a phone can show each row as a card */
    var label = function (table) {
      var heads = table.querySelectorAll("thead th");
      if (!heads.length) return;
      var names = Array.prototype.map.call(heads, function (th) { return (th.innerText || th.textContent || "").trim(); });
      Array.prototype.forEach.call(table.querySelectorAll("tbody tr"), function (tr) {
        var i = 0;
        Array.prototype.forEach.call(tr.children, function (td) {
          var span = parseInt(td.getAttribute("colspan") || "1", 10);
          if (span === 1 && names[i]) {
            if (td.getAttribute("data-label") !== names[i]) td.setAttribute("data-label", names[i]);
          }
          i += span;
        });
      });
    };
    var labelAll = function () {
      Array.prototype.forEach.call(document.querySelectorAll("table.findings-table, table.change-table"), label);
    };
    var pending = false;
    var schedule = function () {
      if (pending) return;
      pending = true;
      requestAnimationFrame(function () { pending = false; labelAll(); });
    };
    labelAll();
    if (document.querySelector("table.findings-table, #cleanPreviewBox")) {
      new MutationObserver(function (list) {
        for (var k = 0; k < list.length; k++) {
          var t = list[k].target;
          if (t.nodeType === 1 && t.hasAttribute && t.hasAttribute("data-label") && list[k].type === "attributes") continue;
          schedule();
          return;
        }
      }).observe(document.body, { childList: true, subtree: true });
      new MutationObserver(schedule).observe(root, { attributes: true, attributeFilter: ["lang", "dir", "class"] });
    }

    /* Keep the current link of the tool header in view */
    var nav = document.querySelector("header.site-header nav.main-nav");
    if (nav) {
      var keep = function () {
        var cur = nav.querySelector('a[aria-current="true"]');
        if (!cur || nav.scrollWidth <= nav.clientWidth) return;
        var n = nav.getBoundingClientRect(), c = cur.getBoundingClientRect();
        if (c.left < n.left + 8 || c.right > n.right - 8) {
          nav.scrollBy({ left: (c.left + c.width / 2) - (n.left + n.width / 2), behavior: "smooth" });
        }
      };
      new MutationObserver(keep).observe(nav, { subtree: true, attributes: true, attributeFilter: ["aria-current", "class"] });
      keep();
    }
  });
})();
