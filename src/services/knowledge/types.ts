export interface Chunk {
  id: string;
  docId: string;
  docName: string;
  /** Human locator shown in source chips, e.g. "p. 4" or "rows 13–27". */
  locator: string;
  text: string;
}

export interface Passage extends Chunk {
  score: number;
}
