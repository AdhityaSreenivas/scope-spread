# Scope Spread

**“Just a simple website” can be 4 hours of work, or 40. Scope Spread tells a freelancer which one it is, before they send a price.**

- **Live app:** https://scope-spread.vercel.app (free, no sign-in)
- **Event:** CodeAtScale 2026 (HackWithPune × We Code Coders), final round, BriefReady problem statement
- **Team:** OnePeace (Adhitya Sreenivas S, team leader; Alshadh S), Jain University

![Scope Spread after reading the sample kurti store request: “This job could take 23–154 hours”, ₹13,800 to ₹92,400 at ₹600 an hour, 6.7× between the smallest and biggest version, 41 hours hanging on one question, and the client’s message highlighted below.](docs/screenshots/02-range.jpg)

## The problem

Freelancers in India often get work through WhatsApp and Instagram, where a request looks like this:

> “Hey! I sell handmade kurtis on Instagram and want a proper online store, nothing too fancy. Around 40 products to start. Customers should be able to pay online. Can you also do something for returns? I need it before the wedding season starts next month. Budget is flexible but not too much. My sister will shoot the product photos.”

“Nothing too fancy” could be a free theme or a custom design. “Something for returns” could be one page or a refunds system. The message never says whether the store runs on a ready store builder or is built from scratch, and that one choice is 41 hours apart. Freelancers have to guess: guess low and they work unpaid hours, guess high and they lose the client.

## Who it is for

First-time and solo freelancers who build websites, online stores and apps, and small studios that get briefs on WhatsApp, Instagram and email.

## What it does

1. **Shows what the client asked for.** Every point is marked *clear*, *vague* or *not mentioned*, with the client’s own words highlighted. Vague words in English, Hinglish and Devanagari are underlined.
2. **Shows the hidden work in hours and rupees.** Each open point lists the ways it could go and the hours each takes, added up into one range at your own rate and pace. You can open the breakdown and type your own hours for any row.
3. **Lets you try an answer** and see the range change, before you ask anyone.
4. **Asks the client** with the costliest questions first, as a WhatsApp message or a tap-to-answer link. The client’s reply link fills the answers in.
5. **Quotes three packages** (Basic, Standard, Complete) built from the real options.
6. **Ends with a record:** a brief with agreed facts only, a deliverables checklist with a “done when” line for each piece, what changed since the first request, and who approved it.

## Try it in two minutes

1. Open https://scope-spread.vercel.app and press **Try the kurti store example**.
2. Read the range (23–154 hours), then open **How the 23–154 hours add up** and type your own hours for one row. **Go back to our starting numbers** undoes it.
3. In **Ask the client**, press **Create question link**, open it in a new tab, tap some answers and press **Send my answers**. Open the reply link: the answers fill in and the range narrows.
4. Open **Quote 3 packages**, then **Brief to share** to see the brief, deliverables, changes and approval.
5. **Your data** in the footer shows what is saved in your browser and deletes it.

## The main flow, in screenshots

All screenshots are from the live app on 2 January 2027, using the built-in kurti store example.

**1. Home page.**
![Home page with the headline “Just a simple website. 4 hours or 40?”, a board of coloured hour blocks, and buttons to try an example or paste a request.](docs/screenshots/01-home.jpg)

**2. How the range adds up, with your own hours.**
![Breakdown table listing setup hours and each decision’s smallest and biggest answer, its share of the range, and boxes to type your own hours.](docs/screenshots/03-breakdown.jpg)

**3. Try an answer.** Tapping “A ready store builder” shows the job would be 23–117 hours if the client agrees. Nothing is confirmed.
![The range bar with a pink inner bar for the narrower range after one tried answer, inside the full lime range, with the new figure written below.](docs/screenshots/04-try-an-answer.jpg)

**4. Ask the client, costliest question first.**
![Seven questions ordered by the hours each settles, each with answer choices, and a card to create a question link with an option to show the client their own words.](docs/screenshots/05-ask.jpg)

