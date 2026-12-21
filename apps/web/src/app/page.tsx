import { ClassicLinkButton } from '@/components/ClassicButton';
import { HomeCodeForms } from '@/components/HomeCodeForms';

export default function HomePage() {
  return (
    <div className="min-h-screen px-5 py-10 sm:px-10 max-w-6xl mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5 mb-12">
        <div>
          <p className="font-display text-2xl leading-tight font-semibold">Quiz, Form &amp; Voting</p>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Arcade Quiz · Form Filling · Voting
          </p>
        </div>
        <nav className="flex items-center gap-3" aria-label="Host navigation">
          <ClassicLinkButton href="/host/login" variant="secondary" size="sm">
            Host Login
          </ClassicLinkButton>
          <ClassicLinkButton href="/host" variant="primary" size="sm">
            Host Dashboard
          </ClassicLinkButton>
        </nav>
      </header>

      <main id="main-content">
        <section className="mb-12">
          <h1 className="font-display text-4xl sm:text-5xl font-medium leading-[1.1] mb-3 max-w-2xl">
            Jump right in with a code.
          </h1>
          <p className="text-base text-[var(--ink-secondary)] max-w-xl">
            No sign-up needed to play, answer a form, or vote. Just paste the 6-character code your host shared.
          </p>
        </section>

        <HomeCodeForms />
      </main>
    </div>
  );
}
