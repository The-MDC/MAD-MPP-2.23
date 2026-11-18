"use client";

import React from "react";

/**
 * A boundary around one market family's surface. A throw inside a card renders a "resting" panel for that family and
 * leaves every other module on the page alive; without it the error climbs to `app/error.tsx` and takes the whole route.
 * MASTER S19 structure rule 4 and the user-seat finding 2: a resting family must say why and that exits stay open.
 *
 * Use one per family surface:  <FamilyBoundary label="Z-Liar"> ... </FamilyBoundary>
 */
interface Props {
  readonly label: string;
  readonly children: React.ReactNode;
}

interface State {
  readonly failed: boolean;
}

export default class FamilyBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error): void {
    // Detail goes to the log, never to the screen (S18 item 20). The digest-only pattern matches app/error.tsx.
    console.error(`[family-boundary] ${this.props.label} failed to render`, error.message);
  }

  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <section role="status" aria-live="polite" className="rounded-lg border border-white/10 bg-black/30 p-4 text-sm">
        <p className="font-semibold">{this.props.label} is resting</p>
        <p className="mt-1 opacity-80">
          This module hit a problem and has paused. Your positions are safe, you can still exit anything you hold, and the other markets are unaffected.
        </p>
        <button type="button" className="mt-3 rounded border border-white/20 px-3 py-1" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </section>
    );
  }
}
