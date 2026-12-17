import { useState } from "react";
import { Search, X } from "lucide-react";
import { Modal } from "../ui/modal";
import type { SketchFile } from "../../simulation/microcontrollers/arduino/sketch";
import { COMMON_ARDUINO_LIBRARIES } from "../../simulation/microcontrollers/arduino/libraries";
import { useArduinoStore } from "../../store/useArduinoStore";

interface LibraryPickerProps {
  partId: string;
  libraries: string[];
  activeFile: SketchFile;
  onClose: () => void;
}

export function LibraryPicker({ partId, libraries, activeFile, onClose }: LibraryPickerProps) {
  const updateFileContent = useArduinoStore((s) => s.updateFileContent);
  const addSketchLibrary = useArduinoStore((s) => s.addSketchLibrary);
  const [librarySearch, setLibrarySearch] = useState("");
  const [newLibraryName, setNewLibraryName] = useState("");
  const [newLibraryError, setNewLibraryError] = useState<string | null>(null);
  const query = librarySearch.trim().toLowerCase();
  const filteredLibraries = COMMON_ARDUINO_LIBRARIES.filter((library) =>
    `${library.name} ${library.description}`.toLowerCase().includes(query)
  );

  return (
    <Modal
      open
      onClose={onClose}
      className="cb-arduino-library-dialog"
      backdropClassName="cb-arduino-library-backdrop"
      labelledBy="cb-arduino-library-title"
    >
        <header className="cb-arduino-library-heading">
          <div>
            <h2 id="cb-arduino-library-title">Arduino libraries</h2>
            <p>Choose a library to add it to this sketch.</p>
          </div>
          <button type="button" className="cb-arduino-library-dismiss" aria-label="Close library picker" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <label className="cb-arduino-library-search">
          <Search size={15} />
          <input data-initial-focus aria-label="Search libraries" type="search" value={librarySearch} placeholder="Search libraries…"
            onChange={(e) => setLibrarySearch(e.target.value)} />
        </label>
        <div className="cb-arduino-library-list">
          {filteredLibraries.map((library) => {
            const included = libraries.some((name) => name.toLowerCase() === library.name.toLowerCase());
            return (
              <article className="cb-arduino-library-row" key={library.name}>
                <button type="button" className={`cb-arduino-library-include ${included ? "included" : ""}`} aria-label={included ? library.name + " included" : "Include " + library.name} disabled={included}
                  onClick={() => {
                    if (!addSketchLibrary(partId, library.name)) {
                      setNewLibraryError("Could not include this library. A sketch supports up to 10 libraries.");
                      return;
                    }
                    setNewLibraryError(null);
                    const directive = `#include <${library.include}>`;
                    if (!activeFile.content.includes(directive)) {
                      updateFileContent(partId, activeFile.name, `${directive}\n${activeFile.content}`);
                    }
                  }}>
                  {included ? "Included" : "Include"}
                </button>
                <strong>{library.name}</strong>
                <span>{library.description}</span>
              </article>
            );
          })}
          {filteredLibraries.length === 0 && <p className="cb-arduino-library-empty">No matching libraries found.</p>}
        </div>
        <form className="cb-arduino-library-custom" onSubmit={(e) => {
          e.preventDefault();
          if (!addSketchLibrary(partId, newLibraryName)) {
            setNewLibraryError("Enter a valid, not-yet-added library name.");
            return;
          }
          setNewLibraryName("");
          setNewLibraryError(null);
        }}>
          <label htmlFor="cb-arduino-custom-library">Add another library by name</label>
          <div>
            <input id="cb-arduino-custom-library" value={newLibraryName} placeholder="Library name from Arduino Library Manager"
              onChange={(e) => { setNewLibraryName(e.target.value); setNewLibraryError(null); }} />
            <button type="submit">Add</button>
          </div>
          {newLibraryError && <span role="alert" className="cb-arduino-add-file-err">{newLibraryError}</span>}
        </form>
    </Modal>
  );
}
