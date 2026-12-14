"use client";

// A board's notes (spec "Boards"): masonry by CSS columns (2 on phones, 3–4
// on wide screens), newest first, 20 at a time – more load by themselves
// when the end comes into view, with "Load more" as the fallback (keyset
// cursor before_at / before_id). A link to #note-<id> scrolls to the note
// (loading older pages if needed). Opening the own or a team board marks it
// read (markSugarSeen).
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { markSugarSeen } from "@/app/actions/sugar";
import { Button } from "@/components/ui";
import { supabase } from "@/lib/supabase/client";
import { BOARD_PAGE_SIZE, loadSugarBoard, type BoardRef, type SugarCursor, type SugarNote, type SugarTeam } from "@/lib/sugar/load";
import { mergeNotes, noteAnchor } from "@/lib/sugar/ui";
import { NoteCard } from "@/components/sugar/NoteCard";
import { SkeletonNotes } from "@/components/sugar/BoardChrome";

/** How many older pages a #note- link may load to find its note. */
const DEEP_LINK_PAGES = 5;

export function BoardNotes({
  board,
  tab,
  initial,
  next: initialNext,
  viewerId,
  now,
  empty,
  markSeen,
}: {
  board: BoardRef;
  tab: "public" | "private";
  initial: SugarNote[];
  next: SugarCursor | null;
  viewerId: string;
  now: number;
  empty: React.ReactNode;
  /** Mark this board read ('me' or the team) once shown; refresh when there was something unread. */
  markSeen?: { board: "me" | SugarTeam; refresh: boolean } | null;
}) {
  const router = useRouter();
  const [notes, setNotes] = useState(initial);
  const [next, setNext] = useState(initialNext);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  // A refresh (after an action elsewhere) brings new first-page data.
  const [seenInitial, setSeenInitial] = useState(initial);
  if (initial !== seenInitial) {
    setSeenInitial(initial);
    // The fresh first page, then the older pages already loaded (notes before its last one).
    const last = initial.at(-1);
    setNotes((shown) => mergeNotes(initial, last && initialNext ? shown.filter((n) => n.created_at < last.created_at) : []));
    if (!initialNext) setNext(null);
  }

  const loadMore = useCallback(async (): Promise<SugarNote[]> => {
    if (busy.current || !next) return [];
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const page = await loadSugarBoard(supabase, board, tab, next, BOARD_PAGE_SIZE);
      setNotes((shown) => mergeNotes(shown, page.notes));
      setNext(page.next);
      return page.notes;
    } catch {
      setFailed(true);
      return [];
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [board, tab, next]);

  // Infinite scroll: load when the end of the list comes near.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next || failed) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && void loadMore(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [next, failed, loadMore]);

  // Mark read once.
  const marked = useRef(false);
  useEffect(() => {
    if (!markSeen || marked.current) return;
    marked.current = true;
    void markSugarSeen({ board: markSeen.board }).then((r) => r.ok && markSeen.refresh && router.refresh());
  }, [markSeen, router]);

  // #note-<id>: scroll to it, focus it, ring it for a moment.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (!hash.startsWith("note-")) return;
    deepLinked.current = true;
    let cancelled = false;
    void (async () => {
      let cursor = initialNext;
      for (let i = 0; i <= DEEP_LINK_PAGES && !cancelled; i++) {
        const el = document.getElementById(hash);
        if (el) {
          el.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          el.focus({ preventScroll: true });
          setHighlight(hash);
          setTimeout(() => !cancelled && setHighlight(null), 2500);
          return;
        }
        if (!cursor) return;
        const page = await loadSugarBoard(supabase, board, tab, cursor, BOARD_PAGE_SIZE).catch(() => null);
        if (!page) return;
        setNotes((shown) => mergeNotes(shown, page.notes));
        setNext(page.next);
        cursor = page.next;
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [board, tab, initialNext]);

  const remove = useCallback((id: string) => setNotes((shown) => shown.filter((n) => n.id !== id)), []);

  if (!notes.length) return <>{empty}</>;
  return (
    <section aria-label="Notes">
      <h2 className="sr-only">Notes</h2>
      <ul className="columns-2 gap-2.5 sm:gap-3 lg:columns-3 xl:columns-4" data-testid="board-notes">
        {notes.map((note, i) => (
          <li key={note.id} className="mb-2.5 break-inside-avoid sm:mb-3">
            <NoteCard note={note} viewerId={viewerId} index={i} now={now} onRemoved={remove} highlight={highlight === noteAnchor(note.id)} arrive={now - Date.parse(note.created_at) < 20_000} />
          </li>
        ))}
      </ul>
      <div ref={sentinel} aria-hidden="true" />
      {loading && (
        <div className="mt-3">
          <SkeletonNotes count={4} />
        </div>
      )}
      {next && (
        <div className="mt-4 flex flex-col items-center gap-2">
          {failed && <p className="text-sm text-red-700">The next notes did not load.</p>}
          <Button type="button" variant="outline" onClick={() => void loadMore()} disabled={loading} data-testid="load-more">
            {loading ? "Loading…" : failed ? "Try again" : "Load more"}
          </Button>
        </div>
      )}
    </section>
  );
}
