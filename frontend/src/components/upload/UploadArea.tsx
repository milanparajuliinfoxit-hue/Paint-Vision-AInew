import { useCallback, useRef, useState } from "react";
import type { DragEvent } from "react";

interface UploadAreaProps {
  onUpload: (file: File) => void;
  isUploading: boolean;
  errorMessage?: string;
}

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function UploadArea({ onUpload, isUploading, errorMessage }: UploadAreaProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      if (!ACCEPTED_TYPES.includes(file.type)) return;
      onUpload(file);
    },
    [onUpload]
  );

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragOver(false);
    handleFiles(e.dataTransfer.files);
  }

  return (
    <div
      style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", padding: 32 }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <div
        className="panel"
        style={{
          maxWidth: 480,
          width: "100%",
          padding: 48,
          textAlign: "center",
          borderStyle: isDragOver ? "solid" : "dashed",
          borderColor: isDragOver ? "var(--color-primary)" : "var(--color-border)",
        }}
      >
        <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Upload a house photo to get started</p>
        <p className="text-muted" style={{ marginBottom: 24 }}>
          JPEG, PNG or WEBP. We'll use this photo as the starting point for AI visualizations and manual editing.
        </p>
        <button className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={isUploading}>
          {isUploading ? "Uploading..." : "Choose photo"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          style={{ display: "none" }}
          onChange={(e) => handleFiles(e.target.files)}
        />
        {errorMessage ? (
          <p className="error-banner" style={{ marginTop: 16, textAlign: "left" }}>
            {errorMessage}
          </p>
        ) : null}
      </div>
    </div>
  );
}
