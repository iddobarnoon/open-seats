"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconMessage } from "@/components/icons";
import type { Block } from "@/lib/partner-agent";

/**
 * Concierge conversations per studio (with History), shared by the Concierge page and the drawer that opens from
 * every other screen. Questions can carry a context node: the suggestion or class they are about. The floating Concierge button covers open questions everywhere, so inline
 * <AskConcierge> buttons sit only where the owner faces a decision or a setup workflow that a
 * conversation helps with: a recommendation, a class at risk, rule setup, a draft, joining a product.
 * Charts and metric tiles do not get one.
 */

export type Turn = { id?: string; receipts?: Record<number, string>; role: "user" | "assistant"; text: string; blocks?: Block[]; chips?: string[]; decisions?: Record<number, "done" | "dismissed">; by?: string; err?: boolean; about?: string };
export type Thread = { id: string; title: string; updatedAt: number; turns: Turn[] };
/** A context node: the thing on screen a question is about. Shown as a card above the concierge input. */
export type CtxNode = { title: string; sub?: string };

type Ctx = {
  studioId: string;
  turns: Turn[];
  busy: boolean;
  /** `about` undefined: use the attached context; null: no context. */
  ask: (text: string, about?: CtxNode | null) => void;
  decide: (turn: Turn, block: number, text?: string) => void;
  /** Starts a new chat; the current one stays in History. */
  reset: () => void;
  threads: Thread[];
  activeId: string;
  selectThread: (id: string) => void;
  deleteThread: (id: string) => void;
  /** Context attached to the next questions, until the owner removes it. */
  context: CtxNode | null;
  setContext: (c: CtxNode | null) => void;
  /** What the owner has open on the page right now (a suggestion, a class). The floating button offers to ask about it. */
  onScreen: CtxNode | null;
  setOnScreen: (c: CtxNode | null) => void;
  /** The drawer is open (always false on the Concierge page, where the chat is the page). */
  open: boolean;
  setOpen: (open: boolean) => void;
  /** True on the Concierge page: asks go into the page instead of the drawer. */
  inline: boolean;
};

