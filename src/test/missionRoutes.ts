// Authored test routes in X/Z metres. The production mission never consumes these fixtures.
export const RIDGE_RELAY = [-14, 48] as const
export const HILLSIDE_RELAY = [-40, -24] as const
export const EXPANDED_MISSION_ROUTES = [
  { name: 'four-relay route', sites: [[2, -40], [24, -24], HILLSIDE_RELAY, RIDGE_RELAY] },
  { name: 'five-relay alternative', sites: [[-26, -36], [18, -26], [-42, -18], [-18, 46], [12, 80]] },
  { name: 'shifted four-relay route', sites: [[2, -38], [24, -24], [-40, -22], [-12, 48]] },
] as const

// Scan positions on the approaches leave room to search without flying over each exact beacon.
export const APPROACH_SCANS = [[56, -39], [-52, -22], [14, 73]] as const
