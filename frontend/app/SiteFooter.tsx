"use client";

import { useEffect, useState } from "react";
import { base, key } from "./data";

type VisitCounts = { total: number; today: number };
const sessionKey = "uap-archive-visit-v1";
let sessionId: string | undefined;
let request: Promise<VisitCounts> | undefined;

function visitSession() {
  if (sessionId) return sessionId;
  sessionId = crypto.randomUUID();
  try {
    const stored = sessionStorage.getItem(sessionKey);
    if (
      stored &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(stored)
    ) {
      sessionId = stored;
    } else {
      sessionStorage.setItem(sessionKey, sessionId);
    }
  } catch {
    // Storage can be disabled. The in-memory ID still covers navigation.
  }
  return sessionId;
}

async function loadVisits() {
  const response = await fetch(base + "/rest/v1/rpc/count_visit", {
    method: "POST",
    headers: { apikey: key!, "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: visitSession() }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Visit counter unavailable");
  const result = await response.json();
  if (
    ![result?.total, result?.today].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    throw new Error("Invalid visit counts");
  return result as VisitCounts;
}

export default function SiteFooter({
  en,
  expanded,
}: {
  en: boolean;
  expanded: boolean;
}) {
  const [counts, setCounts] = useState<VisitCounts>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!base || !key) return;
    let active = true;
    request ??= loadVisits().catch((error) => {
      request = undefined;
      throw error;
    });
    request
      .then((value) => active && setCounts(value))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, []);

  const number = new Intl.NumberFormat(en ? "en" : "cs");
  return (
    <footer
      className={
        "archive-footer" + (expanded ? " archive-footer-expanded" : "")
      }
    >
      <div>
        <strong>
          {en ? "UAP · Czech source archive" : "UAP · Český archiv pramenů"}
        </strong>
        {expanded && (
          <p>
            {en
              ? "Independent Czech project. Original sources at "
              : "Nezávislý český projekt. Originály na "}
            <a href="https://www.war.gov/UFO/">war.gov/UFO</a>.
          </p>
        )}
        {expanded && (
          <p>
            © Jaroslav Svoboda ·{" "}
            <a href="https://github.com/svoboda-koduje/ufo-analytics">GitHub</a>
          </p>
        )}
      </div>
      <div
        className="archive-visits"
        role="status"
        aria-label={en ? "Visit counter" : "Počitadlo návštěv"}
        title={
          en
            ? "One count per browser tab session. Today uses Prague time."
            : "Jedno započtení za relaci karty prohlížeče. Dnešek podle pražského času."
        }
      >
        {counts ? (
          <>
            <span>
              <b>{number.format(counts.total)}</b>{" "}
              {en ? "visits total" : "návštěv celkem"}
            </span>
            <span>
              <b>{number.format(counts.today)}</b> {en ? "today" : "dnes"}
            </span>
          </>
        ) : (
          <span>
            {!base || !key || failed
              ? en
                ? "Visit counter unavailable"
                : "Počitadlo návštěv není dostupné"
              : en
                ? "Loading visits…"
                : "Načítám návštěvy…"}
          </span>
        )}
      </div>
    </footer>
  );
}
