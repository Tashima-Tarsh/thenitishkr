const WINDOW_MS = 48 * 60 * 60 * 1000;
function isRecentPublication(published, now = Date.now()) {
  const time = Date.parse(published);
  return Number.isFinite(time) && time >= now - WINDOW_MS && time <= now;
}
module.exports = { isRecentPublication };
