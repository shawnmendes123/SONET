import { motion } from "motion/react";
import { X } from "lucide-react";
import { useApp } from "../../stores/app";
import { dismissUpdate, installUpdate } from "../../services/updates";

export function UpdateBanner() {
  const u = useApp((s) => s.update)!;
  return (
    <motion.div className="update-banner" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
      <div className="ub-text">
        <b>SONET {u.version}</b>
        <span>
          {u.state === "available"
            ? "is ready to install."
            : u.state === "downloading"
              ? `Downloading… ${Math.round(u.progress * 100)}%`
              : u.state === "ready"
                ? "Restarting…"
                : "The update didn't finish. Try again later."}
        </span>
      </div>
      {u.state === "downloading" && (
        <div className="ub-bar">
          <i style={{ width: `${Math.round(u.progress * 100)}%` }} />
        </div>
      )}
      {u.state === "available" && (
        <button className="pill small" onClick={() => void installUpdate()}>
          Update &amp; restart
        </button>
      )}
      {(u.state === "available" || u.state === "error") && (
        <button className="icon-btn" onClick={dismissUpdate} aria-label="Later">
          <X size={14} />
        </button>
      )}
    </motion.div>
  );
}
