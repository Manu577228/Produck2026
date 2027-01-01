import { SourceTools } from "./SourceTools";
import { useLocation } from "react-router-dom";
import AppIcon from "./AppIcon";
import QuackLoader, { QuackMark } from "./QuackLoader";
import { API_URL, apiFetch } from "../api";
import EditorialHero from "./EditorialHero";
import { useNovaGuide } from "./Nova";
import React, { useState } from "react";
import SearchResultCard from "./SearchResultCard";
import SearchFilters from "./SearchFilters";
import "./SearchBar.css";

function SearchBar() {
  const location = useLocation();
  const [query, setQuery] = useState(location.state?.lead || "");
  React.useEffect(()=>{
    if (location.state?.lead) {
      setQuery(location.state.lead);
      document.querySelector(".search-form input")?.focus();
    }
  },[location.key]);
  const [role, setRole] = useState("general");
  const [freshness, setFreshness] = useState("any");
  const [limit, setLimit] = useState(5);

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastSearch, setLastSearch] = useState(null);
  useNovaGuide(loading ? "web-pending" : error === "Please enter at least 3 characters." ? "web-invalid" : error ? "web-error" : lastSearch ? (results.length ? "web-results" : "web-empty") :
    role !== "general" || freshness !== "any" || limit !== 5 ? "web-filter-idle" : "web-idle",
    lastSearch ? { results: results.length, filtered: lastSearch.freshness !== "any" } : {});

  const handleSearch = async (event) => {
    event.preventDefault();

    if (loading) return;

    if (query.trim().length < 3) {
      setError("Please enter at least 3 characters.");
      return;
    }

    const requestBody = {
      query: query.trim(),
      role,
      freshness,
      limit
    };

    setLoading(true);
    setError("");
    setResults([]);
    setLastSearch(null);

    try {
      const response = await apiFetch(`${API_URL}/v1/find`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : `Search failed (${response.status})`
        );
      }

      if (!Array.isArray(data.results)) {
        throw new Error("Unexpected search response.");
      }

      setResults(data.results);
      setLastSearch({ ...requestBody, warnings: data.warnings || [] });

    } catch (err) {
      setError(err.message || "Unable to connect to backend.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="search-page">

      <div className="search-container">

        

        <EditorialHero kind="search" eyebrow="Web discovery" title={<>Find the signal.<br /><span className="pl-highlight">Lose the noise.</span></>} description="Explore the web, filter by role and publication date, then inspect the passages that matter." />

        <form
          className="search-form"
          onSubmit={handleSearch}
        >

          <input
            type="search"
            placeholder="What would you like to research?"
            aria-label="Search query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={3}
            maxLength={350}
            disabled={loading}
            required
          />

          <button
            type="submit"
            disabled={loading || query.trim().length < 3}
          >
            {loading ? <QuackMark /> : <AppIcon name="search" />} {loading ? "Searching..." : "Search"}
          </button>

        </form>

        <SearchFilters
          role={role}
          setRole={setRole}
          freshness={freshness}
          setFreshness={setFreshness}
          limit={limit}
          setLimit={setLimit}
          loading={loading}
        />

        <SourceTools query={query} expanded />

        {loading && (
          <QuackLoader title="On the trail of great sources…" detail="Searching the web using your selected filters." />
        )}

        {error && (
          <div className="search-error" role="alert">
            <AppIcon name="alert" /> {error}
          </div>
        )}

        {lastSearch && (
          <section className="search-results">

            <div className="search-result-summary">

              <h2>
                {results.length} results for
                {" "}"{lastSearch.query}"
              </h2>

              <span>
                {lastSearch.role} ·
                {" "}{lastSearch.freshness === "any"
                  ? "Any time"
                  : `Past ${lastSearch.freshness}`}
              </span>

            </div>

            {lastSearch.warnings.map((warning, i) => (
              <p key={i} className="filter-note">{warning}</p>
            ))}

            {results.length === 0 && (
              <div className="search-empty">
                <AppIcon name="search" size={28} /><h3>No results found</h3>
                <p>
                  {lastSearch.freshness === "any" ? "Try a broader search or change your filters."
                    : "No eligible results in this window. Widen the date range or choose Any time."}
                </p>
              </div>
            )}

            {results.map((result, index) => (
              <SearchResultCard
                key={`${result.url}-${index}`}
                result={result}
                index={index}
              />
            ))}

          </section>
        )}

      </div>

    </main>
  );
}

export default SearchBar;
