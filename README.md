# somanatz.github.io

Portfolio of Somanath Reddy. Plain HTML, CSS and JavaScript: no framework, no build step, no paid services.

## Preview on your computer

```
python tools/serve.py
```

Then open http://localhost:4173. (Opening `index.html` by double-clicking will not work, because browsers block
JavaScript modules on `file://` pages.)

## Publish on GitHub Pages (free)

The repository must be public and named exactly `somanatz.github.io`.

```
git init -b main
git add .
git commit -m "New portfolio"
gh repo create Somanatz/somanatz.github.io --public --source . --push
```

Then on GitHub: **Settings > Pages > Build and deployment > Deploy from a branch**, choose `main` and `/ (root)`, save.
The site is live at https://somanatz.github.io/ a minute or two later. After that, every push to `main` updates it.

## Links to send with applications

Each link opens the page already marked up for that job:

| Applying for | Link |
|---|---|
| Data analyst | https://somanatz.github.io/?for=data-analyst |
| Data engineer | https://somanatz.github.io/?for=data-engineer |
| AI data auditor | https://somanatz.github.io/?for=ai-data-auditor |
| AI developer | https://somanatz.github.io/?for=ai-developer |
| AI tester | https://somanatz.github.io/?for=ai-tester |
| Cyber security | https://somanatz.github.io/?for=cyber-security |

## How it plays

Each dark scene starts as a print on the white page, grows to fill the screen as you scroll, then settles back beside
its facts. From the career section on, the lights stay down until the end. `Motion off` in the top bar (or the
reduced-motion setting on a visitor's device) turns all of it into a plain, flat page.

## From my GitHub

Every repository is a film tin that rolls in over the page and opens. The reel inside is as thick as the repository has
commits. To add or change one, edit its `<li data-tin ...>` in `index.html`:

| Attribute | What it does |
|---|---|
| `data-label` | the name on the label, `\n` starts a new line |
| `data-tools`, `data-dates`, `data-commits` | the small print, and the size of the reel. Keep the sentence in the text the same |
| `data-paint` | the colour of the tin as red, green, blue and roughness, each from 0 to 1 |

Phones, `Motion off` and browsers without 3D show a list with a still picture of each tin from `assets/tins/`, so a new
tin needs a picture there too, named after its id (`tin-stepwise` uses `stepwise.webp`). `node --test` checks that.

## The presenter and the tour

When someone arrives, a 3D version of me walks in, waves and follows their cursor. `Play my intro` starts a tour: black
bars close in, he talks through the whole site, and the page moves by itself in time with his words. Scrolling, clicking
or pressing a key pauses it; `Continue the tour` picks it up again.

He is drawn by [three.js](https://threejs.org) entirely from code, with no model files:

| File | What it holds |
|---|---|
| `js/lib/body.js` | his shape: head, hair, shirt, hands and shoes as curves, with proportions taken from my photo |
| `js/scenes/presenter.js` | skin, cloth, hair and light; eyes, brows, beard and mouth are drawn by the shader, and anything finer than a pixel fades out before it can turn into grain |
| `js/lib/rig.js`, `js/lib/actor.js` | the skeleton, looking around, talking and every gesture |
| `js/lib/steps.js` | his feet: each one stays planted where it lands until it is lifted, so he never slides |
| `js/lib/plan.js` | the tour: where he stands, which gesture goes with which word, where the page is at each moment |
| `js/lib/looks.js` | the light on him in each scene |
| `data/tour.json`, `assets/voice/tour.mp3` | the recording, with word times and mouth shapes |

The voice is AI, and he says so. It was made with VoxCPM2 from a description, so it is nobody's real voice. To change what
he says, edit `tools/voice/script.py` and follow the steps at the top of `tools/voice/assemble.py`; the timing, captions
and lips rebuild themselves. Gestures are tied to words, so `npm test` or `node --test` tells you if one lost its word.

## Sound

Always off when the page opens. Nothing is downloaded until someone presses `Play with sound` on the picture or
`Sound off` in the top bar. After that it stays on while they look around, and through a reload in the same tab
(browsers hold it back until their first click or key).

| Move | Sound |
|---|---|
| The greeting | a pen line, a camera shutter as the eye opens, letters riffling in, the picture laid down |
| Diving through the eye | a heartbeat that quickens, then a rush of air |
| Pictures and headings swinging up | a sheet of heavy paper, then laid flat |
| A picture filling the screen, and closing | a deep whoosh out, a shorter one back |
| Flying through a name | air passing on both sides |
| AI Finance | rain, wind over the roofs, thunder just after the flash, cars going by, wooden blocks as the chart forms |
| SHL Recommender | a swish for the search, ten cards dealt one by one, a pen striking out each miss |
| FaceLock | a scanner hum that rises with the light, five taps for the five points, then a dial, a vault and a thud |
| Quizify | a film projector, the curtain, three lamps, a murmuring audience that hushes, applause or a dull knock |
| From my GitHub | a tin rumbling as fast as it rolls, its lid popping off and pressed back on |
| Career | a film reel rewinding, faster when you scroll faster, and a rush of air at every new year |
| Credits and the end | the projector again, the eye closing, one last heartbeat |
| Clicks, sliders, marks | a key press, clicks that rise with the slider, a pen, a rubber stamp on the review |

On the white page there are faint birds by day and crickets by night. A quiet chord changes with each place.

All of it is in `js/core/sound.js`. `VOLUME` sets everything together. `LEVEL` above it is the mix: halve a number to make
that one sound quieter, or set it to 0 to drop it. To swap a sound, replace the file of the same name in `assets/audio/`. To remove sound completely,
delete the three `data-sound-toggle` buttons in `index.html`. While he talks, everything else plays at under half volume.

## Change the words

| What | Where |
|---|---|
| Jobs, projects, skills, contact | `index.html` |
| GitHub repositories and the notes behind each project | `index.html` |
| Role pitches and proof | `js/lib/roles.js` |
| Greetings by time of day | `js/lib/greeting.js` |
| Quiz questions | `js/sections/film-stage.js` |
| Be the reviewer | `js/sections/review.js` |
| Resume file | replace `assets/Somanath-Reddy-Resume.pdf` |

A new job goes at the top of the list in the Experience section of `index.html`. Set `data-from` and `data-to`
as `YYYY-MM`, or `data-to="now"` for the current job, and the fly-back places it at the right distance. When you leave a
job, change its `now` to the month you left.

To underline a phrase for a role, wrap it in `<span data-m="analyst engineer auditor developer tester security">`
and keep only the roles it supports.

## What is real

- **AI Finance**: the 1,000 towers are the 1,000 payments in the project's dataset, and the sliders run the project's own trained network (2,497 weights).
- **SHL Recommender**: 518 catalogue entries placed by the same language model the project uses, with its real top ten for each search.
- **From my GitHub**: commit counts, dates and results come from the repositories themselves (checked 31 December 2026).
- `tools/extract_finance.py` and `tools/extract_library.py` rebuild `data/` from the project files.

## Check it

```
npm test
```

Handy switches while testing: `?hour=8` (see another greeting), `?freeze=2.5` (stop the opening at a moment),
`?nogl` (see the version without 3D).

## Credits

The presenter is drawn with [three.js](https://github.com/mrdoob/three.js) r169 (MIT licence, included in `js/vendor/`).

Sound effects were rendered with [earshot](https://github.com/Leonxlnx/earshot) from public-domain recordings and are free to use.


Typeface: [Anek Latin](https://github.com/EkType/Anek) by Ek Type, SIL Open Font License (`assets/fonts/OFL.txt`).
