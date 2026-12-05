import { Playground } from "../Playground";

const START = `// Write JavaScript and press Run.
function fizzBuzz(n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    out.push(i % 15 === 0 ? "FizzBuzz" : i % 3 === 0 ? "Fizz" : i % 5 === 0 ? "Buzz" : String(i));
  }
  return out;
}
console.log(fizzBuzz(15).join(", "));
`;

/** A standalone JavaScript playground running in the isolated sandbox. */
export default function PlaygroundPage() {
  return (
    <div className="space-y-4">
      <Playground initial={START} />
      <section className="space-y-1 rounded-2xl border bg-card p-4 text-sm">
        <h2 className="font-semibold">How your code is isolated</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>It runs in a sandboxed frame with its own anonymous origin, so it can't read this site's saved data, cookies or pages.</li>
          <li>Inside that frame it runs in a background worker with network access blocked, so it can't send anything anywhere.</li>
          <li>A run that takes longer than 3 seconds is stopped by destroying the sandbox, so an endless loop can't freeze the page.</li>
          <li>Output is limited to 500 lines. Code isn't saved: copy anything you want to keep.</li>
        </ul>
      </section>
    </div>
  );
}
