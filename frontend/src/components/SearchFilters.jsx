import AppIcon from "./AppIcon";
import React from "react";
import "./SearchFilters.css";

function SearchFilters({
  role,
  setRole,
  freshness,
  setFreshness,
  limit,
  setLimit,
  loading
}) {
  const resetFilters = () => {
    setRole("general");
    setFreshness("any");
    setLimit(5);
  };

  return (
    <section className="filter-panel">

      <div className="filter-header">
        <h3><AppIcon name="filter" size={20} /> Search filters</h3>

        <button
          type="button"
          className="reset-filters"
          onClick={resetFilters}
          disabled={loading}
        >
          <AppIcon name="refresh" size={16} /> Reset filters
        </button>
      </div>

      <div className="filter-grid">

        <div className="filter-group">
          <label htmlFor="research-role">
            <AppIcon name="list" size={16} /> Research role
          </label>

          <select
            id="research-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={loading}
          >
            <option value="general">General</option>
            <option value="engineering">Engineering</option>
            <option value="security">Security</option>
            <option value="sales">Sales</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="freshness">
            <AppIcon name="calendar" size={16} /> Publication date
          </label>

          <select
            id="freshness"
            value={freshness}
            onChange={(e) => setFreshness(e.target.value)}
            disabled={loading}
          >
            <option value="any">Any time</option>
            <option value="day">Past day</option>
            <option value="week">Past week</option>
            <option value="month">Past month</option>
            <option value="year">Past year</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="result-limit">
            <AppIcon name="filter" size={16} /> Maximum results
          </label>

          <select
            id="result-limit"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            disabled={loading}
          >
            {Array.from({ length: 10 }, (_, i) => i + 1)
              .map((number) => (
                <option key={number} value={number}>
                  {number} {number === 1 ? "result" : "results"}
                </option>
              ))}
          </select>
        </div>

      </div>

      <div className="active-filters">
        <span className="filter-chip">{role}</span>

        <span className="filter-chip">
          {freshness === "any" ? "Any time" : `Past ${freshness}`}
        </span>

        <span className="filter-chip">
          Up to {limit} results
        </span>
      </div>

      {freshness !== "any" && (
        <p className="filter-note">
          <AppIcon name="info" size={16} /> Search requests use your selected publication window. Dated matches come first; if dates are unavailable, relevant results may appear with an unverified date label.
        </p>
      )}

    </section>
  );
}

export default SearchFilters;
