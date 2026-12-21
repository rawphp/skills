# Other tools by stage

The line names these tools at the stage that needs them; it does not hand the video to them. Open the named skill only for its own piece (a thumbnail, an intro animation, a fact check), then carry on with the line.

| Stage | Tools |
|---|---|
| Brief and scope | `superpowers:brainstorming`; `grilling` or `devils-advocate-loop` to stress-test before any credits are spent |
| Source research and facts | `deep-research` (fact-check ledger); `pdf` for source PDFs; `read-the-damn-docs` before relying on a provider feature (ElevenLabs models and languages); `youtube-transcript` and `podcast-extract` when the source is existing media; `last30days` for what people are saying |
| Script | `script-studio` (long-form, 3+ min); `ideate` or `creative-collision` for jokes and angles in volume; `unslop` for captions and on-screen copy |
| Storyboard and look | `visual-plan` to show a storyboard for approval; `design-directions` to choose a visual style |
| Voice and music | ElevenLabs through the engine (`tts.py`, `sfx.py`). Music: `references/script-writing.md` (Music), or the beds the house preset names |
| Graphics and motion | `artcraft`: vectorcraft (title cards, thumbnails, diagrams, vector charts), effectcraft (animated intro and outro, lower-thirds, title animation, Lottie), photocraft (cut-outs, crops, platform resizes), lightcraft (grade a photo set); `graphic-designer` (infographic cards); `dataviz` before any chart card |
| Edit an existing recording | `artcraft` (filmcraft: trim, join intro, main and outro, SRT or VTT captions, transcribe, export), and its cross-app "Promo or YouTube video" pipeline in `references/jobs.md` |
| Review | `gate.py` and the second pass (stage 6); `fable-review` on the script and one finished cut; `devils-advocate-loop` when money, safety or legal claims are on screen |
| Package and publish | `presets/publish/` (stage 7: YouTube or Watchalong); `browser-harness` to drive YouTube Studio in the user's signed-in Chrome; `youtube-transcript` to read the published captions back |
| Repurpose | `youtube-to-social`, `content-engine`, `save-idea` |
| Run hygiene | `launch-subagent` before any parallel agents; `stay-within-limits` for long voice or render runs; `quick-recap`; `session-capture` at the end |

## When this skill is not the engine

| Job | Where |
|---|---|
| AI-generated footage, avatars or talking heads (HeyGen, Synthesia, Veo, Sora, Runway, Kling), Remotion, Hyperframes, a 15–60 s avatar script | No installed skill; out of scope |
| The long-form YouTube clips format with face-cam and 3D bridges | `clips-explainer-video` |
| Cutting an existing recording | `artcraft` (filmcraft) |

## The craft apps

The craft apps (vectorcraft, effectcraft, photocraft, lightcraft, filmcraft) run on a separate host. Open the `artcraft` skill: it holds the host, the folders, the brand kit and each app's reference under `references/apps/`.

## Gaps

No tool covers translation review. For a non-English voice-over, have a native speaker check the script before voicing, and round-trip every clip through speech-to-text before the render.
