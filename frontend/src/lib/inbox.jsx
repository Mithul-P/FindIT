import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { useAuth } from "./auth";
import { first, lineOf, lower } from "./format";

const POLL = 20000;
const STRONG = 0.5; // same as NOTIFY_MATCH_SCORE on the server
const InboxCtx = createContext(null);
export const useInbox = () => useContext(InboxCtx);

/** The signed-in person's matches and alerts, shared by the header, home and matches pages. */
export function InboxProvider({ children }) {
  const { user } = useAuth();
  const [matches, setMatches] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState("");
  const count = useRef(null);
  const who = useRef(null);

  const refresh = useCallback(async () => {
    const asked = who.current;
    if (!asked) return;
    try {
      const [ms, ns] = await Promise.all([api.myMatches(), api.notifications()]);
      if (who.current !== asked) return; // logged out, or in as someone else, while loading
      setMatches(ms); setAlerts(ns); setError("");
    } catch (e) {
      if (who.current === asked) setError(e.message);
    }
  }, []);

  useEffect(() => {
    who.current = user?.id ?? null;
    count.current = null;
    setMatches(null); setAlerts(null); setError("");
    if (!user) return;
    refresh();
    const t = setInterval(async () => {
      try {
        const { unread } = await api.unread();
        if (count.current !== null && unread !== count.current) refresh();
        count.current = unread;
      } catch { /* offline for a moment: the next poll tries again */ }
    }, POLL);
    return () => clearInterval(t);
  }, [user?.id, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = useCallback(async (ids) => {
    if (!ids.length) return;
    setAlerts((all) => all && all.map((a) => (ids.includes(a.id) ? { ...a, read: true } : a)));
    await Promise.allSettled(ids.map(api.markRead));
  }, []);
  const readAll = useCallback(async () => {
    await api.markAllRead();
    setAlerts((all) => all && all.map((a) => ({ ...a, read: true })));
  }, []);

  const value = useMemo(() => {
    const fresh = new Set((alerts || []).filter((a) => a.kind === "match" && !a.read).map((a) => a.link));
    const threads = (matches || []).map((m) => describe(m, user, fresh));
    threads.sort((a, b) => !!b.need - !!a.need || b.active - a.active || b.match.score - a.match.score);
    return {
      loading: !!user && !matches && !error, error, refresh, read, readAll,
      alerts: alerts || [], unread: (alerts || []).filter((a) => !a.read).length,
      threads, jobs: threads.filter((t) => t.need),
    };
  }, [matches, alerts, error, user, refresh, read, readAll]);

  return <InboxCtx.Provider value={value}>{children}</InboxCtx.Provider>;
}

/** One match from the signed-in person's side: whose post is whose, and what it needs from them. */
function describe(match, user, fresh) {
  const lostIsMine = match.lost_item.owner.id === user?.id;
  const mine = lostIsMine ? match.lost_item : match.found_item, theirs = lostIsMine ? match.found_item : match.lost_item;
  const name = first(theirs.owner.name), thing = lower(mine.title), claim = match.last_claim, last = match.last_message;
  const closed = mine.status !== "open" || theirs.status !== "open";
  let need = null, state;

  if (claim?.status === "accepted") state = "Returned";
  else if (closed) state = "Closed";
  else if (claim?.status === "pending") {
    state = claim.claimant_id === user?.id ? `Waiting for ${name}` : "Claim to review";
    if (claim.claimant_id !== user?.id) {
      need = {
        title: lostIsMine ? `${name} says they found your ${thing}` : `${name} says the ${thing} you found is theirs`,
        text: `“${claim.text}”`, action: "Review claim",
      };
    }
  } else if (last && last.sender_id !== user?.id) {
    state = "New message";
    need = { title: `${name} wrote about ${lostIsMine ? "your" : "the"} ${thing}`, text: `“${last.body}”`, action: "Reply" };
  } else {
    state = claim?.status === "rejected" ? "Claim rejected" : last ? "Chatting" : "New match";
    if (!last && !claim && fresh.has(`/matches/${match.id}`)) {
      need = {
        title: lostIsMine ? `Someone may have found your ${thing}` : `Someone may have lost the ${thing} you found`,
        text: `${theirs.title}. ${lineOf(theirs)}`, action: "See match",
      };
    }
  }
  const active = !!(claim || last);
  return { id: match.id, match, mine, theirs, who: name, need, state, active, strong: active || match.score >= STRONG };
}
