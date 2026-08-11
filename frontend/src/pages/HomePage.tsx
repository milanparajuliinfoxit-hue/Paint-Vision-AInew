import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import { projectsApi } from "../api/projects";
import styles from "./HomePage.module.css";

export default function HomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState("");

  const projectsQuery = useQuery({ queryKey: ["projects"], queryFn: projectsApi.list });

  const createProject = useMutation({
    mutationFn: (projectName: string) => projectsApi.create(projectName),
    onSuccess: (project) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/projects/${project.id}`);
    },
  });

  function handleCreate() {
    const trimmed = name.trim() || "Untitled Project";
    createProject.mutate(trimmed);
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Paint AI Studio</h1>
          <p className={styles.subtitle}>AI-assisted house paint visualization for your team.</p>
        </div>
      </div>

      {isCreating ? (
        <div className="panel" style={{ padding: 20, marginBottom: 24, display: "flex", gap: 12, alignItems: "center" }}>
          <input
            autoFocus
            placeholder="Project name (e.g. 123 Maple Street)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            style={{ flex: 1, padding: "8px 12px", border: "1px solid var(--color-border)", borderRadius: 6 }}
          />
          <button className="btn btn-primary" onClick={handleCreate} disabled={createProject.isPending}>
            {createProject.isPending ? "Creating..." : "Create"}
          </button>
          <button className="btn" onClick={() => setIsCreating(false)}>
            Cancel
          </button>
        </div>
      ) : null}

      {projectsQuery.isLoading ? (
        <p className="text-muted">Loading projects...</p>
      ) : projectsQuery.data && projectsQuery.data.length > 0 ? (
        <div className={styles.grid}>
          <button className={styles.newCard} onClick={() => setIsCreating(true)}>
            <span style={{ fontSize: 28 }}>+</span>
            New project
          </button>
          {projectsQuery.data.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`} className={`panel ${styles.card}`}>
              <p className={styles.cardName}>{project.name}</p>
              <span className="text-muted" style={{ fontSize: 12 }}>
                {project.status === "active" ? "Active" : "Archived"}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className={styles.empty}>
          <p style={{ fontSize: 16, marginBottom: 16 }}>Upload a house photo to get started</p>
          <button className="btn btn-primary" onClick={() => setIsCreating(true)}>
            Start a new project
          </button>
        </div>
      )}
    </div>
  );
}
