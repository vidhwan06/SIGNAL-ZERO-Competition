# SIGNAL ZERO — Competition Requirements and Compliance

**Event:** Game for Good 2026 | **Track:** 3 — Humanity XP: Open Innovation  
**Prepared:** 12 December 2026 | **Status:** Initial review; organizer clarifications pending  
**Technical evidence baseline:** OpenCode read-only report at commit `7d68209`; not a final build audit.

## 1. Confirmed from the supplied event material

| Item | Requirement / detail |
|---|---|
| Organizer | Department of Artificial Intelligence and Data Science, CMRIT; Intel branding and coordination |
| Event purpose | AI-powered games addressing real-world challenges and creating positive impact |
| Track 3 | Original game addressing a significant societal challenge of the team's choice |
| Submission | 15 December 2026, 12 PM (IST assumed from Bengaluru event context) |
| Finalists | 16 December 2026; 7 PM per supplied text announcement |
| Finale | 17 December 2026 at Intel office |
| Mandatory platform | Intel-powered Windows PCs for all development, testing and final demonstration; poster gives Intel Core Ultra or later as an example. macOS and non-Intel platforms are not permitted. |
| Registration | https://forms.gle/B2FeUPsQvNJdqwiUA |
| Showcase themes | On-device AI, privacy and security, battery efficiency, high performance; no separate compulsory implementation or metric specified in the poster. |

## 2. Compliance assessment

| Requirement | Current assessment | Evidence / next action |
|---|---|---|
| Significant societal challenge | Concept aligned | Disaster communication outages and isolated communities; support with credible research. |
| Original game | Proposed alignment; originality not established | Compare similar games and review reused assets/code and licenses. |
| AI-powered gameplay | Partial evidence; eligibility not established | AURA uses deterministic advisory logic in the baseline audit. Vision training and OpenVINO scripts exist; live learned-model inference and measured results were not verified. Confirm organizer definition and demonstrate meaningful AI contribution. |
| Intel Windows development/testing/demo | Pending team verification | Record CPU, OS, and device usage for each teammate; confirm accepted CPU generations and external/cloud tools. |
| Intel technology showcase | Pending final evidence | Validate actual local inference on eligible hardware, if implemented; collect reproducible measurements and screenshots. OpenVINO, NPU use and specific metrics are not explicitly mandated in the supplied material. |
| Submission deadline | Confirmed from poster | Internal target: evening of 14 December; confirm submission portal and upload requirements. |
| Final build and deliverables | Pending | Verify final playable build, report, video, source access and other organizer-specified materials. |

## 3. Organizer clarifications required

- Are earlier Intel Core i5/i7 Windows PCs eligible, or is Core Ultra required? Are discrete GPUs permitted?
- Is on-device trained-model inference mandatory? Does deterministic AI guidance qualify? Is Intel OpenVINO, NPU use or another Intel SDK compulsory?
- Are remote AI coding assistants, cloud training, pretrained models and AI-generated code/assets allowed under the development-platform and originality rules?
- What is the submission portal and required deliverables (repository, playable build or URL, report, PPT, video)? What formats, access permissions, file sizes and time limits apply?
- Are browser-based 3D games permitted? Must the game work offline? Is internet available at the finale?
- What are the official judging criteria/weights, presentation and demo durations, eligibility/team-size rules, and rules on prior work and third-party assets/licenses?

## 4. Internal competition strategy (not official scoring criteria)

1. Prioritize a stable, complete communication-restoration gameplay loop.
2. Show a meaningful AI contribution with honest separation between deterministic guidance and learned inference.
3. Document actual Intel hardware and local inference evidence, if implemented. Do not claim acceleration, battery savings or privacy benefits without appropriate evidence.
4. Demonstrate social impact as an educational/awareness-building game, not a validated emergency-response solution.
5. Document originality, third-party licenses, reproducible tests and the final demo flow.

## 5. Submission readiness checklist

- [ ] Confirm team eligibility, registration and selected track.
- [ ] Confirm hardware rules and all teammate device compliance.
- [ ] Confirm AI/Intel requirements and allowed external tooling.
- [ ] Confirm submission portal, format, mandatory deliverables and limits.
- [ ] Confirm judging criteria and presentation/demo timing.
- [ ] Verify originality and third-party asset/code/model licensing.
- [ ] Test final game on eligible Windows/Intel hardware.
- [ ] Validate any AI/OpenVINO claims with actual results on named hardware.
- [ ] Prepare report, presentation, demo video and repository/build links as required.
- [ ] Check access permissions and test submission links.
- [ ] Submit before 15 December, 12 PM and retain confirmation.

## 6. Sources and limitations

- User-supplied Game for Good 2026 poster, shared 12 December 2026.
- User-supplied event announcement (includes 7 PM finalist announcement time).
- Registration link above; inaccessible during browsing verification on 12 December. No additional event-specific public rulebook was located.
- User-supplied OpenCode technical audit at commit `7d68209`; static analysis only. Development is ongoing. The user reported playing the current game, but no detailed test record or verified ML benchmark was supplied.

This report must be updated after receiving organizer responses and reviewing the final build. No game source code, dependencies or configuration changes are required for this research document.
