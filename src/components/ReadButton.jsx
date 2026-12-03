// Read / Pause / Resume / Stop controls for one lesson section, and a bar that
// stays at the bottom of the screen while something is being read.

// Buttons can sit inside a <summary>; don't let clicks open or close the question.
const handle = (fn) => (e) => {
  e.preventDefault();
  e.stopPropagation();
  fn();
};

export default function ReadButton({ reader, id, label = 'this section', text = '🔊 Read', getSteps }) {
  if (!reader.supported) return null;
  if (reader.activeId !== id) {
    return (
      <button
        type="button"
        className="read-button"
        title={`Read ${label} aloud`}
        onClick={handle(() => reader.start(id, getSteps(), label))}
      >
        {text}
      </button>
    );
  }
  return (
    <span className="read-controls">
      <PauseButton reader={reader} />
      <button type="button" className="read-button" title="Stop reading" onClick={handle(reader.stop)}>
        ⏹ Stop
      </button>
    </span>
  );
}

function PauseButton({ reader }) {
  return reader.paused ? (
    <button type="button" className="read-button reading" title="Keep reading" onClick={handle(reader.resume)}>
      ▶ Resume
    </button>
  ) : (
    <button type="button" className="read-button reading" title="Pause reading" onClick={handle(reader.pause)}>
      ⏸ Pause
    </button>
  );
}

export function ReaderBar({ reader }) {
  if (!reader.supported || !reader.activeId) return null;
  return (
    <div className="reader-bar" role="region" aria-label="Read aloud controls">
      <span className="reader-bar-label" aria-live="polite">
        {reader.paused ? 'Paused' : 'Reading'}: {reader.label}
      </span>
      <span className="read-controls">
        <PauseButton reader={reader} />
        <button type="button" className="read-button" title="Stop reading" onClick={handle(reader.stop)}>
          ⏹ Stop
        </button>
      </span>
    </div>
  );
}
