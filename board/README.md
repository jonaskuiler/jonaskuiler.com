# Board

The prototype filtering loop for this site. Build many rough, working versions
of one thing, live with a few, kill most, keep the one that feels best.

## The loop

1. **Question, 20:35.** One card with 2 or 3 questions worth trying, drawn from
   `questions.md`. A tap starts a build. No tap, no build.
2. **Build overnight.** 5 to 10 working variants of that one thing. Each lives
   in `site/try/<question>/<nn>/` and is a real page on the Netlify deploy
   preview of the board's draft pull request, in light and dark.
3. **Morning swipe.** One card with every variant in phone frames, light and
   dark, each with its preview link. 2 or 3 survive. The rest are deleted and
   logged in `killed.md` with a one-line reason.
4. **Live with them.** Survivors stay up as preview links for a few days. Notes
   are welcome at any time. Nobody asks questions.
5. **Final pick.** One card. The keeper is applied to the real site and goes
   out as a pull request with `site/try/` removed. It goes live only on merge.

## Rules

- Show it, don't describe it: every option is a picture plus a working link.
- Short captions, one recommended option, picked from a card.
- Draft pull requests only. Nothing is merged automatically.
- Taste questions go through this loop. Must-work things such as forms or
  analytics get a normal spec, then a pull request.
- The copy is Jonas's. Variants change how it is shown, not what it says.

## Files

- `questions.md`: questions worth trying, and what happened to each.
- `killed.md`: every killed variant and why.
- `site/try/`: variants under trial. Never part of a pull request meant to merge.
