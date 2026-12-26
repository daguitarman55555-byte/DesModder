# Which tools really help here (2026-12-25)

GPT suggested Ruflo, RTK and Context Mode. Before choosing, the longest session of this project was measured:
2,981 steps, from its own log.

## Where the tokens go

| What                                        | Tokens | Weight, in input tokens\* |
| ------------------------------------------- | ------ | ------------------------- |
| Reading the conversation again at each step | 775 M  | 77 M                      |
| Storing it                                  | 26 M   | 52 M                      |
| Writing answers and code                    | 6.3 M  | 31 M                      |

\* Read again counts a tenth, stored for an hour twice, written five times. That is a price list, not a measurement.

- A step carries 270,000 tokens in the middle case. **So what is in every step matters more than how long one answer of a tool is.**
- A session starts at 107,000 to 116,000 tokens before any work when all connectors and plugins are on, and at 82,000 to
  85,000 with fewer: about 30,000 tokens in each step for tools this project never uses.
- Of what commands print, 84 % is source code that was asked for, 9 % is checks and 3 % is searches. 57 % of the text of
  longer lines had been printed before, often because the conversation had been summed up in between.
- Two plugins started hooks that need `python3`, which this computer did not have under that name. They failed at each
  command and did nothing. Waiting for all hooks took up to 49 minutes in that session, which includes the hook of graphify, which works.

## What follows

| Tool                                                 | For this project    | Why                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Turning off connectors and plugins that are not used | **First**           | about 30,000 tokens less in every step, and nothing to install                                                                                                                                                         |
| `docs/mockups/check-all.mjs`, new                    | **Yes**             | all 59 checks with one command; prints failures only; runs what failed again by itself. Its first full run (315 s) found teeth of the differential 1 mm inside each other, which the older list of checks had left out |
| `docs/mockups/code.cjs`, new                         | **Yes, small gain** | shows a function by its name, also inside `.html`, with the TypeScript the project has                                                                                                                                 |
| graphify, already here                               | Keep                | finds where something is                                                                                                                                                                                               |
| A new session for a new task                         | **Yes**             | after a summary a step still starts at some 175,000 tokens, a new session at some 115,000                                                                                                                              |
| The TypeScript language server plugin                | Perhaps, for `src/` | types and uses across files; it is not known to read scripts inside `.html`, where much of the builder is. Not tried                                                                                                   |
| ast-grep outline                                     | Not now             | does what `code.cjs map` does, for more languages. Not tried                                                                                                                                                           |
| Summing up earlier (a window of 250,000)             | No                  | reckoned, not tried: steps get a fifth lighter, but there are about 2.5 times as many summaries, and each stores all again                                                                                             |
| RTK, Context Mode                                    | No                  | they shorten what commands print; here that is mostly code that is needed as it is                                                                                                                                     |
| Ruflo                                                | No                  | adds its own text to every step, which is what costs most here                                                                                                                                                         |

`code.cjs` was tried on 60 functions that had really been looked up. It printed 90,000 characters where the search
had printed 96,000: 6 % less. In 25 of the 60 the search had cut the function off, so that it had to be read again;
this one never does. A map of the builder's page is 4 kB instead of 173 kB.

## The second round, after GPT's review

### Settings, for this project only (`.claude/settings.local.json`, not in git)

- `agentforce-adlc` (Salesforce), `adobe-for-creativity` and `airtable` are off. The last two were not signed in.
- All claude.ai connectors are off here (`disableClaudeAiConnectors`), and stay on everywhere else.
- `ai-plugins` (Endor Labs) stays on. `python3` now exists, a copy of the Python 3.12 that was there. All four hooks were
  run by hand and answer: a new package, a changed package list, a wrong `endorctl` call, a question about findings.
  **That is advice, not scanning.** Scanning needs the program `endorctl` and an Endor account; `endorctl` is not installed.
- Settings are read when a session starts. What this saves can be read off the first step of the next one; it is not measured yet.

### `check-all.mjs`

