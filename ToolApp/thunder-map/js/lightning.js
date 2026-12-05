// 光った時刻・雷鳴時刻から距離を推定する
window.ThunderMeasurement = (() => {
  let flashAt = null, intervalId = null;
  const SPEED_OF_SOUND = 340; // m/s の概算値
  function start(onTick) {
    flashAt = performance.now();
    stopTimer();
    intervalId = setInterval(() => onTick((performance.now() - flashAt) / 1000), 100);
    return Date.now();
  }
  function finish() {
    if (flashAt === null) return null;
    const seconds = (performance.now() - flashAt) / 1000;
    stopTimer();
    flashAt = null;
    return { seconds, distanceMeters: seconds * SPEED_OF_SOUND, distanceKm: seconds * SPEED_OF_SOUND / 1000 };
  }
  function cancel() { stopTimer(); flashAt = null; }
  function stopTimer() { if (intervalId) clearInterval(intervalId); intervalId = null; }
  return { start, finish, cancel };
})();
