import React from 'react';
import { matchIsKept } from './keptMatch';

interface GameErrorBoundaryProps {
  onReset: () => void;
  children: React.ReactNode;
}

interface GameErrorBoundaryState {
  error: Error | null;
  /** The room still has the match, and this device its seat. A match on this device alone was kept as well. */
  canGoBack?: boolean;
}

export class GameErrorBoundary extends React.Component<
  GameErrorBoundaryProps,
  GameErrorBoundaryState
> {
  constructor(props: GameErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): GameErrorBoundaryState {
    return { error, canGoBack: new URLSearchParams(window.location.search).has('room') || matchIsKept() };
  }

  render() {
    if (this.state.error) {
      const { canGoBack } = this.state;
      return (
        <div className="setup-screen">
          <div
            className="dash-card-panel"
            style={{
              maxWidth: 520,
              padding: 24,
              textAlign: 'center',
              marginTop: 60,
            }}
          >
            <h2
              className="font-display"
              style={{ color: '#fda4af', margin: '0 0 8px' }}
            >
              Something went wrong
            </h2>
            <p
              style={{
                fontSize: 17,
                color: 'var(--text-secondary)',
                marginBottom: 16,
              }}
            >
              {canGoBack ? 'Your game is still there. Go back to the table, and it goes on where it was.' : 'This game cannot go on. You can start a new one.'}
            </p>
            {canGoBack && (
              <button type="button" className="btn btn-primary" style={{ marginRight: 10 }} onClick={() => window.location.reload()}>
                Back to the game
              </button>
            )}
            <button
              type="button"
              className={canGoBack ? 'btn' : 'btn btn-primary'}
              onClick={() => {
                this.setState({ error: null });
                this.props.onReset();
              }}
            >
              Return to Game Hub
            </button>
            <p style={{ margin: '18px 0 0', fontSize: 12, color: 'var(--text-secondary)', opacity: 0.75, overflowWrap: 'anywhere' }}>For a bug report: {this.state.error.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
