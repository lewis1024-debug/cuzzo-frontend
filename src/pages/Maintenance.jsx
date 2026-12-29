import './Maintenance.css';

export default function Maintenance({ message, onRetry, error }) {
  return <main className="maintenance-page">
    <div className="maintenance-card">
      <img src="/cuzzo-logo.png" alt="Cuzzo" width="72" height="72" />
      <h1>Cuzzo is taking a quick break</h1>
      <p>{message || "We're making things better. Please check back soon."}</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={onRetry}>Try Again</button>
    </div>
  </main>;
}
