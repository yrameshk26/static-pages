(function () {
  var key = "stories-theme";
  var root = document.documentElement;
  var toggle = document.querySelector("[data-theme-toggle]");
  var status = document.getElementById("share-status");
  var canonical = document.querySelector('link[rel="canonical"]');
  var pageUrl = canonical ? canonical.href : location.href;
  var ticket = 0;
  var mapApi = null;

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme, persist) {
    if (theme !== "light" && theme !== "dark") theme = "light";
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme === "dark" ? "only dark" : "only light";
    root.style.backgroundColor = theme === "dark" ? "#11100e" : "#f3efe7";
    if (document.body) document.body.style.backgroundColor = root.style.backgroundColor;
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", theme);
    var chrome = document.querySelector('meta[name="theme-color"]');
    if (chrome) chrome.setAttribute("content", theme === "dark" ? "#11100e" : "#f3efe7");
    if (persist) {
      try { localStorage.setItem(key, theme); } catch (err) {}
    }
    paintToggle();
    if (mapApi) mapApi.setTheme(theme);
  }

  function say(message, id) {
    if (id !== undefined && id !== ticket) return;
    if (status) status.textContent = message;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; });
    }
    return new Promise(function (resolve) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      area.remove();
      resolve(ok);
    });
  }

  function paintToggle() {
    if (!toggle) return;
    var dark = currentTheme() === "dark";
    toggle.setAttribute("aria-pressed", dark ? "true" : "false");
    toggle.textContent = dark ? "Light mode" : "Dark mode";
  }
  paintToggle();
  window.addEventListener("pageshow", function () {
    var stored = null;
    try { stored = localStorage.getItem(key); } catch (err) {}
    if (stored === "light" || stored === "dark") applyTheme(stored, false);
  });
  if (toggle) {
    toggle.addEventListener("click", function () {
      applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
    });
  }

  var navLinks = document.querySelectorAll(".subnav a");
  if (navLinks.length && "IntersectionObserver" in window) {
    var pairs = [];
    for (var i = 0; i < navLinks.length; i++) {
      var id = navLinks[i].getAttribute("href").slice(1);
      var section = document.getElementById(id);
      if (section) pairs.push({ link: navLinks[i], section: section });
    }
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        for (var p = 0; p < pairs.length; p++) {
          if (pairs[p].section === entry.target) pairs[p].link.setAttribute("aria-current", "true");
          else pairs[p].link.removeAttribute("aria-current");
        }
      });
    }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });
    for (var n = 0; n < pairs.length; n++) spy.observe(pairs[n].section);
  }

  function itineraryText() {
    var list = document.getElementById("day-list");
    var title = document.querySelector("h1");
    var lines = [];
    if (title) lines.push(title.textContent.replace(/\s+/g, " ").trim());
    lines.push(pageUrl);
    lines.push("");
    if (!list) return lines.join("\n");
    var items = list.querySelectorAll("li");
    for (var d = 0; d < items.length; d++) {
      lines.push(items[d].innerText.replace(/\s+/g, " ").trim());
    }
    return lines.join("\n");
  }

  var shareButtons = document.querySelectorAll("[data-share]");
  for (var s = 0; s < shareButtons.length; s++) {
    shareButtons[s].addEventListener("click", function (event) {
      var button = event.currentTarget;
      var id = ++ticket;
      var payload = {
        title: document.title,
        text: button.getAttribute("data-share-text") || document.title,
        url: pageUrl
      };
      if (navigator.share) {
        navigator.share(payload).then(function () {
          say("Shared.", id);
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyText(pageUrl).then(function (ok) {
            say(ok ? "Link copied." : "Copy the address from the browser bar.", id);
          });
        });
        return;
      }
      copyText(pageUrl).then(function (ok) {
        say(ok ? "Link copied." : "Copy the address from the browser bar.", id);
      });
    });
  }

  var copyButtons = document.querySelectorAll("[data-copy-itinerary]");
  for (var c = 0; c < copyButtons.length; c++) {
    copyButtons[c].addEventListener("click", function () {
      var id = ++ticket;
      copyText(itineraryText()).then(function (ok) {
        say(ok ? "Itinerary copied." : "Select the day list and copy it.", id);
      });
    });
  }

  var shots = document.querySelectorAll(".shot");
  var dialog = document.querySelector("dialog.lightbox");
  for (var label = 0; label < shots.length; label++) {
    if (!shots[label].getAttribute("aria-label")) {
      shots[label].setAttribute("aria-label", shots[label].getAttribute("data-alt") || "Open photo");
    }
  }
  if (shots.length && dialog) {
    var figImg = dialog.querySelector("img");
    var figCap = dialog.querySelector("figcaption");
    var index = 0;
    function show(i) {
      index = (i + shots.length) % shots.length;
      var shot = shots[index];
      figImg.src = shot.getAttribute("data-full");
      figImg.alt = shot.getAttribute("data-alt") || "";
      figCap.textContent = shot.getAttribute("data-alt") || "";
    }
    for (var g = 0; g < shots.length; g++) {
      shots[g].addEventListener("click", function (event) {
        var buttons = Array.prototype.slice.call(shots);
        show(buttons.indexOf(event.currentTarget));
        if (typeof dialog.showModal === "function") dialog.showModal();
      });
    }
    dialog.querySelector("[data-close]").addEventListener("click", function () { dialog.close(); });
    dialog.querySelector("[data-prev]").addEventListener("click", function () { show(index - 1); });
    dialog.querySelector("[data-next]").addEventListener("click", function () { show(index + 1); });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("keydown", function (event) {
      if (event.key === "ArrowRight") show(index + 1);
      if (event.key === "ArrowLeft") show(index - 1);
    });
    dialog.addEventListener("close", function () { figImg.removeAttribute("src"); });
  }

  var mapEl = document.querySelector("[data-map]");
  if (!mapEl) return;

  function bootMap() {
    if (mapApi || mapEl.getAttribute("data-ready") === "1") return;
    mapEl.setAttribute("data-ready", "1");
    var points = [];
    try { points = JSON.parse(mapEl.getAttribute("data-map")); } catch (err) { return; }
    if (!points.length || typeof L === "undefined") return;
    var map = L.map(mapEl, { scrollWheelZoom: false, attributionControl: true });
    var urls = {
      light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
      dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    };
    var layer = L.tileLayer(urls[currentTheme()], {
      maxZoom: 18,
      subdomains: "abcd",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
    }).addTo(map);
    var latlngs = [];
    for (var m = 0; m < points.length; m++) {
      var ll = [points[m].lat, points[m].lng];
      latlngs.push(ll);
      L.circleMarker(ll, {
        radius: 7,
        color: currentTheme() === "dark" ? "#f4efe6" : "#1c1916",
        weight: 2,
        fillColor: "#c4553a",
        fillOpacity: 1
      }).addTo(map).bindPopup(points[m].name);
    }
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: "#c4553a", weight: 3, opacity: 0.85 }).addTo(map);
      map.fitBounds(latlngs, { padding: [36, 36] });
    } else {
      map.setView(latlngs[0], 11);
    }
    mapApi = {
      setTheme: function (theme) {
        layer.setUrl(urls[theme] || urls.light);
      }
    };
    setTimeout(function () { map.invalidateSize(); }, 60);
  }

  function loadLeaflet(then) {
    if (typeof L !== "undefined") { then(); return; }
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    var script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = then;
    script.onerror = function () {
      var note = mapEl.parentElement && mapEl.parentElement.querySelector(".map-fallback");
      if (note) note.hidden = false;
    };
    document.head.appendChild(script);
  }

  if ("IntersectionObserver" in window) {
    var once = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      once.disconnect();
      loadLeaflet(bootMap);
    }, { rootMargin: "200px" });
    once.observe(mapEl);
  } else {
    loadLeaflet(bootMap);
  }
})();
