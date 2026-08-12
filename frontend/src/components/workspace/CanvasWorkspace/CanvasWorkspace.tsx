import { useEditorStore } from "../../../store/editorStore";
import type { Layer, Paint } from "../../../api/types";
import Canvas from "./Canvas";
import CompareView from "./CompareView";

interface CanvasWorkspaceProps {
  projectId: number;
  baseImageUrl: string;
  originalImageUrl: string;
  imageWidth: number;
  imageHeight: number;
  layers: Layer[];
  paints: Paint[];
  onLayersChanged: () => void;
  onEyedropperPick?: (paint: Paint) => void;
}

export default function CanvasWorkspace(props: CanvasWorkspaceProps) {
  const compareMode = useEditorStore((s) => s.compareMode);

  if (compareMode !== "none") {
    return <CompareView mode={compareMode} originalUrl={props.originalImageUrl} currentUrl={props.baseImageUrl} />;
  }

  return (
    <Canvas
      projectId={props.projectId}
      baseImageUrl={props.baseImageUrl}
      imageWidth={props.imageWidth}
      imageHeight={props.imageHeight}
      layers={props.layers}
      paints={props.paints}
      onLayersChanged={props.onLayersChanged}
      onEyedropperPick={props.onEyedropperPick}
    />
  );
}
