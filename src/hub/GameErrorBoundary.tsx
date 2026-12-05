import React from 'react';

interface GameErrorBoundaryProps {
  onReset: () => void;
  children: React.ReactNode;
}

interface GameErrorBoundaryState {
  error: Error | null;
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
    return { error };
  }

  render() {
    if (this.state.error) {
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
              Something Went Wrong
            </h2>
            <p
              style={{
                fontSize: 13,
                color: 'var(--text-secondary)',
                marginBottom: 16,
              }}
            >
              {this.state.error.message}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ error: null });
                this.props.onReset();
              }}
            >
              Return to Game Hub
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
