import { addDays } from "./line.js";
// Fictional sample for the demo role. Invented people, goals and answers; nothing here is anyone's real data.
// The demo's thread: read only, built from the voice's own example exchanges with an invented person.
export function sampleThread(today) {
  const day = (n) => addDays(today, n);
  const ex = [
    [-2, "line", "How aligned do you feel with your future self today?"],
    [-2, "me", "Closed the Harbor Street proposal."],
    [-2, "line", "That's craft, not luck. Notice how it felt to send it. That feeling is the future arriving early."],
    [-2, "me", "Feeling scattered today."],
    [-2, "line", "Scattered is information, not a verdict. What's the one thing that would make today feel like yours?"],
    [-1, "line", "How aligned do you feel with your future self today?"],
    [-1, "me", "Stuck on the website."],
    [-1, "line", "Stuck usually means the step is too big. What could you finish in ten minutes?"],
    [-1, "me", "What's one thing I can do today that aligns me with my future?"],
    [-1, "line", "You said you are a master of your craft. Make one small thing today a master would sign. What's the smallest real one?"],
    [0, "line", "How aligned do you feel with your future self today?"],
    [0, "me", "Fell off this week."],
    [0, "line", "A week is not a verdict. The future you was built from weeks like this one. What's one thing you want back?"],
    [0, "me", "Add goal: half marathon by June."],
    [0, "line", "Got it: run a half marathon, Vitality, due Jun 1, 2027. Reply YES to add it."],
  ];
  return { sample: true, messages: ex.map(([n, from, text], i) => ({ id: i + 1, from, kind: "sample", text, day: day(n) })), pending: false, available: false, today };
}

export function sampleLine(today) {
  const thread = [
    ["line", "How aligned do you feel with your future self today? Answer in a word, a sentence or a feeling."],
    ["you", "lighter, I ran before work"],
    ["line", '"lighter, I ran before work." I am glad. That sounds like you.'],
    ["line", "How aligned do you feel with your future self today? Answer in a word, a sentence or a feeling."],
    ["you", "I want to start a vegetable garden by May"],
    ["line", "Got it: start a vegetable garden, Home, due May 1, 2027. Reply YES to add it."],
    ["you", "YES"],
    ["line", "Added to Home, due May 1, 2027."],
    ["you", "I am stuck on my first chapter"],
    ["line", "Open the file and write one rough paragraph, even a bad one. Ten minutes. What would make it easier to start?"],
    ["you", "I finished my 5k training plan!"],
    ["line", "That is real work. Mark Run a 5k done? Reply YES."],
    ["you", "YES"],
    ["line", "Marked done: Run a 5k."],
  ].map(([from, text]) => ({ from, text }));
  return { sample: true, exchanges: [], thread, today, glow: null };
}