GPT was right on both counts. A word that fits no check now ends with 2 and runs nothing. A check that is right only the second
time is counted as unsteady, apart from right and wrong, and ends with 3. Everything printed is kept in `docs/mockups/.checks/`,
with a history: `--unsteady` says which checks waver, and how often.

### `code.cjs`

- An index of 1,001 files is kept on disk. Making it takes 3.7 s, using it 0.3 s, and only files that changed are read again.
- `deps` prints a function and the first line of each thing of ours that it uses. `callers` lists what uses a name, `find` where it is.
  They go by name and by which file can see which, not by types, so a common word can still bring in a stranger.
- A fault was found and mended: plain `.ts` files were read as if `<T>` opened a tag, and one function then seemed 877 lines long.

Four fresh helpers got the same five questions about the code, two with grep, sed and graphify, two with `code.cjs`. From their own logs,
the middle of two each:

|                                      | Before  | With `code.cjs` |       |
| ------------------------------------ | ------- | --------------- | ----- |
| Right answers                        | 5 of 5  | 5 of 5          |       |
| Text the tools gave back, characters | 19,965  | 13,263          | −34 % |
| Written by the helper, tokens        | 1,320   | 942             | −29 % |
| Added to the conversation, tokens    | 25,930  | 22,789          | −12 % |
| Stored in the cache, tokens          | 104,054 | 100,994         | −3 %  |
| Read from the cache, tokens          | 176,966 | 175,713         | −1 %  |
| All, weighted as above (stored 1.25) | 154,400 | 148,500         | −4 %  |
| Time, while the checks ran as well   | 50 s    | 36 s            | −27 % |

Two each is few. The last lines change little because 78,000 tokens are there before the first word: again, what is carried
in every step is what counts.

### The programs themselves

The same work before and after, on one computer, with a clock that ticks alike for both:

| What                                           | Before       | After    |
| ---------------------------------------------- | ------------ | -------- |
| A picture of a chain of explosions, the middle | 16.6–20.2 ms | 8–10 ms  |
| A picture of a gate made of transistors        | 79 ms        | 72 ms    |
| A picture of the computer that runs a hoist    | 107 ms       | 96–99 ms |
| Longest pause for sound, cart in a bowl        | 171–243 ms   | 3–6 ms   |
| Longest pause for sound, gear train            | 79–87 ms     | 3–5 ms   |

- The circuits are given far more work here than on the page, which stops when its time for a picture is up. There the gain is
  that a simulated computer runs that much faster.
- 87 of 89 examples end with the same digits, to the last bit. The other two, the cart in a bowl and what breaks when it falls, also
  differ from themselves in the old version: other threads work in them. So does "Four ways to make power" in some runs.
- The pause for sound was the tones of each new shape, worked out while the picture waited. Another thread does it now, and what
  has been struck goes first. The first hit of a new shape is heard a moment later, and lost if that takes over 0.6 s.
  The tones are the same; their loudness differs by 2 parts in 10¹⁴.
- The field between magnets does less work, but the example with magnets is no faster in a way that can be measured.

## The third round: speed, sound and visuals (2026-12-26)

"Before" is commit b34e8d07, frozen in a folder of its own. Both ran in turns (before, after, after, before) on one computer
that did nothing else, in a page of 1280 × 720.

### The page as it runs, with its own clock

| Scene, what a picture costs       | Before: middle / 95 %                  | After: middle / 95 %    |
| --------------------------------- | -------------------------------------- | ----------------------- |
| A gate made of transistors        | 3.5 / 5.3 ms                           | 3.0 / 4.3 ms            |
| Computer that runs a hoist        | 6.5 / 10.0 ms                          | 5.2 / 8.3 ms            |
| Cart in a bowl                    | 5.7 / 8.3 ms                           | 4.9 / 7.0 ms            |
| A walking machine                 | 5.2 / 7.7 ms                           | 5.2 / 8.3 ms            |
| 3D workshop, turning, 1280 × 720  | 5.9 / 6.7 ms                           | 6.3 / 6.6 ms            |
| 3D workshop, turning, 1920 × 1080 | 11.8 / 12.4 ms                         | 13.8 / 14.4 ms          |
| 3D workshop, nothing changing     | 0.055 ms, and the graphics card's work | under 0.01 ms, and none |

