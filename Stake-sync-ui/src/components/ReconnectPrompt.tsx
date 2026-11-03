import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/context";
import type { Provider } from "../data/types";
import type { MineItem } from "../data/useMine";
import { api } from "../lib/api";
import { CONNECTABLE, isLinked } from "../lib/connections";
import { ConnectProviderSheet } from "./ConnectProvider";

const DISMISSED = "stakesync.reconnectDismissed";

function dismissedList(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISSED) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/**
 * Pops up when a running challenge can't be checked: an account it uses stopped working or isn't
 * linked. One provider at a time; closing it waits until the next visit.
 */
export function ReconnectPrompt() {
  const { session } = useAuth();
  const [mine, setMine] = useState<MineItem[] | null>(null);
  const [dismissed, setDismissed] = useState(dismissedList);
  const signedIn = Boolean(session);
  // Reload when links change, e.g. right after reconnecting.
  const linkKey = `${(session?.connected ?? []).join(",")}|${(session?.needsReconnect ?? []).join(",")}`;

  useEffect(() => {
    if (!signedIn) return;
    const ctrl = new AbortController();
    api<{ challenge: MineItem["c"]; participation: MineItem["p"] }[]>(
      "/me/challenges",
      { signal: ctrl.signal },
    )
      .then((rows) =>
        setMine(rows.map((r) => ({ c: r.challenge, p: r.participation }))),
      )
      // Only a nudge: the pages themselves report load problems.
      .catch(() => {});
    return () => ctrl.abort();
  }, [signedIn, linkKey]);

  const needed = useMemo(() => {
    if (!mine || !session) return [];
    const linked = session.connected ?? [];
    const broken = session.needsReconnect ?? [];
    const out = new Map<Provider, boolean>();
    for (const { c, p } of mine) {
      if (
        !["live", "settling"].includes(c.status) ||
        (p.status && p.status !== "active")
      )
        continue;
      for (const prov of c.providers) {
        if (!CONNECTABLE.includes(prov)) continue;
        if (broken.includes(prov)) out.set(prov, true);
        else if (!isLinked(prov, linked, c.verification))
          out.set(prov, out.get(prov) ?? false);
      }
    }
    return [...out].filter(([prov]) => !dismissed.includes(prov));
  }, [mine, session, dismissed]);

  if (!needed.length) return null;
  const [provider, reconnect] = needed[0];

  function dismiss() {
    const next = [...dismissed, provider];
    setDismissed(next);
    try {
      sessionStorage.setItem(DISMISSED, JSON.stringify(next));
    } catch {
      // storage blocked: it stays closed until the page reloads
    }
  }

  return (
    <ConnectProviderSheet
      provider={provider}
      reconnect={reconnect}
      onClose={dismiss}
      onConnected={dismiss}
    />
  );
}
