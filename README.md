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

## Change the words

| What | Where |
|---|---|
| Jobs, projects, skills, contact | `index.html` |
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
- `tools/extract_finance.py` and `tools/extract_library.py` rebuild `data/` from the project files.

## Check it

```
npm test
```

Handy switches while testing: `?hour=8` (see another greeting), `?freeze=2.5` (stop the opening at a moment),
`?nogl` (see the version without 3D).

## Credits

Typeface: [Anek Latin](https://github.com/EkType/Anek) by Ek Type, SIL Open Font License (`assets/fonts/OFL.txt`).
