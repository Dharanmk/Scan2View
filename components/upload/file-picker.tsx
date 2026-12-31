"use client";

import { FileUp } from "lucide-react";
import { type ChangeEvent, type DragEvent, useState } from "react";
import { formatBytes } from "@/lib/format-bytes";
import { FILE_INPUT_ACCEPT, MAX_UPLOAD_MB } from "@/lib/validation/upload-policy";

interface FilePickerProps {
  file: File | null;
  disabled: boolean;
  errorId: string;
  onSelect: (files: File[]) => void;
}

export function FilePicker({ file, disabled, errorId, onSelect }: FilePickerProps) {
  const [isDragging, setIsDragging] = useState(false);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onSelect(Array.from(event.target.files ?? []));
    // Lets the same file be chosen again after an error.
    event.target.value = "";
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    onSelect(Array.from(event.dataTransfer.files));
  }

  return (
    <>
      <label
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center rounded-card border border-dashed px-4 py-10 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
          isDragging ? "border-accent bg-background" : "border-muted hover:bg-background"
        }`}
      >
        <input
          type="file"
          accept={FILE_INPUT_ACCEPT}
          onChange={handleChange}
          disabled={disabled}
          aria-describedby={`upload-hint ${errorId}`}
          className="sr-only"
        />
        <FileUp aria-hidden="true" className="size-6 text-muted" />
        <span className="mt-3 max-w-full font-medium wrap-anywhere">
          {file ? file.name : "Drop a file here, or click to browse"}
        </span>
        {file && (
          <span className="mt-1 text-[15px] text-muted">
            {formatBytes(file.size)}. Click or drop to replace.
          </span>
        )}
      </label>
      <p id="upload-hint" className="mt-3 text-[15px] text-muted">
        PDF, PNG, JPG, WEBP, SVG, STL, OBJ, GLB, GLTF, STEP, 3MF, or DXF. Up to {MAX_UPLOAD_MB} MB.
      </p>
    </>
  );
}
