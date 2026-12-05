(() => {
  const $ = id => document.getElementById(id);
  let mode = "all", selectedId = null, flashTimestamp = null, currentSeconds = 0;
  let history = ThunderStorage.getAll();

  function setGpsStatus(ok, text) {
    $("gpsDot").classList.toggle("active", ok);
    $("gpsStatus").textContent = text;
  }
  function getPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("このブラウザは位置情報に対応していません"));
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        err => reject(new Error(err.code === 1 ? "位置情報の使用が許可されていません" : "現在地を取得できませんでした")),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
      );
    });
  }
  async function updateLocation() {
    setGpsStatus(false, "GPS取得中…");
    try {
      const pos = await getPosition();
      ThunderMap.setLocation(pos.lat, pos.lng);
      setGpsStatus(true, "GPS取得済み");
      return pos;
    } catch (err) {
      setGpsStatus(false, "GPS未取得");
      $("measureMessage").textContent = err.message;
      throw err;
    }
  }
  function renderHistory() {
    $("historyCount").textContent = `${history.length}件`;
    $("clearHistoryBtn").disabled = history.length === 0;
    const select = $("historySelect");
    select.innerHTML = "";
    if (!history.length) {
      select.add(new Option("履歴はありません", ""));
      select.disabled = true;
      $("historyList").innerHTML = '<p class="empty-state">まだ測定履歴がありません。</p>';
      selectedId = null;
    } else {
      select.disabled = mode !== "single";
      history.forEach((item, i) => select.add(new Option(`${new Date(item.createdAt).toLocaleString("ja-JP")} / ${item.distanceKm.toFixed(2)} km`, item.id)));
      if (!selectedId || !history.some(x => x.id === selectedId)) selectedId = history[0].id;
      select.value = selectedId;
      $("historyList").innerHTML = history.map(item => `
        <div class="history-item">
          <div><strong>${new Date(item.createdAt).toLocaleString("ja-JP")}</strong><small>${item.seconds.toFixed(1)}秒・${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}</small></div>
          <span class="history-distance">${item.distanceKm.toFixed(2)} km</span>
        </div>`).join("");
    }
    document.querySelectorAll(".segment").forEach(btn => btn.classList.toggle("active", btn.dataset.mode === mode));
    ThunderMap.drawHistory(history, mode, selectedId);
  }
  function resetMeasurement() {
    $("flashBtn").disabled = false;
    $("thunderBtn").disabled = true;
    $("cancelBtn").disabled = true;
    $("elapsedValue").textContent = "--.- 秒";
  }
  $("locateBtn").addEventListener("click", async () => {
    try { await updateLocation(); ThunderMap.focusCurrent(); }
    catch (err) { alert(err.message); }
  });
  $("flashBtn").addEventListener("click", async () => {
    try {
      const pos = ThunderMap.getLocation() || await updateLocation();
      // 光った瞬間に時刻と測定地点を記録
      window.measurementPosition = pos;
      flashTimestamp = ThunderMeasurement.start(seconds => {
        currentSeconds = seconds;
        $("elapsedValue").textContent = `${seconds.toFixed(1)} 秒`;
      });
      $("measureMessage").textContent = "雷鳴が聞こえたら「鳴った！」を押してください";
      $("distanceValue").textContent = "--";
      $("flashBtn").disabled = true;
      $("thunderBtn").disabled = false;
      $("cancelBtn").disabled = false;
    } catch (err) { alert(err.message); }
  });
  $("thunderBtn").addEventListener("click", () => {
    const result = ThunderMeasurement.finish();
    if (!result) return;
    const pos = window.measurementPosition;
    if (!pos) { $("measureMessage").textContent = "測定地点がありません。もう一度測定してください。"; resetMeasurement(); return; }
    const item = {
      id: (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`),
      createdAt: new Date().toISOString(), lat: pos.lat, lng: pos.lng,
      seconds: result.seconds, distanceMeters: result.distanceMeters, distanceKm: result.distanceKm
    };
    history = ThunderStorage.save(item);
    selectedId = item.id;
    $("distanceValue").textContent = result.distanceKm.toFixed(2);
    $("measureMessage").textContent = `光ってから ${result.seconds.toFixed(1)} 秒後に雷鳴を記録`;
    $("elapsedValue").textContent = `${result.seconds.toFixed(1)} 秒`;
    resetMeasurement();
    renderHistory();
    $("measureMessage").textContent = `光ってから ${result.seconds.toFixed(1)} 秒後に雷鳴を記録`;
  });
  $("cancelBtn").addEventListener("click", () => {
    ThunderMeasurement.cancel();
    $("measureMessage").textContent = "計測をキャンセルしました";
    resetMeasurement();
  });
  document.querySelectorAll(".segment").forEach(btn => btn.addEventListener("click", () => {
    mode = btn.dataset.mode;
    renderHistory();
  }));
  $("historySelect").addEventListener("change", e => {
    selectedId = e.target.value;
    ThunderMap.drawHistory(history, mode, selectedId);
  });
  $("clearHistoryBtn").addEventListener("click", () => {
    if (!confirm("測定履歴をすべて削除しますか？")) return;
    ThunderStorage.removeAll();
    history = [];
    renderHistory();
    $("distanceValue").textContent = "--";
    $("measureMessage").textContent = "履歴を削除しました";
  });
  renderHistory();
  // 起動時は地図を表示。位置情報はボタン操作で許可を求める。
})();
