import type {LookupResult} from '../core/lookup';
import type {ThesaurusResult} from '../core/dict/sqlite/thesaurusLookup';
import type {NoteActions} from '../core/notes/noteActions';
import type {BookSearch} from '../core/notes/bookSearch';
import type {KindleExportOutcome} from '../core/dict/sqlite/kindleVocab';
import type {
  DbFile,
  DeleteResult,
  DictPref,
  ExportSummary,
  RestoreSummary,
} from '../core/dict/sqlite/settings';

// Bridge between async handlers (which don't render React) and the
// popup component (which does). A handler calls one of the show*()
// functions; the popup subscribes via `subscribe(...)` and re-renders
// on each event.
//
// Keeping this as a tiny module-level event bus instead of React
// Context lets handlers stay pure async functions, importable and
// testable without a renderer.
//
// Two visible kinds:
//   - 'recognizing'  Open during the OCR window of the lasso flow,
//                    before any lookup result is available. The
//                    popup shows a localised "Recognizing…" message
//                    so the user gets immediate feedback that the
//                    tap landed, instead of staring at the page for
//                    5–8 s while the SDK marshals strokes and runs
//                    handwriting recognition.
//   - 'result'       The familiar lookup-result popup. Rendered as
//                    soon as the first lookup snapshot lands (which,
//                    with streaming, fires synchronously inside
//                    multiDictLookup before any source resolves).

// The closeable-and-restorable payload of a result-kind popup. Factored
// out so the Settings panel can stash the exact result it opened over and
// the Back button restores it verbatim (F1). It is NOT a LookupResult
// field — editability + the active tab are popup chrome (IV-1).
export type ResultSnapshot = {
  ocrLabel?: string;
  result: LookupResult;
  // OPTIONAL: when true the popup shows the editable search-term field
  // (note lasso and doc select). Absent/false -> read-only view.
  // The component guards on `=== true`, never on ocrLabel presence
  // (Designer ruling 4 / flag 5). The LookupResult shape itself is
  // unchanged (IV-1) — editability is popup chrome, not a result field.
  editable?: boolean;
  // The tab the user was on when they opened Settings, so Back restores
  // it instead of resetting to Definition (F1-AC2). Absent on a normal
  // lookup -> the component defaults to 'definition'.
  activeTab?: 'definition' | 'thesaurus';
  // ADR-0013 — a note opened from the glossary browser: the popup offers
  // the way back, and after an edit shows the note again by name in any
  // series (a lookup would only search the open book's).
  fromGlossary?: boolean;
  // ADR-0013 — a name picked from the suggestions: open on the new-note
  // form. Not kept when Settings opens over it.
  startNote?: boolean;
};

export type PopupState =
  | {visible: false}
  | {visible: true; kind: 'recognizing'; ocrLabel?: string}
  | ({visible: true; kind: 'result'} & ResultSnapshot)
  | {visible: true; kind: 'settings'; resume?: ResultSnapshot}
  | {visible: true; kind: 'glossary'};

type Listener = (state: PopupState) => void;

