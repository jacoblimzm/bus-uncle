/**
 * search.js — Stop search and geolocation helpers
 *
 * searchStops(query, stopsData)                       → array of stop objects
 * nearbyStops(lat, lng, stopsData, radiusMetres=500)  → sorted by distance
 * requestGeolocation()                                → Promise<{lat, lng}>
 */

const Search = (() => {

  /**
   * Filter stops by query string matching description or road name.
   * stopsData format: { "83139": [lng, lat, "Desc", "Road"], ... }
   * Returns up to 60 results.
   */
  function searchStops(query, stopsData) {
    if (!query || query.trim().length < 2) return [];
    const q = query.trim().toLowerCase();
    const results = [];

    for (const [id, data] of Object.entries(stopsData)) {
      const desc = (data[2] || '').toLowerCase();
      const road = (data[3] || '').toLowerCase();
      if (desc.includes(q) || road.includes(q) || id.includes(q)) {
        results.push({ id, lng: data[0], lat: data[1], desc: data[2], road: data[3] });
      }
      if (results.length >= 60) break;
    }

    return results;
  }

  /**
   * Find all stops within radiusMetres and sort by distance.
   * Returns up to 20 results.
   */
  function nearbyStops(userLat, userLng, stopsData, radiusMetres = 500) {
    const results = [];

    for (const [id, data] of Object.entries(stopsData)) {
      const stopLat = data[1];
      const stopLng = data[0];
      const dist = haversineMetres(userLat, userLng, stopLat, stopLng);
      if (dist <= radiusMetres) {
        results.push({ id, lng: stopLng, lat: stopLat, desc: data[2], road: data[3], dist });
      }
    }

    results.sort((a, b) => a.dist - b.dist);
    return results.slice(0, 20);
  }

  /** Haversine distance in metres between two lat/lng points */
  function haversineMetres(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function toRad(deg) { return deg * (Math.PI / 180); }

  /** Format metres for display: "<100m" | "123m" | "0.5 km" */
  function formatDist(metres) {
    if (metres < 100) return '<100m';
    if (metres < 1000) return `${Math.round(metres)}m`;
    return `${(metres / 1000).toFixed(1)} km`;
  }

  /**
   * Request the user's current position.
   * Returns Promise<{lat, lng}> or rejects with a descriptive Error.
   */
  function requestGeolocation() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        err => {
          const msgs = {
            1: 'Location access was denied.',
            2: 'Location could not be determined.',
            3: 'Location request timed out.',
          };
          reject(new Error(msgs[err.code] || 'Unknown geolocation error.'));
        },
        { timeout: 8000, maximumAge: 30000 }
      );
    });
  }

  return { searchStops, nearbyStops, formatDist, requestGeolocation };
})();
