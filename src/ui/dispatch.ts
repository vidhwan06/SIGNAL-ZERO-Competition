import { MISSION, type MissionState, type Vec3 } from '../mission'
import { horizontalDistance, type Waypoint } from './guidance'

const reports: Record<string, { damage: string; linked: string }> = {
  kelagur: {
    damage: 'A landslide blocks the road to Kelagur. Crews need another way in.',
    linked: 'Crews can now share a route around the slide.',
  },
  'relay-site-04': {
    damage: 'The hillside mast is down. Repair crews need a backup channel.',
    linked: 'Repair crews can reach base while the mast is down.',
  },
  'ridge-outpost': {
    damage: 'Floodwater cut the ford. Ridge Outpost needs a way to request supplies.',
    linked: 'The outpost can now request supplies by boat.',
  },
}

const approachCalls: Record<string, string> = {
  'Northwest hillside': 'Closing on the hillside search area. Scan for a distress call at the marker.',
  'Northeast valley': 'Near the valley bend. A radio scan can reach beyond the visible rooftops.',
  'Southern ridge': 'Approaching the ridge search area. Hold altitude and scan at the marker.',
}

function remainingLinks(count: number) {
  return count === 1 ? '1 settlement still offline.' : `${count} settlements still offline.`
}

/** One dispatch at a time. Only the public search area is available before discovery. */
export class DispatchLog {
  private previous: MissionState | null = null
  private approached = new Set<string>()
  private message = ''
  private expires = 0
  private lastRelay = -Infinity
  private lowReported = false
  private criticalReported = false
  private emptyInventory = false
  private lastProgress = 0
  private progressReminderSent = false
  private holdUntil = 0
  private approach = ''

  private announce(text: string, now: number, approach = '', hold = false) {
    this.message = text
    this.approach = approach
    this.expires = now + 6
    this.holdUntil = hold ? now + 3 : now
    return text
  }

  private markProgress(now: number) {
    this.lastProgress = now
    this.progressReminderSent = false
  }

  update(mission: MissionState, position: Vec3, waypoint: Waypoint | null) {
    if (mission.status !== 'active') return ''
    const last = this.previous
    const now = mission.elapsed
    this.previous = mission
    if (!last) {
      this.lastProgress = now
      return this.announce('Operation Lifeline. Three settlements are off the radio. Base needs their reports to route relief crews.', now)
    }
    // Do not name an unscanned site. The total number of outages is public in the briefing.
    const remaining = MISSION.villages.length - mission.villages.filter(v => v.discovered && v.connected).length
    if (mission.relayInventory > 0) this.emptyInventory = false

    if (last.villages !== mission.villages) {
      const known = mission.villages.filter(v => v.discovered)
      const found = known.find(v => !last.villages.some(old => old.discovered && old.id === v.id))
      const restored = known.filter(v => v.connected && !last.villages.some(old => old.connected && old.id === v.id))
      if (found) {
        this.markProgress(now)
        const report = reports[found.id]?.damage ?? 'Distress signal located.'
        return this.announce(found.connected ? `${report} Base can now respond. ${remainingLinks(remaining)}` : report, now, '', true)
      }
      if (restored.length) {
        this.markProgress(now)
        if (restored.length > 1) return this.announce(`${restored.length} settlements linked. ${remainingLinks(remaining)}`, now, '', true)
        const site = restored[0]
        return this.announce(`${site.name} linked. ${reports[site.id]?.linked ?? 'Base can now receive requests for aid.'} ${remainingLinks(remaining)}`, now, '', true)
      }
      if (known.some(v => !v.connected && last.villages.some(old => old.id === v.id && old.connected))) {
        this.markProgress(now)
        return this.announce(`Emergency link lost. ${remainingLinks(remaining)} Reconnect the interrupted route to base.`, now, '', true)
      }
    }

    if (now >= this.holdUntil && mission.battery <= MISSION.criticalBattery && !this.criticalReported) {
      this.criticalReported = this.lowReported = true
      return this.announce(`Critical battery. ${remainingLinks(remaining)} Save charge for the next scan or link.`, now, '', true)
    }
    if (now >= this.holdUntil && mission.battery <= MISSION.lowBattery && !this.lowReported) {
      this.lowReported = true
      return this.announce(`Low battery. ${remainingLinks(remaining)} Cruise without boost to save charge for scans and relays.`, now, '', true)
    }
    if (now >= this.holdUntil && mission.relayInventory === 0 && !this.emptyInventory) {
      this.emptyInventory = true
      const isolated = mission.relays.some(relay => !mission.reachable.includes(relay.id))
      return this.announce(isolated
        ? `No spare relays. ${remainingLinks(remaining)} Recover an isolated unit.`
        : `No spare relays. ${remainingLinks(remaining)} Check which links depend on a relay before recovering it.`, now, '', true)
    }
    if (last.relays !== mission.relays && now >= this.holdUntil) {
      if (this.approach || now - this.lastRelay < 4) this.message = ''
      const relay = mission.relays[mission.relays.length - 1]
      if (mission.totalDeployments > last.totalDeployments && relay && now - this.lastRelay >= 4) {
        this.lastRelay = now
        return this.announce(mission.reachable.includes(relay.id)
          ? 'Relay online. Check the next link before committing another unit.'
          : 'Relay isolated. Recover it or bridge the gap to base.', now)
      }
    }

    const nearSearch = waypoint?.kind === 'search' && horizontalDistance(position, waypoint.position) <= waypoint.radius + 10
    if (now >= this.expires || (this.approach && (last.scans !== mission.scans || !nearSearch || waypoint.label !== this.approach))) {
      this.message = ''
      this.approach = ''
    }
    // A fast first flight can reach the search area before the launch call expires.
    const firstApproach = !this.approached.size && !this.lowReported && !mission.scans && !mission.totalDeployments
    if (nearSearch && !this.approached.has(waypoint.label) && now - this.lastRelay >= 4 && (!this.message || firstApproach)) {
      this.approached.add(waypoint.label)
      return this.announce(approachCalls[waypoint.label] ?? 'Near the search area. Scan at the marker.', now, waypoint.label)
    }
    if (!this.message && !this.progressReminderSent && now - this.lastProgress >= 45
      && mission.battery > MISSION.lowBattery && mission.relayInventory > 0) {
      this.progressReminderSent = true
      return this.announce(`${remainingLinks(remaining)} Crews still need radio contact to report blocked routes and request supplies.`, now)
    }
    return this.message
  }
}