// Registry seam (Designer ruling 1): the popup needs to call back into
// the runtime (fetch thesaurus, persist a user word, re-run a lookup)
// without the controller importing the engine. Handlers are registered
// at startup via setPopupActions; the component reads them via
// getPopupActions(), which can be NULL before registration (async) —
// every call site guards for that (Designer flag 1).
//
// Source -> language resolution lives INSIDE lookupThesaurus (it returns
// {lang, omw}); the 'und' short-circuit is in the action too, so the
// component stays language-policy-free and IV-1 holds (the thesaurus is
// a separate lazy query, never a LookupResult field).
export type PopupActions = {
  lookupThesaurus(
    headword: string,
    sourceName: string,
  ): Promise<{lang: string; omw: ThesaurusResult}>;
  addUserEntry(word: string, definition: string): Promise<void>;
  relookup(text: string): Promise<void>;
  // F3 — the dictionary manager reads the current order+enablement and
  // writes a whole reordered/toggled set. The engine (index.js) wires
  // these to the RuntimeHandle's listDictPrefs/setDictPrefs, keeping the
  // panel engine-agnostic (Designer ruling 1).
  // With a folder they read/write that folder's own list (dictProfiles).
  listDictPrefs(folder?: string): Promise<DictPref[]>;
  setDictPrefs(prefs: DictPref[], folder?: string): Promise<void>;
  // The open book's folder and whether it has its own dictionary list;
  // drop that list. Optional: without them Settings shows the main list
  // only.
  dictScope?(): Promise<{folder: string | null; own: boolean}>;
  clearFolderDicts?(folder: string): Promise<void>;
  // "Did you mean": close headwords for a word nothing has. Optional.
  suggestWords?(text: string): Promise<string[]>;
  // F4 — the opt-in source-deletion toggle. Reads/writes the
  // keepSourcesAfterImport app setting (default keep=true). Applies to
  // FUTURE imports only (F4-FR7). Wired by index.js to the user.db
  // getKeepSources/setKeepSources helpers.
  getKeepSources(): Promise<boolean>;
  setKeepSources(keep: boolean): Promise<void>;
  // F7 — delete an already-imported dict. `confirmDeleteDict` shows the
  // device confirm dialog (showRattaDialog) and resolves true ONLY when the
  // user taps Delete; it is a host-mockable PORT (like F4's promptKeepDelete)
  // so the panel stays renderer-testable off-device. `deleteImportedDict`
  // wires to the RuntimeHandle and reports what was removed. Both are
  // OPTIONAL so the F3/F4 fakeActions (and a not-yet-wired engine) still
  // satisfy PopupActions; the panel guards on their presence.
  confirmDeleteDict?(name: string): Promise<boolean>;
  deleteImportedDict?(prefKey: string): Promise<DeleteResult>;
  // F5 — DB export. The panel's Export section lists the DBs to copy
  // (`listExportableDbs`), drives the in-panel folder chooser
  // (`listFolders` over the type-tagged FileUtils, `createFolder` over
  // makeDir), and on confirm calls `exportDbs(target)` which orchestrates
  // the space pre-check, plugin-dir guard, user.db checkpoint, and the
  // per-file copy off-device (the actual NativeFileUtils calls live in
  // index.js). All OPTIONAL so the F3/F4/F7 fakeActions still satisfy
  // PopupActions; the panel guards on their presence. `exportDbs` REJECTS
  // (with a localised reason) on the plugin-dir guard / no-space abort —
  // the panel surfaces that as the export-failure summary.
  listExportableDbs?(): Promise<DbFile[]>;
  // ADR-0011: write a Kindle-format copy of the lookup history
  // (EXPORT/SnDict/Kindle/vocab.db). Settings hides the button without it.
  exportKindleVocab?(): Promise<KindleExportOutcome>;
  listFolders?(parent: string): Promise<string[]>;
  createFolder?(path: string): Promise<boolean>;
  exportDbs?(targetDir: string): Promise<ExportSummary>;
  // F8 — DB restore (the inverse of export). `confirmRestore` shows the
  // device confirm dialog (showRattaDialog: "this REPLACES your current
  // dictionaries + saved words") and resolves true ONLY when the user
  // confirms; it is a host-mockable PORT (like F4's promptKeepDelete / F7's
  // confirmDeleteDict) so the panel stays renderer-testable off-device.
  // `restoreDbs(backupDir)` closes the writable handles, copies the backup
  // DBs over the live ones (NEVER base.db), and reports the per-file outcome;
  // the panel then shows "Restored: N — reopen the plugin to finish" (no auto
  // re-bootstrap). Both OPTIONAL so the existing fakeActions (and a not-yet-
  // wired engine) still satisfy PopupActions; the panel guards on presence.
  confirmRestore?(): Promise<boolean>;
  restoreDbs?(backupDir: string): Promise<RestoreSummary>;
  // ADR-0013 — reading-companion notes: add/edit/rename/delete, nicknames,
  // page-stamped lines, the series question and jump-back. OPTIONAL: when
  // absent (notes tables unavailable, or a test's fakeActions) the popup
  // keeps the plain add-definition form.
  notes?: NoteActions;
  // ADR-0013 — Find in book: pages of the open document that mention a
  // word or a note's names. OPTIONAL: absent in tests that don't need it.
  bookSearch?: BookSearch;
  // (No `notify` port: the only native dialog is the two-button confirm, so a
  // one-action acknowledgement showed two identical "Close" buttons. Results
  // are surfaced inline instead — the Save status and the export/restore
  // banner. Genuine two-choice confirmations use confirmDeleteDict /
  // confirmRestore.)
};

