
import { Headphones, Ticket, CheckCircle2 } from "lucide-react";
import "./loaders.css";

export default function AppLoader({ visible }) {
  if (!visible) return null;

  return (
    <div className="resolveit-app-loader" role="status"
      aria-label="Loading ResolveIT">
      <div className="app-loader-content">
        <div className="app-loader-icon">
          <Headphones size={34} />
          <span className="app-loader-pulse" />
        </div>

        <h2>ResolveIT</h2>
        <p>Getting your support workspace ready...</p>

        <div className="loader-ticket-track">
          <div className="loader-ticket">
            <Ticket size={22} />
            <span>Processing ticket</span>
            <CheckCircle2 size={17} />
          </div>
        </div>

        <div className="loader-progress-track">
          <div className="loader-progress-fill" />
        </div>

        <span className="loader-caption">
          Preparing your workspace
        </span>
      </div>
    </div>
  );
}
