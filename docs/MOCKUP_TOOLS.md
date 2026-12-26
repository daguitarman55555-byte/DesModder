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
- Two plugins start hooks that need `python3`, which this computer does not have under that name. They fail at each
  command and do nothing. Waiting for all hooks took up to 49 minutes in that session, which includes the hook of graphify, which works.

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

Nothing was installed, and no setting was changed.
