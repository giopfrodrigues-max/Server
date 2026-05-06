const STORAGE_KEY = "rpg_session_v1";

export interface SessionData {
  role: "master" | "player";
  sessionId: number;
  sessionName: string;
  sessionCode: string;
  token: string;
  characterId?: number;
  characterName?: string;
  playerName?: string;
}

export function saveSession(data: SessionData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function loadSession(): SessionData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionData;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function isMaster(session: SessionData | null): boolean {
  return session?.role === "master";
}
