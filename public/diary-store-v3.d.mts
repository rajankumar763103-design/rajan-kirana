import type { NotebookSnapshot } from "../app/mydiary/_lib/snapshot";

type Saved = NotebookSnapshot & { savedAt: number; validUntil: number };
export function savedDiary(version: 2): Promise<Saved | null>;
export function savedDiary(version?: 1): Promise<{ savedAt: number } | null>;
export function syncDiary(options?: {
  version?: number;
  afterEdit?: boolean;
  scope?: string;
  onSnapshot?: (snapshot: NotebookSnapshot) => void;
}): Promise<string>;
export function saveNotebook(snapshot: NotebookSnapshot): Promise<string>;
export function clearDiary(
  reason: "login" | "logout" | "denied",
): Promise<void>;
export function finishLogin(): Promise<void>;
export function sendLogout(): Promise<boolean>;
export function diaryBlock(): Promise<string | null>;
export function onDiaryChange(listener: () => void): () => void;
