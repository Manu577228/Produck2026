import { AudioSource } from "./SourceTools";
import AppIcon from "./AppIcon";
import { ScrollReveal, SourceDomain } from "./ResultPresentation";
import QuackLoader, { QuackMark } from "./QuackLoader";
import { API_URL, apiFetch } from "../api";
import EditorialHero from "./EditorialHero";
import { useNovaGuide } from "./Nova";
import DeleteConfirm from "./DeleteConfirm";
import { Link } from "react-router-dom";
import React, { useEffect, useState } from "react";
import "./SavedSources.css";

function SavedSources() {
  const [sources, setSources] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingSource, setPendingSource] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [message, setMessage] = useState("");
  useNovaGuide(loading ? "library-pending" : error ? "library-error" : sources.length === 0 ? "library-empty" : "library-idle",
    loading ? {} : { sources: sources.length });

  const fetchSources = async () => {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const allSources = [];
      const limit = 100;
      let offset = 0;

      while (true) {
        const response = await apiFetch(
          `${API_URL}/v1/sources?limit=${limit}&offset=${offset}`
        );

        if (!response.ok) {
          throw new Error(
            `Unable to retrieve sources (${response.status}).`
          );
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error("Unexpected source response.");
        }

        allSources.push(...data);

        if (data.length < limit) break;

        offset += limit;
      }

      setSources(allSources);

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSources();
  }, []);

  const deleteSource = async (source) => {
    setDeleting(source.id);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(
        `${API_URL}/v1/sources/${encodeURIComponent(source.id)}`,
        {
          method: "DELETE"
        }
      );

      if (!response.ok) {
        throw new Error(
          `Unable to delete source (${response.status}).`
        );
      }

      setSources((previous) =>
        previous.filter((item) => item.id !== source.id)
      );

      setMessage("Source deleted successfully.");

    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(null);
    }
  };

  const formatDate = (date) => {
    if (!date) return "Unknown";

    const value = date.length === 10
      ? new Date(`${date}T00:00:00`)
      : new Date(date);

    return value.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  };

  const filteredSources = sources.filter((source) => {
    const keyword = search.trim().toLowerCase();

    return (
      (source.title || "").toLowerCase().includes(keyword) ||
      (source.url || "").toLowerCase().includes(keyword)
    );
  });

  const totalCharacters = sources.reduce(
    (total, source) => total + (source.chars || 0),
    0
  );

  return (
    <main className="library-page">

      <div className="library-container">

        

        <EditorialHero kind="library" eyebrow="Personal evidence library" title={<>Your research.<br /><span className="pl-highlight">All the receipts.</span></>} description="Manage, revisit and search the sources you collected." action={
          <button className="library-refresh" onClick={fetchSources} disabled={loading || deleting !== null}>
            {loading ? <QuackMark /> : <AppIcon name="refresh" />} {loading ? "Refreshing..." : "Refresh sources"}
          </button>
        } />

        <AudioSource refresh={fetchSources} />
        <section className="library-stats">

          <div className="library-stat">
            <span><AppIcon name="book" /> Total sources</span>
            <strong>{sources.length}</strong>
          </div>

          <div className="library-stat">
            <span><AppIcon name="document" /> Extracted characters</span>
            <strong>{totalCharacters.toLocaleString("en-US")}</strong>
          </div>

          <div className="library-stat">
            <span><AppIcon name="search" /> Matching sources</span>
            <strong>{filteredSources.length}</strong>
          </div>

        </section>

        <div className="library-search">
          <AppIcon name="search" size={19} />
          <input
            type="search"
            placeholder="Search saved sources by title or URL..."
            aria-label="Search saved sources"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {error && (
          <div className="library-error" role="alert">
            <AppIcon name="alert" /> {error}
          </div>
        )}

        {message && (
          <div className="library-success" role="status">
            <AppIcon name="check" /> {message}
          </div>
        )}

        {loading && (
          <QuackLoader title="Gathering your sources…" detail="Reading your saved evidence library." />
        )}

        {!loading && !error && sources.length === 0 && (
          <div className="library-empty">
            <AppIcon name="book" size={32} /><h2>No saved sources yet</h2>

            <p>
              Search the web and inspect a result to save evidence.
            </p>

            <Link to="/search" className="library-start">
              <AppIcon name="search" /> Start searching
            </Link>
          </div>
        )}

        {!loading &&
          sources.length > 0 &&
          filteredSources.length === 0 && (
            <div className="library-empty">
              <AppIcon name="search" size={28} /><h2>No matching sources</h2>
              <p>Try another title or URL.</p>
            </div>
          )}

        {!loading && (
          <section className="library-grid">

            {filteredSources.map((source) => (
              <ScrollReveal
                className="library-card"
                key={source.id}
              >

                <div className="library-card-header">
                  <span className="saved-badge">
                    <AppIcon name="check" size={16} /> Saved
                  </span>

                  <span className="library-date">
                    {formatDate(source.created_at)}
                  </span>
                </div>

                <h3>
                  {source.title || "Untitled Source"}
                </h3>

                <SourceDomain url={source.url} />
                <p className="library-url">{source.url}</p>

                <div className="library-metadata">

                  <div>
                    <span>Published</span>
                    <strong>
                      {formatDate(source.published_at)}
                    </strong>
                  </div>

                  <div>
                    <span>Characters</span>
                    <strong>
                      {(source.chars || 0).toLocaleString("en-US")}
                    </strong>
                  </div>

                </div>

                <div className="library-card-actions">

                  {/^https?:\/\//i.test(source.url) && (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="library-open"
                    >
                      Open source <AppIcon name="external" size={16} />
                    </a>
                  )}

                  <button
                    className="library-delete"
                    onClick={() => setPendingSource(source)}
                    disabled={deleting !== null}
                  >
                    <AppIcon name={deleting === source.id ? "loading" : "trash"} size={16} className={deleting === source.id ? "pl-spin" : ""} /> {deleting === source.id
                      ? "Deleting..."
                      : "Delete"}
                  </button>

                </div>

              </ScrollReveal>
            ))}

          </section>
        )}

      </div>
      {pendingSource && <DeleteConfirm
        title="Delete saved source?"
        item={pendingSource.title || pendingSource.url}
        description="This permanently deletes the source and its saved passages. Copies in browser history will remain."
        onCancel={() => setPendingSource(null)}
        onConfirm={() => {
          setPendingSource(null);
          deleteSource(pendingSource);
        }}
      />}
    </main>
  );
}

export default SavedSources;
