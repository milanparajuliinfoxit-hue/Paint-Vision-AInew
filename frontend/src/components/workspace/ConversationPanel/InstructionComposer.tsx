import { useState } from "react";
import type { AiTaskType, Layer, Paint } from "../../../api/types";
import { surfaceLabelFor } from "../../../lib/surfaces";

const TASK_OPTIONS: Array<{ id: AiTaskType; label: string; needsColors: boolean }> = [
  { id: "visualize-paint", label: "Visualize paint", needsColors: true },
  { id: "change-color", label: "Change a color", needsColors: true },
  { id: "prepare", label: "Prepare / clean image", needsColors: false },
  { id: "remove-objects", label: "Remove objects", needsColors: false },
  { id: "understand", label: "Understand the house", needsColors: false },
];

interface InstructionComposerProps {
  layers: Layer[];
  paints: Paint[];
  isSubmitting: boolean;
  errorMessage?: string;
  onSubmit: (input: { taskType: AiTaskType; instruction: string; surfaceColors: Record<string, number> }) => void;
  onParseIntent: (text: string) => void;
  isParsing: boolean;
  parseError?: string;
  unresolvedMentions: string[];
}

export default function InstructionComposer({
  layers,
  paints,
  isSubmitting,
  errorMessage,
  onSubmit,
  onParseIntent,
  isParsing,
  parseError,
  unresolvedMentions,
}: InstructionComposerProps) {
  const [taskType, setTaskType] = useState<AiTaskType>("visualize-paint");
  const [instruction, setInstruction] = useState("");

  const assignedColors = layers.filter((l) => l.paint_id !== null);
  const selectedOption = TASK_OPTIONS.find((o) => o.id === taskType)!;

  function handleSubmit() {
    const surfaceColors: Record<string, number> = {};
    for (const layer of assignedColors) {
      if (layer.paint_id) surfaceColors[layer.surface_key] = layer.paint_id;
    }
    onSubmit({ taskType, instruction: instruction.trim(), surfaceColors });
    setInstruction("");
  }

  const canSubmit = !isSubmitting && (!selectedOption.needsColors || assignedColors.length > 0);

  return (
    <div className="panel" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
      <select
        value={taskType}
        onChange={(e) => setTaskType(e.target.value as AiTaskType)}
        style={{ padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6 }}
      >
        {TASK_OPTIONS.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>

      {selectedOption.needsColors && (
        <div>
          <p className="text-muted" style={{ fontSize: 11, margin: "0 0 4px" }}>
            Selected catalog colors
          </p>
          {assignedColors.length === 0 ? (
            <p className="text-muted" style={{ fontSize: 12, margin: 0 }}>
              Pick a surface in the Surfaces tab and assign it a catalog color — that's all that's required.
            </p>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {assignedColors.map((layer) => {
                const paint = paints.find((p) => p.id === layer.paint_id);
                return (
                  <span
                    key={layer.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--color-surface-muted)",
                    }}
                  >
                    <span
                      style={{ width: 10, height: 10, borderRadius: 3, background: paint?.hex_value, display: "inline-block" }}
                    />
                    {surfaceLabelFor(layer.surface_key)} — {paint?.color_name}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {errorMessage ? <p className="error-banner">{errorMessage}</p> : null}

      <button className="btn btn-primary" onClick={handleSubmit} disabled={!canSubmit}>
        {isSubmitting ? "Generating..." : "Generate Visualization"}
      </button>
      {selectedOption.needsColors ? (
        <p className="text-muted" style={{ fontSize: 11, margin: 0 }}>
          Background cleanup and photo enhancement are applied automatically — no need to describe them.
        </p>
      ) : null}

      <details>
        <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--color-text-muted)" }}>
          Optional: add specific notes (e.g. "keep the large tree")
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
          <textarea
            placeholder="Anything specific for this request? Leave blank if not."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            rows={3}
            maxLength={800}
            style={{ padding: 8, border: "1px solid var(--color-border)", borderRadius: 6, resize: "vertical" }}
          />
          <div>
            <button
              className="btn btn-sm"
              onClick={() => onParseIntent(instruction)}
              disabled={isParsing || instruction.trim().length === 0}
              title="Uses a local Kimi K2 model (via Ollama) to map color words in your text to real catalog colors"
            >
              {isParsing ? "Reading..." : "Auto-fill colors from text (local AI)"}
            </button>
            {parseError ? (
              <p className="error-banner" style={{ marginTop: 6 }}>
                {parseError}
              </p>
            ) : null}
            {!parseError && unresolvedMentions.length > 0 ? (
              <p className="text-muted" style={{ fontSize: 11, marginTop: 6 }}>
                Couldn't confidently match: {unresolvedMentions.join(", ")}. Assign these manually in the Surfaces tab.
              </p>
            ) : null}
          </div>
        </div>
      </details>
    </div>
  );
}