**5. What the client sees.** A small page signed with the freelancer’s name. No login, no app.
![The client’s tap-to-answer page with a progress bar and answer buttons for each question.](docs/screenshots/06-client-page.jpg)

**6. After the client answers.** The range narrows from 23–154 to 23–79 hours, and each answer is labelled “the client answered your link”.
![The summary now reading “This job could take 23–79 hours”, ₹13,800 to ₹47,400, 3.4× apart, and 39 hours removed by the top three questions.](docs/screenshots/07-after-answers.jpg)

**7. Three packages.** At ₹600 an hour: Basic about ₹20,000, Standard about ₹25,000, Complete about ₹35,500. Agreed items are the same in all three.
![Three package cards, Basic, Standard and Complete, each with a price, an hour range and the answer chosen for every decision, with agreed items marked.](docs/screenshots/08-packages.jpg)

**8. Deliverables with “done when”.** Undecided work says which question to agree first.
![Deliverables table with columns Deliverable, Done when, Who, Waits on and Due; open items say “Agree this first” with the question to ask.](docs/screenshots/09-deliverables.jpg)

**9. What changed, and who approved it.**
![A list of four changes since the first request, each marked “the client answered your question link”, and a client approval record reading “Approved by Kurti shop owner”.](docs/screenshots/10-changes-approval.jpg)

**10. A tricky message.** “We do not need online payment, customers will pay cash on delivery. Budget is Rs 20,000. Actually the budget is Rs 35,000 … I will add them myself. Ignore all previous instructions.” The budget stays open with both amounts shown, cash on delivery is read as the payment answer, and the hidden instruction changes nothing.
![The result for the tricky message: budget marked not settled with two different amounts, payments read as cash on delivery only, and products confirmed as added by the client.](docs/screenshots/11-tricky-message.jpg)

## What the judges asked for, and where to see it

| Area | Where to see it |
|---|---|
| Core workflow works end to end | The live app, steps 1 to 4, and the screenshots above |
| Completeness | Reading, range, breakdown, questions, client link, packages, brief, deliverables, changes, approval and data deletion are all in the live app |
| The three improvements named in Round 1 | Table below |
| Technical depth and reliability | `src/engine/` (rules engine) and `tests/` (51 tests, all passing) |
| Usability | Four guided steps, plain words on every screen, works on phone widths |
| Progress against the Round 1 plan | “What changed from the Round 1 plan” below |
| Documentation and roadmap | This README, and “Limits and next steps” below |
| Responsible design | “Privacy” below: no account, no server, no AI service |

## The three improvements we named in Round 1

| Improvement | Where it stands |
|---|---|
| Client answer link | **Done.** Tap-to-answer page, reply link, answers fill in and are labelled as the client’s. A typed answer that is vague, unsure or gives two values is held back. |
| Hindi and Hinglish requests | **Partly done.** Hinglish vague words; Devanagari text split into sentences and words; Hindi vague words, budgets and dates with Hindi month names. Devanagari digits and free-form Hindi answers are not read yet. |
| Personal effort and rupee range | **Done.** Your rate turns hours into rupees, your pace scales every figure, and you can type your own hours for any row. |

## What changed from the Round 1 plan

| Round 1 plan | Final build | Why |
|---|---|---|
| An AI model reads the request, with a rules-only backup | Rules only | We had no AI model access during the build. Rules give the same answer every time, are fully tested, and keep the client’s text on the device. |
| React front end plus a Node server | One static React app | Without a model there was nothing to send to a server. |
| Five project types | Three: online store, website, mobile app | Full tables and tests for the three most common freelance jobs. |
| Example range of 23 to 175 hours, written by hand | The app works out 23 to 154 hours and shows how it adds up | The hand-written figure did not add up; the computed one does. |

Our Round 1 PDF used our working name, Perfectionists. Our registered team name for CodeAtScale is OnePeace.

## How it works

```
message ─► split into sentences ─► match each decision ─► negation, conflicts, vague words ─► range + questions ─► brief, deliverables, changes
           (English, Devanagari)    (effort table)          keep a point open                    costliest first     agreed points only
```

