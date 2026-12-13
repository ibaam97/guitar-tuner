# Guitar Tuner

A guitar tuner for iOS and Android, built with React Native, TypeScript and Expo (SDK 58, development build / CNG).

- Live microphone PCM → McLeod Pitch Method (`pitchy`) on a rolling 4096-sample window.
- Adjustable clarity gate (default ≥ 0.9) + mic sensitivity, 5-reading median smoothing (no octave averaging).
- Note + cents from `12 · log2(f / A4)`, A4 adjustable 430–450 Hz (default 440).
- Reanimated needle −50…+50 ¢, green within ±5 ¢. Haptic tick when a string comes into tune.
- Guitar, bass, ukulele, violin, viola, cello, mandolin and banjo presets, plus saved custom tunings
  with 4-8 targets. Auto-highlight, tap-to-lock and reference tones work with every string count.
  Chromatic mode works without preset targets.
- Studio, Stage and Paper visual styles, each with Light, Dark or Follow System mode.
  Portrait, thumb-friendly controls and a scrollable layout for smaller screens or larger text.
  Screen stays awake while tuning.
- Mic stream stops whenever the app leaves the foreground and restarts on return.
- Tune, Practice and Progress tabs. Practice has workout-style sessions, learning paths, a routine
  builder, songs and progress tracking, with the microphone checking notes, chords and strum timing
  (see [Practice](#practice)).
- The tuner remains mounted while switching tabs, so Practice shares the tuner's single
  microphone stream rather than opening a second recorder.

## Privacy

The microphone is used to detect pitch while the app is active. Audio is processed on-device and
is never recorded or uploaded. Tuning preferences and custom tunings are saved locally on the
device; no account is required. Practice history, personal bests, routines and your own songs are also
stored only on the device; Settings → *Export practice data* shares them as JSON.

## Audio library choice

**[`react-native-audio-api`](https://docs.swmansion.com/react-native-audio-api/) (Software Mansion), v0.13.**
`expo-audio` / `expo-av` only record to files, so a raw-PCM source was required. Options considered:

| Library | Status (Oct 2026) | Verdict |
| --- | --- | --- |
| `react-native-audio-api` | Released Sep 2026, very active, Expo config plugin | **Chosen** — `AudioRecorder.onAudioReady()` streams mono Float32 PCM at a requested sample rate / buffer size; built-in permission APIs; its `AudioContext`/`OscillatorNode` also powers the reference tone. |
| `react-native-live-audio-stream` | Last release 2021 | Unmaintained; base64 Int16 over the bridge. |
| `@cjblack/expo-audio-stream` | Last release May 2025 | Stale. |
| `@siteed/expo-audio-studio` | Maintained | Heavier, recording/file-oriented. |

## Project layout

```
src/app/                       Expo Router root and Tune / Practice / Progress tabs
app.json                      Expo config (bundle id, portrait, automatic appearance, audio-api plugin, no background audio)
src/
  audio/                      Platform audio (only place that touches native modules)
    AudioSource.ts            AudioSource interface, HOP_SIZE (1024), PREFERRED_SAMPLE_RATE (48 kHz)
    MicAudioSource.ts         AudioRecorder → onAudioReady, serialised start/stop
    SyntheticAudioSource.ts   Tone generator for E2E builds
    sharedAudioSource.ts      One capture source with listeners for Tune and Practice
    metronome.ts              AudioContext click scheduling and visual beat timing
    session.ts                iOS session: playAndRecord + measurement mode (no AGC)
    permissions.ts            check / request / open Settings
    referenceTone.ts          Enveloped triangle-wave single/sequence/chord playback
    tuningPlayback.ts         Pure physical-order note and level-normalized chord schedule
  dsp/                        Pure, unit-tested
    PitchTracker.ts           Rolling window, acquisition/sustain gates, smoothing and silence hold
    RingBuffer.ts, rms.ts, pitch.ts (MPM + gates), smoothing.ts (median), signals.ts (test signals)
  music/                      Pure, unit-tested
    notes.ts                  frequency ↔ note/cents, A4 handling
    tunings.ts                Instrument metadata, built-in presets and target generation
    customTunings.ts          Custom model validation, naming, tension warnings and restoration
    stringMatch.ts            Closest string (log distance) + lock
    reading.ts                Combines the above into a display reading; in-tune haptic trigger
  hooks/useTuner.ts           Wires source → ring buffer → detect → smooth → UI; AppState, keep-awake, haptics
  practice/                   Pure, unit-tested practice logic
    types.ts, validation.ts   DrillSpec union, session/path templates and load-time validation
    presets.ts, paths.ts      Bundled JSON workouts and courses from assets/practice/
    sessionMachine.ts         idle → countdown → active → rest → next block → summary
    usePracticeSession.ts     Wires the shared mic, metronome, pitch/onset/chord matching and results
    noteSequence.ts, chords.ts, strumPattern.ts, tempoLadder.ts  Drill scoring
    progress.ts               Streaks, weekly minutes, personal bests, trends, gates, path state
    progressSchema.ts         Versioned progress schema, migration and per-record restoration
    results.ts, drillKeys.ts  Block results and stable drill keys (e.g. chordChanges:G-C)
    routines.ts, daily.ts     Routine builder model; 10-Minute Daily weakest-drill selection
    songs.ts, fretboardLabels.ts  Song library and note/interval fretboard labels
  state/settingsStore.ts      zustand + AsyncStorage (versioned custom tunings, selection, A4 and detection settings)
  state/progressStore.ts      zustand + AsyncStorage (versioned practice logs, bests, paths, routines, songs)
  components/                 Tuner and practice screens, session runner, SVG fretboard, settings and library
  theme.ts, hooks/useTheme.ts  Studio/Stage/Paper palettes, saved light/dark/system appearance
  e2e/E2EPanel.tsx            Test-only frequency controls (compiled in only with EXPO_PUBLIC_E2E=1)
.maestro/                     Maestro E2E flows
```

### Threading

Audio arrives in 1024-sample hops (~21 ms at 48 kHz, ~23 ms at 44.1 kHz), retaining the full 4096-sample MPM
window and five-reading median. Detection runs on JS; the needle interpolates over 60 ms **on the UI thread**
instead of adding a long spring response. The audio callback writes shared values without synchronously reading
them back from the UI thread. React state only updates when the rounded display values or in-tune state change.
Streaming regression tests check acquisition within 100 ms and a 20-cent change within 150 ms at both sample
rates (audio/pitch pipeline only; capture scheduling and rendering add latency on a physical device).
If profiling on a low-end device ever shows JS-thread pressure, the detection step (`detectPitch`) can be moved into a
dedicated `react-native-worklets` runtime — the `dsp/` and `music/` modules are pure and have no React dependencies.

### Detection options

Tap **Settings → Detection options** (also available in chromatic mode).
Changes apply to the live stream without restarting the microphone and persist across launches:

- **Mic sensitivity:** Low (RMS 0.006), Normal (0.003, default), High (0.001). High detects softer strings
  but may pick up more background sounds; this adjusts the volume gate, not hardware microphone gain.
  The sustain threshold is half the selected acquisition threshold.
- **Minimum pitch clarity:** 80-99% in 1% steps, default 90%. Lowering it accepts less periodic audio but
  increases the risk of incorrect notes or octave jumps. Raising it rejects more noisy readings.
- **Reset detection defaults** restores Normal sensitivity and 90% clarity without changing the tuning,
  A4 reference, chromatic mode or string lock.

Changing either gate clears the old pitch history so a reading accepted under looser settings is not
retained. The existing 4096-sample analysis window, median smoothing and silence hold are unchanged.

### Appearance

Tap **Settings → Appearance** to select:

- **Studio:** calm teal, rounded controls and a clean digital note.
- **Stage:** high-contrast amber accents, squared controls, a bold monospaced note and an animated analog needle.
- **Paper:** warm neutrals and a serif note display.

Every style supports **Light**, **Dark** and **System** (follows the device setting). The default is
Studio with System mode. Choices apply immediately to the tuner, library, editor and permission
screens, including status-bar contrast, and are saved locally without changing tuning or detection
settings. The existing version-2 storage schema accepts these optional fields; older settings
restore with appearance defaults. The green in-tune indicator remains distinct from Stage's amber accents.

Tap the current-tuning card or **Library** to open **Tunings & instruments**. Presets are grouped in the
library instead of crowding the tuner with a horizontal strip. The Instrument/Chromatic segmented
control switches tuning mode. Tap the A4/mic/clarity summary or **Settings** for calibration, detection
and appearance preferences. Library and Settings open sheets over the live tuner without remounting
capture. The bottom controls stay reachable; compact screens and larger text can scroll rather than
clip content, and string targets wrap when they cannot retain usable touch sizes.

Interface icons use the Feather outline set from `@react-native-vector-icons/feather`, with
`expo-font` loading the bundled font locally. Lock, playback, dropdown and microphone icons follow
the active theme rather than using platform emoji. Controls retain their text labels for screen readers.

### Hear a tuning

Tap **Play tuning** beside Your strings/courses to hear each note in physical string/course order
(0.8 seconds per target, one second apart), followed by all targets together for two seconds.
This works with built-ins and custom tunings, including re-entrant ukulele/banjo order, and uses
the current A4 reference. Chord gain is divided across the targets to avoid summing full-volume
voices. These are synthesized triangle-wave reference tones, not instrument recordings.

**Stop** cancels immediately. Changing tuning, A4 or chromatic mode, or leaving the
foreground also cancels playback. Pitch detection is gated while sound plays and for a short
echo-decay tail, then resumes automatically. Long-pressing an individual target still plays just
that note and replaces any current sequence. Reference playback requires a physical iOS device;
the simulator displays an explicit unsupported message rather than starting its unstable audio engine.

### Instruments and custom tunings

Tap the current-tuning card or **Library**. **My tunings** and **Built-in presets** are separate groups.
Filter built-ins by instrument to browse their presets.

- Guitar: the original six presets plus Drop C, Drop C#, Drop B, Full-step down (D Standard), C# Standard, C Standard,
  Double Drop D, Open C, Open E, Open A, and 7-/8-string Standard.
- Bass: 4-, 5- and 6-string Standard.
- Ukulele: High G, Low G and Baritone.
- Violin, viola, cello and mandolin: standard tuning.
- 5-string banjo: Open G, Double C and Sawmill.
- Mandolin uses **four paired courses**, not eight independent targets; tune both strings of each pair
  to its course target. Banjo and high-G ukulele retain physical re-entrant order, not sorted pitch order.

**Create custom tuning** starts with the current targets (six-string guitar by default). Choose an instrument,
4-8 strings/courses, a unique name, and tap each target to choose its note and octave. Each row shows Hz using
your current A4 reference. Changing instrument or count loads standard starting targets, so do that before
editing notes. **Save and use tuning** stores it and selects it. **Copy** duplicates either a built-in or custom
tuning with a unique name; built-ins themselves are read-only. Long-press a custom entry to edit/rename or
delete it. Deleting the selected custom tuning safely selects Standard guitar and releases the string lock.

For **Full-step down (D Standard)**, use **D2 G2 C3 F3 A3 D4** (two semitones below Standard).
Select it under Guitar, or tap its **Copy** button to save an editable version in **My tunings**.

Names are required, case-insensitively unique across built-ins and custom tunings, and limited to 40 characters.
All targets must be valid notes from **B0 to E5**. Physical string order is preserved, allowing re-entrant
custom tunings. A nonblocking warning appears for targets more than three semitones above or below standard
at that position, using the selected instrument as the reference. Atypical counts start from that instrument's
standard positions, extending the last target when necessary. These warnings and range limits are not a
guarantee of safe string tension; use suitable strings and instrument setup.

AsyncStorage is retained because it already works in this Expo development build; no new native dependency
is needed. The version-2 persisted schema stores each custom tuning's ID, name, instrument and **note strings
with octaves**, never cached frequencies. It remembers the selected tuning and migrates version-1 settings
without changing A4, sensitivity or clarity. Targets recalculate whenever A4 changes. Invalid saved entries are
reported in logs and skipped; a missing saved selection falls back to Standard. String locks remain per-session.

Pitch detection now accepts 28-1500 Hz to cover low B0, including A4 calibration and slight detuning.
The 4096-sample window and existing guitar responsiveness are unchanged; low-bass tracking is covered by
MPM octave/range tests at both 44.1 and 48 kHz, though real instrument/microphone performance varies.

## Practice

The Practice tab runs workout-style sessions made of timed blocks. Selecting a built-in workout or a
custom routine in **Browse workouts** returns you to the top of Practice to review the selected
session. Each block is one drill:

| Drill | What the microphone checks |
| --- | --- |
| Timer | Nothing — stretches, free practice, song work |
| Note sequence | Each note's pitch (±50 cents, octave errors miss) and timing against the click |
| Tempo ladder | A note sequence or strum pattern; moves up after clean runs, with "Hold here" |
| Chord check | Which expected pitch classes rang in one strum ("Check string 2 (B)") |
| Chord changes | Clean alternations between two chords per minute, with a tap-to-confirm fallback |
| Strum pattern | Onset timing versus the click: average and spread, missed and extra strums |
| Song slot | Nothing — suggests songs tagged with the block's technique |

- **Paths** (First Chords, Travis Picking, Scales, CAGED, Lead Basics, Fingerstyle Basics) are weeks of
  daily sessions. A week can have a gate such as "30 clean G–C changes per minute" or "100 BPM clean";
  later weeks unlock when it passes, or when you choose *Skip ahead*.
- **Workouts**: Warm-up Pack, Speed Builder and 10-Minute Daily, whose focus block is replaced by your
  weakest recent drill relative to its personal best, plus standalone Ear Training.
- **Practice sound** on note-sequence drills: *Click* keeps the usual metronome, *Notes* plays a
  listen-only demonstration instead of clicks, and *Echo* plays up to four notes, then lets you repeat
  them on clicks before moving to the next phrase. All four Scales weeks include an echo block.
  Guide pitches follow the selected tuning and A4 reference. Only player turns are scored; echo
  personal bests are separate from click practice. Changing sound mode starts fresh block scoring.
  You can save the sound choice in a custom routine. Pause, backgrounding and ending cancel playback.
  On the iOS simulator, cues are visual only and an explicit notice explains that guide audio needs
  a physical device.
- **Routine builder**: create, edit, reorder, duplicate and delete your own routines from any drill type, or
  duplicate any workout as a starting point.
- **Songs**: public-domain melodies (Ode to Joy, Greensleeves, Amazing Grace and others) are playable as
  note-sequence drills. Reference songs store only a title, artist and technique tags — no tabs, chords or
  lyrics. You can add your own songs with an optional link.
- **Progress**: each session is logged with its per-drill results. The summary compares results with last
  time, highlights personal bests and charts the main drill's last 7 sessions. The Progress tab shows the
  streak (days with at least 5 minutes), weekly minutes against your goal and personal-best history.
- **Fretboard**: notes, intervals or both (the setting is saved); CAGED and arpeggio shapes are drawn as rings
  over the scale shape.

All built-in content is data in `assets/practice/*.json`, validated when the app loads, so new courses need no
code. Every preset and bundled song is marked `"reviewed": false` until a guitar teacher has checked it.
Positions are stored as string + fret and note names follow your selected tuning; workouts that assume
standard tuning say so.

### Known limitations

- **Headphones are recommended for the metronome.** Clicks are muted from the mic for a short window, but a
  loud speaker can still bleed into note and strum detection.
- **Noisy rooms** and other instruments cause false onsets and low chord confidence. Chord drills then fall back
  to counting strums and asking you to confirm.
- **Distortion and heavy effects** smear the harmonics that pitch and chord detection rely on; use a clean tone.
- Chord checks compare only against the expected chord(s), so they are not general chord recognition, and
  up- versus down-strokes are not distinguished.
- Timing scores are only as good as the latency calibration; recalibrate after changing audio output.
- Practice data is local to the device. Export it from Settings before reinstalling the app.

## Setup

Requirements: macOS with Xcode (iOS), Android Studio + SDK (Android), **Node ≥ 22.13** (Expo SDK 58), CocoaPods.

```bash
# Node 22 (an .nvmrc is included)
nvm install && nvm use

npm install
npx expo prebuild          # generates ios/ and android/ (CNG — don't hand-edit them)
```

> **This machine:** `/usr/local/bin/{node,git,pod,watchman}` are x86_64 Homebrew binaries and fail with
> "Bad CPU type" (Rosetta isn't installed). Put the arm64 tools first:
> `export PATH="$HOME/.nvm/versions/node/v22.23.3/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"`
> (or install Rosetta / remove the Intel Homebrew in `/usr/local`).

How the project was created, for reference:

```bash
npx create-expo-app@latest guitar-tuner --template blank-typescript
npx expo install react-native-audio-api react-native-reanimated react-native-worklets \
  @react-native-async-storage/async-storage expo-haptics expo-keep-awake expo-dev-client \
  react-native-safe-area-context expo-system-ui expo-device
npm install pitchy zustand
npx expo install -- --save-dev jest-expo jest @types/jest
```

## Run on a physical iPhone

Simulators don't provide reliable microphone input — use a real device for tuning.

1. Connect the iPhone by USB (or same Wi-Fi after first pairing) and unlock it.
   Enable **Settings › Privacy & Security › Developer Mode** (iOS 16+) and restart when prompted.
2. Signing: `open ios/GuitarTuner.xcworkspace` → target **GuitarTuner** → *Signing & Capabilities* →
   tick *Automatically manage signing* and pick your Team (a free Apple ID works). The bundle id is
   `com.ibrahimayodeji.guitartuner`; change it in `app.json` if it's taken, then `npx expo prebuild`.
3. Build & install a development build, then start Metro:
   ```bash
   npx expo run:ios --device        # pick your iPhone from the list
   ```
   With a free Apple ID, trust the certificate on the phone: *Settings › General › VPN & Device Management*.
4. Grant microphone access when prompted. For a standalone build without Metro:
   `npx expo run:ios --device --configuration Release`.

## Run on a physical Android phone

1. Install Android Studio (SDK + platform tools) and set `ANDROID_HOME` (e.g. `~/Library/Android/sdk`)
   with `platform-tools` on `PATH`.
2. On the phone: *Settings › About phone* → tap *Build number* 7× → *Developer options* → enable **USB debugging**.
   Connect by USB and accept the RSA prompt; `adb devices` should list it.
3. ```bash
   npx expo run:android --device    # pick your phone
   ```
   Release build: `npx expo run:android --device --variant release`.

**No local SDK?** Use EAS: `npx eas-cli@latest build --profile development --platform android` (or `ios`),
install the build from the link/QR code, then run `npx expo start --dev-client`.

## Tests

```bash
npm test             # Jest: note math, tunings, string matching, MPM accuracy, octave errors, gates, smoothing
npm run typecheck    # tsc --noEmit
npm run lint         # expo lint
```

The DSP tests synthesise sines, sawtooth/square waves, a harmonic-rich "plucked" low E, a missing-fundamental
spectrum, noise and silence at both 44.1 kHz and 48 kHz. Streaming tests also cover quiet decaying plucks,
acquisition/tuning-change latency, gaps, silence timeout and input sample-rate changes.

## E2E (Maestro, iOS simulator)

E2E builds set `EXPO_PUBLIC_E2E=1`, which swaps the mic for `SyntheticAudioSource` and shows a small panel to
feed a frequency — the full ring-buffer → MPM → median → UI pipeline runs, only the hardware mic is replaced.

```bash
brew install maestro                  # or: curl -fsSL "https://get.maestro.mobile.dev" | bash
npm run e2e:build:ios                 # Release build with EXPO_PUBLIC_E2E=1 installed on the booted simulator
npm run e2e                           # maestro test .maestro
```

If an existing generated iOS project predates the Router, SVG or slider dependencies, sync it before building
with `npx expo prebuild --platform ios`.

Flows: mic-denied recovery UI, all six presets, in-tune / flat / sharp detection (incl. low-E octave check),
string lock, chromatic mode, A4 shift + persistence across relaunch, background/foreground restart.
Additional flows cover detection-option persistence, custom create/edit/rename/duplicate/delete with relaunch
persistence, bass B0 detection, re-entrant ukulele matching and the eight-string layout.
The reference-tone regression flow long-presses strings and checks that simulator playback is rejected with an
explanation, pitch detection continues, and the app remains usable after background/foreground.
Jest additionally checks that native tone scheduling is still enabled on physical iOS and Android devices.

Practice flows cover tab navigation, the warm-up fretboard and session controls (including background pause),
completing a session through to the summary, progress persisting across relaunch, the routine builder,
the Speed Builder tuning warning and derived note, manual timing-offset persistence, synthetic open-chord
recognition, alternating chord-change counts, and tempo-ladder advancement. To run only these flows, use
`maestro test .maestro/*-practice-*.yaml`. Simulator tests do not verify physical microphone capture, audible
clicks, or speaker-to-mic latency.

## Troubleshooting

- **Reference tone on iOS simulator:** playback is intentionally unavailable. Apple's simulator audio service
  can deadlock inside `AURemoteIO::Initialize` during `AudioContext.resume()` and abort the entire app
  (`_ReportRPCTimeout`, `SIGABRT`), before JavaScript can catch an error. The app uses `expo-device` to reject
  playback on iOS simulators before creating the native context and displays a physical-device reminder.
  Failed playback does not clear or mute the current pitch reading. Physical iPhone and Android playback is unchanged.
  Rebuild the native app after installing this update (`npx expo run:ios --device` or `npm run e2e:build:ios`);
  a Metro reload alone cannot add the new `expo-device` native module.
- **Reading disappears while a string rings:** try High mic sensitivity in **Detection options**.
  By default acquisition uses RMS ≥ 0.003 (about -50 dBFS), then an RMS
  sustain gate of 0.0015 (about -56 dBFS) keeps a decaying string tracked. Both still require clarity ≥ 0.9.
  The last valid reading is held for 1.5 seconds across rejected frames; genuine silence then returns to
  "Play a string" without stopping the microphone. Play closer to the mic if the string is still too quiet.
- **Permission denied:** the app shows an *Open Settings* button. On the simulator,
  `xcrun simctl privacy booted reset microphone com.ibrahimayodeji.guitartuner` resets it.
- **Sample rate:** 48 kHz is requested; the actual rate from each buffer is used, so 44.1 kHz devices work too.
- **Low E reads as E3:** shouldn't happen with MPM on a 4096 window; if a particular pickup/mic does, raise
  `clarityThreshold` slightly or enlarge `WINDOW_SIZE` to 8192.
