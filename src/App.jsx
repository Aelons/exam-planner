import { useState, useMemo, useEffect } from "react";

// ---------- themes ----------
const THEMES = {
  light: {
    paper: "#FAFBF7",
    paperGlow: "radial-gradient(1200px 600px at 80% -10%, #FFF3C4 0%, rgba(255,243,196,0) 60%), radial-gradient(900px 500px at -10% 30%, #E0F5F2 0%, rgba(224,245,242,0) 55%)",
    grid: "#E4E9E0",
    ink: "#1E2A44",
    inkSoft: "#5A6478",
    card: "#FFFFFF",
    cardHead: "#F6F8F3",
    highlight: "#FFE066",
    coral: "#FF6B6B",
    teal: "#2EC4B6",
    pencil: "#8A8F98",
    shadow: "rgba(30,42,68,0.10)",
    chipBgAlpha: "18",
    blockBgAlpha: "16",
    errorBg: "#FFF1F1",
    examEveBg: "#FFF6F6",
  },
  dark: {
    paper: "#12151F",
    paperGlow: "radial-gradient(1200px 600px at 80% -10%, rgba(255,224,102,0.08) 0%, rgba(255,224,102,0) 60%), radial-gradient(900px 500px at -10% 30%, rgba(46,196,182,0.10) 0%, rgba(46,196,182,0) 55%)",
    grid: "#232838",
    ink: "#EDF0F7",
    inkSoft: "#9AA3B8",
    card: "#1A1F2E",
    cardHead: "#161B28",
    highlight: "#FFD84D",
    coral: "#FF7B7B",
    teal: "#3AD6C8",
    pencil: "#6B7385",
    shadow: "rgba(0,0,0,0.45)",
    chipBgAlpha: "26",
    blockBgAlpha: "22",
    errorBg: "#2A1A1E",
    examEveBg: "#241A20",
  },
};

const TOPIC_COLORS = [
  "#FF6B6B", "#4D96FF", "#2EC4B6", "#F4A261", "#9B5DE5",
  "#7CB518", "#E63946", "#00B4D8", "#D62873", "#FFB800",
  "#8338EC", "#06A77D", "#FB5607", "#3D5A80", "#C1121F", "#5F0F40",
];

const DIFF = [
  { v: 1, label: "Easy" },
  { v: 2, label: "Medium" },
  { v: 3, label: "Hard" },
];

const STORAGE_KEY = "exam-study-planner-state";

// ---------- helpers ----------
const dayMs = 86400000;
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fmtDay = (d) => d.toLocaleDateString("en-US", { weekday: "short" });
const fmtDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function reviveDates(plan) {
  if (!plan) return null;
  const days = plan.days.map((d) => ({ ...d, date: new Date(d.date) }));
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return { ...plan, days, weeks };
}

function buildPlan(examDate, topics, hoursPerDay) {
  const today = startOfDay(new Date());
  const exam = startOfDay(examDate);
  const totalDays = Math.round((exam - today) / dayMs);
  if (totalDays < 1 || topics.length === 0) return null;

  const studyDays = Math.max(totalDays - 1, 1);
  const totalWeight = topics.reduce((s, t) => s + t.diff, 0);
  const totalHours = studyDays * hoursPerDay;

  const alloc = topics.map((t) => ({
    ...t,
    hours: Math.max((t.diff / totalWeight) * totalHours * 0.8, 0.5),
  }));

  const days = Array.from({ length: totalDays }, (_, i) => ({
    date: new Date(today.getTime() + (i + 1) * dayMs),
    blocks: [],
    used: 0,
  }));

  let di = 0;
  const firstDay = {};
  for (const t of alloc) {
    let remaining = t.hours;
    while (remaining > 0 && di < studyDays) {
      const free = hoursPerDay - days[di].used;
      if (free <= 0.24) { di++; continue; }
      const chunk = Math.round(Math.min(remaining, free, 2) * 2) / 2 || 0.5;
      days[di].blocks.push({ name: t.name, hours: chunk, type: "learn", color: t.color });
      days[di].used += chunk;
      if (firstDay[t.name] === undefined) firstDay[t.name] = di;
      remaining -= chunk;
      if (days[di].used >= hoursPerDay - 0.24) di++;
    }
  }

  for (const t of alloc) {
    const f = firstDay[t.name];
    if (f === undefined) continue;
    for (const gap of [2, 5]) {
      const idx = f + gap;
      if (idx < studyDays && days[idx].used + 0.5 <= hoursPerDay + 0.5) {
        days[idx].blocks.push({ name: t.name, hours: 0.5, type: "review", color: t.color });
        days[idx].used += 0.5;
      }
    }
  }

  if (totalDays >= 2) {
    days[totalDays - 1].blocks = [
      { name: "Full review — skim all notes, redo hardest problems", hours: Math.min(hoursPerDay, 3), type: "final", color: "#FFB800" },
      { name: "Rest early. Sleep beats cramming.", hours: 0, type: "rest", color: "#3AD6C8" },
    ];
    days[totalDays - 1].used = Math.min(hoursPerDay, 3);
  }

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  return { days, weeks, totalDays };
}

