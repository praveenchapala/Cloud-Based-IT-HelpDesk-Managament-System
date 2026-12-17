
export default function TicketSkeleton({ compact = false }) {
  const count = compact ? 3 : 5;

  return (
    <div
      className="ticket-skeleton-list"
      aria-label="Loading tickets"
      role="status"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div className="ticket-skeleton-card" key={index}>
          <div className="skeleton-line skeleton-short" />
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-line skeleton-medium" />
          <div className="skeleton-footer">
            <div className="skeleton-pill" />
            <div className="skeleton-pill" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading support tickets</span>
    </div>
  );
}
