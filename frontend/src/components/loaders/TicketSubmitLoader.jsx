
import { Ticket } from "lucide-react";

export default function TicketSubmitLoader() {
  return (
    <span className="ticket-submit-loader" role="status">
      <Ticket size={17} className="ticket-submit-icon" />
      Creating your ticket...
    </span>
  );
}