function Swipe({ children, color, dark }) {
  return (
    <span style={{ position: "relative", display: "inline-block", padding: "0 6px" }}>
      <span style={{
        position: "absolute", left: 0, right: 0, bottom: "8%", height: "45%",
        background: color, transform: "skewX(-8deg)", zIndex: 0, borderRadius: 3,
        opacity: dark ? 0.32 : 0.9,
      }} />
      <span style={{ position: "relative", zIndex: 1 }}>{children}</span>
    </span>
  );
}

function BackgroundDecor({ dark }) {
  const o = dark ? 0.28 : 0.55;
  const noteO = dark ? 0.35 : 0.85;
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {/* coral squiggle — top left */}
      <svg style={{ position: "absolute", top: "14%", left: "3%", opacity: o, animation: "floatA 9s ease-in-out infinite" }}
        width="130" height="40" viewBox="0 0 130 40" fill="none">
        <path d="M4 20 Q 20 2, 36 20 T 68 20 T 100 20 T 126 20" stroke="#FF6B6B" strokeWidth="4" strokeLinecap="round" />
      </svg>
      {/* dashed circle — right */}
      <svg style={{ position: "absolute", top: "30%", right: "4%", opacity: o, animation: "floatB 12s ease-in-out infinite" }}
        width="90" height="90" viewBox="0 0 90 90" fill="none">
        <circle cx="45" cy="45" r="38" stroke="#4D96FF" strokeWidth="3.5" strokeDasharray="10 9" strokeLinecap="round" />
      </svg>
      {/* sparkle stars */}
      {[
        { top: "9%", right: "16%", size: 26, color: "#FFD84D", anim: "floatB 8s ease-in-out infinite" },
        { top: "58%", left: "5%", size: 20, color: "#2EC4B6", anim: "floatA 10s ease-in-out infinite" },
        { top: "76%", right: "9%", size: 30, color: "#9B5DE5", anim: "floatC 11s ease-in-out infinite" },
        { top: "42%", left: "10%", size: 14, color: "#F4A261", anim: "floatB 9s ease-in-out infinite" },
      ].map((s, i) => (
        <svg key={i} style={{ position: "absolute", ...s, width: s.size, height: s.size, opacity: o, animation: s.anim }}
          viewBox="0 0 24 24" fill={s.color}>
          <path d="M12 0 C13 7, 17 11, 24 12 C17 13, 13 17, 12 24 C11 17, 7 13, 0 12 C7 11, 11 7, 12 0 Z" />
        </svg>
      ))}
      {/* zigzag — bottom left */}
      <svg style={{ position: "absolute", bottom: "12%", left: "6%", opacity: o, animation: "floatC 10s ease-in-out infinite" }}
        width="100" height="30" viewBox="0 0 100 30" fill="none">
        <path d="M2 26 L 18 6 L 34 26 L 50 6 L 66 26 L 82 6 L 98 26" stroke="#2EC4B6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* sticky notes — bottom right */}
      <div style={{
        position: "absolute", bottom: "6%", right: "5%", width: 74, height: 74,
        background: dark ? "#8a7a1f" : "#FFE066", opacity: noteO, borderRadius: 6,
        transform: "rotate(-7deg)", boxShadow: "3px 4px 8px rgba(0,0,0,0.15)",
        animation: "floatA 13s ease-in-out infinite",
      }}>
        <div style={{
          position: "absolute", right: 0, bottom: 0, width: 0, height: 0,
          borderStyle: "solid", borderWidth: "0 0 18px 18px",
          borderColor: `transparent transparent ${dark ? "#12151F" : "#e6c94d"} transparent`,
          filter: "brightness(0.92)",
        }} />
      </div>
      <div style={{
        position: "absolute", bottom: "13%", right: "10%", width: 56, height: 56,
        background: dark ? "#1f6b63" : "#B8EDE8", opacity: noteO, borderRadius: 6,
        transform: "rotate(6deg)", boxShadow: "3px 4px 8px rgba(0,0,0,0.12)",
        animation: "floatB 11s ease-in-out infinite",
      }} />
      {/* plus signs */}
      {[
        { top: "22%", left: "18%" }, { top: "68%", right: "20%" }, { top: "86%", left: "14%" },
      ].map((p, i) => (
        <svg key={`p${i}`} style={{ position: "absolute", ...p, opacity: o * 0.8, animation: "floatC 9s ease-in-out infinite" }}
          width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 1 V15 M1 8 H15" stroke={dark ? "#9AA3B8" : "#8A8F98"} strokeWidth="3" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  );
}

export default function ExamPlanner() {
  const initial = useMemo(() => loadState(), []);

  const [dark, setDark] = useState(initial?.dark ?? false);
  const C = THEMES[dark ? "dark" : "light"];

  const [examName, setExamName] = useState(initial?.examName ?? "");
  const [examDate, setExamDate] = useState(initial?.examDate ?? "");
  const [hoursPerDay, setHoursPerDay] = useState(initial?.hoursPerDay ?? 2);
  const [topics, setTopics] = useState(initial?.topics ?? []);
  const [topicInput, setTopicInput] = useState("");
  const [topicDiff, setTopicDiff] = useState(2);
  const [plan, setPlan] = useState(() => reviveDates(initial?.plan ?? null));
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(initial?.collapsed ?? {});
  const [colorPicker, setColorPicker] = useState(null);

  useEffect(() => {
    const state = { dark, examName, examDate, hoursPerDay, topics, plan, collapsed };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [dark, examName, examDate, hoursPerDay, topics, plan, collapsed]);

  const daysLeft = useMemo(() => {
    if (!examDate) return null;
    return Math.round((startOfDay(new Date(examDate + "T00:00:00")) - startOfDay(new Date())) / dayMs);
  }, [examDate]);

  const addTopic = () => {
    const name = topicInput.trim();
    if (!name) return;
    if (topics.some((t) => t.name.toLowerCase() === name.toLowerCase())) return;
    const used = new Set(topics.map((t) => t.color));
    const color = TOPIC_COLORS.find((c) => !used.has(c)) || TOPIC_COLORS[topics.length % TOPIC_COLORS.length];
    setTopics([...topics, { name, diff: topicDiff, color }]);
    setTopicInput("");
  };

  const removeTopic = (name) => {
    setTopics(topics.filter((t) => t.name !== name));
    if (colorPicker === name) setColorPicker(null);
  };

  const setTopicColor = (name, color) => {
    setTopics(topics.map((t) => (t.name === name ? { ...t, color } : t)));
    if (plan) {
      setPlan({
        ...plan,
        days: plan.days.map((d) => ({
          ...d,
          blocks: d.blocks.map((b) => (b.name === name ? { ...b, color } : b)),
        })),
        weeks: plan.weeks.map((w) => w.map((d) => ({
          ...d,
          blocks: d.blocks.map((b) => (b.name === name ? { ...b, color } : b)),
        }))),
      });
    }
  };

  const generate = () => {
    setError("");
    if (!examDate) { setError("Pick your exam date first."); return; }
    if (daysLeft < 1) { setError("That date is today or in the past — pick a future date."); return; }
    if (topics.length === 0) { setError("Add at least one topic to study."); return; }
    const p = buildPlan(new Date(examDate + "T00:00:00"), topics, hoursPerDay);
    setPlan(p);
    const init = {};
    if (p && p.weeks.length > 2) p.weeks.forEach((_, i) => { if (i > 0) init[i] = true; });
    setCollapsed(init);
  };

  const hasContent = Boolean(examName || examDate || topics.length > 0 || plan);

  const startOver = () => {
    if (!window.confirm("Delete this plan and start a new one? This can't be undone.")) return;
    setExamName(""); setExamDate(""); setHoursPerDay(2);
    setTopics([]); setTopicInput(""); setTopicDiff(2);
    setPlan(null); setError(""); setCollapsed({}); setColorPicker(null);
  };

  const input = {
    background: dark ? "#141927" : "#FFFFFF",
    border: `2px solid ${dark ? "#39415A" : C.ink}`,
    borderRadius: 10,
    padding: "10px 14px", fontSize: 15, color: C.ink, outline: "none",
    fontFamily: "'Inter', system-ui, sans-serif", width: "100%",
    colorScheme: dark ? "dark" : "light",
    transition: "background 0.25s, border-color 0.25s, color 0.25s",
  };
  const label = {
    fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase",
    color: C.inkSoft, marginBottom: 6, display: "block",
    fontFamily: "'Space Grotesk', sans-serif",
  };
  const cardBorder = dark ? "#39415A" : C.ink;

  return (
    <div style={{
      minHeight: "100vh", color: C.ink,
      fontFamily: "'Inter', system-ui, sans-serif",
      background: C.paper,
      transition: "background 0.3s, color 0.3s",
      position: "relative",
    }}>
      {/* layered background: glow + grid + dots */}
      <div style={{
        position: "fixed", inset: 0, pointerEvents: "none",
        background: C.paperGlow,
        transition: "opacity 0.3s",
      }} />
      <div style={{
        position: "fixed", inset: 0, pointerEvents: "none",
        backgroundImage: `linear-gradient(${C.grid} 1px, transparent 1px), linear-gradient(90deg, ${C.grid} 1px, transparent 1px)`,
        backgroundSize: "28px 28px",
        maskImage: "radial-gradient(ellipse 70% 60% at 50% 15%, black 30%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 15%, black 30%, transparent 100%)",
        opacity: 0.7,
        transition: "opacity 0.3s",
      }} />
      <BackgroundDecor dark={dark} />

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;600;700&display=swap');
        @media print { .no-print { display: none !important; } body { background: white; } }
        button:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid ${C.highlight}; outline-offset: 2px; }
        @keyframes floatA { 0%,100% { transform: translateY(0) rotate(-7deg); } 50% { transform: translateY(-12px) rotate(-5deg); } }
        @keyframes floatB { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-9px) rotate(4deg); } }
        @keyframes floatC { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
        ::placeholder { color: ${C.pencil}; }
      `}</style>

      <div style={{ maxWidth: 960, margin: "0 auto", padding: "36px 20px 80px", position: "relative" }}>

        {/* top bar */}
        <div className="no-print" style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginBottom: 8 }}>
          {hasContent && (
            <button
              onClick={startOver}
              aria-label="Delete plan and start over"
              style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                background: C.card, color: C.coral,
                border: `2px solid ${C.coral}`, borderRadius: 999,
                padding: "8px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer",
                fontFamily: "'Space Grotesk', sans-serif",
                boxShadow: `3px 3px 0 ${C.shadow}`,
                transition: "background 0.25s, color 0.25s",
              }}>
              <span style={{ fontSize: 16 }}>🗑️</span>
              Start over
            </button>
          )}
          <button
            onClick={() => setDark(!dark)}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              background: C.card, color: C.ink,
              border: `2px solid ${cardBorder}`, borderRadius: 999,
              padding: "8px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer",
              fontFamily: "'Space Grotesk', sans-serif",
              boxShadow: `3px 3px 0 ${C.shadow}`,
              transition: "background 0.25s, color 0.25s",
            }}>
            <span style={{ fontSize: 16 }}>{dark ? "☀️" : "🌙"}</span>
            {dark ? "Light" : "Dark"}
          </button>
        </div>

        {/* hero */}
        <header style={{ marginBottom: 40 }}>
          <div style={{
            fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
            fontSize: "clamp(30px, 6vw, 52px)", lineHeight: 1.12, letterSpacing: "-0.02em",
          }}>
            Your exam is coming.<br />
            <Swipe color={C.highlight} dark={dark}>
              <span style={{ color: C.ink }}>Here's the plan.</span>
            </Swipe>
          </div>
          <p style={{ color: C.inkSoft, marginTop: 16, fontSize: 16, maxWidth: 520, lineHeight: 1.55 }}>
            Type in your topics, your exam date, and how much time you actually have.
            Get a day-by-day study schedule with built-in review sessions — free, no signup.
          </p>
        </header>

        {/* countdown sticker */}
        {daysLeft !== null && daysLeft >= 0 && (
          <div style={{
            display: "inline-flex", alignItems: "baseline", gap: 12,
            background: dark ? C.highlight : C.ink,
            color: dark ? "#12151F" : "#FAFBF7",
            borderRadius: 14,
            padding: "14px 22px", marginBottom: 32, transform: "rotate(-1.2deg)",
            boxShadow: `5px 5px 0 ${dark ? "rgba(255,216,77,0.25)" : C.highlight}`,
          }}>
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 44, lineHeight: 1 }}>
              {daysLeft}
            </span>
            <span style={{ fontSize: 14, opacity: 0.85, fontWeight: 600 }}>
              day{daysLeft === 1 ? "" : "s"} until {examName || "your exam"}
            </span>
          </div>
        )}

        {/* form card */}
        <section className="no-print" style={{
          background: C.card, border: `2px solid ${cardBorder}`, borderRadius: 18,
          padding: 26, boxShadow: `8px 8px 0 ${C.shadow}`, marginBottom: 40,
          transition: "background 0.3s, border-color 0.3s",
        }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
            <div>
              <span style={label}>Exam name</span>
              <input style={input} placeholder="e.g. Biology final" value={examName}
                onChange={(e) => setExamName(e.target.value)} />
            </div>
            <div>
              <span style={label}>Exam date</span>
              <input style={input} type="date" value={examDate}
                onChange={(e) => setExamDate(e.target.value)} />
            </div>
            <div>
              <span style={label}>Study hours per day: {hoursPerDay}h</span>
              <input type="range" min="1" max="8" step="0.5" value={hoursPerDay}
                onChange={(e) => setHoursPerDay(Number(e.target.value))}
                style={{ width: "100%", accentColor: C.coral, marginTop: 14 }} />
            </div>
          </div>

          {/* topics */}
          <div style={{ marginTop: 24 }}>
            <span style={label}>Topics to cover</span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input style={{ ...input, flex: "1 1 220px" }} placeholder="e.g. Cell division"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addTopic()} />
              <select value={topicDiff} onChange={(e) => setTopicDiff(Number(e.target.value))}
                style={{ ...input, width: "auto" }}>
                {DIFF.map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}
              </select>
              <button onClick={addTopic} style={{
                background: dark ? C.highlight : C.ink,
                color: dark ? "#12151F" : "#FAFBF7",
                border: "none", borderRadius: 10,
                padding: "10px 20px", fontWeight: 700, cursor: "pointer", fontSize: 15,
                fontFamily: "'Space Grotesk', sans-serif",
              }}>Add topic</button>
            </div>

            {topics.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                {topics.map((t) => {
                  const d = DIFF.find((x) => x.v === t.diff);
                  return (
                    <span key={t.name} style={{
                      display: "inline-flex", alignItems: "center", gap: 8,
                      background: `${t.color}${C.chipBgAlpha}`,
                      border: `2px solid ${t.color}`,
                      borderRadius: 999, padding: "6px 8px 6px 10px", fontSize: 14, fontWeight: 600,
                      position: "relative",
                    }}>
                      <button
                        onClick={() => setColorPicker(colorPicker === t.name ? null : t.name)}
                        aria-label={`Change color of ${t.name}`}
                        title="Change color"
                        style={{
                          width: 18, height: 18, borderRadius: "50%", background: t.color,
                          border: `2px solid ${C.card}`, cursor: "pointer", padding: 0,
                          boxShadow: `0 0 0 1.5px ${t.color}`,
                        }} />
                      {t.name}
                      <span style={{ fontSize: 11, color: C.inkSoft }}>{d.label}</span>
                      <button onClick={() => removeTopic(t.name)} aria-label={`Remove ${t.name}`}
                        style={{
                          background: "none", border: "none", cursor: "pointer",
                          color: C.inkSoft, fontSize: 16, lineHeight: 1, padding: "0 4px",
                        }}>×</button>

                      {colorPicker === t.name && (
                        <div style={{
                          position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20,
                          background: C.card, border: `2px solid ${dark ? "#39415A" : "#1E2A44"}`,
                          borderRadius: 12, padding: 12, boxShadow: `5px 5px 0 ${C.shadow}`,
                          width: 176,
                        }}>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6, marginBottom: 10 }}>
                            {TOPIC_COLORS.map((c) => (
                              <button key={c}
                                onClick={() => { setTopicColor(t.name, c); setColorPicker(null); }}
                                aria-label={`Use color ${c}`}
                                style={{
                                  width: 22, height: 22, borderRadius: "50%", background: c,
                                  border: t.color === c ? `2px solid ${C.ink}` : "2px solid transparent",
                                  cursor: "pointer", padding: 0,
                                }} />
                            ))}
                          </div>
                          <label style={{
                            display: "flex", alignItems: "center", gap: 8, fontSize: 12,
                            fontWeight: 600, color: C.inkSoft, cursor: "pointer",
                          }}>
                            <input type="color" value={t.color}
                              onChange={(e) => setTopicColor(t.name, e.target.value)}
                              style={{ width: 28, height: 22, border: "none", padding: 0, background: "none", cursor: "pointer" }} />
                            Custom…
                          </label>
                        </div>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div style={{
              marginTop: 16, background: C.errorBg, border: `2px solid ${C.coral}`,
              borderRadius: 10, padding: "10px 14px", fontSize: 14, fontWeight: 600,
            }}>{error}</div>
          )}

          <button onClick={generate} style={{
            marginTop: 24, width: "100%", background: C.coral, color: "#FFFFFF",
            border: `2px solid ${dark ? "transparent" : C.ink}`, borderRadius: 12, padding: "15px",
            fontSize: 17, fontWeight: 700, cursor: "pointer",
            fontFamily: "'Space Grotesk', sans-serif",
            boxShadow: `4px 4px 0 ${dark ? "rgba(255,123,123,0.3)" : C.ink}`,
            transition: "transform 0.1s",
          }}
            onMouseDown={(e) => (e.currentTarget.style.transform = "translate(2px,2px)")}
            onMouseUp={(e) => (e.currentTarget.style.transform = "none")}
          >
            Generate my study plan
          </button>
        </section>

        {/* plan */}
        {plan && (
          <section>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
              <h2 style={{
                fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700,
                fontSize: 26, margin: 0,
              }}>
                {plan.totalDays}-day plan{examName ? ` for ${examName}` : ""}
              </h2>
              <button className="no-print" onClick={() => window.print()} style={{
                background: C.card, color: C.ink, border: `2px solid ${cardBorder}`, borderRadius: 10,
                padding: "8px 18px", fontWeight: 700, cursor: "pointer", fontSize: 14,
                fontFamily: "'Space Grotesk', sans-serif",
              }}>Print / save as PDF</button>
            </div>

            {/* legend */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 28 }}>
              {topics.map((t) => (
                <span key={t.name} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 4, background: t.color }} />
                  {t.name}
                </span>
              ))}
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: C.inkSoft }}>
                <span style={{ width: 12, height: 12, borderRadius: 4, border: `2px dashed ${C.pencil}` }} />
                = quick review
              </span>
            </div>

            {/* weeks */}
            {plan.weeks.map((week, wi) => (
              <div key={wi} style={{ marginBottom: 32 }}>
                <button
                  onClick={() => setCollapsed({ ...collapsed, [wi]: !collapsed[wi] })}
                  aria-expanded={!collapsed[wi]}
                  style={{
                    fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 13,
                    letterSpacing: "0.14em", textTransform: "uppercase", color: C.inkSoft,
                    marginBottom: 12, display: "flex", alignItems: "center", gap: 12,
                    background: "none", border: "none", cursor: "pointer", width: "100%",
                    padding: "4px 0", textAlign: "left",
                  }}>
                  <span style={{
                    display: "inline-block", transition: "transform 0.2s",
                    transform: collapsed[wi] ? "rotate(-90deg)" : "rotate(0deg)", fontSize: 11,
                  }}>▼</span>
                  Week {wi + 1}
                  <span style={{ fontWeight: 500, textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                    {week.reduce((s, d) => s + d.used, 0)}h total{collapsed[wi] ? " · click to open" : ""}
                  </span>
                  <span style={{ flex: 1, height: 2, background: C.grid, borderRadius: 2 }} />
                </button>

                {!collapsed[wi] && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 14 }}>
                  {week.map((day, di) => {
                    const isExamEve = wi * 7 + di === plan.days.length - 1;
                    const load = Math.min(day.used / hoursPerDay, 1);
                    return (
                      <div key={di} style={{
                        background: C.card,
                        border: `2px solid ${isExamEve ? C.coral : cardBorder}`,
                        borderRadius: 14, overflow: "hidden",
                        boxShadow: isExamEve
                          ? `4px 4px 0 ${dark ? "rgba(255,216,77,0.25)" : C.highlight}`
                          : `4px 4px 0 ${C.shadow}`,
                        transition: "background 0.3s, border-color 0.3s",
                      }}>
                        <div style={{
                          display: "flex", alignItems: "baseline", justifyContent: "space-between",
                          padding: "10px 14px",
                          background: isExamEve ? C.examEveBg : C.cardHead,
                          borderBottom: `2px solid ${C.grid}`,
                        }}>
                          <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 700, fontSize: 15 }}>
                            {fmtDay(day.date)} <span style={{ color: C.inkSoft, fontWeight: 500, fontSize: 13 }}>{fmtDate(day.date)}</span>
                          </span>
                          <span style={{
                            fontSize: 11, fontWeight: 700, letterSpacing: "0.06em",
                            color: isExamEve ? C.coral : C.inkSoft,
                          }}>
                            {isExamEve ? "EXAM EVE" : `${day.used}h`}
                          </span>
                        </div>

                        <div style={{ height: 5, background: C.grid }}>
                          <div style={{
                            height: "100%", width: `${load * 100}%`,
                            background: isExamEve ? C.coral : C.teal, transition: "width 0.3s",
                          }} />
                        </div>

                        <div style={{ padding: "10px 12px" }}>
                          {day.blocks.length === 0 ? (
                            <div style={{ fontSize: 13, color: C.pencil, fontStyle: "italic", padding: "4px 2px" }}>
                              Buffer day — catch up or rest.
                            </div>
                          ) : (
                            day.blocks.map((b, j) => (
                              <div key={j} style={{
                                display: "flex", alignItems: "center", gap: 8,
                                background: b.type === "review" ? "transparent" : `${b.color}${C.blockBgAlpha}`,
                                border: b.type === "review" ? `2px dashed ${b.color}` : `2px solid transparent`,
                                borderLeft: `4px solid ${b.color}`,
                                borderRadius: 8, padding: "7px 10px", marginBottom: 6,
                              }}>
                                <span style={{ fontSize: 13.5, lineHeight: 1.35, fontWeight: 600, flex: 1 }}>
                                  {b.name}
                                </span>
                                {b.hours > 0 && (
                                  <span style={{
                                    fontSize: 11, fontWeight: 700, color: "#fff",
                                    background: b.color, borderRadius: 6, padding: "2px 7px",
                                    whiteSpace: "nowrap",
                                  }}>
                                    {b.hours}h
                                  </span>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            ))}

            <p style={{ color: C.inkSoft, fontSize: 13, marginTop: 10, textAlign: "center", lineHeight: 1.6 }}>
              Learning blocks are weighted by difficulty · dashed blocks are short spaced-repetition reviews (2 and 5 days after first study) · the night before is for light review and sleep.
            </p>
          </section>
        )}

        {/* footer */}
        <footer style={{
          marginTop: 60, paddingTop: 24, borderTop: `2px solid ${C.grid}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          gap: 8, flexWrap: "wrap", fontSize: 14, color: C.inkSoft,
        }}>
          <span>Free forever. If it saved your grade,</span>
          <a href="https://ko-fi.com/aelons" target="_blank" rel="noopener noreferrer"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              background: C.highlight, color: "#1E2A44",
              padding: "6px 14px", borderRadius: 999, fontWeight: 700,
              textDecoration: "none", fontSize: 13,
              fontFamily: "'Space Grotesk', sans-serif",
              border: `2px solid ${dark ? "transparent" : "#1E2A44"}`,
            }}>
            ☕ buy me a coffee
          </a>
          <span style={{ opacity: 0.6 }}>·</span>
          <a href="https://aelons.github.io/flashcard-maker/" target="_blank" rel="noopener noreferrer"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              background: "transparent", color: C.ink,
              padding: "6px 14px", borderRadius: 999, fontWeight: 700,
              textDecoration: "none", fontSize: 13,
              fontFamily: "'Space Grotesk', sans-serif",
              border: `2px solid ${dark ? "#39415A" : "#1E2A44"}`,
            }}>
            🃏 Flashcard Maker
          </a>
          <span style={{ opacity: 0.6 }}>·</span>
          <a href="https://www.etsy.com/shop/Aelons" target="_blank" rel="noopener noreferrer"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              background: "transparent", color: C.ink,
              padding: "6px 14px", borderRadius: 999, fontWeight: 700,
              textDecoration: "none", fontSize: 13,
              fontFamily: "'Space Grotesk', sans-serif",
              border: `2px solid ${dark ? "#39415A" : "#1E2A44"}`,
            }}>
            🛍️ check out my Etsy shop
          </a>
        </footer>
      </div>
    </div>
  );
}