The first four run at 60 pictures a second in real time, before and after. The walking machine is no faster. The workshop does
more for each picture (the dark where things meet, a line round what is chosen) and so costs up to 2 ms more while it turns.

### The same work with far more steps than a page takes

With a clock that ticks alike for both, a board of parts takes 3,072 steps for one picture:

| Scene                      | Before  | After   |
| -------------------------- | ------- | ------- |
| A gate made of transistors | 49.1 ms | 11.5 ms |
| Computer that runs a hoist | 84.7 ms | 28.5 ms |

A board that has run for a while is written out as one straight line of sums, in the same order as before: hence the same digits.

### Small things, in batches of 100 ms and more, 20 of them

| What                                     | Aim      | Before                | After            |
| ---------------------------------------- | -------- | --------------------- | ---------------- |
| Acceleration of a pendulum               | < 250 ns | 38 ns, 95 %: 50       | 42 ns, 95 %: 49  |
| Looking up the tones of a known shape    | < 500 ns | 1,269 ns, 95 %: 1,434 | 31 ns, 95 %: 33  |
| Five sounds at once, 95 %                | < 500 µs | 310 µs                | 270 µs           |
| A picture in which nothing changed, 95 % | < 250 µs | 215 µs, drawn anew    | 1.6 µs, left out |
| Sound of the cart, 95 %                  | < 1 ms   | 0.50 ms               | 0.50 ms          |

The pendulum was that fast already and is not changed; the difference is noise. Nothing here is a thousand times faster but
the steps that are no longer taken.

### What came later is heard, and only then

- The first blow on a new shape used to be silent until its tones were known. Now the push itself sounds in the next block of
  audio, and the tones join it at the point they would have reached, in step with the wave it should have been (off by 3.5·10⁻¹³).
- Tones asked for in one scene could sound in the next. They cannot any more: `check-late.cjs`.

### What the visuals show, and what each rests on

| What                                        | Where             | What it rests on                                                                      |
| ------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------- |
| A ring where two things strike              | builder           | a contact the engine found; only where the point is known                             |
| A ripple where something enters still water | builder           | where the body's way cut the surface; none for worked-out water                       |
| Go along with it (Show)                     | builder           | moves the window only, never the sheet                                                |
| Pictures left out while all stands still    | builder, workshop | anything touched, moved or changed draws again at once                                |
| Cut open, across x, y or z                  | workshop          | the real solids; what is cut away cannot be picked                                    |
| Only the chosen                             | workshop          | the others go faint                                                                   |
| A line round what is chosen                 | workshop          | the part's own outline                                                                |
| Dark where things meet                      | workshop          | the depth of the picture itself, so nothing is painted under a part that is not there |
| Where a pin, face or gear would go          | workshop          | the same search that then makes it jump                                               |

Rings and ripples are off where the system asks for less motion. `check-marks.cjs` looks after all of this.

### The same digits

87 of 89 examples end with the same digits, to the last bit. The other two are the cart in a bowl and what breaks when it falls. The
cart was run ten times with each version: where two runs end at the same time, all their digits are the same, whichever
version they are from. Only how far a run gets differs, as that hangs on when other threads answer. What breaks when it falls
has not been looked into as far. "Balloons of six gases" ends at slightly different times too, by itself and in both versions.

### Not reached, or not done

- A thousand times faster: no whole scene is. The largest gain in one is 4.3 times, in the test that asks for far more steps
  than the page does.
- `check-circuit-equations.cjs` is now and then wrong about "Four ways to make power", 2 of 80 times before and 4 of 80 after:
  it compares by share, and one current passes through nothing.
- The time between a blow and the loudspeaker is the computer's own, 88 ms here, on top of the next block of audio.
- No clips of before and after with sound were made.
