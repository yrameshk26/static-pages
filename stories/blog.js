(function () {
  var status = document.getElementById("share-status");
  var canonical = document.querySelector('link[rel="canonical"]');
  var pageUrl = canonical ? canonical.href : location.href;
  var ticket = 0;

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

  function itineraryText() {
    var list = document.getElementById("day-list");
    var title = document.querySelector("h1");
    var lines = [];
    if (title) lines.push(title.textContent.replace(/\s+/g, " ").trim());
    lines.push(pageUrl);
    lines.push("");
    if (!list) return lines.join("\n");
    var items = list.querySelectorAll("li");
    for (var i = 0; i < items.length; i++) {
      lines.push(items[i].innerText.replace(/\s+/g, " ").trim());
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
})();