let popupActions: PopupActions | null = null;

export const setPopupActions = (actions: PopupActions): void => {
  popupActions = actions;
};

export const getPopupActions = (): PopupActions | null => popupActions;

let currentState: PopupState = {visible: false};
const listeners = new Set<Listener>();

const emit = (next: PopupState): void => {
  currentState = next;
  listeners.forEach(l => l(next));
};

export const showRecognizing = (ocrLabel?: string): void => {
  emit({visible: true, kind: 'recognizing', ocrLabel});
};

export const showDefinition = (
  result: LookupResult,
  ocrLabel?: string,
  editable?: boolean,
): void => {
  emit({visible: true, kind: 'result', ocrLabel, result, editable});
};

// ADR-0013 — the glossary browser (the sidebar Glossary button).
export const showGlossary = (): void => {
  emit({visible: true, kind: 'glossary'});
};

// A note opened from the glossary browser.
export const showNoteFromGlossary = (result: LookupResult): void => {
  emit({visible: true, kind: 'result', result, fromGlossary: true});
};

// A suggested name: the note form for it, with the way back to the
// glossary.
export const showNewNoteFromGlossary = (name: string): void => {
  emit({
    visible: true,
    kind: 'result',
    result: {queriedFor: name, hits: [], loading: []},
    fromGlossary: true,
    startNote: true,
  });
};

export const hideDefinition = (): void => {
  emit({visible: false});
};

// How fresh the native tool reading must be for a backdrop tap to act on
// it. The observer's toolDown (ACTION_DOWN) precedes the Pressable onPress
// (ACTION_UP) by the tap duration; anything older is a stale reading left
// over from an earlier gesture and must NOT authorise a close.
export const BACKDROP_TAP_RECENCY_MS = 400;

// Pen-only tap-outside-to-close policy (#32). Given the stamped tool
// reading of the tap that landed on the backdrop and the current clock,
// decide whether it should dismiss the popup. ONLY a recent stylus tip
// dismisses: eraser is deliberately EXCLUDED (the issue asked for the pen
// TIP; flip to `=== 'stylus' || === 'eraser'` in one line if that
// changes). A null reading (no native signal) or a reading older than the
// recency window → false, so a missing/ambiguous/stale signal is a
// fail-safe no-close, never a wrong dismiss.
export const shouldDismissOnBackdropTap = (
  reading: {tool: string; at: number} | null,
  now: number,
  windowMs: number = BACKDROP_TAP_RECENCY_MS,
): boolean =>
  reading !== null &&
  reading.tool === 'stylus' &&
  now - reading.at <= windowMs;

// Open the Settings panel, stashing the result the user was viewing so
// Back can restore it verbatim (F1). `snapshot` is undefined when opened
// from a non-result state (e.g. nothing to return to).
export const showSettings = (snapshot?: ResultSnapshot): void => {
  emit({visible: true, kind: 'settings', resume: snapshot});
};

// Leave the Settings panel: re-emit the stashed result (restoring its
// OCR label, editability, and active tab) when there is one, else close.
export const closeSettings = (): void => {
  const s = currentState;
  if (s.visible && s.kind === 'settings' && s.resume) {
    emit({visible: true, kind: 'result', ...s.resume});
  } else {
    emit({visible: false});
  }
};

export const getCurrentState = (): PopupState => currentState;

export const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const __testing__ = {
  reset: () => {
    listeners.clear();
    currentState = {visible: false};
    // Null the registry so suites don't leak actions across tests
    // (Designer flag 6).
    popupActions = null;
  },
};
