import React, { useCallback } from "react";
import { useShallow } from "zustand/react/shallow";
import { useCircuitStore } from "../../store/useCircuitStore";
import { collectionIds, findById } from "../../utils/findById";

const EMPTY_IDS: string[] = [];

function getNoteTiltDeg(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const tilts = [-1.1, -0.55, 0.45, 0.95, -0.8, 0.7];
  return tilts[Math.abs(h) % tilts.length];
}

interface CanvasNoteItemProps {
  noteId: string;
  isSimulating: boolean;
  isDragging: boolean;
  onStartMoveNote: (
    e: React.MouseEvent,
    noteId: string,
    origX: number,
    origY: number
  ) => void;
  onNoteContextMenu: (e: React.MouseEvent, noteId: string) => void;
}

const CanvasNoteItem: React.FC<CanvasNoteItemProps> = React.memo(
  ({
    noteId,
    isSimulating,
    isDragging,
    onStartMoveNote,
    onNoteContextMenu,
  }) => {
    const note = useCircuitStore(
      useCallback((s) => findById(s.notes, noteId), [noteId])
    );
    const isSelected = useCircuitStore(
      useCallback((s) => s.selectedNoteId === noteId, [noteId])
    );
    const selectNote = useCircuitStore((s) => s.selectNote);
    const updateNote = useCircuitStore((s) => s.updateNote);
    const deleteSelected = useCircuitStore((s) => s.deleteSelected);
    const captureHistory = useCircuitStore((s) => s.captureHistory);

    if (!note) return null;

    const tiltDeg = getNoteTiltDeg(note.id);

    return (
      <foreignObject
        x={note.x}
        y={note.y}
        width={note.width}
        height={note.height}
        className="cb-note-foreign"
        onMouseDown={(e) => {
          e.stopPropagation();
          selectNote(note.id);
        }}
        onContextMenu={(e) => {
          selectNote(note.id);
          onNoteContextMenu(e, note.id);
        }}
      >
        <div
          className="cb-note-card"
          data-selected={isSelected ? "true" : undefined}
          data-dragging={isDragging ? "true" : undefined}
          style={{ "--note-tilt": `${tiltDeg}deg` } as React.CSSProperties}
        >
          <div
            className="cb-note-paper"
            style={{ backgroundColor: note.color }}
          >
            <div
              className="cb-note-head"
              title={
                isSimulating
                  ? "Sticky note (locked during simulation)"
                  : "Drag sticky note"
              }
              style={{ cursor: isSimulating ? "default" : undefined }}
              onMouseDown={(e) => onStartMoveNote(e, note.id, note.x, note.y)}
            >
              <button
                type="button"
                className="cb-note-delete"
                disabled={isSimulating}
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSimulating) return;
                  selectNote(note.id);
                  deleteSelected();
                }}
                aria-label="Delete note"
                title="Delete note"
              >
                ×
              </button>
            </div>
            <textarea
              id={`cb-note-${note.id}`}
              name={`note-${note.id}`}
              aria-label="Sticky note"
              className="cb-note-textarea"
              placeholder="Write a note..."
              value={note.text}
              readOnly={isSimulating}
              onFocus={() => {
                if (!isSimulating) captureHistory();
              }}
              onChange={(e) =>
                updateNote(note.id, { text: e.target.value }, false)
              }
            />
          </div>
          <svg className="cb-note-curl" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M0 16 L16 0 L3.2 0 C1.6 0 0 1.6 0 3.2 Z"
              fill={note.color}
            />
            <path
              d="M0 16 L16 0 L3.2 0 C1.6 0 0 1.6 0 3.2 Z"
              fill="rgba(255, 255, 255, 0.34)"
            />
            <path
              d="M0 16 L16 0 L13.8 2.2 L2.2 13.8 Z"
              fill="rgba(0, 0, 0, 0.09)"
            />
          </svg>
        </div>
      </foreignObject>
    );
  }
);
CanvasNoteItem.displayName = "CanvasNoteItem";

export interface CanvasNotesLayerProps {
  isSimulating: boolean;
  draggingNoteId: string | null;
  onStartMoveNote: CanvasNoteItemProps["onStartMoveNote"];
  onNoteContextMenu: CanvasNoteItemProps["onNoteContextMenu"];
}

export const CanvasNotesLayer: React.FC<CanvasNotesLayerProps> = React.memo(
  ({ isSimulating, draggingNoteId, onStartMoveNote, onNoteContextMenu }) => {
    const noteIds = useCircuitStore(
      useShallow((s) =>
        s.showNotes ? collectionIds(s.notes) : EMPTY_IDS
      )
    );

    if (noteIds.length === 0) return null;

    return (
      <>
        {noteIds.map((noteId) => (
          <CanvasNoteItem
            key={noteId}
            noteId={noteId}
            isSimulating={isSimulating}
            isDragging={draggingNoteId === noteId}
            onStartMoveNote={onStartMoveNote}
            onNoteContextMenu={onNoteContextMenu}
          />
        ))}
      </>
    );
  }
);
CanvasNotesLayer.displayName = "CanvasNotesLayer";