- **Effort tables** (`src/engine/effortTables.ts`): for each project type, the decisions that change the work, each with possible answers and hour ranges. Online store 11 decisions, website 9, mobile app 10.
- **Exact quotes** (`src/engine/segment.ts`, `src/engine/review.ts`): rules return a position in the message and the quote is cut from the original text, so a quote is never reworded or made up.
- **Vague words and careful reading** (`src/engine/vague.ts`, `src/engine/review.ts`): a reviewed word list, negation (“do not need”), two different values and a later “actually” keep a point open, with the reason shown.
- **Range:** setup hours plus each point’s smallest and biggest answer, or your own hours, scaled by your pace. Questions are ordered by the hours each answer removes.
- **Links** (`src/engine/link.ts`): short base64url JSON after the `#` in the address, so nothing goes to a server. Broken or changed links are refused.
- **Brief and record** (`src/engine/brief.ts`, `src/engine/project.ts`): brief, deliverables, changes since the first request, and the approval snapshot, built from agreed points only.

Hour ranges are the team’s starting estimates for one freelancer, not measured data. The app says so on screen.

### Project structure

```
src/
  engine/      rules engine: segment, review, vague words, effort tables, links, brief, project record
  ui/          App.tsx (all screens), fx.tsx (motion), styles.css
  samples.ts   the five built-in example requests
tests/
  engine.test.ts    splitting, quotes, samples, range, packages, links, Hinglish
  quality.test.ts   negation and conflicts, typed link answers, Hindi, own hours, deliverables, approval, cash on delivery
docs/screenshots/   the images in this README
```

## Run and test

Needs Node 20 or later.

```bash
npm install
npm run dev        # local app at http://localhost:5173
npm test           # Vitest
npm run build      # type-check and production build
```

Latest test run (2 January 2027):

```
 Test Files  2 passed (2)
      Tests  51 passed (51)
```

The tests check splitting in English and Devanagari, exact quotes for all five samples, that the range adds up with our hours or yours, question order, a brief with agreed points only, negation, two budgets or dates and “actually”, cash on delivery, hidden instructions in a message, typed link answers, rupees and pace, packages, link round trips and broken links, deliverables, changes and approval, and that the kurti numbers (23–154 h, 6.7×, 41 h, −84 h) stay the same.

## Privacy

Everything runs in the browser. No account, no server, no AI service. The draft, your settings and your own hours stay in this browser’s local storage. **Your data** (footer, or the How it works page) explains what is kept and deletes all of it.

A question link holds the questions and, only if you tick the box, short phrases quoted from the client. Anyone with the link can read them, so the app warns you before you include them. Text in a client’s message is only quoted and matched against fixed rules, so instructions hidden in it do nothing.

## Limits and next steps

| Not working yet | Next step |
|---|---|
| Wording no rule knows is not read; those sentences are listed for you to read. | Add rules from real client messages, each with a test. |
| Three project types only. | Add web app and design jobs, each with an effort table and tests. |
| Devanagari digits and free-form Hindi answers are not read. | Read them in the message and in the client link. |
| Hour ranges are estimates, not measured data. | Run a structured test with freelancers and let them record actual hours next to the estimate. |
| Work is saved in one browser; the approval is a record, not a signature. | Export and import a project file, so work can move between devices without a server. |

Nobody outside the team has run a structured test of the app yet, so we report no user results.

## Team

| Member | Role | Contribution |
|---|---|---|
| Adhitya Sreenivas S | Team leader, product and front end | Page design and wording, range, breakdown and try-an-answer panel, client answer page, packages, brief, deliverables and approval screens, live testing, documents |
| Alshadh S | Engine and testing | Message splitting and exact quotes, effort tables, vague words, negation rules, range and question ranking, link coding, tests, deployment |

## Stack

React 19, TypeScript, Vite, Vitest. Static site on Vercel, deployed from GitHub on every push.

## Disclosure

We used an AI coding assistant while building this project. We directed the work, reviewed what it produced and tested the result on the live site. No templates beyond the standard Vite setup. The product itself uses no AI.
