// 測定履歴をブラウザ内に保存する
window.ThunderStorage = (() => {
  const KEY = "thunder-map-history-v1";
  function getAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]"); }
    catch { return []; }
  }
  function save(item) {
    const items = getAll();
    items.unshift(item);
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, 200)));
    return items;
  }
  function removeAll() { localStorage.removeItem(KEY); }
  return { getAll, save, removeAll };
})();
