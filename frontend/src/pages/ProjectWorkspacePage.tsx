import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { projectsApi } from "../api/projects";
import { paintsApi } from "../api/paints";
import { revisionsApi } from "../api/revisions";
import { layersApi } from "../api/layers";
import { exportApi } from "../api/exportApi";
import { ApiError } from "../api/client";
import type { Layer, Paint } from "../api/types";
import { useEditorStore } from "../store/editorStore";
import { useHistoryStore } from "../store/historyStore";
import UploadArea from "../components/upload/UploadArea";
import AIWorkspace from "../components/workspace/AIWorkspace";

export default function ProjectWorkspacePage() {
  const { projectId: projectIdParam } = useParams();
  const projectId = Number(projectIdParam);
  const queryClient = useQueryClient();
  const [uploadError, setUploadError] = useState<string | undefined>();

  const setActiveProject = useEditorStore((s) => s.setActiveProject);
  const currentRevisionId = useEditorStore((s) => s.currentRevisionId);
  const setCurrentRevision = useEditorStore((s) => s.setCurrentRevision);
  const clearHistory = useHistoryStore((s) => s.clear);
  const pushCommand = useHistoryStore((s) => s.push);

  useEffect(() => {
    setActiveProject(projectId);
    clearHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const projectQuery = useQuery({ queryKey: ["project", projectId], queryFn: () => projectsApi.get(projectId) });
  const assetsQuery = useQuery({ queryKey: ["assets", projectId], queryFn: () => projectsApi.listAssets(projectId) });
  const revisionsQuery = useQuery({ queryKey: ["revisions", projectId], queryFn: () => revisionsApi.listByProject(projectId) });
  const layersQuery = useQuery({ queryKey: ["layers", projectId], queryFn: () => layersApi.listByProject(projectId) });
  const paintsQuery = useQuery({ queryKey: ["paints", ""], queryFn: () => paintsApi.list() });

  const asset = assetsQuery.data?.[0];
  const revisions = revisionsQuery.data ?? [];

  useEffect(() => {
    if (!currentRevisionId && revisions.length > 0) {
      setCurrentRevision(revisions[revisions.length - 1].id);
    }
  }, [revisions, currentRevisionId, setCurrentRevision]);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => projectsApi.uploadAsset(projectId, file),
    onSuccess: (result) => {
      setUploadError(undefined);
      setCurrentRevision(result.initialRevision.id);
      queryClient.invalidateQueries({ queryKey: ["assets", projectId] });
      queryClient.invalidateQueries({ queryKey: ["revisions", projectId] });
    },
    onError: (err) => setUploadError(err instanceof ApiError ? err.message : "Upload failed."),
  });

  const exportMutation = useMutation({
    mutationFn: (format: "png" | "jpg") => exportApi.exportRevision(projectId, currentRevisionId!, format),
    onSuccess: (blob, format) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectQuery.data?.name ?? "export"}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    },
  });

  function invalidateLayers() {
    queryClient.invalidateQueries({ queryKey: ["layers", projectId] });
  }

  async function handleAssignColor(surfaceKey: string, existingLayer: Layer | null, paint: Paint) {
    if (!currentRevisionId) return;

    if (existingLayer) {
      const previousPaintId = existingLayer.paint_id;
      await layersApi.recolor(projectId, existingLayer.id, paint.id);
      pushCommand({
        label: `Recolor ${surfaceKey}`,
        redo: async () => {
          await layersApi.recolor(projectId, existingLayer.id, paint.id);
          invalidateLayers();
        },
        undo: async () => {
          if (previousPaintId) await layersApi.recolor(projectId, existingLayer.id, previousPaintId);
          invalidateLayers();
        },
      });
    } else {
      const created = await layersApi.create(projectId, {
        revision_id: currentRevisionId,
        surface_key: surfaceKey,
        paint_id: paint.id,
      });
      pushCommand({
        label: `Assign ${surfaceKey}`,
        redo: async () => {
          await layersApi.create(projectId, { revision_id: currentRevisionId, surface_key: surfaceKey, paint_id: paint.id });
          invalidateLayers();
        },
        undo: async () => {
          await layersApi.remove(projectId, created.id);
          invalidateLayers();
        },
      });
    }
    invalidateLayers();
  }

  /** Applies Kimi K2's parsed {surfaceKey: paintId} map by reusing the exact
   *  same assign path a manual catalog click takes - same undo support,
   *  same "must be a real catalog id" guarantee (the id already came back
   *  resolved from IntentParserService, but we still look it up here rather
   *  than trusting it blindly). */
  async function handleApplyParsedColors(surfaceColors: Record<string, number>) {
    const paints = paintsQuery.data ?? [];
    const layers = layersQuery.data ?? [];

    for (const [surfaceKey, paintId] of Object.entries(surfaceColors)) {
      const paint = paints.find((p) => p.id === paintId);
      if (!paint) continue;
      const existingLayer = layers.find((l) => l.surface_key === surfaceKey) ?? null;
      await handleAssignColor(surfaceKey, existingLayer, paint);
    }
  }

  if (!projectIdParam || Number.isNaN(projectId)) {
    return <p className="error-banner">Invalid project.</p>;
  }

  if (projectQuery.isLoading || assetsQuery.isLoading) {
    return <p className="text-muted" style={{ padding: 24 }}>Loading project...</p>;
  }

  if (projectQuery.isError || !projectQuery.data) {
    return <p className="error-banner" style={{ margin: 24 }}>Project not found.</p>;
  }

  // Without this, a failed revisions/paints fetch left the page silently
  // stuck on "Preparing workspace..." forever - indistinguishable from
  // normal loading, with no visible cause (the same "fail silently" defect
  // as the canvas image-loading issue, just one layer up: here it's the
  // revision selection itself never resolving, not the image within it).
  if (revisionsQuery.isError) {
    return <p className="error-banner" style={{ margin: 24 }}>Could not load revisions for this project.</p>;
  }
  if (paintsQuery.isError) {
    return <p className="error-banner" style={{ margin: 24 }}>Could not load the paint catalog.</p>;
  }

  if (!asset) {
    return (
      <div style={{ height: "100vh" }}>
        <UploadArea
          onUpload={(file) => uploadMutation.mutate(file)}
          isUploading={uploadMutation.isPending}
          errorMessage={uploadError}
        />
      </div>
    );
  }

  const currentRevision = revisions.find((r) => r.id === currentRevisionId) ?? revisions[revisions.length - 1];

  if (!currentRevision || !paintsQuery.data) {
    return <p className="text-muted" style={{ padding: 24 }}>Preparing workspace...</p>;
  }

  return (
    <AIWorkspace
      project={projectQuery.data}
      asset={asset}
      layers={layersQuery.data ?? []}
      paints={paintsQuery.data}
      revisions={revisions}
      currentRevision={currentRevision}
      onUseRevision={setCurrentRevision}
      onAssignColor={handleAssignColor}
      onApplyParsedColors={handleApplyParsedColors}
      onLayersChanged={invalidateLayers}
      onExport={(format) => exportMutation.mutate(format)}
      isExporting={exportMutation.isPending}
    />
  );
}
