import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DISCORD_URL } from '@/core/navigation/navConfig';

const HOW_TO_REPORT = [
  'Pick an item on one of the tabs below and set up what it describes (a low-level character is often enough).',
  'Take a screenshot of what it asks for: the skill tooltip, the item tooltip or the character screen, with the setup visible.',
  'Note the ESR version (the launcher shows it), the difficulty and anything else the item names.',
  'Post it in the ESR Discord with the item title, or just say what you saw.',
];

/** What the page is and how to help: the intro card at the top of /help */
export function HelpIntro() {
  return (
    <section aria-label="How to help" className="mb-6 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <div className="space-y-2 text-sm">
          <p>
            This app reads ESR&apos;s game files and shows what they say. Some of it has never been compared with the game: a few things are
            hidden until someone confirms them, others are shown but not checked yet, and some parts of the game data look odd and need an
            answer from someone who knows.
          </p>
          <p>
            Everything still open is listed here. When an item is confirmed (or proven wrong), it gets switched on or fixed in the app, and
            it leaves this page. Every check helps everyone who uses the app.
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <h2 className="font-semibold">How to report</h2>
          <ol className="list-decimal space-y-1 pl-5">
            {HOW_TO_REPORT.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Button asChild size="sm">
            <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden />
              Report on Discord
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
