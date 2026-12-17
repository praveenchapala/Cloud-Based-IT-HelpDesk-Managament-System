
import { Ticket } from "lucide-react";
import "./loaders.css";

export default function TicketLoader({
  message = "Loading support data..."
}) {
  return (
    <div className="ticket-loader" role="status">
      <div className="ticket-loader-icon">
        <Ticket size={21} />
      </div>
      <span>{message}</span>
    </div>
  );
}
