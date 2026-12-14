# SIGNAL ZERO — Social Impact Research and SDG Mapping

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation  
**Prepared:** 12 December 2026 | **Status:** Initial research; technical claims subject to final build verification  
**Implementation baseline:** Read-only repository audit at commit `7d68209` and initial player experience.

## 1. Executive summary

SIGNAL ZERO — Beyond the Last Tower is a browser-based 3D drone exploration game that uses a fictional disaster-affected mountainous region to illustrate the importance of restoring communications. The player discovers isolated sites and deploys communication relays while managing finite battery and equipment. The intended social benefit is awareness of disaster connectivity, infrastructure resilience and resource-aware decision-making. The game is not an operational emergency-response system.

## 2. Real-world problem

Disasters can interrupt telecommunications through damage to infrastructure, power loss and disrupted transmission routes. Loss of connectivity makes it harder for affected residents and responders to exchange information and coordinate recovery. The International Telecommunication Union (ITU) operates a Disaster Connectivity Map with partners to identify outages and help prioritize restoration resources [1]. The GSMA Humanitarian Connectivity Charter also recognizes temporary network access as a useful contribution by mobile operators during emergencies [2].

Mountainous terrain adds a meaningful design challenge because obstacles can interfere with radio line of sight. SIGNAL ZERO models this through simplified terrain-aware links, rather than a calibrated radio propagation model.

## 3. Real-world case studies

| Case | Documented response | Relevance to SIGNAL ZERO |
|---|---|---|
| Wayanad landslides, Kerala, 2024 | India's Department of Telecommunications reported that major operators restored and augmented service, including 4G coverage in Chooralmala and Mundakkai, to support residents and rescue workers [3]. | A locally relevant example of communication restoration after a disaster in a hilly region. |
| Tripura floods, August 2024 | The Government of India reported restoration of over 94% of the telecom network in flood-affected areas through coordinated operator and government efforts [4]. | Illustrates that restoration can be tracked and that coordination is central to recovery. |
| Hurricane Beryl, July 2024 | ITU supplied satellite phones and other satellite connectivity equipment to affected Caribbean countries [5]. | Illustrates why temporary alternative communication channels can be useful when infrastructure is disrupted. |

These are real-world analogues, not evidence that our fictional game is a reconstruction of these events or that drones were responsible for those restoration efforts.

## 4. Proposed educational contribution

| Current gameplay mechanic (baseline audit) | Intended learning outcome |
|---|---|
| Exploring a mountainous map and discovering three sites | Recognize that isolated communities may be hard to locate and reconnect. |
| Proximity-based scanning | Understand the value of searching for affected sites; scanning is simulated, not actual RF detection. |
| Terrain-aware relay placement and connectivity back to base | Understand how interconnected infrastructure and placement choices affect coverage. |
| Finite battery and five relays | Experience resource constraints and trade-offs during response planning. |
| Rule-based AURA guidance | Explore how decision-support systems can assist while leaving control with the player. |

Primary intended audience: students, casual players and people interested in disaster preparedness or technology. These are proposed audiences, not a verified user study.

## 5. United Nations Sustainable Development Goals

| SDG / target | Relationship to the game |
|---|---|
| SDG 9 — Industry, Innovation and Infrastructure; target 9.1 [6] | Primary thematic alignment: reliable and resilient infrastructure, illustrated through restoring simulated communication links. |
| SDG 11 — Sustainable Cities and Communities; target 11.5, especially indicator 11.5.3 [7] | Secondary alignment: disaster-related disruptions to critical infrastructure and basic services. |
| SDG 11, target 11.b [7] | Supporting thematic alignment: disaster resilience and risk-management awareness. |

The alignment is educational and conceptual. No direct contribution to official SDG indicators, reduction in casualties, or measurable community benefit is claimed.

## 6. Evidence of scale

The UN's Goal 11 reporting states that during 2015–2024, disasters damaged or destroyed an average of 91,847 critical infrastructure units annually and disrupted more than 1.5 million basic services each year [7]. These figures cover infrastructure and services broadly; they are not counts of telecommunications towers or outages.

## 7. Suggested impact evaluation (not yet performed)

- Ask players before and after a mission why restoring communication matters during disasters.
- Ask players to identify why a relay might fail to connect (range, terrain, or lack of a route to base).
- Record mission completion, connected sites, relay use, battery remaining and feedback where available; do not claim telemetry features that are not implemented.
- Collect voluntary, anonymous feedback about clarity, engagement and perceived learning. Report the actual sample size and results, if this is carried out.

Mission outcomes measure in-game performance, not real-world humanitarian impact. No learning improvement has yet been established by this research.

## 8. Competition-ready positioning

SIGNAL ZERO turns the often-overlooked problem of disaster communication failure into a playable challenge. Instead of rewarding combat, it rewards restoring connections between isolated communities and a base through exploration, strategic relay placement and limited-resource management. It is designed to encourage awareness of the infrastructure that supports emergency response.

Avoid claiming real rescue capability, real distress signal detection, verified learning outcomes, or live machine learning/OpenVINO acceleration until supported by the final implementation and evidence. The current AURA gameplay guidance is rule-based; the separate vision and OpenVINO research work requires additional verification.

## 9. References

Accessed 12 December 2026. The following official institutional sources support the problem framing and SDG alignment.

1. International Telecommunication Union, [Disaster Connectivity Map](https://www.itu.int/en/ITU-D/Emergency-Telecommunications/Pages/Disaster-Connectivity-Map.aspx).
2. GSMA, [Humanitarian Connectivity Charter](https://www.gsma.com/solutions-and-impact/connectivity-for-good/mobile-for-development/mobile-for-humanitarian-innovation/humanitarian-connectivity-charter/).
3. Press Information Bureau, Government of India, [Telecom connectivity restoration in landslide-affected Wayanad](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2040497&lang=2&reg=3), 2024.
4. Press Information Bureau, Government of India, [Restoration of telecom services in flood-hit Tripura](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2048789&lang=2&reg=48), 25 August 2024.
5. International Telecommunication Union, [ITU Disaster Response](https://www.itu.int/en/itu-d/emergency-telecommunications/pages/response.aspx), Hurricane Beryl response, July 2024.
6. United Nations, [Sustainable Development Goal 9](https://sdgs.un.org/goals/goal9); [target 9.1 indicator metadata](https://unstats.un.org/sdgs/metadata?Target=9.1).
7. United Nations, [Sustainable Development Goal 11](https://sdgs.un.org/goals/goal11); [target 11.5 indicator metadata](https://unstats.un.org/sdgs/metadata?Goal=11&Target=11.5).
