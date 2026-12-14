import { mkdirSync, writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { generatePilot } from '../src/training-data'

const started = performance.now()
const result = generatePilot(20261211, 100, 3)
const elapsedMs = performance.now() - started
const { examples: _examples, ...pilotSummary } = result
const utilities = result.examples.map(example => example.outcome.utility).sort((a, b) => a - b)
const percentile = (p: number) => utilities.length ? utilities[Math.min(utilities.length - 1, Math.floor((utilities.length - 1) * p))] : null
const byScenario = new Map<string, typeof result.examples>()
for (const example of result.examples) byScenario.set(example.scenarioId, [...(byScenario.get(example.scenarioId) ?? []), example])
const disagreements = [...byScenario.entries()].filter(([, examples]) => examples.length > 0 && examples.reduce((best, row) => row.outcome.utility > best.outcome.utility ? row : best).candidate !== examples[0].candidate)
const materiallyDifferent = disagreements.filter(([, examples]) => {
  const heuristic = examples[0], best = examples.reduce((row, candidate) => candidate.outcome.utility > row.outcome.utility ? candidate : row)
  return best.outcome.newlyConnectedKnownVillages > heuristic.outcome.newlyConnectedKnownVillages
    || best.outcome.knownObjectivesComplete !== heuristic.outcome.knownObjectivesComplete
    || best.outcome.relaysConsumed < heuristic.outcome.relaysConsumed
    || heuristic.outcome.estimatedBatteryConsumed - best.outcome.estimatedBatteryConsumed >= .5
})
const outcomeCounts = result.examples.reduce<Record<string, number>>((counts, row) => { const key = `connected=${row.outcome.newlyConnectedKnownVillages},complete=${row.outcome.knownObjectivesComplete}`; counts[key] = (counts[key] ?? 0) + 1; return counts }, {})
const splitCounts = result.examples.reduce<Record<string, number>>((counts, row) => { counts[row.split] = (counts[row.split] ?? 0) + 1; return counts }, {})
const report = { ...pilotSummary, candidateExamples: result.examples.length, splitCounts, outcomeUtility: { min: percentile(0), median: percentile(.5), p95: percentile(.95), max: percentile(1) }, outcomeCounts, distinctTopCandidateDisagreements: disagreements.length, meaningfulOutcomeDisagreements: materiallyDifferent.length, disagreementExamples: materiallyDifferent.slice(0, 5).map(([scenarioId, rows]) => ({ scenarioId, heuristicTop: rows[0], simulatedBest: rows.reduce((best, row) => row.outcome.utility > best.outcome.utility ? row : best) })), datasetGenerationMs: Number(elapsedMs.toFixed(2)) }
mkdirSync('data', { recursive: true })
writeFileSync('data/sz-02c2-pilot.json', `${JSON.stringify({ seed: 20261211, lookaheadRelays: 3, examples: result.examples }, null, 2)}\n`)
writeFileSync('data/sz-02c2-report.json', `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify(report, null, 2))
