import { useCallback, useEffect, useRef } from "react";
import type { OnMount } from "@monaco-editor/react";
import type { PartCompileState } from "../../store/useArduinoStore";

type Editor = Parameters<OnMount>[0];
type Monaco = Parameters<OnMount>[1];
interface Location {
  path: string;
  line: number;
  column: number;
}

function reveal(editor: Editor, location: Location) {
  editor.revealLineInCenter(location.line);
  editor.setPosition({ lineNumber: location.line, column: location.column });
  editor.focus();
}

export function useSketchEditor(
  fileName: string | undefined,
  diagnostics: PartCompileState["diagnostics"] | undefined,
  isSimulating: boolean,
) {
  const instance = useRef<{ editor: Editor; monaco: Monaco } | null>(null);
  const pending = useRef<Location | null>(null);

  function showPendingLocation(editor: Editor) {
    const target = pending.current;
    if (!target || editor.getModel()?.uri.path !== target.path) return;
    pending.current = null;
    reveal(editor, target);
  }

  function jumpTo(location: Location) {
    pending.current = location;
    if (instance.current) showPendingLocation(instance.current.editor);
  }

  const updateMarkers = useCallback((editor: Editor, monaco: Monaco) => {
    const model = editor.getModel();
    if (!model) return;
    const diags = (diagnostics ?? []).filter(
      (d) => d.file === fileName
    );

    const markers = diags.map((d) => ({
      severity:
        d.severity === "warning"
          ? monaco.MarkerSeverity.Warning
          : d.severity === "note"
            ? monaco.MarkerSeverity.Info
            : monaco.MarkerSeverity.Error,
      message: d.message,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.line),
      endColumn: Math.max(2, d.column + 12),
    }));

    monaco.editor.setModelMarkers(model, "arduino-cli", markers);
  }, [diagnostics, fileName]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    instance.current = { editor, monaco };
    editor.onDidDispose(() => {
      if (instance.current?.editor === editor) instance.current = null;
    });
    editor.onDidChangeModel(() => showPendingLocation(editor));
    updateMarkers(editor, monaco);
    showPendingLocation(editor);
  };

  useEffect(() => {
    const current = instance.current;
    if (current) updateMarkers(current.editor, current.monaco);
  }, [updateMarkers]);

  useEffect(() => {
    instance.current?.editor.updateOptions({ readOnly: isSimulating });
  }, [isSimulating]);

  return { handleEditorMount, jumpTo };
}
