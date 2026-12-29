export default function TypingIndicator({ name }) {
  return (
    <span className="typing-indicator" role="status">
      {name ? `${name} is typing` : 'Typing'}
      <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
    </span>
  );
}
