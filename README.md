# Scope Spread

Paste one vague client request. Scope Spread marks each point **Confirmed**, **Unclear** or **Missing** with the exact phrase behind it, shows the possible readings of every gap and how many hours apart they are, builds a brief only from confirmed facts, and gives you a short list of multiple-choice questions for the client, the costliest gap first.

Built by team OnePeace for the CodeAtScale 2026 hackathon (HackWithPune), final round, for the BriefReady problem statement.

## Try it

1. Open the live app and tap a sample, or paste a request.
2. Check the project type (it is detected; change it if wrong).
3. Read the review: every point shows its pointer (for example `s2 w8-12` = sentence 2, words 8 to 12) and its quote.
4. Open an Unclear or Missing point to see its readings and hours. Use **Client told me** to settle it with a note.
5. Copy the brief (Markdown) and the questions (plain text).

## How it works

```
request ─► A Segment ─► B Read (rules) ─► C Resolve ─► D Gaps ─► E Spread + rank ─► Brief template
           Intl.Segmenter  effort-table      quote cut by    untouched rows   low/high hours,     reads Confirmed
           sentences,      patterns return   pointer from    = Missing        questions ordered   points only
           words, offsets  pointers only     the original                     by hours removed
```

- **Pointer quotes.** Rules return a pointer (sentence, first word, last word). Code cuts the quote from the original text, so a quote is always an exact slice of what the client wrote. Bad pointers are dropped.
- **Effort table.** For each project type (online store, website, mobile app) a table lists the decisions that change effort, each with readings and hour ranges (`src/engine/effortTables.ts`). A row the request does not touch is Missing, so the same request always gives the same gaps.
- **Vague words.** A reviewed list (`src/engine/vague.ts`) catches words like "nothing too fancy", "flexible", "next month". A quote containing one stays Unclear.
- **Scope spread.** Setup hours plus every row's low and high reading. The review screen shows the table that adds up to the total.
- **Questions.** Ordered by hours removed (highest reading minus lowest). Budget and launch date are always in the first five.
- **Brief.** Filled only from Confirmed points and "client told me" notes. Everything else reads "To be confirmed".

Hour ranges are the team's own starting estimates for one freelancer, not measured data.

## Named improvements

1. **Client answer link**: not built yet. Questions copy as lettered options the client can answer in chat ("1A, 2B").
2. **Hindi and Hinglish requests**: not built yet.
3. **Personal effort table and rupee range**: first part shipped. Enter your hourly rate and the spread also shows in rupees; the rate stays in this browser. Editing the hours per row is not built yet.

## Privacy

Everything runs in the browser. The request is never sent to a server. The draft is kept in this browser's local storage until you press Clear.

## Run locally

```bash
npm install
npm run dev      # local app
npm test         # engine tests (Vitest)
npm run build    # type-check and production build
```

## Stack

React 19, Vite, TypeScript, Vitest. Static site on Vercel. No database, no login, no external API.

## Disclosure

We used AI coding assistants while planning and building this project. Every part was reviewed and tested by the team. Open-source libraries are used under their licences.
