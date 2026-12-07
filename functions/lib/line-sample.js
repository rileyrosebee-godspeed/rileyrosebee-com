// Fictional sample for the demo role. Invented people, goals and answers; nothing here is anyone's real data.
import { addDays } from "./line.js";

const PATTERN = [3, 3, 2, 3, 3, 3, 1, 2, 3, 3, 2, 3, 3, 3, 3, 2, 1, 2, 3, 3, 3, 2, 3, 3, 3, 3, 2, 3, 3, 3, 3];
export function sampleLine(today) {
  const days = PATTERN.map((aligned, i) => ({ date: addDays(today, i - 30), aligned }));
  const thread = [
    ["line", "How aligned do you feel with your future self today? 1 Not today 2 A little 3 Fully"],
    ["you", "3 ran before work"],
    ["line", 'Fully aligned, 4 days running. You said: "ran before work". That is the pattern.'],
    ["line", "How aligned do you feel with your future self today? 1 Not today 2 A little 3 Fully"],
    ["you", "I want to start a vegetable garden by May"],
    ["line", "Start a vegetable garden. Home, due May 1, 2027, tier 1. Add it? Reply YES."],
    ["you", "YES"],
    ["line", "Added to Home, due May 1, 2027."],
    ["you", "I am stuck on my first chapter"],
    ["line", "Open the file and write one rough paragraph, even a bad one. Ten minutes. What would make it easier to start?"],
    ["you", "I finished my 5k training plan!"],
    ["line", "That is real work. Mark Run a 5k done? Reply YES."],
    ["you", "YES"],
    ["line", "Marked done: Run a 5k."],
  ].map(([from, text]) => ({ from, text }));
  return { sample: true, days, exchanges: [], thread, today, glow: null };
}
