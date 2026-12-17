
import { RefreshCw } from "lucide-react";

export default function StatusTransition() {
  return (
    <span className="status-transition" role="status">
      <RefreshCw size={14} className="status-transition-icon" />
      <span className="sr-only">Updating ticket status</span>
    </span>
  );
}