const ConciergeCtx = createContext<Ctx | null>(null);
const NO_TURNS: Turn[] = [];
const newId = () => `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const titleOf = (turns: Turn[]) => {
  const first = turns.find((t) => t.role === "user");
  if (!first) return "New chat";
  const t = first.about ?? first.text;
  return t.length > 48 ? `${t.slice(0, 47).trimEnd()}…` : t;
};
const wire = (t: Turn) => (t.role === "user" && t.about ? `[About: ${t.about}] ${t.text}` : [t.text, ...Object.values(t.receipts ?? {})].join("\n"));

export function ConciergeProvider({ studioId, inline, children }: { studioId: string; inline: boolean; children: ReactNode }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState<string>(() => newId());
  const [busy, setBusy] = useState(false);
  const [open, setOpenState] = useState(false);
  const [context, setContext] = useState<CtxNode | null>(null);
  const [onScreen, setOnScreen] = useState<CtxNode | null>(null);
  const threadsRef = useRef(threads);
  const activeRef = useRef(activeId);
  useEffect(() => { activeRef.current = activeId; }, [activeId]);
  // Chats are kept in local storage per studio, so History survives reloads and moving between tabs.
  const storeKey = `os-concierge-threads:${studioId}`;
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) {
        const t = (JSON.parse(saved) as Thread[]).filter((x) => x && Array.isArray(x.turns));
        threadsRef.current = t;
        void Promise.resolve().then(() => { setThreads(t); if (t[0]) setActiveId(t[0].id); });
      }
    } catch { /* storage unavailable: start empty */ }
    void Promise.resolve().then(() => { loaded.current = true; });
  }, [storeKey]);
  useEffect(() => {
    threadsRef.current = threads;
    if (!loaded.current) return;
    try { localStorage.setItem(storeKey, JSON.stringify(threads.filter((t) => t.turns.length).slice(0, 30).map((t) => ({ ...t, turns: t.turns.slice(-40) })))); } catch { /* storage full or unavailable */ }
  }, [threads, storeKey]);
  const busyRef = useRef(false);
  const removed = useRef(new Set<string>());

  const write = useCallback((id: string, f: (turns: Turn[]) => Turn[]) => {
    setThreads((all) => {
      if (removed.current.has(id)) return all;
      const cur = all.find((t) => t.id === id);
      const turns = f(cur?.turns ?? []);
      const next: Thread = { id, title: titleOf(turns), updatedAt: Date.now(), turns };
      const out = [next, ...all.filter((t) => t.id !== id)];
      threadsRef.current = out;
      return out;
    });
  }, []);

  const ask = useCallback(async (text: string, about?: CtxNode) => {
    if (!text.trim() || busyRef.current) return;
    const id = activeRef.current;
    const node = about ?? null;
    const turn: Turn = { role: "user", text, ...(node ? { about: node.sub ? `${node.title} (${node.sub})` : node.title } : {}) };
    const prev = threadsRef.current.find((t) => t.id === id)?.turns ?? [];
    const next = [...prev, turn];
    write(id, () => next);
    busyRef.current = true; setBusy(true);
    try {
      const r = await fetch(`/api/partner/${studioId}/chat`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.filter((t) => !t.err).map((t) => ({ role: t.role, text: wire(t) })) }),
      });
      const j = await r.json();
      write(id, (t) => [...t, r.ok ? { id: newId(), role: "assistant", text: j.reply, blocks: j.blocks, chips: j.chips, by: j.by } : { role: "assistant", text: j.error ?? "Something went wrong.", err: true }]);
    } catch {
      write(id, (t) => [...t, { role: "assistant", text: "Couldn't reach the server. Try again.", err: true }]);
    }
    busyRef.current = false; setBusy(false);
  }, [studioId, write]);

  const decide = useCallback((turn: Turn, block: number, text?: string) => {
    // Keep receipts with the original proposal even if another question arrived while saving.
    write(activeId, turns => turns.map((t): Turn => {
      if (turn.id ? t.id !== turn.id : t !== turn) return t;
      return {
        ...t, decisions: { ...t.decisions, [block]: text ? "done" : "dismissed" },
        ...(text ? { receipts: { ...t.receipts, [block]: text } } : {}),
      };
    }));
    if (text) window.dispatchEvent(new Event("partner:data-changed"));
  }, [activeId, write]);
  const reset = useCallback(() => { const id = newId(); activeRef.current = id; setActiveId(id); setContext(null); }, []);
  const selectThread = useCallback((id: string) => { activeRef.current = id; setActiveId(id); setContext(null); }, []);
  const deleteThread = useCallback((id: string) => {
    removed.current.add(id);
    setThreads((all) => all.filter((t) => t.id !== id));
    if (activeRef.current === id) { const nid = newId(); activeRef.current = nid; setActiveId(nid); }
  }, []);
  const setOpen = useCallback((o: boolean) => setOpenState(o && !inline), [inline]);
  const turns = threads.find((t) => t.id === activeId)?.turns ?? NO_TURNS;

  const value = useMemo<Ctx>(() => ({
    studioId, turns, busy, ask: (t, a) => void ask(t, a === undefined ? context ?? undefined : a ?? undefined), decide, reset, threads: threads.filter((t) => t.turns.length), activeId, selectThread, deleteThread,
    context, setContext, onScreen, setOnScreen, open: open && !inline, setOpen, inline,
  }), [studioId, turns, busy, ask, decide, reset, threads, activeId, selectThread, deleteThread, context, onScreen, open, inline, setOpen]);
  return <ConciergeCtx.Provider value={value}>{children}</ConciergeCtx.Provider>;
}

/** Marks what the owner has open on the page, so the concierge button can offer to ask about it. Clears on close. */
export function useOnScreen(node: CtxNode | null) {
  const c = useContext(ConciergeCtx);
  const set = c?.setOnScreen;
  const title = node?.title, sub = node?.sub;
  useEffect(() => {
    if (!set) return;
    set(title ? { title, ...(sub ? { sub } : {}) } : null);
    return () => set(null);
  }, [set, title, sub]);
}

export function useConcierge() {
  const c = useContext(ConciergeCtx);
  if (!c) throw new Error("useConcierge needs a ConciergeProvider");
  return c;
}

/**
 * A way into the concierge from anywhere: opens the drawer and asks `prompt`.
 * `pill` shows a label, `icon` is a quiet round button for dense rows and card headers.
 */
/** Ask buttons use a chat glyph; the spark is kept for concierge suggestions only (2026-12-13 review). */
const SPIN = "inline-grid place-items-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:transform-none";

export function AskConcierge({ prompt, label = "Ask concierge", variant = "pill", size = "sm", className = "", about }: {
  prompt: string; label?: string; variant?: "pill" | "icon"; size?: "sm" | "lg"; className?: string; about?: CtxNode;
}) {
  const c = useContext(ConciergeCtx);
  if (!c) return null;
  const go = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    c.setOpen(true);
    c.setContext(about ?? null);
    c.ask(prompt, about ?? null);
  };
  if (variant === "icon") {
    return (
      <button type="button" onClick={go} aria-label={`${label}: ${prompt}`} title={prompt}
        className={`group grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors duration-200 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}>
        <span className={SPIN}><IconMessage size={16} /></span>
      </button>
    );
  }
  return (
    <button type="button" onClick={go} title={prompt}
      className={`inline-flex h-10 w-fit shrink-0 items-center gap-1.5 rounded-full bg-secondary text-[14px] font-medium text-ink ${size === "lg" ? "px-5" : "px-4"} transition-colors duration-200 hover:bg-secondary-hover ${className}`}>
      <IconMessage size={16} />{label}
    </button>
  );
}
