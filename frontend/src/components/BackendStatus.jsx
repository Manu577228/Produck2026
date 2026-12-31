import AppIcon from "./AppIcon";
import { API_URL, apiFetch } from "../api";
import { useNovaGuide } from "./Nova";
import React, { useEffect, useState } from "react";

function BackendStatus() {
  const [status, setStatus] = useState("Checking");
  const [service, setService] = useState("");
  useNovaGuide(status === "Offline" ? "status-offline" : status === "Checking" ? "status-pending" : "status-idle");

  const checkBackend = async () => {
    setStatus("Checking");

    try {
      const response = await apiFetch(
        API_URL + "/health"
      );

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const data = await response.json();

      if (data.status !== "ok") {
        throw new Error("Unhealthy backend");
      }

      setStatus("Online");
      setService(data.service);
    } catch {
      setStatus("Offline");
      setService("");
    }
  };

  useEffect(() => {
    checkBackend();
  }, []);

  return (
    <main className="backend-status-card">
      <h2><AppIcon name="database" size={22} /> Backend connection</h2>

      <p data-state={status} role="status">
        <AppIcon name={status === "Online" ? "check" : status === "Checking" ? "loading" : "alert"} /> {status}
      </p>

      <p>{service}</p>

      <button className="pl-primary" onClick={checkBackend}><AppIcon name="refresh" />
        Refresh status
      </button>
    </main>
  );
}


export default BackendStatus;
