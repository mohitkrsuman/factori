(function () {
  var params = new URLSearchParams(window.location.search);
  var banner = document.getElementById("sale-banner");
  if (!banner) return;
  var message = params.get("banner");
  banner.innerHTML = message;
})();
