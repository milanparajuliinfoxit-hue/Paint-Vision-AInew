import type { Asset, Layer, Paint, Project, Revision } from "../../api/types";
import TopBar from "./TopBar";
import ConversationPanel from "./ConversationPanel/ConversationPanel";
import CanvasWorkspace from "./CanvasWorkspace/CanvasWorkspace";
import Inspector from "./Inspector/Inspector";
import styles from "./AIWorkspace.module.css";
import { fileUrl } from "../../api/client";

interface AIWorkspaceProps {
  project: Project;
  asset: Asset;
  layers: Layer[];
  paints: Paint[];
  revisions: Revision[];
  currentRevision: Revision;
  onUseRevision: (revisionId: number) => void;
  onAssignColor: (surfaceKey: string, layer: Layer | null, paint: Paint) => void;
  onApplyParsedColors: (surfaceColors: Record<string, number>) => void;
  onLayersChanged: () => void;
  onExport: (format: "png" | "jpg") => void;
  isExporting: boolean;
}

export default function AIWorkspace({
  project,
  asset,
  layers,
  paints,
  revisions,
  currentRevision,
  onUseRevision,
  onAssignColor,
  onApplyParsedColors,
  onLayersChanged,
  onExport,
  isExporting,
}: AIWorkspaceProps) {
  const baseImageUrl = fileUrl(currentRevision.result_path ?? asset.original_path)!;
  const originalImageUrl = fileUrl(asset.original_path)!;

  return (
    <div className={styles.workspace}>
      <TopBar project={project} onExport={onExport} isExporting={isExporting} />
      <div className={styles.body}>
        <div className={styles.conversation}>
          <ConversationPanel
            projectId={project.id}
            sourceRevisionId={currentRevision.id}
            layers={layers}
            paints={paints}
            onResultReady={onUseRevision}
            onApplyParsedColors={onApplyParsedColors}
          />
        </div>

        <div className={styles.canvas}>
          <CanvasWorkspace
            projectId={project.id}
            baseImageUrl={baseImageUrl}
            originalImageUrl={originalImageUrl}
            imageWidth={asset.width}
            imageHeight={asset.height}
            layers={layers}
            paints={paints}
            onLayersChanged={onLayersChanged}
          />
        </div>

        <div className={styles.inspector}>
          <Inspector
            projectId={project.id}
            layers={layers}
            paints={paints}
            revisions={revisions}
            currentRevisionId={currentRevision.id}
            onUseRevision={onUseRevision}
            onAssignColor={onAssignColor}
          />
        </div>
      </div>
    </div>
  );
}
