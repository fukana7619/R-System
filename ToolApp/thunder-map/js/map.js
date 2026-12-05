// Leaflet地図と推定距離の円を管理する
window.ThunderMap = (() => {
  let map, userMarker, circles = [], currentLocation = null;
  const defaultCenter = [36.2048, 138.2529]; // GPS取得前の仮表示位置（日本の概略中心）
  function init() {
    map = L.map("map", { zoomControl: true }).setView(defaultCenter, 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
  }
  function setLocation(lat, lng) {
    currentLocation = { lat, lng };
    if (userMarker) userMarker.setLatLng([lat, lng]);
    else userMarker = L.circleMarker([lat, lng], {
      radius: 7, color: "#d9f0ff", weight: 2, fillColor: "#2498ff", fillOpacity: 1
    }).addTo(map).bindTooltip("測定地点");
    map.setView([lat, lng], 11);
  }
  function getLocation() { return currentLocation; }
  function clearCircles() {
    circles.forEach(c => map.removeLayer(c.layer));
    circles = [];
  }
  function drawHistory(items, mode, selectedId) {
    clearCircles();
    const visible = mode === "single" ? items.filter(x => x.id === selectedId) : items;
    visible.forEach((item, index) => {
      if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng) || !Number.isFinite(item.distanceMeters)) return;
      const layer = L.circle([item.lat, item.lng], {
        radius: item.distanceMeters,
        color: mode === "single" ? "#ffdb62" : (index % 2 ? "#55b8ff" : "#f7c948"),
        weight: 2, fillColor: mode === "single" ? "#f7c948" : (index % 2 ? "#55b8ff" : "#f7c948"),
        fillOpacity: 0.10
      }).addTo(map);
      layer.bindPopup(`<b>${item.distanceKm.toFixed(2)} km</b><br>${new Date(item.createdAt).toLocaleString("ja-JP")}`);
      circles.push({ layer });
    });
    if (mode === "single" && visible[0]) {
      map.fitBounds(L.circle([visible[0].lat, visible[0].lng], { radius: visible[0].distanceMeters }).getBounds(), { padding: [30, 30], maxZoom: 13 });
    } else if (mode === "all" && circles.length) {
      const group = L.featureGroup(circles.map(c => c.layer));
      map.fitBounds(group.getBounds(), { padding: [30, 30], maxZoom: 12 });
    } else if (currentLocation) {
      map.setView([currentLocation.lat, currentLocation.lng], 11);
    }
  }
  function focusCurrent() {
    if (currentLocation) map.setView([currentLocation.lat, currentLocation.lng], 13);
  }
  init();
  return { setLocation, getLocation, drawHistory, focusCurrent };
})();
