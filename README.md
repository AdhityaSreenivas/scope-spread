# Scope Spread

**“Just a simple website” can be 4 hours of work, or 40.** Scope Spread tells a freelancer which one it is before they send a price.

Paste the message a client sent you. Scope Spread:

1. **Shows what they actually asked for.** Every point is sorted into *clear*, *vague* or *not mentioned*, with the client's own words highlighted as proof.
2. **Shows the hidden work.** Each vague or missing point lists the ways it could go and the hours each way takes, and adds them up into one honest range: “This job could take 23–154 hours”, with the same range in rupees at your rate.
3. **Helps you close the gap.** Tap a likely answer to see how the range would change. Then ask the client, with a question link they answer by tapping, or quote three ready-made packages so the client picks the scope.
4. **Writes a brief from confirmed facts only.** Nothing guessed reaches the client.

Live: https://scope-spread.vercel.app · Built by team OnePeace for CodeAtScale 2026 (HackWithPune), final round, BriefReady problem statement.

## Try it in 60 seconds

1. Open the app and tap **Kurti store on Instagram**. The range reads **23–154 hours** (6.7× apart), and **41 hours** hang on one question: ready store builder or built from scratch.
2. Under *Ready store builder or custom build*, tap **A ready store builder**. The dark bar shows the range if the client agrees: **23–117 hours**. This is only a try; nothing is confirmed.
3. Go to **Ask the client**. Seven questions, the costliest first, each showing how many hours it settles. Press **Create question link** and open it: that is what your client sees. They tap answers and send back a link.
4. Open the answers link. Scope Spread fills in what the client chose and marks it “the client answered your link”.
5. Go to **Quote 3 packages**: Basic, Standard and Complete, each priced at your rate, ready to copy to WhatsApp.
6. Go to **Brief to share**: only confirmed points get a value; everything else says “To be confirmed”. Print it or copy it.

## What makes it different

- **Try-an-answer range.** Tap a possible answer and watch the range change before you ask anything. Freelancers see which question is worth asking.
- **Client answer link.** The client gets a small page of tap-to-answer questions, no login, no app. Their answers come back as a link and fill themselves in. The link carries only question ids and the client's own words, so it stays short.
- **Three packages.** Quote “Basic / Standard / Complete” built from the real options, so the client chooses the scope instead of arguing about the price.
- **Your rate and your pace.** Hours turn into rupees at your hourly rate, adjusted for how fast you work. Both stay in your browser.
- **Hinglish aware.** Vague words like *jaldi*, *simple sa*, *thoda*, *sasta* are caught, not just English ones.
- **Proof, not guesses.** Every highlighted phrase is an exact slice of what the client wrote.

## How it works

```
message ─► split into sentences ─► match against the effort table ─► vague-word check ─► range + questions ─► brief
                                   (online store, website, app)       (English + Hinglish)   costliest first      confirmed only
```

- **Effort tables** (`src/engine/effortTables.ts`): for each project type, the decisions that change effort, each with possible answers and hour ranges. A decision the message never touches is *not mentioned*, so the same message always gives the same result.
- **Vague words** (`src/engine/vague.ts`): a reviewed list. A phrase containing one stays vague until the client confirms.
- **Range**: setup hours plus each decision's smallest and biggest answer, scaled by your pace.
- **Questions**: ordered by how many hours the answer removes.
- **Links** (`src/engine/link.ts`): base64url JSON in the page address (after `#`), so nothing is sent to a server. Bad links are rejected.

Hour ranges are the team's starting estimates for one freelancer, not measured data. Set your own pace and rate.

## Privacy

Everything runs in the browser. No account, no server, no AI service. The draft stays in this browser's local storage until you start a new request.

## Run locally

```bash
npm install
npm run dev      # local app
npm test         # 27 engine tests (Vitest)
npm run build    # type-check and production build
```

## Stack

React 19, Vite, TypeScript, Vitest. Static site on Vercel.

## Disclosure

We used AI coding assistants while planning and building this project. Every part was reviewed and tested by the team. Open-source libraries are used under their licences.
