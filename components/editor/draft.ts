/** Notes that weren't saved yet, kept in this browser. Without storage (a private window, an iframe) there are none. */
const key = (userEntryId: number) => `medialog:draft:${userEntryId}`;

export const readDraft = (userEntryId: number): string | null => {
  try {
    return localStorage.getItem(key(userEntryId));
  } catch {
    return null;
  }
};
export const writeDraft = (userEntryId: number, notes: string | null) => {
  try {
    if (notes === null) localStorage.removeItem(key(userEntryId));
    else localStorage.setItem(key(userEntryId), notes);
  } catch {
    // Nothing to be done, and nothing lost that isn't on the screen.
  }
};
