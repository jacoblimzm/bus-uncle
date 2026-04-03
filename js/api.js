/**
 * api.js — External data fetching
 *
 * fetchStops()       → { stopId: [lng, lat, desc, road], ... }
 * fetchArrivals(id)  → array of formatted service objects
 */

const Api = (() => {
  const STOPS_URL    = 'https://data.busrouter.sg/v1/stops.min.json';
  const ARRIVALS_URL = 'https://arrivelah2.busrouter.sg/';

  let stopsCache = null;

  async function fetchStops() {
    if (stopsCache) return stopsCache;
    const res = await fetch(STOPS_URL);
    if (!res.ok) throw new Error(`Failed to load stops (${res.status})`);
    stopsCache = await res.json();
    return stopsCache;
  }

  async function fetchArrivals(stopId) {
    const res = await fetch(`${ARRIVALS_URL}?id=${encodeURIComponent(stopId)}`);
    if (!res.ok) throw new Error(`Failed to load arrivals (${res.status})`);
    const data = await res.json();
    return (data.services || []).map(formatService);
  }

  function formatService(svc) {
    return {
      no:   svc.no,
      next:  formatArrival(svc.next),
      next2: formatArrival(svc.subsequent || svc.next2),
      next3: formatArrival(svc.next3),
    };
  }

  function formatArrival(arrival) {
    if (!arrival || arrival.duration_ms == null) {
      return { label: '——', cls: 'is-empty', load: null, type: null, wab: false, estimated: false };
    }
    const mins      = Math.round(arrival.duration_ms / 60000);
    const estimated = arrival.monitored === 0;
    const label     = mins <= 0 ? 'Arr' : `${mins}`;
    const cls       = mins <= 0 ? 'is-arriving' : '';
    return {
      label, cls,
      load:      arrival.load  || null,
      type:      arrival.type  || null,   // 'SD', 'DD', 'BD'
      wab:       arrival.feature === 'WAB',
      estimated,
    };
  }

  return { fetchStops, fetchArrivals };
})();
