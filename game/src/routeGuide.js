// The route: the line the courier rides, station by station, until the loop starts
// again. One job only: turn distance travelled into a station number, a station name and
// a progress bar the HUD and the route map draw. Nothing here knows about the screen.

import { STATIONS, STATION_LENGTH } from './config.js';

export function createRouteGuide() {
  const state = {
    /** The station the courier is riding toward, 1-based. */
    station: 1,
    /** How many full loops of the line have been finished. */
    loop: 1,
    /** 0..1 progress toward the next station. */
    progress: 0,
    /** The station just reached, for the arrival banner; 0 when none. */
    arrived: 0,
  };

  function nameOf(station) {
    return STATIONS[(station - 1) % STATIONS.length];
  }

  function update(distance) {
    const reached = Math.floor(distance / STATION_LENGTH) + 1;
    state.arrived = reached > state.station ? reached : 0;
    state.station = reached;
    state.loop = Math.floor((reached - 1) / STATIONS.length) + 1;
    state.progress = (distance % STATION_LENGTH) / STATION_LENGTH;
  }

  function reset() {
    state.station = 1;
    state.loop = 1;
    state.progress = 0;
    state.arrived = 0;
  }

  return {
    state,
    nameOf,
    update,
    reset,
    /** The six stations of one loop, with the one being ridden toward marked. */
    line() {
      return STATIONS.map((name, index) => {
        const number = (state.loop - 1) * STATIONS.length + index + 1;
        return { name, number, passed: number < state.station, current: number === state.station };
      });
    },
  };
}
