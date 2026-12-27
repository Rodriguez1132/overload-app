import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Dumbbell, TrendingUp, BarChart3, Settings, ChevronLeft, ChevronRight,
  Plus, Trash2, Check, Pencil, Download, X, ArrowUp, Flame, Save, Moon,
  Hand, AlertTriangle, SkipForward, ChevronUp, ChevronDown, Search, Library, Upload
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell
} from "recharts";

/* ============================== storage ============================== */
/* Uses the artifact's window.storage when present (inside Claude). When this
   app is deployed as a standalone site, window.storage is absent, so it falls
   back to the browser's localStorage for real persistence. In-memory is the
   last resort (e.g. private-mode with storage disabled). */
const mem = {};
async function loadKey(key, fallback) {
  try {
    if (typeof window !== "undefined" && window.storage?.get) {
      const r = await window.storage.get(key, false);
      return r?.value != null ? JSON.parse(r.value) : fallback;
    }
  } catch (e) { /* missing key throws */ }
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(key);
      if (v != null) return JSON.parse(v);
    }
  } catch (e) { /* unavailable */ }
  return mem[key] !== undefined ? mem[key] : fallback;
}
async function saveKey(key, val) {
  mem[key] = val;
  try {
    if (typeof window !== "undefined" && window.storage?.set) { await window.storage.set(key, JSON.stringify(val), false); return; }
  } catch (e) { /* fall through */ }
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(val));
  } catch (e) { /* mem holds it */ }
}
const uid = () => Math.random().toString(36).slice(2, 9);

/* ============================== styles / presets ============================== */
const STYLES = {
  strength:    { label: "Strength",     low: 3,  high: 6,  inc: 5 },
  moderate:    { label: "Moderate",     low: 6,  high: 10, inc: 5 },
  hypertrophy: { label: "Hypertrophy",  low: 10, high: 15, inc: 5 },
  pump:        { label: "Pump",         low: 15, high: 20, inc: 5 },
};
const styleFromRange = (low, high) => {
  for (const [k, v] of Object.entries(STYLES)) if (v.low === low && v.high === high) return k;
  return "custom";
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const todayLabel = () => WEEKDAYS[(new Date().getDay() + 6) % 7];

/* ============================== exercise library ============================== */
/* [name, muscle, default style, equipment]. Used by the picker and the split presets. */
const EQUIPMENT = ["Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight"];
const equipColor = (eq) => ({ Barbell: "#f59e0b", Dumbbell: "#60a5fa", Machine: "#a78bfa", Cable: "#34d399", Bodyweight: "#fb923c" }[eq] || "#71717a");

const LIB = [
  ["Barbell Bench Press", "Chest", "strength", "Barbell"], ["Incline Barbell Press", "Chest", "moderate", "Barbell"],
  ["Dumbbell Bench Press", "Chest", "moderate", "Dumbbell"], ["Incline Dumbbell Press", "Chest", "moderate", "Dumbbell"],
  ["Machine Chest Press", "Chest", "hypertrophy", "Machine"], ["Pec Deck", "Chest", "hypertrophy", "Machine"],
  ["Cable Fly", "Chest", "hypertrophy", "Cable"], ["Dips", "Chest", "moderate", "Bodyweight"], ["Push-up", "Chest", "hypertrophy", "Bodyweight"],
  ["Deadlift", "Back", "strength", "Barbell"], ["Barbell Row", "Back", "moderate", "Barbell"], ["Pendlay Row", "Back", "moderate", "Barbell"],
  ["Dumbbell Row", "Back", "moderate", "Dumbbell"], ["T-Bar Row", "Back", "moderate", "Barbell"], ["Seated Cable Row", "Back", "hypertrophy", "Cable"],
  ["Lat Pulldown", "Back", "hypertrophy", "Cable"], ["Pull-up", "Back", "moderate", "Bodyweight"], ["Weighted Pull-up", "Back", "strength", "Bodyweight"],
  ["Chin-up", "Back", "moderate", "Bodyweight"], ["Machine Row", "Back", "hypertrophy", "Machine"], ["Straight-arm Pulldown", "Back", "pump", "Cable"],
  ["Overhead Press", "Shoulders", "strength", "Barbell"], ["Seated DB Press", "Shoulders", "moderate", "Dumbbell"],
  ["Arnold Press", "Shoulders", "moderate", "Dumbbell"], ["Machine Shoulder Press", "Shoulders", "hypertrophy", "Machine"], ["Push Press", "Shoulders", "strength", "Barbell"],
  ["Lateral Raise", "Side Delts", "pump", "Dumbbell"], ["Cable Lateral Raise", "Side Delts", "pump", "Cable"], ["Machine Lateral Raise", "Side Delts", "pump", "Machine"],
  ["Face Pull", "Rear Delts", "pump", "Cable"], ["Reverse Pec Deck", "Rear Delts", "pump", "Machine"], ["Rear Delt Fly", "Rear Delts", "pump", "Dumbbell"],
  ["Barbell Curl", "Biceps", "moderate", "Barbell"], ["Dumbbell Curl", "Biceps", "hypertrophy", "Dumbbell"], ["Incline Curl", "Biceps", "hypertrophy", "Dumbbell"],
  ["Hammer Curl", "Biceps", "hypertrophy", "Dumbbell"], ["Preacher Curl", "Biceps", "hypertrophy", "Barbell"], ["Cable Curl", "Biceps", "pump", "Cable"], ["Concentration Curl", "Biceps", "pump", "Dumbbell"],
  ["Close-grip Bench", "Triceps", "moderate", "Barbell"], ["Triceps Pushdown", "Triceps", "hypertrophy", "Cable"], ["Overhead Triceps Ext", "Triceps", "hypertrophy", "Cable"],
  ["Skull Crusher", "Triceps", "hypertrophy", "Barbell"], ["Cable Kickback", "Triceps", "pump", "Cable"],
  ["Back Squat", "Quads", "strength", "Barbell"], ["Front Squat", "Quads", "moderate", "Barbell"], ["Hack Squat", "Quads", "moderate", "Machine"],
  ["Leg Press", "Quads", "moderate", "Machine"], ["Bulgarian Split Squat", "Quads", "moderate", "Dumbbell"], ["Leg Extension", "Quads", "hypertrophy", "Machine"], ["Goblet Squat", "Quads", "moderate", "Dumbbell"],
  ["Romanian Deadlift", "Hamstrings", "moderate", "Barbell"], ["Lying Leg Curl", "Hamstrings", "hypertrophy", "Machine"], ["Seated Leg Curl", "Hamstrings", "hypertrophy", "Machine"],
  ["Stiff-leg Deadlift", "Hamstrings", "moderate", "Barbell"], ["Good Morning", "Hamstrings", "moderate", "Barbell"],
  ["Hip Thrust", "Glutes", "moderate", "Barbell"], ["Glute Bridge", "Glutes", "hypertrophy", "Bodyweight"], ["Cable Pull-through", "Glutes", "hypertrophy", "Cable"],
  ["Standing Calf Raise", "Calves", "hypertrophy", "Machine"], ["Seated Calf Raise", "Calves", "hypertrophy", "Machine"], ["Leg Press Calf Raise", "Calves", "hypertrophy", "Machine"],
  ["Hanging Leg Raise", "Abs", "hypertrophy", "Bodyweight"], ["Cable Crunch", "Abs", "hypertrophy", "Cable"], ["Plank", "Abs", "moderate", "Bodyweight"], ["Ab Wheel", "Abs", "moderate", "Bodyweight"], ["Crunch", "Abs", "pump", "Bodyweight"],
].map(([name, muscle, style, equipment]) => ({ name, muscle, style, equipment }));
const LIB_BY_NAME = Object.fromEntries(LIB.map((e) => [e.name, e]));
/* sample-routine names that differ from the library's name for the same lift */
const LIB_ALIASES = { "Bench Press": "Barbell Bench Press", "Incline DB Press": "Incline Dumbbell Press" };
/* for comparing names: "pull up " and "Pull-up" are the same exercise */
const nameKey = (name) => name.toLowerCase().replace(/[\s-]+/g, " ").trim();
const LIB_BY_KEY = Object.fromEntries([...LIB.map((e) => [nameKey(e.name), e]), ...Object.entries(LIB_ALIASES).map(([alias, name]) => [nameKey(alias), LIB_BY_NAME[name]])]);
const sameLift = (a, b) => (LIB_BY_KEY[nameKey(a)]?.name ?? nameKey(a)) === (LIB_BY_KEY[nameKey(b)]?.name ?? nameKey(b));
/* `customs` plus any exercise in the routine that is in neither the library nor `customs` */
function withRoutineCustoms(customs, program) {
  const all = [...customs];
  program.days.flatMap((d) => d.exercises).forEach(({ name, muscle, style, equipment, sets, repLow, repHigh, inc }) => {
    if (nameKey(name) && !LIB_BY_KEY[nameKey(name)] && !all.some((c) => sameLift(c.name, name))) all.push({ id: uid(), name: name.trim(), muscle, style, equipment, sets, repLow, repHigh, inc });
  });
  return all;
}

/* ============================== split presets ============================== */
/* d(name, weekday, [exercise names]) — names must exist in LIB. */
const d = (name, weekday, ex) => ({ name, weekday, ex });
const SPLITS = [
  { key: "fb2", name: "Full Body", sub: "2 days · time-crunched", days: [
    d("Full Body A", "Mon", ["Barbell Bench Press", "Barbell Row", "Back Squat", "Overhead Press", "Barbell Curl"]),
    d("Full Body B", "Thu", ["Incline Dumbbell Press", "Lat Pulldown", "Romanian Deadlift", "Lateral Raise", "Triceps Pushdown"]),
  ]},
  { key: "fb3", name: "Full Body", sub: "3 days · great for beginners", days: [
    d("Full Body A", "Mon", ["Barbell Bench Press", "Barbell Row", "Back Squat", "Lateral Raise", "Barbell Curl"]),
    d("Full Body B", "Wed", ["Overhead Press", "Lat Pulldown", "Romanian Deadlift", "Incline Dumbbell Press", "Triceps Pushdown"]),
    d("Full Body C", "Fri", ["Incline Barbell Press", "Seated Cable Row", "Leg Press", "Hammer Curl", "Lateral Raise"]),
  ]},
  { key: "upper3", name: "Upper Body", sub: "3 days · no leg work", days: [
    d("Upper A", "Mon", ["Barbell Bench Press", "Barbell Row", "Overhead Press", "Pull-up", "Barbell Curl", "Triceps Pushdown"]),
    d("Upper B", "Wed", ["Incline Dumbbell Press", "Lat Pulldown", "Lateral Raise", "Face Pull", "Hammer Curl", "Overhead Triceps Ext"]),
    d("Upper C", "Fri", ["Machine Chest Press", "Seated Cable Row", "Seated DB Press", "Reverse Pec Deck", "Incline Curl", "Skull Crusher"]),
  ]},
  { key: "ul4", name: "Upper / Lower", sub: "4 days · balanced & popular", days: [
    d("Upper A", "Mon", ["Barbell Bench Press", "Barbell Row", "Overhead Press", "Lat Pulldown", "Barbell Curl", "Triceps Pushdown"]),
    d("Lower A", "Tue", ["Back Squat", "Romanian Deadlift", "Leg Press", "Lying Leg Curl", "Standing Calf Raise"]),
    d("Upper B", "Thu", ["Incline Dumbbell Press", "Seated Cable Row", "Lateral Raise", "Pull-up", "Incline Curl", "Overhead Triceps Ext"]),
    d("Lower B", "Fri", ["Front Squat", "Hip Thrust", "Leg Extension", "Seated Leg Curl", "Seated Calf Raise"]),
  ]},
  { key: "ppl6", name: "Push / Pull / Legs", sub: "6 days · high volume", days: [
    d("Push A", "Mon", ["Barbell Bench Press", "Overhead Press", "Incline Dumbbell Press", "Lateral Raise", "Triceps Pushdown"]),
    d("Pull A", "Tue", ["Deadlift", "Pull-up", "Barbell Row", "Face Pull", "Barbell Curl"]),
    d("Legs A", "Wed", ["Back Squat", "Romanian Deadlift", "Leg Press", "Lying Leg Curl", "Standing Calf Raise"]),
    d("Push B", "Thu", ["Incline Barbell Press", "Seated DB Press", "Cable Fly", "Cable Lateral Raise", "Overhead Triceps Ext"]),
    d("Pull B", "Fri", ["Barbell Row", "Lat Pulldown", "Seated Cable Row", "Reverse Pec Deck", "Hammer Curl"]),
    d("Legs B", "Sat", ["Front Squat", "Hip Thrust", "Leg Extension", "Seated Leg Curl", "Seated Calf Raise"]),
  ]},
  { key: "pplul5", name: "PPL + Upper / Lower", sub: "5 days · hybrid", days: [
    d("Push", "Mon", ["Barbell Bench Press", "Overhead Press", "Incline Dumbbell Press", "Lateral Raise", "Triceps Pushdown"]),
    d("Pull", "Tue", ["Pull-up", "Barbell Row", "Lat Pulldown", "Face Pull", "Barbell Curl"]),
    d("Legs", "Wed", ["Back Squat", "Romanian Deadlift", "Leg Press", "Lying Leg Curl", "Standing Calf Raise"]),
    d("Upper", "Fri", ["Incline Barbell Press", "Seated Cable Row", "Lateral Raise", "Incline Curl", "Overhead Triceps Ext"]),
    d("Lower", "Sat", ["Front Squat", "Hip Thrust", "Leg Extension", "Seated Leg Curl", "Seated Calf Raise"]),
  ]},
  { key: "arnold6", name: "Arnold Split", sub: "6 days · chest+back / shoulders+arms / legs", days: [
    d("Chest & Back A", "Mon", ["Barbell Bench Press", "Incline Dumbbell Press", "Barbell Row", "Lat Pulldown", "Cable Fly"]),
    d("Shoulders & Arms A", "Tue", ["Overhead Press", "Lateral Raise", "Barbell Curl", "Triceps Pushdown", "Hammer Curl"]),
    d("Legs A", "Wed", ["Back Squat", "Romanian Deadlift", "Leg Press", "Lying Leg Curl", "Standing Calf Raise"]),
    d("Chest & Back B", "Thu", ["Incline Barbell Press", "Dumbbell Bench Press", "Seated Cable Row", "Pull-up", "Pec Deck"]),
    d("Shoulders & Arms B", "Fri", ["Seated DB Press", "Cable Lateral Raise", "Incline Curl", "Overhead Triceps Ext", "Cable Curl"]),
    d("Legs B", "Sat", ["Front Squat", "Hip Thrust", "Leg Extension", "Seated Leg Curl", "Seated Calf Raise"]),
  ]},
  { key: "bro5", name: "Bro Split", sub: "5 days · one muscle group per day", days: [
    d("Chest", "Mon", ["Barbell Bench Press", "Incline Dumbbell Press", "Cable Fly", "Pec Deck", "Dips"]),
    d("Back", "Tue", ["Deadlift", "Barbell Row", "Lat Pulldown", "Seated Cable Row", "Straight-arm Pulldown"]),
    d("Shoulders", "Wed", ["Overhead Press", "Lateral Raise", "Reverse Pec Deck", "Cable Lateral Raise", "Face Pull"]),
    d("Legs", "Thu", ["Back Squat", "Romanian Deadlift", "Leg Press", "Leg Extension", "Standing Calf Raise"]),
    d("Arms", "Fri", ["Barbell Curl", "Close-grip Bench", "Incline Curl", "Triceps Pushdown", "Hammer Curl"]),
  ]},
];

/* ============================== seed ============================== */
function seedProgram() {
  const ex = (name, muscle, sets, style) => ({
    id: uid(), name, muscle, sets, style,
    repLow: STYLES[style].low, repHigh: STYLES[style].high, inc: STYLES[style].inc,
  });
  return {
    name: "My Program",
    meso: { length: 5, deload: true, startRIR: 3, addSet: false, maxSets: 6 },
    days: [
      { id: uid(), name: "Push", weekday: "Mon", exercises: [
        ex("Bench Press", "Chest", 3, "strength"),
        ex("Incline DB Press", "Chest", 3, "moderate"),
        ex("Overhead Press", "Shoulders", 3, "moderate"),
        ex("Cable Fly", "Chest", 3, "hypertrophy"),
        ex("Triceps Pushdown", "Triceps", 3, "hypertrophy"),
      ]},
      { id: uid(), name: "Pull", weekday: "Wed", exercises: [
        ex("Weighted Pull-up", "Back", 3, "strength"),
        ex("Barbell Row", "Back", 3, "moderate"),
        ex("Lat Pulldown", "Back", 3, "hypertrophy"),
        ex("Face Pull", "Rear Delts", 3, "pump"),
        ex("Barbell Curl", "Biceps", 3, "moderate"),
      ]},
      { id: uid(), name: "Arms & Shoulders", weekday: "Fri", exercises: [
        ex("Lateral Raise", "Side Delts", 4, "pump"),
        ex("Incline Curl", "Biceps", 3, "hypertrophy"),
        ex("Hammer Curl", "Biceps", 3, "hypertrophy"),
        ex("Overhead Triceps Ext", "Triceps", 3, "hypertrophy"),
        ex("Rear Delt Fly", "Rear Delts", 3, "pump"),
      ]},
    ],
  };
}
function normalizeProgram(p) {
  if (!p) return seedProgram();
  if (!p.meso) p.meso = { length: 5, deload: true, startRIR: 3, addSet: false, maxSets: 6 };
  p.days = (p.days || []).map((d) => ({
    weekday: d.weekday ?? null, ...d,
    exercises: (d.exercises || []).map((e) => {
      const style = e.style || styleFromRange(e.repLow, e.repHigh);
      const equipment = e.equipment || LIB_BY_NAME[e.name]?.equipment || "Other";
      return { ...e, style, equipment };
    }),
  }));
  return p;
}

/* every exercise with history to show: current days plus those retired by a split change */
const allExercises = (program) => [
  ...program.days.flatMap((d) => d.exercises.map((e) => ({ ...e, day: d.name }))),
  ...(program.retired || []),
];
/* a muscle's rated sessions, newest first: by week, then by when each was first rated. Ratings from
   before they were saved per day (wt_feedback) have no day; they come before the week's dated ones. */
function muscleSessions(sessionFeedback, legacyFeedback, muscle) {
  const legacy = Object.entries(legacyFeedback).map(([w, muscles]) => ({ week: Number(w), dayId: null, day: null, weekday: null, ts: 0, legacy: true, muscles }));
  return [...Object.values(sessionFeedback), ...legacy]
    .filter((s) => s.muscles[muscle])
    .map(({ muscles, ...s }) => ({ ...s, ratings: muscles[muscle] }))
    .sort((a, b) => b.week - a.week || b.ts - a.ts);
}
/* current exercises from Mon to Sun, whatever order the days are listed in; unscheduled days come last */
const exercisesInWeekOrder = (program) => {
  const pos = (d) => (d.weekday ? WEEKDAYS.indexOf(d.weekday) : WEEKDAYS.length);
  return [...program.days].sort((a, b) => pos(a) - pos(b))
    .flatMap((d) => d.exercises.map((e) => ({ ...e, day: d.name + (d.weekday ? ` (${d.weekday})` : "") })));
};
/* id of the exercise that should take a muscle's volume changes: the user's choice while it is still
   in the program and trains that muscle, else the muscle's last exercise of the week (null if none) */
function volumeTargetFor(program, muscle) {
  const options = exercisesInWeekOrder(program).filter((e) => e.muscle === muscle);
  const chosen = options.find((e) => e.id === program.volumeTargets?.[muscle]);
  return (chosen || options[options.length - 1])?.id ?? null;
}

/* ============================== meso math ============================== */
function mesoInfo(program, week) {
  const m = program.meso || { length: 5, deload: true, startRIR: 3 };
  const length = Math.max(1, m.length || 5);
  const weekInMeso = ((week - 1) % length) + 1;
  const mesoNumber = Math.floor((week - 1) / length) + 1;
  const isDeload = !!m.deload && length > 1 && weekInMeso === length;
  const targetRIR = isDeload ? Math.max(3, (m.startRIR ?? 3) + 1) : Math.max(0, (m.startRIR ?? 3) - (weekInMeso - 1));
  return { length, weekInMeso, mesoNumber, isDeload, targetRIR, settings: m };
}

/* ============================== progression engine ============================== */
const epley1RM = (w, r) => (w > 0 && r > 0 ? Math.round(w * (1 + r / 30)) : 0);
const roundToStep = (x, step) => { const s = step || 5; return Math.round(x / s) * s; };
const predictReps = (e1rm, w) => (!(e1rm > 0) || !(w > 0)) ? null : Math.min(40, Math.max(1, Math.round(30 * (e1rm / w - 1))));
const cleanOf = (s) => Math.max(0, (s.reps || 0) - (s.assist || 0)); // reps done unassisted
const bwLabel = (added) => added > 0 ? `BW+${added}` : added < 0 ? `BW−${Math.abs(added)} assisted` : "BW";

function bestE1RMHistory(logsForEx) {
  if (!logsForEx) return 0;
  let best = 0;
  for (const wk of Object.keys(logsForEx))
    for (const s of (logsForEx[wk].sets || []))
      best = Math.max(best, epley1RM(s.weight, cleanOf(s)));
  return best;
}
function cleanE1RMOfEntry(entry) {
  if (!entry?.sets) return 0;
  return entry.sets.reduce((m, s) => Math.max(m, epley1RM(s.weight, cleanOf(s))), 0);
}
// Did `entry` beat `prev`? Bodyweight sets store only the added weight (0 = BW, negative = assisted),
// so they are compared on total load, or set against set when bodyweight isn't known.
function madeProgress(exercise, entry, prev, bodyweight) {
  if (exercise.equipment !== "Bodyweight") return cleanE1RMOfEntry(entry) > cleanE1RMOfEntry(prev);
  const cleanSets = entry.sets.filter((s) => cleanOf(s) > 0);
  if (bodyweight > 0) {
    // unrounded, so a small weight increase isn't lost
    const best = (sets) => Math.max(0, ...sets.map((s) => (bodyweight + s.weight) * (1 + cleanOf(s) / 30)));
    return best(cleanSets) > best(prev.sets.filter((s) => cleanOf(s) > 0));
  }
  // More clean reps at the same weight, or more weight for at least the same clean reps, and not
  // something a set from the previous week already matched.
  const matches = (a, b) => a.weight >= b.weight && cleanOf(a) >= cleanOf(b);
  const prevSets = prev.sets.filter((s) => s.reps > 0);
  return cleanSets.some((s) => prevSets.some((p) => matches(s, p)) && !prevSets.some((p) => matches(p, s)));
}
function workingWeeksDesc(logsForEx, beforeWeek) {
  if (!logsForEx) return [];
  return Object.keys(logsForEx).map(Number)
    .filter((w) => w < beforeWeek && !logsForEx[w]?.deload && logsForEx[w]?.sets?.some((s) => s.reps > 0))
    .sort((a, b) => b - a);
}
function workingWeight(sets) {
  const counts = {};
  const hasNonPositive = sets.some((s) => s.weight <= 0);
  sets.forEach((s) => { if (hasNonPositive || s.weight > 0) counts[s.weight] = (counts[s.weight] || 0) + 1; });
  const e = Object.entries(counts);
  if (!e.length) return 0;
  e.sort((a, b) => b[1] - a[1] || Number(b[0]) - Number(a[0]));
  return Number(e[0][0]);
}

const hasReps = (entry) => (entry?.sets || []).some((s) => s.reps > 0);
const maxSetsOf = (program) => program.meso?.maxSets || 6;
/* accepted volume suggestions that belong to the same mesocycle as `week` */
const blockChanges = (program, week) => (program.volumeDecisions || []).filter((d) =>
  d.status === "accepted" && mesoInfo(program, d.fromWeek).mesoNumber === mesoInfo(program, week).mesoNumber);
/* Routine sets plus this block's accepted changes up to `week` */
function setsFor(program, exercise, week) {
  const net = blockChanges(program, week).filter((d) => d.exerciseId === exercise.id && d.fromWeek <= week).reduce((a, d) => a + d.change, 0);
  return net ? Math.max(1, Math.min(Math.max(exercise.sets, maxSetsOf(program)), exercise.sets + net)) : exercise.sets;
}

function suggest(exercise, logsForEx, week, program, bodyweight = null) {
  const meso = mesoInfo(program, week);
  const m = meso.settings;
  const base = exercise.sets;
  let setCount = m.addSet ? base : setsFor(program, exercise, week);
  if (m.addSet && !meso.isDeload) setCount = Math.min(m.maxSets || base, base + (meso.weekInMeso - 1));
  if (meso.isDeload) setCount = Math.max(1, Math.ceil(base / 2));

  const weeks = workingWeeksDesc(logsForEx, week);
  const refWeek = weeks.length ? weeks[0] : null;
  if (refWeek == null)
    return { action: "start", weight: 0, reps: exercise.repLow, setCount, lastWeek: null, lastSets: null, note: null };

  const entry = logsForEx[refWeek];
  const lastSets = entry.sets.filter((s) => s.reps > 0);
  const w = workingWeight(lastSets);

  if (meso.isDeload)
    return { action: "deload", weight: roundToStep(w * 0.9, exercise.inc), reps: exercise.repLow, setCount, lastWeek: refWeek, lastSets, note: "Deload — lighter load, fewer sets, stay well shy of failure." };

  const setsAtW = lastSets.filter((s) => s.weight === w);
  const cleanArr = setsAtW.map(cleanOf);
  const totalArr = setsAtW.map((s) => s.reps);
  const minClean = cleanArr.length ? Math.min(...cleanArr) : 0;
  const minTotal = totalArr.length ? Math.min(...totalArr) : 0;
  const maxTotal = totalArr.length ? Math.max(...totalArr) : 0;
  const anyAssist = setsAtW.some((s) => (s.assist || 0) > 0);
  const rir = entry.rir; // nullable
  const refTargetRIR = mesoInfo(program, refWeek).targetRIR;
  const grinding = rir != null && rir <= 0;

  // 1) all working sets reached the top of the range with CLEAN reps -> add weight
  if (minClean >= exercise.repHigh)
    return { action: "weight", weight: w + exercise.inc, reps: exercise.repLow, setCount, lastWeek: refWeek, lastSets, note: null };

  // 2) reached the target reps but needed assistance -> hold, earn them clean
  if (anyAssist && minTotal >= exercise.repHigh && minClean < exercise.repHigh)
    return { action: "clean", weight: w, reps: exercise.repHigh, setCount, lastWeek: refWeek, lastSets,
      note: "You hit the reps with help last week. Keep the load and get all reps clean before it adds weight." };

  // 3) stall: grinding at failure with no clean progress vs the week before
  const prevWeek = weeks.length > 1 ? weeks[1] : null;
  const improved = prevWeek != null ? madeProgress(exercise, entry, logsForEx[prevWeek], bodyweight) : true;
  if (grinding && !improved)
    return { action: "stall", weight: w, reps: Math.min(exercise.repHigh, maxTotal + 1), setCount, lastWeek: refWeek, lastSets,
      note: prevWeek != null
        ? "Stalled here at 0 RIR. If it stalls again, take a deload or drop a back-off set."
        : "At failure with no clean progress. Hold the load and try to add one clean rep." };

  // 4) lots left in the tank -> push effort, not just a token rep
  if (rir != null && rir >= refTargetRIR + 2)
    return { action: "reps", weight: w, reps: Math.min(exercise.repHigh, maxTotal + 1), setCount, lastWeek: refWeek, lastSets,
      note: "You left several reps in reserve — push closer to your target RIR (or nudge the weight up)." };

  // 5) default double progression -> add reps
  return { action: "reps", weight: w, reps: Math.min(exercise.repHigh, maxTotal + 1), setCount, lastWeek: refWeek, lastSets, note: null };
}

/* ============================== volume suggestions ============================== */
/* Pump, joints and workload only count if the muscle was logged in that session. Soreness always
   counts: it is about the previous session. */
function sessionLogged(program, logs, session, muscle) {
  const day = program.days.find((d) => d.id === session.dayId);
  return (day ? day.exercises : allExercises(program)).some((ex) => ex.muscle === muscle && hasReps(logs[ex.id]?.[session.week]));
}
function judgeRatings(list) {
  const any = (field, value) => list.some((r) => r[field] === value);
  const drop = [any("soreness", 3) && "still sore", any("workload", 3) && "workload overdone", any("joints", 3) && "significant joint pain"].filter(Boolean);
  if (drop.length) return { verdict: "drop", reasons: drop };
  if (any("joints", 2) || any("pump", 2) || any("workload", 2)) return { verdict: "hold", reasons: [] };
  const add = [any("soreness", 0) && "not sore", any("pump", 0) && "low pump", any("workload", 0) && "workload too light"].filter(Boolean);
  return add.length >= 2 ? { verdict: "add", reasons: add } : { verdict: "hold", reasons: [] };
}
function judgeWeek(program, logs, sessions, muscle, week) {
  const rated = sessions.filter((s) => s.week === week);
  // Ratings without a day may be missing an overwritten answer; past routines had other set counts.
  if (rated.some((s) => !program.days.some((d) => d.id === s.dayId))) return { verdict: "hold", reasons: [] };
  return judgeRatings(rated.map((s) => (sessionLogged(program, logs, s, muscle) ? s.ratings : { soreness: s.ratings.soreness })));
}
/* The one-set change to offer for a muscle in `week`, or null. `blocked` means show why, without Accept. */
function volumeSuggestion(program, logs, sessions, muscle, week) {
  const meso = mesoInfo(program, week);
  if (meso.isDeload) return null;
  const all = allExercises(program);
  const exercise = all.find((e) => e.id === volumeTargetFor(program, muscle));
  if (!exercise) return null;

  // Only in the newest week, and only once the week before it is finished for this muscle.
  const lastActive = Math.max(0, ...all.flatMap((e) => Object.keys(logs[e.id] || {}).map(Number)));
  if (week !== lastActive && week !== lastActive + 1) return null;
  const dayDone = (d) => d.exercises.some((e) => e.muscle === muscle && logs[e.id]?.[lastActive]);
  if (week > lastActive && !program.days.filter((d) => d.exercises.some((e) => e.muscle === muscle)).every(dayDone)) return null;

  const trained = (w) => all.some((e) => e.muscle === muscle && hasReps(logs[e.id]?.[w]) && !logs[e.id][w].deload) && !mesoInfo(program, w).isDeload;
  const weeks = [];
  for (let w = week - 1; w > 0 && weeks.length < 2; w--) if (trained(w)) weeks.unshift(w);
  if (weeks.length < 2 || weeks.some((w) => mesoInfo(program, w).mesoNumber !== meso.mesoNumber)) return null;

  const [a, b] = weeks.map((w) => judgeWeek(program, logs, sessions, muscle, w));
  if (a.verdict !== b.verdict || a.verdict === "hold") return null;
  if ((program.volumeDecisions || []).some((d) => d.muscle === muscle && d.weeks[0] === weeks[0] && d.weeks[1] === weeks[1])) return null;

  const change = a.verdict === "add" ? 1 : -1;
  const result = { muscle, exercise, change, weeks, reasons: [a.reasons, b.reasons], blocked: null };
  if (meso.settings.addSet) return change < 0 ? { ...result, blocked: "auto" } : null;
  // Already logged or skipped this week: the change starts next week, if the block has one left.
  const fromWeek = logs[exercise.id]?.[week] ? week + 1 : week;
  const start = mesoInfo(program, fromWeek);
  if (start.isDeload || start.mesoNumber !== meso.mesoNumber) return null;
  const from = setsFor(program, exercise, fromWeek);
  if (change > 0 && (from >= maxSetsOf(program) || judgeWeek(program, logs, sessions, muscle, week).verdict === "drop")) return null;
  if (change < 0 && from <= 1) return { ...result, blocked: "min" };
  return { ...result, fromWeek, week, from, to: from + change };
}
/* Move unlogged draft rows one step toward a new set count. Only an untouched last row is ever removed:
   no reps, and a weight that is blank or was filled in (same as the row above or the suggested weight). */
function fitRows(rows, count, suggestedWeight) {
  if (rows.length < count) return [...rows, { weight: rows.filter((r) => r.weight !== "").pop()?.weight ?? "", repStr: "" }];
  const last = rows[rows.length - 1];
  const untouched = rows.length > 1 && last.repStr === "" && ["", rows[rows.length - 2].weight, String(suggestedWeight)].includes(last.weight);
  return rows.length > count && untouched ? rows.slice(0, -1) : rows;
}
/* Moderate or significant pain in the muscle's latest joint rating up to `week`, else null */
function jointWarning(program, logs, sessions, muscle, week) {
  const last = sessions.find((s) => s.week <= week && s.ratings.joints != null && sessionLogged(program, logs, s, muscle));
  return last && last.ratings.joints >= 2 ? last : null;
}

/* ============================== backup ============================== */
const BACKUP_VERSION = 2; // 1 = older exports: only { program, logs }, no version or date
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);
const isStr = (x) => typeof x === "string";
const optional = (x, check) => x == null || check(x);
const isWeek = (x) => Number.isInteger(Number(x)) && Number(x) >= 1;
const each = (x, check) => isObj(x) && Object.values(x).every(check);
const byWeek = (x, check) => each(x, check) && Object.keys(x).every(isWeek);
const isRatings = (x) => each(x, (r) => each(r, isNum));
const isExercise = (e) => isObj(e) && isStr(e.id) && isStr(e.name) && isStr(e.muscle) && [e.sets, e.repLow, e.repHigh, e.inc].every(isNum) && optional(e.style, isStr) && optional(e.equipment, isStr);
const BACKUP_CHECKS = {
  program: (p) => {
    if (!isObj(p) || !Array.isArray(p.days)) return false;
    if (!p.days.every((d) => isObj(d) && isStr(d.id) && isStr(d.name) && optional(d.weekday, (x) => WEEKDAYS.includes(x)) && Array.isArray(d.exercises) && d.exercises.every(isExercise))) return false;
    const ids = [...p.days.map((d) => d.id), ...p.days.flatMap((d) => d.exercises.map((e) => e.id))];
    return new Set(ids).size === ids.length &&
      optional(p.meso, (m) => isObj(m) && isNum(m.length) && optional(m.startRIR, isNum) && optional(m.maxSets, isNum)) &&
      optional(p.retired, (r) => Array.isArray(r) && r.every(isExercise)) &&
      optional(p.volumeTargets, (t) => each(t, isStr)) &&
      optional(p.volumeDecisions, (v) => Array.isArray(v) && v.every((d) => isObj(d) && isStr(d.muscle) && isStr(d.exerciseId) && Math.abs(d.change) === 1 && isStr(d.status) && Array.isArray(d.weeks) && d.weeks.length === 2 && d.weeks.every(isNum) && isNum(d.fromWeek)));
  },
  logs: (l) => each(l, (weeks) => byWeek(weeks, (e) => isObj(e) && (e.skipped === true || (Array.isArray(e.sets) && e.sets.every((s) => isObj(s) && isNum(s.weight) && isNum(s.reps) && optional(s.assist, isNum)) && optional(e.rir, isNum))))),
  settings: (s) => isObj(s) && isNum(s.week) && isWeek(s.week) && ["lb", "kg"].includes(s.unit) && optional(s.bodyweight, isNum),
  sessionFeedback: (f) => each(f, (s) => isObj(s) && isNum(s.week) && isStr(s.dayId) && isStr(s.day) && optional(s.weekday, isStr) && isNum(s.ts) && isRatings(s.muscles)),
  oldFeedback: (f) => byWeek(f, isRatings),
  customExercises: (c) => Array.isArray(c) && c.every(isExercise) && new Set(c.map((e) => e.id)).size === c.length,
  drafts: (d) => each(d, (weeks) => byWeek(weeks, (x) => isObj(x) && isStr(x.rir) && Array.isArray(x.rows) && x.rows.every((r) => isObj(r) && isStr(r.weight) && isStr(r.repStr)))),
};
const BACKUP_NAMES = { program: "routine", logs: "workout log", settings: "settings", sessionFeedback: "ratings", oldFeedback: "older ratings", drafts: "unsaved sets", customExercises: "custom exercises" };
/* Checks a backup file's text without changing anything. Throws an Error whose message is shown to the user. */
function parseBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch (e) { throw new Error("This file can't be read. It's damaged, or it isn't an Overload backup."); }
  if (!isObj(file) || !isObj(file.program) || !isObj(file.logs) || optional(file.app, (a) => a === "overload") === false) throw new Error("This isn't an Overload backup.");
  const version = file.version ?? 1;
  if (!Number.isInteger(version) || version < 1) throw new Error("This backup is damaged: its version number isn't valid.");
  if (version > BACKUP_VERSION) throw new Error("This backup was made by a newer version of Overload. Update the app, then try again.");
  const data = {};
  for (const key of version === 1 ? ["program", "logs"] : Object.keys(BACKUP_CHECKS)) {
    if (key === "customExercises" && file[key] === undefined) continue; // exported before customs were saved
    if (file[key] === undefined) throw new Error(`This backup is incomplete: the ${BACKUP_NAMES[key]} part is missing.`);
    if (!BACKUP_CHECKS[key](file[key])) throw new Error(`This backup is damaged: the ${BACKUP_NAMES[key]} part isn't valid.`);
    data[key] = file[key];
  }
  const loggedWeeks = Object.values(data.logs).flatMap((l) => Object.keys(l).filter((w) => hasReps(l[w])).map(Number));
  const date = new Date(file.exportedAt ?? NaN);
  return {
    data, version,
    date: isNaN(date) ? null : date,
    weeks: [...new Set(loggedWeeks)].sort((a, b) => a - b),
    exercises: data.program.days.reduce((a, d) => a + d.exercises.length, 0),
    loggedExercises: Object.values(data.logs).filter((l) => Object.values(l).some(hasReps)).length,
  };
}
const jsonFile = (name, text) => new File([text], name, { type: "application/json" });
/* phones and tablets that can share files; laptops keep the normal download, even if they can share too */
const usesShareSheet = () => !!window.matchMedia?.("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [jsonFile("test.json", "{}")] });
/* Resolves to false if the share sheet was cancelled. Must be called straight from a tap. */
async function saveJSON(name, data) {
  const file = jsonFile(name, JSON.stringify(data, null, 2));
  if (usesShareSheet()) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === "AbortError") return false; throw e; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
const fileStamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };

/* ============================== UI atoms ============================== */
const muscleColor = (m) => ({
  Chest: "#60a5fa", Back: "#34d399", Shoulders: "#fbbf24", "Side Delts": "#f59e0b",
  "Rear Delts": "#a78bfa", Biceps: "#f472b6", Triceps: "#22d3ee", Quads: "#fb7185",
  Hamstrings: "#fb923c", Glutes: "#e879f9", Calves: "#94a3b8", Abs: "#cbd5e1",
}[m] || "#818cf8");

const tiny = { fontSize: 11 };
const tinier = { fontSize: 10, letterSpacing: "0.08em" };

/* ============================== feedback options ============================== */
const SORENESS_OPTS = [
  { v: 0, label: "Not sore" }, { v: 1, label: "Healed early" },
  { v: 2, label: "Just right" }, { v: 3, label: "Still sore" },
];
const PUMP_OPTS     = [{ v: 0, label: "Low" }, { v: 1, label: "Good" }, { v: 2, label: "Incredible" }];
const JOINTS_OPTS   = [{ v: 0, label: "None" }, { v: 1, label: "Mild" }, { v: 2, label: "Moderate" }, { v: 3, label: "Significant" }];
const WORKLOAD_OPTS = [{ v: 0, label: "Too light" }, { v: 1, label: "Perfect" }, { v: 2, label: "Very hard" }, { v: 3, label: "Overdone" }];
const fbLabel = (opts, v) => v == null ? null : (opts.find((o) => o.v === v)?.label ?? null);

function Eyebrow({ children }) { return <div className="uppercase text-zinc-500 font-medium" style={tinier}>{children}</div>; }

function Badge({ action }) {
  const map = {
    weight: { c: "#34d399", bg: "rgba(52,211,153,0.14)", t: "Add weight", I: ArrowUp },
    reps:   { c: "#38bdf8", bg: "rgba(56,189,248,0.14)", t: "Add reps", I: ArrowUp },
    clean:  { c: "#fb923c", bg: "rgba(251,146,60,0.14)", t: "Earn clean", I: Hand },
    stall:  { c: "#fb7185", bg: "rgba(251,113,133,0.14)", t: "Hold", I: AlertTriangle },
    deload: { c: "#fbbf24", bg: "rgba(251,191,36,0.14)", t: "Deload", I: Moon },
    start:  { c: "#a1a1aa", bg: "rgba(161,161,170,0.14)", t: "First week", I: Flame },
  };
  const v = map[action] || map.start; const I = v.I;
  return (
    <span className="inline-flex items-center gap-1 rounded-md font-medium px-2 py-1" style={{ color: v.c, backgroundColor: v.bg, fontSize: 12 }}>
      <I size={12} strokeWidth={2.5} /> {v.t}
    </span>
  );
}
function Empty({ label }) {
  return <div className="rounded-xl border border-dashed border-zinc-800 text-center text-zinc-500 px-6" style={{ paddingTop: 48, paddingBottom: 48, fontSize: 14 }}>{label}</div>;
}

/* ============================== app ============================== */
export default function App() {
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState(null);
  const [logs, setLogs] = useState({});
  const [week, setWeek] = useState(1);
  const [unit, setUnit] = useState("lb");
  const [bodyweight, setBodyweight] = useState(null);
  const [tab, setTab] = useState("train");
  const [dayId, setDayId] = useState(null);
  const [legacyFeedback, setLegacyFeedback] = useState({}); // wt_feedback: read-only, one rating per muscle per week
  const [sessionFeedback, setSessionFeedback] = useState({});
  const [customs, setCustoms] = useState([]); // the user's own exercises, as listed in the exercise picker
  const draftsRef = useRef({}); // a ref: cards read drafts only when they load, so typing needn't re-render App

  useEffect(() => {
    (async () => {
      const p = normalizeProgram(await loadKey("wt_program", null));
      const l = await loadKey("wt_logs", {});
      const s = await loadKey("wt_settings", { week: 1, unit: "lb" });
      const fb = await loadKey("wt_feedback", {});
      const sf = await loadKey("wt_session_feedback", {});
      draftsRef.current = await loadKey("wt_drafts", {});
      await saveKey("wt_program", p);
      // First run with a saved list: start it with the custom exercises already in the routine.
      let c = await loadKey("wt_custom_exercises", null);
      if (!c) { c = withRoutineCustoms([], p); await saveKey("wt_custom_exercises", c); }
      setCustoms(c);
      setProgram(p); setLogs(l); setWeek(s.week || 1); setUnit(s.unit || "lb"); setBodyweight(s.bodyweight ?? null); setLegacyFeedback(fb); setSessionFeedback(sf);
      const today = p.days.find((d) => d.weekday === todayLabel());
      setDayId((today || p.days[0])?.id || null);
      setLoading(false);
    })();
  }, []);

  const persistLogs = (n) => { setLogs(n); saveKey("wt_logs", n); };
  const persistProgram = (n) => { setProgram(n); saveKey("wt_program", n); };
  const persistCustoms = (n) => { setCustoms(n); saveKey("wt_custom_exercises", n); };
  const persistSettings = (w, u, bw) => saveKey("wt_settings", { week: w, unit: u, bodyweight: bw ?? null });
  const changeWeek = (d) => { const w = Math.max(1, week + d); setWeek(w); persistSettings(w, unit, bodyweight); };
  const persistBodyweight = (bw) => { setBodyweight(bw); persistSettings(week, unit, bw); };
  const persistSessionFeedback = (n) => { setSessionFeedback(n); saveKey("wt_session_feedback", n); };
  const clearFeedback = () => { persistSessionFeedback({}); setLegacyFeedback({}); saveKey("wt_feedback", {}); };
  const persistDrafts = (n) => { draftsRef.current = n; saveKey("wt_drafts", n); };
  const drafts = {
    get: (exId, w) => draftsRef.current[exId]?.[w],
    set: (exId, w, draft) => persistDrafts({ ...draftsRef.current, [exId]: { ...draftsRef.current[exId], [w]: draft } }),
    clear: (exId, w) => {
      const { [w]: _gone, ...rest } = draftsRef.current[exId] || {};
      persistDrafts({ ...draftsRef.current, [exId]: rest });
    },
    clearAll: () => persistDrafts({}),
  };
  // Saves volume decisions, and moves the exercise's typed-but-unlogged rows along with its set count.
  const persistDecisions = (exerciseId, volumeDecisions) => {
    const next = { ...program, volumeDecisions };
    const exercise = program.days.flatMap((d) => d.exercises).find((e) => e.id === exerciseId);
    if (exercise) Object.entries(draftsRef.current[exerciseId] || {}).forEach(([w, draft]) => {
      if (logs[exerciseId]?.[w]?.sets?.length) return; // unsaved edits to logged sets stay as they are
      const plan = (p) => suggest(exercise, logs[exerciseId], Number(w), p, bodyweight);
      const after = plan(next);
      if (after.setCount !== plan(program).setCount) drafts.set(exerciseId, w, { ...draft, rows: fitRows(draft.rows, after.setCount, after.weight) });
    });
    persistProgram(next);
  };
  const decideVolume = (s, status) => persistDecisions(s.exercise.id, [...(program.volumeDecisions || []),
    { muscle: s.muscle, exerciseId: s.exercise.id, change: s.change, status, weeks: s.weeks, fromWeek: s.fromWeek ?? week, ts: Date.now() }]);
  const undoVolume = (decision) => persistDecisions(decision.exerciseId, program.volumeDecisions.filter((d) => d !== decision));

  const backupNow = () => ({
    app: "overload", version: BACKUP_VERSION, exportedAt: new Date().toISOString(),
    program, logs, settings: { week, unit, bodyweight }, sessionFeedback, oldFeedback: legacyFeedback, drafts: draftsRef.current, customExercises: customs,
  });
  const exportData = () => saveJSON(`overload-backup-${fileStamp()}.json`, backupNow()).catch(() => window.alert("The backup couldn't be saved. Please try again."));
  // `data` comes from parseBackup. Saves the current data first, then replaces it all or not at all.
  const importData = async ({ data, weeks }) => {
    const safety = `overload-before-import-${fileStamp()}.json`;
    let saved;
    try { saved = await saveJSON(safety, backupNow()); }
    catch (e) { throw new Error("Your current data couldn't be backed up, so nothing was imported."); }
    if (!saved) throw new Error("You cancelled saving the backup of your current data, so nothing was imported.");
    const p = normalizeProgram(data.program);
    // Older exports have no settings: keep this device's unit and bodyweight, and open the last logged week.
    const s = data.settings || { week: weeks[weeks.length - 1] || 1, unit, bodyweight };
    const next = { wt_program: p, wt_logs: data.logs, wt_settings: { week: s.week, unit: s.unit, bodyweight: s.bodyweight ?? null }, wt_session_feedback: data.sessionFeedback || {}, wt_feedback: data.oldFeedback || {}, wt_drafts: data.drafts || {},
      // Older backups have no list: keep this device's, plus any in the backup's routine.
      wt_custom_exercises: data.customExercises || withRoutineCustoms(customs, p) };
    const before = { wt_program: program, wt_logs: logs, wt_settings: { week, unit, bodyweight }, wt_session_feedback: sessionFeedback, wt_feedback: legacyFeedback, wt_drafts: draftsRef.current, wt_custom_exercises: customs };
    for (const k in next) await saveKey(k, next[k]);
    // saveKey hides failures (e.g. storage full), so read everything back.
    for (const k in next) if (JSON.stringify(await loadKey(k, null)) !== JSON.stringify(next[k])) {
      for (const b in before) await saveKey(b, before[b]);
      throw new Error("This device couldn't store the backup, probably because its storage is full. Your data was put back as it was.");
    }
    draftsRef.current = next.wt_drafts;
    setCustoms(next.wt_custom_exercises);
    setProgram(p); setLogs(next.wt_logs); setWeek(s.week); setUnit(s.unit); setBodyweight(s.bodyweight ?? null);
    setSessionFeedback(next.wt_session_feedback); setLegacyFeedback(next.wt_feedback);
    setDayId((p.days.find((d) => d.weekday === todayLabel()) || p.days[0])?.id || null);
    return safety;
  };

  if (loading || !program)
    return <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-500 font-mono" style={{ fontSize: 14 }}>Loading your log…</div>;

  const meso = mesoInfo(program, week);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100" style={{ paddingLeft: "env(safe-area-inset-left)", paddingRight: "env(safe-area-inset-right)" }}>
      <header className="sticky top-0 z-20 border-b border-zinc-800 bg-zinc-950" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-indigo-500 flex items-center justify-center" style={{ height: 32, width: 32 }}><Dumbbell size={18} className="text-white" /></div>
            <div>
              <div className="font-semibold leading-tight">Overload</div>
              <div className="text-zinc-500 leading-tight font-mono" style={tiny}>
                Meso {meso.mesoNumber} · Wk {meso.weekInMeso}/{meso.length}{meso.isDeload ? " · Deload" : ""} · {meso.targetRIR} RIR
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-1 py-1">
            <button onClick={() => changeWeek(-1)} className="p-1 rounded-md text-zinc-400 hover:bg-zinc-800"><ChevronLeft size={16} /></button>
            <div className="px-2 text-center" style={{ minWidth: 70 }}>
              <div className="uppercase text-zinc-500 leading-none" style={tinier}>Week</div>
              <div className="font-mono font-semibold leading-tight">{week}</div>
            </div>
            <button onClick={() => changeWeek(1)} className="p-1 rounded-md text-zinc-400 hover:bg-zinc-800"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="max-w-3xl mx-auto px-4">
          <nav className="flex gap-1" style={{ marginBottom: -1 }}>
            {[["train", "Train", Dumbbell], ["progress", "Progress", TrendingUp], ["volume", "Volume", BarChart3], ["routine", "Routine", Settings]].map(([id, label, Icon]) => (
              <button key={id} onClick={() => setTab(id)} className={"flex items-center gap-1 px-2 sm:px-3 py-2 " + (tab === id ? "text-zinc-100" : "text-zinc-500 hover:text-zinc-300")}
                style={{ borderBottom: "2px solid " + (tab === id ? "#6366f1" : "transparent"), fontSize: 14 }}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5" style={{ paddingBottom: "calc(96px + env(safe-area-inset-bottom))" }}>
        {tab === "train" && <TrainView program={program} logs={logs} week={week} unit={unit} meso={meso} dayId={dayId} setDayId={setDayId} persistLogs={persistLogs} bodyweight={bodyweight} sessionFeedback={sessionFeedback} persistSessionFeedback={persistSessionFeedback} drafts={drafts} legacyFeedback={legacyFeedback} decideVolume={decideVolume} />}
        {tab === "progress" && <ProgressView program={program} logs={logs} unit={unit} bodyweight={bodyweight} />}
        {tab === "volume" && <VolumeView program={program} logs={logs} week={week} meso={meso} sessionFeedback={sessionFeedback} legacyFeedback={legacyFeedback} decideVolume={decideVolume} undoVolume={undoVolume} />}
        {tab === "routine" && <RoutineView program={program} logs={logs} week={week} unit={unit} setUnit={(u) => { setUnit(u); persistSettings(week, u, bodyweight); }} persistProgram={persistProgram} persistLogs={persistLogs} bodyweight={bodyweight} persistBodyweight={persistBodyweight} clearDrafts={drafts.clearAll} clearFeedback={clearFeedback} exportData={exportData} importData={importData} customs={customs} persistCustoms={persistCustoms} />}
      </main>
    </div>
  );
}

/* ============================== TRAIN ============================== */
function TrainView({ program, logs, week, unit, meso, dayId, setDayId, persistLogs, bodyweight, sessionFeedback, persistSessionFeedback, drafts, legacyFeedback, decideVolume }) {
  const today = todayLabel();
  const day = program.days.find((d) => d.id === dayId) || program.days[0];
  if (!day) return <Empty label="No workout days yet. Add one in the Routine tab." />;
  const unscheduled = program.days.filter((d) => !d.weekday);
  const [finishOpen, setFinishOpen] = useState(false);
  useEffect(() => { setFinishOpen(false); }, [dayId]); // eslint-disable-line react-hooks/exhaustive-deps

  const musclesOrdered = (() => {
    const lastIdx = {};
    day.exercises.forEach((ex, i) => { lastIdx[ex.muscle] = i; });
    return Object.entries(lastIdx).sort((a, b) => a[1] - b[1]).map(([m]) => m);
  })();
  // Ask about soreness only for muscles trained before this session: in an earlier week, or on another
  // day this week. Covers every day and past routine. This session starts at its first logged exercise.
  const loggedAt = (ex) => { const e = logs[ex.id]?.[week]; return hasReps(e) ? e.ts || 0 : Infinity; };
  const sessionStart = Math.min(Infinity, ...day.exercises.map(loggedAt));
  const trainedBefore = (ex) =>
    Object.keys(logs[ex.id] || {}).some((w) => Number(w) < week && hasReps(logs[ex.id][w])) ||
    (!day.exercises.some((e) => e.id === ex.id) && loggedAt(ex) < sessionStart);
  const musclesWithHistory = musclesOrdered.filter((muscle) => allExercises(program).some((ex) => ex.muscle === muscle && trainedBefore(ex)));
  const anyLogged = day.exercises.some((ex) => (logs[ex.id]?.[week]?.sets || []).some((s) => s.reps > 0));
  // One record per week + training day. Day name and weekday are copied in when first rated, because
  // day ids change with the split.
  const sessionKey = `${week}:${day.id}`;
  const session = sessionFeedback[sessionKey] || { week, dayId: day.id, day: day.name, weekday: day.weekday || null, muscles: {} };
  const dayFb = session.muscles;
  const saveRating = (muscle, field, value) =>
    persistSessionFeedback({ ...sessionFeedback, [sessionKey]: { ...session, ts: session.ts || Date.now(), muscles: { ...dayFb, [muscle]: { ...dayFb[muscle], [field]: value } } } });

  const volumeInfo = Object.fromEntries(musclesOrdered.map((muscle) => {
    const sessions = muscleSessions(sessionFeedback, legacyFeedback, muscle);
    return [muscle, { suggestion: volumeSuggestion(program, logs, sessions, muscle, week), joint: jointWarning(program, logs, sessions, muscle, week) }];
  }));

  // Skip day only marks exercises with no entry this week, tagged viaDay so that Resume day
  // undoes exactly those: logged sets and individually skipped exercises are never touched.
  const entryOf = (ex) => logs[ex.id]?.[week];
  const skippedViaDay = day.exercises.filter((ex) => entryOf(ex)?.skipped && entryOf(ex).viaDay);
  const allSkipped = day.exercises.length > 0 && day.exercises.every((ex) => entryOf(ex)?.skipped);
  const canResume = skippedViaDay.length > 0 || allSkipped;
  const toSkip = day.exercises.filter((ex) => !entryOf(ex));
  const skipDay = () => {
    const kept = day.exercises.filter((ex) => entryOf(ex)?.sets?.length);
    if (kept.length && !window.confirm(`This day already has logged data (${kept.map((ex) => ex.name).join(", ")}). It will be kept. Skip only the exercises you haven't logged?`)) return;
    const next = { ...logs };
    toSkip.forEach((ex) => { next[ex.id] = { ...(next[ex.id] || {}), [week]: { skipped: true, viaDay: true, ts: Date.now() } }; });
    persistLogs(next);
  };
  const resumeDay = () => {
    const next = { ...logs };
    // No viaDay tags: skipped before the tag existed, or one by one. Clear them all.
    (skippedViaDay.length ? skippedViaDay : day.exercises).forEach((ex) => {
      const exLogs = { ...next[ex.id] };
      delete exLogs[week];
      next[ex.id] = exLogs;
    });
    persistLogs(next);
  };

  return (
    <div>
      <Eyebrow>This week</Eyebrow>
      <div className="grid gap-1 mt-2 mb-2" style={{ gridTemplateColumns: "repeat(7, minmax(0, auto))" }}>
        {WEEKDAYS.map((wd) => {
          const d = program.days.find((x) => x.weekday === wd);
          const isToday = wd === today; const active = d && d.id === day.id;
          return (
            <button key={wd} disabled={!d} onClick={() => d && setDayId(d.id)}
              className={"rounded-lg border px-1 py-2 text-center " + (active ? "border-indigo-500 bg-indigo-500" : d ? "border-zinc-800 bg-zinc-900 hover:border-zinc-700" : "border-zinc-900 bg-zinc-950")}>
              <div className="uppercase" style={{ ...tinier, color: isToday ? "#818cf8" : "#71717a" }}>{wd}</div>
              <div className="truncate" title={d?.name} style={{ fontSize: 11, color: active ? "#fff" : d ? "#d4d4d8" : "#3f3f46" }}>{d ? d.name : "Rest"}</div>
            </button>
          );
        })}
      </div>
      {unscheduled.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {unscheduled.map((d) => (
            <button key={d.id} onClick={() => setDayId(d.id)} className={"px-3 py-1 rounded-lg border " + (d.id === day.id ? "bg-indigo-500 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-800 text-zinc-400")} style={{ fontSize: 13 }}>{d.name}</button>
          ))}
        </div>
      )}

      <div className="flex items-baseline justify-between mt-4 mb-3">
        <h2 className="font-semibold" style={{ fontSize: 18 }}>{day.weekday ? day.weekday + " · " : ""}{day.name}</h2>
        <div className="flex items-center gap-3">
          <span className="font-mono text-zinc-500" style={tiny}>Target {meso.targetRIR} RIR{meso.isDeload ? " · deload" : ""}</span>
          {(canResume || toSkip.length > 0) && (
            <button onClick={canResume ? resumeDay : skipDay} className={"rounded-md border px-2 py-1 " + (canResume ? "border-zinc-700 text-zinc-300" : "border-zinc-800 text-zinc-500 hover:text-zinc-300")} style={{ fontSize: 11 }}>
              {canResume ? "Resume day" : "Skip day"}
            </button>
          )}
        </div>
      </div>

      {musclesWithHistory.length > 0 && <RecoveryCheck key={day.id} muscles={musclesWithHistory} dayFeedback={dayFb} onSave={(muscle, value) => saveRating(muscle, "soreness", value)} />}

      <div className="space-y-3">
        {day.exercises.map((ex) => <ExerciseCard key={ex.id} exercise={ex} logs={logs} week={week} unit={unit} program={program} persistLogs={persistLogs} bodyweight={bodyweight} drafts={drafts} decideVolume={decideVolume}
          joint={volumeInfo[ex.muscle].joint} suggestion={volumeInfo[ex.muscle].suggestion?.exercise.id === ex.id ? volumeInfo[ex.muscle].suggestion : null} />)}
        {day.exercises.length === 0 && <Empty label="No exercises on this day yet. Add some in Routine." />}
      </div>

      {anyLogged && (
        <div className="mt-4">
          <button onClick={() => setFinishOpen(true)} className="w-full rounded-xl border border-zinc-700 py-3 text-zinc-300 hover:border-indigo-500 hover:text-indigo-400 font-medium" style={{ fontSize: 14 }}>
            Finish session
          </button>
        </div>
      )}
      {finishOpen && <FinishModal muscles={musclesOrdered.filter((m) => day.exercises.some((ex) => ex.muscle === m && hasReps(logs[ex.id]?.[week])))} dayFeedback={dayFb} onSave={saveRating} onClose={() => setFinishOpen(false)} />}
    </div>
  );
}

const COLS = "20px 1fr 1.1fr 22px";
const REP_GREEN = "#34d399", REP_ORANGE = "#fb923c", REP_RED = "#f87171", REP_SLASH = "#71717a", REP_GHOST = "#52525b";

function parseRep(str) {
  const parts = String(str || "").split("/");
  const clean = parseInt(parts[0], 10);
  const assist = parts.length > 1 ? parseInt(parts[1], 10) : 0;
  return { clean: isNaN(clean) ? 0 : clean, assist: isNaN(assist) ? 0 : assist };
}

/* single field: "8" or "8/2" (clean / assisted), colored live */
function RepInput({ value, goal, onChange }) {
  const [foc, setFoc] = useState(false);
  const input = useRef(null);
  const sanitize = (s) => s.replace(/[^0-9/]/g, "").replace(/\/+/g, "/").replace(/^\//, "").slice(0, 7);
  const parts = value.split("/");
  const a = parts[0] || "";
  const b = parts.length > 1 ? (parts[1] || "") : null;
  const cleanNum = parseInt(a, 10);
  const hasAssist = b !== null;
  const hitClean = !hasAssist && a !== "" && !isNaN(cleanNum) && cleanNum >= goal;
  const missClean = !hasAssist && a !== "" && !isNaN(cleanNum) && cleanNum < goal;

  let border = "#27272a", glow = "none";
  if (value === "") border = foc ? "#6366f1" : "#27272a";
  else if (hitClean) { border = REP_GREEN; glow = "0 0 0 1px rgba(52,211,153,0.55), 0 0 11px rgba(52,211,153,0.30)"; }
  else if (hasAssist) { border = "rgba(248,113,113,0.6)"; glow = "0 0 0 1px rgba(248,113,113,0.30)"; }
  else if (missClean) border = "rgba(251,146,60,0.7)";

  const cleanColor = hasAssist ? REP_ORANGE : (hitClean ? REP_GREEN : REP_ORANGE);
  const base = { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 14, lineHeight: "20px", boxSizing: "border-box", padding: "8px", border: "1px solid transparent", borderRadius: 8 };

  // The phone's number pad has no "/", so this types it. Focus stays in the box to keep the pad open.
  const addSlash = () => { onChange(a + "/"); input.current.focus(); };

  return (
    <div style={{ position: "relative" }}>
      <div aria-hidden className="rep-text" style={{ ...base, background: "#09090b", border: "1px solid " + border, boxShadow: glow, whiteSpace: "pre", overflow: "hidden", color: REP_GHOST, transition: "box-shadow .12s, border-color .12s" }}>
        {value === "" ? ("\u2248 " + goal) : (
          <span>
            <span style={{ color: cleanColor }}>{a}</span>
            {hasAssist && <span style={{ color: REP_SLASH }}>/</span>}
            {hasAssist && <span style={{ color: REP_RED }}>{b}</span>}
          </span>
        )}
      </div>
      <input ref={input} type="text" inputMode="numeric" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        value={value} onChange={(e) => onChange(sanitize(e.target.value))} onFocus={() => setFoc(true)} onBlur={() => setFoc(false)}
        style={{ ...base, position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "transparent", color: "transparent", caretColor: "#e4e4e7", borderColor: "transparent", outline: "none" }} />
      {a !== "" && !hasAssist && (
        <button type="button" aria-label="Add assisted reps" onMouseDown={(e) => e.preventDefault()} onClick={addSlash} className="font-mono text-zinc-400 hover:text-zinc-100"
          style={{ position: "absolute", top: 0, right: 0, height: "100%", width: 40, fontSize: 16, borderLeft: "1px solid #27272a" }}>/</button>
      )}
    </div>
  );
}

const sessionLabel = ({ legacy, day, weekday }) => (legacy ? "Day not recorded" : (weekday ? weekday + " · " : "") + day);
function JointWarning({ joint, muscle }) {
  return (
    <div className="px-4 py-2 border-b border-zinc-800 flex items-start gap-2" style={{ fontSize: 12, color: "#fb7185", backgroundColor: "rgba(251,113,133,0.08)" }}>
      <AlertTriangle size={13} className="shrink-0" style={{ marginTop: 2 }} />
      <span>{fbLabel(JOINTS_OPTS, joint.ratings.joints)} joint pain last time you rated {muscle} (week {joint.week}, {sessionLabel(joint)}).</span>
    </div>
  );
}
function VolumeSuggestion({ s, onDecide, showExercise }) {
  const verb = s.change > 0 ? "add" : "drop";
  const same = s.reasons[0].join() === s.reasons[1].join();
  return (
    <div className="px-4 py-3 border-b border-zinc-800" style={{ fontSize: 12, backgroundColor: "rgba(99,102,241,0.10)" }}>
      <div className="font-medium text-zinc-100" style={{ fontSize: 13 }}>
        {s.muscle}: {s.blocked ? "your ratings say drop a set" : `${verb} 1 set${showExercise ? (s.change > 0 ? " to " : " from ") + s.exercise.name : ""} (${s.from} → ${s.to})`}
      </div>
      <div className="text-zinc-400 mt-1">
        {same ? `Weeks ${s.weeks[0]} and ${s.weeks[1]}: ${s.reasons[0].join(", ")}` : s.weeks.map((w, i) => `Week ${w}: ${s.reasons[i].join(", ")}`).join(" · ")}
      </div>
      {s.fromWeek > s.week && <div className="text-zinc-500 mt-1">Already done this week, so it starts in week {s.fromWeek}.</div>}
      {s.blocked === "auto" && <div className="text-zinc-500 mt-1">Auto-add a set is on, so sets keep growing. Turn it off in Routine to drop one.</div>}
      {s.blocked === "min" && <div className="text-zinc-500 mt-1">{s.exercise.name} is already at 1 set. Pick another volume target in Routine to drop one there.</div>}
      <div className="flex gap-2 mt-2">
        {!s.blocked && <button onClick={() => onDecide(s, "accepted")} className="rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-medium px-3 py-1">Accept</button>}
        <button onClick={() => onDecide(s, "dismissed")} className="rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 px-3 py-1">Dismiss</button>
      </div>
    </div>
  );
}

function ExerciseCard({ exercise, logs, week, unit, program, persistLogs, bodyweight, drafts, joint, suggestion, decideVolume }) {
  const meso = useMemo(() => mesoInfo(program, week), [program, week]);
  const isBW = exercise.equipment === "Bodyweight";
  const bwSet = bodyweight != null;
  const totalOf = (added) => (isBW && bwSet) ? bodyweight + added : added;
  const logsForEx = logs[exercise.id];
  const sug = useMemo(() => suggest(exercise, logsForEx, week, program, bodyweight), [exercise, logsForEx, week, program, bodyweight]);
  const refE1RM = useMemo(() => {
    if (!logsForEx) return 0;
    const bwAdd = (isBW && bwSet) ? bodyweight : 0;
    let best = 0;
    for (const wk of Object.keys(logsForEx))
      for (const s of (logsForEx[wk].sets || []))
        best = Math.max(best, epley1RM(bwAdd + s.weight, cleanOf(s)));
    return best;
  }, [logsForEx, bodyweight, exercise.equipment]); // eslint-disable-line react-hooks/exhaustive-deps
  const existing = logsForEx?.[week];

  const build = () => {
    if (existing?.sets?.length)
      return existing.sets.map((s) => ({ weight: isBW ? String(s.weight ?? 0) : String(s.weight || ""), repStr: s.assist ? `${(s.reps || 0) - s.assist}/${s.assist}` : (s.reps ? String(s.reps) : "") }));
    return Array.from({ length: sug.setCount }, (_, idx) => ({ weight: idx === 0 && sug.weight ? String(sug.weight) : "", repStr: "" }));
  };
  // Single top-to-bottom carry-forward pass: empty rows inherit the last-seen filled
  // weight, filled rows become the new carry value. Equivalent to blur-triggered
  // cascadeWeight but reusable anywhere rows are (re)built without a blur event.
  const cascadeAll = (arr) => {
    const next = [...arr];
    let carry = null;
    for (let j = 0; j < next.length; j++) {
      if (next[j].weight === "") { if (carry !== null) next[j] = { ...next[j], weight: carry }; }
      else carry = next[j].weight;
    }
    return next;
  };
  const startState = () => ({ rows: cascadeAll(build()), rir: existing?.rir != null ? String(existing.rir) : "", dirty: false });
  // An unsaved draft for this exercise + week wins over the logged/suggested rows.
  const load = () => {
    const draft = drafts.get(exercise.id, week);
    return draft ? { rows: draft.rows, rir: draft.rir, dirty: true } : startState();
  };
  // Nothing left to save: input matches the start state. If nothing is logged, a blanked-out weight counts too.
  const isUnchanged = () => {
    const start = startState();
    return rir === start.rir && rows.length === start.rows.length && rows.every((r, i) =>
      r.repStr === start.rows[i].repStr && (r.weight === start.rows[i].weight || (r.weight === "" && !existing?.sets?.length)));
  };
  const [initial] = useState(load);
  const [rows, setRows] = useState(initial.rows);
  const [rir, setRir] = useState(initial.rir);
  const [dirty, setDirty] = useState(initial.dirty);
  const reload = () => { const l = load(); setRows(l.rows); setRir(l.rir); setDirty(l.dirty); };
  const logged = !!(existing?.sets?.some((s) => s.reps > 0));
  const skipped = existing?.skipped === true;
  const carried = sug.lastWeek != null && sug.lastWeek < week - 1;

  // setCount changes while the card is open when a suggestion is accepted; any draft has been adjusted by then.
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [week, exercise.id, sug.setCount]);
  // week/exercise.id are left out on purpose: on a switch, rows still belong to the previous one until reload() runs.
  useEffect(() => {
    if (!dirty) return;
    if (isUnchanged()) { drafts.clear(exercise.id, week); setDirty(false); }
    else drafts.set(exercise.id, week, { rows, rir });
    /* eslint-disable-next-line */
  }, [rows, rir, dirty]);

  const update = (i, f, v) => {
    setRows(prev => prev.map((r, idx) => idx === i ? { ...r, [f]: v } : r));
    setDirty(true);
  };
  // The phone's number pad has no minus sign. Rows below with the same weight and no reps yet switch too.
  const flipSign = (i) => {
    const from = rows[i].weight, to = from.startsWith("-") ? from.slice(1) : "-" + from;
    let end = i + 1;
    while (end < rows.length && rows[end].weight === from && rows[end].repStr === "") end++;
    setRows(rows.map((r, idx) => idx >= i && idx < end ? { ...r, weight: to } : r));
    setDirty(true);
  };
  const cascadeWeight = () => setRows(prev => cascadeAll(prev));
  const addSet = () => { setRows(prev => cascadeAll([...prev, { weight: "", repStr: "" }])); setDirty(true); };
  const removeSet = (i) => { setRows(rows.filter((_, idx) => idx !== i)); setDirty(true); };

  const skipExercise = () => {
    const next = { ...logs };
    next[exercise.id] = { ...(next[exercise.id] || {}), [week]: { skipped: true, ts: Date.now() } };
    persistLogs(next);
  };
  const logInstead = () => {
    const next = { ...logs };
    if (next[exercise.id]?.[week]) { const c = { ...next[exercise.id] }; delete c[week]; next[exercise.id] = c; persistLogs(next); }
    reload();
  };

  const save = () => {
    const clean = rows.map((r) => {
      const { clean: c, assist } = parseRep(r.repStr);
      return { weight: Number(r.weight) || 0, reps: c + assist, assist };
    }).filter((r) => r.reps > 0 || r.weight > 0);
    const next = { ...logs };
    // ts stays at the first log, so editing a session later doesn't change which one came first
    next[exercise.id] = { ...(next[exercise.id] || {}), [week]: { sets: clean, rir: rir === "" ? null : Number(rir), deload: meso.isDeload, ts: (logged && existing.ts) || Date.now() } };
    persistLogs(next); drafts.clear(exercise.id, week); setDirty(false);
  };

  const bestNow = rows.reduce((m, r) => Math.max(m, epley1RM(totalOf(Number(r.weight)), parseRep(r.repStr).clean)), 0);
  const fatigueDropPerSet = useMemo(() => {
    if (!sug.lastSets || sug.lastSets.length < 2) return 1;
    const reps = sug.lastSets.map(s => cleanOf(s));
    return Math.max(0, (reps[0] - reps[reps.length - 1]) / (reps.length - 1));
  }, [sug]);
  const goalForSet = (setIdx, rowWeight) => {
    const addedW = rowWeight !== "" && rowWeight !== undefined ? Number(rowWeight) : sug.weight;
    const w = totalOf(isNaN(addedW) ? sug.weight : addedW);
    const p = predictReps(refE1RM, w);
    const base = p != null ? p : (sug.action === "weight" || sug.action === "deload" ? exercise.repLow : (sug.reps || exercise.repLow));
    const set1Target = Math.min(exercise.repHigh, Math.max(exercise.repLow, base));
    return Math.max(1, Math.round(set1Target - setIdx * fatigueDropPerSet));
  };
  const weightHit = (rowWeight) => !meso.isDeload && sug.weight > 0 && Number(rowWeight) >= sug.weight;

  if (skipped) {
    return (
      <div className="rounded-xl border border-zinc-800 overflow-hidden" style={{ backgroundColor: "rgba(24,24,27,0.35)" }}>
        <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><span className="font-semibold text-zinc-400">{exercise.name}</span></div>
            <div className="flex items-center gap-2 mt-1">
              <span className="px-1 py-0 rounded font-medium" style={{ ...tiny, color: muscleColor(exercise.muscle), backgroundColor: muscleColor(exercise.muscle) + "18" }}>{exercise.muscle}</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md font-medium px-2 py-1" style={{ color: "#a1a1aa", backgroundColor: "rgba(161,161,170,0.14)", fontSize: 12 }}><SkipForward size={12} strokeWidth={2.5} /> Skipped</span>
        </div>
        <div className="px-4 py-3 border-t border-zinc-800 flex items-center justify-between gap-3" style={{ backgroundColor: "rgba(9,9,11,0.3)" }}>
          <span className="font-mono text-zinc-500" style={tiny}>
            {sug.lastSets ? `Carrying Week ${sug.lastWeek} forward · ${isBW ? bwLabel(sug.weight) : sug.weight + unit} × ${sug.reps}` : "Skipped — nothing logged yet"}
          </span>
          <button onClick={logInstead} className="rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300 hover:bg-zinc-800" style={{ fontSize: 13 }}>Log instead</button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-800 overflow-hidden" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
      <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><span className="font-semibold">{exercise.name}</span>{logged && <Check size={15} className="text-emerald-400" />}</div>
          <div className="flex items-center gap-2 mt-1">
            <span className="px-1 py-0 rounded font-medium" style={{ ...tiny, color: muscleColor(exercise.muscle), backgroundColor: muscleColor(exercise.muscle) + "22" }}>{exercise.muscle}</span>
            <span className="text-zinc-500 font-mono" style={tiny}>{exercise.repLow}–{exercise.repHigh} reps · +{exercise.inc}{unit}{refE1RM > 0 ? " · e1RM " + refE1RM : ""}</span>
          </div>
        </div>
        <Badge action={sug.action} />
      </div>

      <div className="px-4 py-2 border-t border-b border-zinc-800 font-mono text-zinc-400" style={{ ...tiny, backgroundColor: "rgba(9,9,11,0.4)" }}>
        {sug.lastSets ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-zinc-600">W{sug.lastWeek}:</span>
            {sug.lastSets.map((s, i) => {
              const cl = (s.reps || 0) - (s.assist || 0);
              return (
                <span key={i}>{isBW ? bwLabel(s.weight) : s.weight}×
                  <span style={{ color: s.assist ? REP_ORANGE : undefined }}>{s.assist ? cl : s.reps}</span>
                  {s.assist ? <><span className="text-zinc-600">/</span><span style={{ color: REP_RED }}>{s.assist}</span></> : null}
                </span>
              );
            })}
            <span className="text-zinc-700">→</span>
            <span className="text-zinc-200">{sug.action === "deload" ? "deload " : sug.action === "clean" || sug.action === "stall" ? "hold " : "target "}{isBW ? bwLabel(sug.weight) : sug.weight + unit} × {sug.reps} · {sug.setCount} sets</span>
            {carried && <span className="text-zinc-600">· carried fwd</span>}
          </div>
        ) : <span>No history yet — log this week to start the progression.</span>}
      </div>

      {joint && <JointWarning joint={joint} muscle={exercise.muscle} />}
      {suggestion && <VolumeSuggestion s={suggestion} onDecide={decideVolume} />}

      {sug.note && (
        <div className="px-4 py-2 border-b border-zinc-800" style={{ ...tiny, color: "#a1a1aa", backgroundColor: "rgba(9,9,11,0.25)" }}>{sug.note}</div>
      )}

      <div className="px-4 py-3 space-y-2">
        <div className="grid items-center gap-2 text-zinc-600 px-1" style={{ ...tinier, gridTemplateColumns: COLS }}>
          <span className="uppercase">#</span><span className="uppercase">{isBW ? "Added wt" : "Weight (" + unit + ")"}</span><span className="uppercase">Reps · clean/assist</span><span></span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid items-center gap-2" style={{ gridTemplateColumns: COLS }}>
            <span className="font-mono text-zinc-500 text-center" style={{ fontSize: 14 }}>{i + 1}</span>
            <div style={{ position: "relative", minWidth: 0 }}>
              <input type="number" inputMode="decimal" value={r.weight} onChange={(e) => update(i, "weight", e.target.value)} onBlur={cascadeWeight} placeholder={isBW ? String(sug.weight) : (sug.weight ? String(sug.weight) : "")}
                className="w-full bg-zinc-950 rounded-lg px-2 py-2 font-mono text-zinc-100 focus:outline-none" style={{ fontSize: 14, lineHeight: "20px", paddingRight: isBW ? 44 : 8, border: "1px solid " + (weightHit(r.weight) ? "rgba(52,211,153,0.55)" : "#27272a") }} />
              {isBW && Number(r.weight) !== 0 && (
                <button type="button" aria-label="Switch between added and assisted weight" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { flipSign(i); e.currentTarget.previousElementSibling.focus(); }} className="font-mono text-zinc-400 hover:text-zinc-100"
                  style={{ position: "absolute", top: 0, right: 0, height: "100%", width: 40, fontSize: 14, borderLeft: "1px solid #27272a" }}>+/−</button>
              )}
            </div>
            <RepInput value={r.repStr} goal={r.repStr !== "" ? goalForSet(0, r.weight) : goalForSet(i, r.weight)} onChange={(v) => update(i, "repStr", v)} />
            <button onClick={() => removeSet(i)} className="text-zinc-600 hover:text-rose-400 flex justify-center"><X size={15} /></button>
          </div>
        ))}
        <div className="flex items-center justify-between pt-1">
          <button onClick={addSet} className="flex items-center gap-1 text-zinc-500 hover:text-zinc-300" style={{ fontSize: 12 }}><Plus size={13} /> Add set</button>
          {/* hidden once sets are logged: skipping replaces the week's entry and would erase them */}
          {!existing?.sets?.length && <button onClick={skipExercise} className="flex items-center gap-1 text-zinc-500 hover:text-zinc-300" style={{ fontSize: 12 }}><SkipForward size={12} /> Skip this exercise</button>}
        </div>
        <p className="text-zinc-600" style={{ fontSize: 10, lineHeight: 1.5 }}>
          Type clean reps; add <span className="font-mono text-zinc-400">/2</span> if you needed help, e.g. <span className="font-mono text-zinc-400">8/2</span>.
          {"  "}<span style={{ color: REP_GREEN }}>green</span> = goal hit clean · <span style={{ color: REP_ORANGE }}>orange</span> = short · <span style={{ color: REP_RED }}>red</span> = assisted. Only clean reps earn more weight.
        </p>
        {isBW && (
          <p className="text-zinc-500" style={{ fontSize: 10, lineHeight: 1.5 }}>
            {bwSet
              ? "Bodyweight exercise — enter added weight (0 = BW only, negative = assisted)."
              : <span>Bodyweight exercise — <span className="text-amber-400">set your bodyweight in Routine → Units</span> for accurate e1RM.</span>}
          </p>
        )}
      </div>

      <div className="px-4 py-3 border-t border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-zinc-500" style={tiny}>{bestNow > 0 ? "e1RM " + bestNow + unit : "\u00A0"}</span>
          <label className="flex items-center gap-1 font-mono text-zinc-500" style={tiny}>RIR
            <input type="number" inputMode="numeric" value={rir} onChange={(e) => { setRir(e.target.value); setDirty(true); }} placeholder={String(meso.targetRIR)}
              className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-center font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ width: 44, fontSize: 13 }} />
          </label>
        </div>
        <button onClick={save} disabled={!dirty} className={"flex items-center gap-1 px-3 py-1 rounded-lg font-medium " + (dirty ? "bg-indigo-500 text-white hover:bg-indigo-400" : "bg-zinc-800 text-zinc-500")} style={{ fontSize: 14 }}>
          <Save size={14} /> {logged ? "Update" : "Log"}
        </button>
      </div>
    </div>
  );
}

/* ============================== PROGRESS ============================== */
function ProgressView({ program, logs, unit, bodyweight }) {
  const allEx = allExercises(program);
  const withData = allEx.filter((e) => logs[e.id] && Object.keys(logs[e.id]).some((w) => (logs[e.id][w].sets || []).some((s) => s.reps > 0)));
  const [exId, setExId] = useState(withData[0]?.id || null);
  useEffect(() => { if (!exId && withData[0]) setExId(withData[0].id); }, [withData, exId]);

  if (!withData.length) return <Empty label="No logged data yet. Train a few weeks and your progress charts show up here." />;
  const ex = allEx.find((e) => e.id === exId) || withData[0];
  const exLogs = logs[ex.id] || {};
  const bwOff = ex.equipment === "Bodyweight" && bodyweight != null ? bodyweight : 0;
  const data = Object.keys(exLogs).map(Number).filter((w) => (exLogs[w].sets || []).some((s) => s.reps > 0)).sort((a, b) => a - b).map((w) => {
    const sets = (exLogs[w].sets || []).filter((s) => s.reps > 0);
    return {
      week: "W" + w,
      e1rm: sets.reduce((m, s) => Math.max(m, epley1RM(bwOff + s.weight, cleanOf(s))), 0),
      topW: sets.reduce((m, s) => Math.max(m, bwOff + s.weight), 0),
      vol: sets.reduce((a, s) => a + (bwOff + s.weight) * s.reps, 0),
      sets: sets.length, deload: !!exLogs[w].deload,
      assisted: sets.some((s) => (s.assist || 0) > 0),
    };
  });

  return (
    <div>
      <Eyebrow>Exercise</Eyebrow>
      <select value={exId || ""} onChange={(e) => setExId(e.target.value)} className="mt-2 mb-5 w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }}>
        {withData.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.day}{e.past ? " (past routine)" : ""}</option>)}
      </select>

      <div className="rounded-xl border border-zinc-800 p-4 mb-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
        <div className="flex items-center justify-between mb-3"><div className="font-semibold" style={{ fontSize: 14 }}>Estimated 1RM (clean reps)</div><div className="font-mono text-zinc-500" style={tiny}>{unit}</div></div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
            <XAxis dataKey="week" tick={{ fill: "#71717a", fontSize: 11 }} stroke="#3f3f46" />
            <YAxis tick={{ fill: "#71717a", fontSize: 11 }} stroke="#3f3f46" domain={["auto", "auto"]} />
            <Tooltip contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12 }} labelStyle={{ color: "#a1a1aa" }} />
            <Line type="monotone" dataKey="e1rm" stroke="#818cf8" strokeWidth={2.5} dot={{ r: 3, fill: "#818cf8" }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="rounded-xl border border-zinc-800 p-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
        <div className="font-semibold mb-3" style={{ fontSize: 14 }}>Week by week</div>
        <div className="overflow-x-auto">
          <table className="w-full" style={{ fontSize: 14 }}>
            <thead><tr className="uppercase text-zinc-500 text-left" style={tinier}>
              <th className="pb-2 font-medium">Week</th><th className="pb-2 font-medium">Top</th><th className="pb-2 font-medium">e1RM</th><th className="pb-2 font-medium">Sets</th><th className="pb-2 font-medium">Volume</th>
            </tr></thead>
            <tbody className="font-mono text-zinc-300">
              {data.map((d, i) => {
                const prev = data[i - 1]; const up = prev && d.e1rm > prev.e1rm;
                return (
                  <tr key={d.week} className="border-t border-zinc-800">
                    <td className="py-2 text-zinc-500">{d.week}{d.deload ? " ·D" : ""}</td>
                    <td className="py-2">{d.topW}{unit}</td>
                    <td className="py-2"><span className={up ? "text-emerald-400" : ""}>{d.e1rm}{unit}{up ? " ↑" : ""}</span>{d.assisted ? <span className="text-orange-300"> *</span> : ""}</td>
                    <td className="py-2">{d.sets}</td>
                    <td className="py-2 text-zinc-400">{d.vol.toLocaleString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-zinc-600 mt-2" style={tinier}><span className="text-orange-300">*</span> week included assisted reps</p>
      </div>
    </div>
  );
}

/* ============================== FEEDBACK COMPONENTS ============================== */
function RecoveryCheck({ muscles, dayFeedback, onSave }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className="rounded-xl border border-zinc-800 p-4 mb-3" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="font-medium text-zinc-200" style={{ fontSize: 14 }}>Recovery check</div>
          <div className="text-zinc-500" style={{ fontSize: 11 }}>How sore has each muscle been since your last session?</div>
        </div>
        <button onClick={() => setDismissed(true)} className="text-zinc-600 hover:text-zinc-300 ml-2 shrink-0"><X size={15} /></button>
      </div>
      <div className="space-y-3">
        {muscles.map((muscle) => {
          const current = dayFeedback?.[muscle]?.soreness;
          return (
            <div key={muscle}>
              <div className="mb-1 font-medium" style={{ fontSize: 12, color: muscleColor(muscle) }}>{muscle}</div>
              <div className="flex flex-wrap gap-1">
                {SORENESS_OPTS.map(({ v, label }) => (
                  <button key={v} onClick={() => onSave(muscle, v)}
                    className={"px-2 py-1 rounded-md border font-medium " + (current === v ? "border-indigo-500 bg-indigo-500 text-white" : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-600")}
                    style={{ fontSize: 11 }}>{label}</button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FinishModal({ muscles, dayFeedback, onSave, onClose }) {
  return (
    <Modal title="Finish session" subtitle="Optional — how did each muscle feel today?" onClose={onClose}>
      <div className="space-y-5">
        {muscles.map((muscle) => {
          const fb = dayFeedback?.[muscle] || {};
          const BtnRow = ({ opts, field }) => (
            <div className="flex flex-wrap gap-1">
              {opts.map(({ v, label }) => (
                <button key={v} onClick={() => onSave(muscle, field, v)}
                  className={"px-2 py-1 rounded-md border font-medium " + (fb[field] === v ? "border-indigo-500 bg-indigo-500 text-white" : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-600")}
                  style={{ fontSize: 11 }}>{label}</button>
              ))}
            </div>
          );
          return (
            <div key={muscle}>
              <div className="font-semibold mb-2" style={{ fontSize: 14, color: muscleColor(muscle) }}>{muscle}</div>
              <div className="space-y-2">
                <div>
                  <div className="text-zinc-500 mb-1" style={{ fontSize: 11 }}>Pump</div>
                  <BtnRow opts={PUMP_OPTS} field="pump" />
                </div>
                <div>
                  <div className="text-zinc-500 mb-1" style={{ fontSize: 11 }}>Joint feel</div>
                  <BtnRow opts={JOINTS_OPTS} field="joints" />
                </div>
                <div>
                  <div className="text-zinc-500 mb-1" style={{ fontSize: 11 }}>Workload</div>
                  <BtnRow opts={WORKLOAD_OPTS} field="workload" />
                </div>
              </div>
            </div>
          );
        })}
        <button onClick={onClose} className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 py-2 text-white font-medium" style={{ fontSize: 14 }}>Done</button>
      </div>
    </Modal>
  );
}

function FbPill({ label, color }) {
  return (
    <span className="px-2 py-0 rounded font-medium" style={{ fontSize: 10, backgroundColor: color + "1a", color }}>{label}</span>
  );
}

/* ============================== VOLUME ============================== */
function VolumeView({ program, logs, week, meso, sessionFeedback, legacyFeedback, decideVolume, undoVolume }) {
  const counts = {};
  allExercises(program).forEach((ex) => {
    const sets = logs[ex.id]?.[week]?.sets?.filter((s) => s.reps > 0) || [];
    if (sets.length) counts[ex.muscle] = (counts[ex.muscle] || 0) + sets.length;
  });
  const data = Object.entries(counts).map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets);
  const total = data.reduce((a, d) => a + d.sets, 0);
  // Muscles with no counted sets are included too, so ratings outlive a deleted day.
  const rated = [...new Set([...data.map((d) => d.muscle), ...MUSCLES])]
    .map((muscle) => ({ muscle, sessions: muscleSessions(sessionFeedback, legacyFeedback, muscle).filter((s) => s.week === week).reverse() }))
    .filter((r) => r.sessions.length);
  const suggestions = MUSCLES.map((muscle) => volumeSuggestion(program, logs, muscleSessions(sessionFeedback, legacyFeedback, muscle), muscle, week)).filter(Boolean);
  const current = exercisesInWeekOrder(program);
  const accepted = blockChanges(program, week).filter((d) => current.some((e) => e.id === d.exerciseId));
  const renderRatings = ({ ratings, ...s }) => (
    <>
      <span className="text-zinc-400" style={{ fontSize: 11 }}>{sessionLabel(s)}</span>
      {ratings.soreness != null && <FbPill label={fbLabel(SORENESS_OPTS, ratings.soreness)} color="#fbbf24" />}
      {ratings.pump != null && <FbPill label={"Pump: " + fbLabel(PUMP_OPTS, ratings.pump)} color="#34d399" />}
      {ratings.joints != null && ratings.joints > 0 && <FbPill label={"Joints: " + fbLabel(JOINTS_OPTS, ratings.joints)} color="#fb7185" />}
      {ratings.workload != null && <FbPill label={fbLabel(WORKLOAD_OPTS, ratings.workload)} color="#818cf8" />}
    </>
  );

  return (
    <div>
      {suggestions.length + accepted.length > 0 && (
        <div className="rounded-xl border border-zinc-800 overflow-hidden mb-5" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
          <div className="px-4 pt-3 pb-2"><Eyebrow>Volume suggestions</Eyebrow></div>
          {suggestions.map((s) => <VolumeSuggestion key={s.muscle} s={s} onDecide={decideVolume} showExercise />)}
          {accepted.map((d) => (
            <div key={d.muscle + d.weeks.join()} className="px-4 py-2 flex items-center justify-between gap-3 text-zinc-400" style={{ fontSize: 12 }}>
              <span>{d.muscle}: {d.change > 0 ? "+1" : "−1"} set on {current.find((e) => e.id === d.exerciseId).name} from week {d.fromWeek}{meso.settings.addSet ? " (paused while auto-add is on)" : ""}</span>
              <button onClick={() => undoVolume(d)} className="text-zinc-500 hover:text-zinc-200 shrink-0">Undo</button>
            </div>
          ))}
        </div>
      )}
      <Eyebrow>Week {week} · {total} hard sets{meso.isDeload ? " · deload" : ""}</Eyebrow>
      {data.length === 0 ? (
        <div className="mt-3"><Empty label={"Nothing logged for week " + week + " yet. Sets per muscle appear here as you train."} /></div>
      ) : (
        <>
          <div className="rounded-xl border border-zinc-800 p-4 mt-3 mb-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
            <ResponsiveContainer width="100%" height={Math.max(160, data.length * 42)}>
              <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                <XAxis type="number" tick={{ fill: "#71717a", fontSize: 11 }} stroke="#3f3f46" allowDecimals={false} />
                <YAxis type="category" dataKey="muscle" width={86} tick={{ fill: "#a1a1aa", fontSize: 12 }} stroke="#3f3f46" />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="sets" radius={[0, 4, 4, 0]}>{data.map((d, i) => <Cell key={i} fill={muscleColor(d.muscle)} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-zinc-500 leading-relaxed" style={{ fontSize: 12 }}>
            Counting completed working sets per muscle this week. As a rough hypertrophy reference, many muscles
            respond well to about 10–20 hard sets per week, though the right number is individual and worth dialing
            in across a mesocycle. Informational, not a prescription.
          </p>
        </>
      )}
      {rated.length > 0 && (
        <div className="rounded-xl border border-zinc-800 p-4 mt-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
          <Eyebrow>Session feedback</Eyebrow>
          <div className="mt-3 space-y-3">
            {rated.map(({ muscle, sessions }) => (
              <div key={muscle}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span style={{ color: muscleColor(muscle), fontSize: 13, minWidth: 88 }}>{muscle}</span>
                  <span className="font-mono text-zinc-600" style={{ fontSize: 11, minWidth: 36 }}>{counts[muscle] || 0}×</span>
                  {sessions.length === 1 && renderRatings(sessions[0])}
                </div>
                {sessions.length > 1 && sessions.map((s) => (
                  <div key={s.dayId || "legacy"} className="flex items-center gap-2 flex-wrap mt-1" style={{ paddingLeft: 12 }}>{renderRatings(s)}</div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================== ROUTINE ============================== */
const MUSCLES = ["Chest", "Back", "Shoulders", "Side Delts", "Rear Delts", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Abs"];

const exFromLib = (entry) => {
  if (!entry) return null;
  const e = LIB_BY_NAME[entry.name] || entry;
  const st = STYLES[e.style] || STYLES.moderate;
  return { id: uid(), name: e.name, muscle: e.muscle, style: e.style, equipment: e.equipment || "Barbell", sets: 3, repLow: st.low, repHigh: st.high, inc: st.inc };
};
const libName = (e) => LIB_ALIASES[e.name] || e.name;
const lastLoggedWeek = (logsForEx) => Math.max(0, ...Object.keys(logsForEx || {}).map(Number).filter((w) => (logsForEx[w].sets || []).some((s) => s.reps > 0)));
/* Logs are keyed by exercise id, so a matching lift keeps its old id (each id used once, most
   recently trained first). Logged exercises the new split lacks go to `retired`. */
function buildSplit(split, prev, logs) {
  const pool = allExercises(prev).filter((e) => lastLoggedWeek(logs[e.id]) > 0)
    .sort((a, b) => lastLoggedWeek(logs[b.id]) - lastLoggedWeek(logs[a.id]));
  const withHistory = (ex) => {
    const i = pool.findIndex((e) => libName(e) === ex.name);
    return i < 0 ? ex : { ...ex, id: pool.splice(i, 1)[0].id };
  };
  const days = split.days.map((dd) => ({ id: uid(), name: dd.name, weekday: dd.weekday || null, exercises: dd.ex.map((n) => exFromLib(LIB_BY_NAME[n])).filter(Boolean).map(withHistory) }));
  // Keep a volume target if its exercise is in the new split. Match by id, then by name: an exercise never logged gets a new id.
  const volumeTargets = {};
  Object.entries(prev.volumeTargets || {}).forEach(([muscle, id]) => {
    const old = prev.days.flatMap((dd) => dd.exercises).find((e) => e.id === id && e.muscle === muscle);
    if (!old) return;
    const options = days.flatMap((dd) => dd.exercises).filter((e) => e.muscle === muscle);
    const match = options.find((e) => e.id === id) || options.find((e) => e.name === libName(old));
    if (match) volumeTargets[muscle] = match.id;
  });
  return {
    name: split.name,
    meso: prev.meso || { length: 5, deload: true, startRIR: 3, addSet: false, maxSets: 6 },
    days,
    retired: pool.map((e) => ({ ...e, past: true })),
    volumeTargets,
  };
}

function Modal({ title, subtitle, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()} className="w-full" style={{ maxWidth: 560, maxHeight: "86vh", background: "#0c0c0f", border: "1px solid #27272a", borderTopLeftRadius: 16, borderTopRightRadius: 16, display: "flex", flexDirection: "column" }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <div><div className="font-semibold">{title}</div>{subtitle && <div className="text-zinc-500" style={tiny}>{subtitle}</div>}</div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200"><X size={18} /></button>
        </div>
        <div style={{ overflowY: "auto", paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }} className="px-4 pt-3">{children}</div>
      </div>
    </div>
  );
}

const NEW_CUSTOM = { name: "", muscle: "Chest", equipment: "", // no default: the wrong equipment gives wrong targets
  style: "moderate", sets: 3, repLow: 6, repHigh: 10, inc: 5 };
/* Create or edit an exercise in the custom list. `form.id` is set when editing. */
function CustomForm({ initial, customs, unit, onSave, onUseExisting, onBack, onClose }) {
  const [form, setForm] = useState(initial);
  const set = (patch) => setForm({ ...form, ...patch });
  const name = form.name.trim();
  const twin = name ? LIB_BY_KEY[nameKey(name)] || customs.find((c) => c.id !== form.id && sameLift(c.name, name)) : null;
  const chip = (on) => "px-2 py-1 rounded-md border font-medium transition-colors " + (on ? "bg-indigo-500 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-500");
  return (
    <Modal title={form.id ? "Edit custom exercise" : "Custom exercise"} subtitle={form.id ? "Changes this list only. Your routine and history stay the same." : "Saved to your list, so you can add it again later"} onClose={onClose}>
      <div className="space-y-3">
        <label className="text-zinc-500 block" style={tiny}>Name
          <input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Landmine Press" autoFocus={!form.id} className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }} />
        </label>
        {twin && (
          <div className="rounded-lg border border-zinc-700 px-3 py-2" style={{ fontSize: 13 }}>
            <p className="text-amber-400 break-words">{twin.name} is already in the list ({twin.muscle} · {twin.equipment}).{form.id ? " Choose another name." : ""}</p>
            {!form.id && <button onClick={() => onUseExisting(twin)} className="mt-2 w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 py-2 text-white font-medium">Add that one instead</button>}
          </div>
        )}
        <label className="text-zinc-500 block" style={tiny}>Muscle group
          <select value={form.muscle} onChange={(e) => set({ muscle: e.target.value })} className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }}>
            {MUSCLES.map((mm) => <option key={mm}>{mm}</option>)}
          </select>
        </label>
        <div>
          <div className="text-zinc-500 mb-1" style={tiny}>Equipment{!form.equipment && <span className="text-amber-400"> · pick one</span>}</div>
          <div className="flex flex-wrap gap-1">
            {EQUIPMENT.map((eq) => (
              <button key={eq} onClick={() => set({ equipment: eq })}
                className={"px-2 py-1 rounded-md border text-xs font-medium transition-colors " + (form.equipment === eq ? "border-transparent text-zinc-900" : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-500")}
                style={form.equipment === eq ? { backgroundColor: equipColor(eq), borderColor: equipColor(eq), fontSize: 11 } : { fontSize: 11 }}>
                {eq}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-zinc-500 mb-1" style={tiny}>Rep range</div>
          <div className="flex flex-wrap gap-1">
            {Object.entries(STYLES).map(([k, v]) => (
              <button key={k} onClick={() => set({ style: k, repLow: v.low, repHigh: v.high, inc: v.inc })} className={chip(form.style === k)} style={{ fontSize: 11 }}>{v.label} {v.low}–{v.high}</button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumField label="Sets" value={form.sets} min={1} max={20} onChange={(v) => set({ sets: v })} />
          <NumField label={"Weight step (" + unit + ")"} value={form.inc} min={0.25} max={100} step={0.25} onChange={(v) => set({ inc: v })} />
          <NumField label="Rep low" value={form.repLow} min={1} max={form.repHigh} onChange={(v) => set({ repLow: v, style: styleFromRange(v, form.repHigh) })} />
          <NumField label="Rep high" value={form.repHigh} min={form.repLow} max={100} onChange={(v) => set({ repHigh: v, style: styleFromRange(form.repLow, v) })} />
        </div>
        <div className="flex gap-2 pt-1">
          <button onClick={onBack} className="flex-1 rounded-lg border border-zinc-700 py-2 text-zinc-400 hover:text-zinc-200" style={{ fontSize: 14 }}>Back</button>
          <button onClick={() => onSave({ ...form, name })} disabled={!name || !form.equipment || !!twin} className="flex-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 py-2 text-white font-medium" style={{ fontSize: 14 }}>{form.id ? "Save changes" : "Save and add"}</button>
        </div>
      </div>
    </Modal>
  );
}

function ExercisePicker({ day, unit, customs, persistCustoms, onAdd, onClose }) {
  const [q, setQ] = useState("");
  const [equipFilter, setEquipFilter] = useState("All");
  const [form, setForm] = useState(null); // the custom exercise being created or edited
  const ql = q.trim().toLowerCase();
  const filtered = [...customs.map((c) => ({ ...c, custom: true })), ...LIB].filter((e) => {
    const matchQ = !ql || [e.name, e.muscle, e.equipment || "", e.custom ? "custom" : ""].some((x) => x.toLowerCase().includes(ql));
    const matchEq = equipFilter === "All" || (equipFilter === "Custom" ? e.custom : e.equipment === equipFilter);
    return matchQ && matchEq;
  });
  const byMuscle = {};
  filtered.forEach((e) => { (byMuscle[e.muscle] = byMuscle[e.muscle] || []).push(e); });
  const add = ({ custom, ...entry }) => onAdd(entry);

  const saveForm = (c) => {
    if (c.id) { persistCustoms(customs.map((x) => (x.id === c.id ? c : x))); setForm(null); }
    else if (onAdd(c)) persistCustoms([...customs, { ...c, id: uid() }]);
  };
  const remove = ({ id, name }) => {
    if (window.confirm(`Delete ${name} from your custom list? Your routine and history stay the same.`)) persistCustoms(customs.filter((c) => c.id !== id));
  };

  if (form) return <CustomForm initial={form} customs={customs} unit={unit} onSave={saveForm} onUseExisting={onAdd} onBack={() => setForm(null)} onClose={onClose} />;

  const tag = (text, color, background) => <span className="rounded px-1 py-0 font-medium" style={{ fontSize: 10, backgroundColor: background, color }}>{text}</span>;
  return (
    <Modal title="Add exercise" subtitle={"Tap one to add it to " + day.name} onClose={onClose}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises, muscles, or equipment…" autoFocus className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 mb-2 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }} />
      <div className="flex gap-1 flex-wrap mb-3">
        {["All", ...EQUIPMENT, ...(customs.length ? ["Custom"] : [])].map((eq) => (
          <button key={eq} onClick={() => setEquipFilter(eq)}
            className={"px-2 py-1 rounded-md border font-medium transition-colors " + (equipFilter === eq ? "border-transparent text-zinc-900" : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-500")}
            style={equipFilter === eq ? { backgroundColor: EQUIPMENT.includes(eq) ? equipColor(eq) : "#6366f1", borderColor: "transparent", fontSize: 11 } : { fontSize: 11 }}>
            {eq}
          </button>
        ))}
      </div>
      <button onClick={() => setForm(NEW_CUSTOM)} className="w-full text-left rounded-lg border border-dashed border-zinc-700 px-3 py-2 mb-3 text-zinc-300 hover:border-zinc-600" style={{ fontSize: 14 }}>+ Custom exercise…</button>
      {[...new Set([...MUSCLES, ...Object.keys(byMuscle)])].filter((mm) => byMuscle[mm]).map((mm) => (
        <div key={mm} className="mb-3">
          <div className="uppercase mb-1" style={{ ...tinier, color: muscleColor(mm) }}>{mm}</div>
          <div className="space-y-1">
            {byMuscle[mm].map((e) => {
              const inDay = day.exercises.some((x) => sameLift(x.name, e.name));
              return (
                <div key={e.id || e.name} className="flex rounded-lg bg-zinc-900 border border-zinc-800 hover:border-zinc-700">
                  <button onClick={() => add(e)} className="flex-1 flex items-center justify-between px-3 py-2" style={{ fontSize: 14, minWidth: 0 }}>
                    <span className="text-left break-words" style={{ minWidth: 0 }}>{e.name}</span>
                    <span className="flex items-center gap-1 shrink-0 ml-2">
                      {inDay && tag("Added", "#34d399", "rgba(52,211,153,0.14)")}
                      {e.custom && tag("Custom", "#a5b4fc", "rgba(99,102,241,0.2)")}
                      {tag(e.equipment, equipColor(e.equipment), equipColor(e.equipment) + "22")}
                      {!e.custom && tag(STYLES[e.style]?.label || e.style, "#71717a", "#18181b")}
                      {inDay ? <Check size={13} className="text-emerald-400 ml-1" /> : <Plus size={13} className="text-zinc-600 ml-1" />}
                    </span>
                  </button>
                  {e.custom && (
                    <>
                      <button onClick={() => setForm(customs.find((c) => c.id === e.id))} aria-label={"Edit " + e.name} className="px-2 border-l border-zinc-800 text-zinc-500 hover:text-zinc-200"><Pencil size={14} /></button>
                      <button onClick={() => remove(e)} aria-label={"Delete " + e.name} className="px-2 border-l border-zinc-800 text-zinc-500 hover:text-rose-400"><Trash2 size={14} /></button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {filtered.length === 0 && <div className="text-zinc-500 text-center py-6" style={{ fontSize: 13 }}>No matches — try "Custom exercise".</div>}
    </Modal>
  );
}

/* usual weekdays for 1 to 7 training days */
const SCRATCH_WEEKDAYS = [["Mon"], ["Mon", "Thu"], ["Mon", "Wed", "Fri"], ["Mon", "Tue", "Thu", "Fri"], WEEKDAYS.slice(0, 5), WEEKDAYS.slice(0, 6), WEEKDAYS];
function ScratchForm({ onCreate, onBack, onClose }) {
  const [count, setCount] = useState(3);
  const [names, setNames] = useState(Array(7).fill(""));
  const [weekdays, setWeekdays] = useState(SCRATCH_WEEKDAYS[2]);
  const setAt = (list, i, v) => list.map((x, idx) => (idx === i ? v : x));
  const days = weekdays.map((weekday, i) => ({ name: names[i].trim() || `Day ${i + 1}`, weekday: weekday || null, ex: [] }));
  return (
    <Modal title="Start from scratch" subtitle="Set up empty days, then add your own exercises" onClose={onClose}>
      <div className="text-zinc-500 mb-1" style={tiny}>Days per week</div>
      <div className="grid gap-1 mb-3" style={{ gridTemplateColumns: "repeat(7, 1fr)" }}>
        {SCRATCH_WEEKDAYS.map((preset, i) => (
          <button key={i} onClick={() => { setCount(i + 1); setWeekdays(preset); }} aria-pressed={count === i + 1} className={"rounded-lg border py-2 font-medium " + (count === i + 1 ? "bg-indigo-500 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-700 text-zinc-400")} style={{ fontSize: 14 }}>{i + 1}</button>
        ))}
      </div>
      <div className="space-y-2">
        {weekdays.map((weekday, i) => (
          <div key={i} className="flex gap-2">
            <input value={names[i]} onChange={(e) => setNames(setAt(names, i, e.target.value))} aria-label={`Name of day ${i + 1}`} placeholder={`Day ${i + 1}`} className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14, minWidth: 0 }} />
            <select value={weekday} onChange={(e) => setWeekdays(setAt(weekdays, i, e.target.value))} aria-label={`Weekday of day ${i + 1}`} className="shrink-0 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-zinc-300 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }}>
              <option value="">— day —</option>{WEEKDAYS.map((wd) => <option key={wd} value={wd} disabled={wd !== weekday && weekdays.includes(wd)}>{wd}</option>)}
            </select>
          </div>
        ))}
      </div>
      <p className="text-zinc-500 mt-3" style={{ fontSize: 12 }}>This replaces your current routine. Your logged history and custom exercises are kept.</p>
      <div className="flex gap-2 mt-3">
        <button onClick={onBack} className="flex-1 rounded-lg border border-zinc-700 py-2 text-zinc-400 hover:text-zinc-200" style={{ fontSize: 14 }}>Back</button>
        <button onClick={() => onCreate({ name: "My Program", days })} className="flex-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 py-2 text-white font-medium" style={{ fontSize: 14 }}>Create days</button>
      </div>
    </Modal>
  );
}

function SplitPicker({ onApply, onClose }) {
  const [scratch, setScratch] = useState(false);
  if (scratch) return <ScratchForm onCreate={onApply} onBack={() => setScratch(false)} onClose={onClose} />;
  return (
    <Modal title="Choose a split" subtitle="A starting template you can fully edit after" onClose={onClose}>
      <p className="text-zinc-500 mb-3" style={{ fontSize: 12 }}>Pick a template to start from, then rename days, swap exercises, and move weekdays however you like. This replaces your current routine; your logged history and custom exercises are kept.</p>
      <div className="space-y-2">
        <button onClick={() => setScratch(true)} className="w-full text-left rounded-xl border border-dashed border-zinc-700 px-4 py-3 hover:border-indigo-500">
          <div className="font-semibold">Start from scratch</div>
          <div className="text-zinc-500" style={{ fontSize: 12 }}>1 to 7 empty days that you name and fill yourself</div>
        </button>
        {SPLITS.map((s) => (
          <button key={s.key} onClick={() => onApply(s)} className="w-full text-left rounded-xl bg-zinc-900 border border-zinc-800 px-4 py-3 hover:border-indigo-500">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{s.name}</span>
              <span className="text-zinc-500" style={{ fontSize: 12 }}>{s.days.length} days/wk</span>
            </div>
            <div className="text-zinc-500" style={{ fontSize: 12 }}>{s.sub}</div>
            <div className="flex flex-wrap gap-1 mt-2">
              {s.days.map((dd, i) => (<span key={i} className="rounded px-1 py-0" style={{ fontSize: 10, background: "#18181b", color: "#a1a1aa" }}>{dd.weekday} · {dd.name}</span>))}
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}

function VolumeTargets({ program, persistProgram }) {
  const all = exercisesInWeekOrder(program);
  const muscles = MUSCLES.filter((m) => all.some((e) => e.muscle === m));
  if (!muscles.length) return null;
  const choose = (muscle, id) => {
    const { [muscle]: _old, ...rest } = program.volumeTargets || {};
    persistProgram({ ...program, volumeTargets: id ? { ...rest, [muscle]: id } : rest });
  };
  return (
    <div className="rounded-xl border border-zinc-800 p-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
      <Eyebrow>Volume targets</Eyebrow>
      <p className="text-zinc-500 mt-1" style={{ fontSize: 11 }}>The exercise that gains or loses a set when you accept a volume suggestion for that muscle.</p>
      <div className="mt-3 space-y-2">
        {muscles.map((muscle) => {
          const options = all.filter((e) => e.muscle === muscle);
          const last = options[options.length - 1];
          const saved = program.volumeTargets?.[muscle];
          return (
            <label key={muscle} className="flex items-center gap-2">
              <span className="font-medium shrink-0" style={{ fontSize: 12, width: 84, color: muscleColor(muscle) }}>{muscle}</span>
              <select value={options.some((e) => e.id === saved) ? saved : ""} onChange={(e) => choose(muscle, e.target.value)}
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 13, minWidth: 0 }}>
                <option value="">Default: {last.name} — {last.day}</option>
                {options.map((e) => <option key={e.id} value={e.id}>{e.name} — {e.day}</option>)}
              </select>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function ImportBackup({ importData }) {
  const input = useRef(null);
  const [step, setStep] = useState(null); // { error } | { backup, busy } | { done }
  const pickFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = ""; // so the same file can be picked again
    if (!file) return;
    try { setStep({ backup: parseBackup(await file.text()) }); }
    catch (err) { setStep({ error: err.message }); }
  };
  const replace = async () => {
    setStep({ ...step, busy: true });
    try { setStep({ done: await importData(step.backup) }); }
    catch (err) { setStep({ error: err.message }); }
  };
  const close = () => { if (!step?.busy) setStep(null); };
  const b = step?.backup;
  const facts = b && [
    ["Exported", b.date ? b.date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Date not recorded (older export)"],
    ["Weeks logged", b.weeks.length ? `${b.weeks.length} (${b.weeks.length > 1 ? `weeks ${b.weeks[0]} to ${b.weeks[b.weeks.length - 1]}` : `week ${b.weeks[0]}`})` : "None"],
    ["Exercises", `${b.exercises} in the routine, ${b.loggedExercises} with logged sets`],
    ["Also includes", [b.version > 1 && "Settings, ratings, unsaved sets", b.data.customExercises && `${b.data.customExercises.length} custom exercise${b.data.customExercises.length === 1 ? "" : "s"}`].filter(Boolean).join(", ") || "Nothing else"],
  ];
  return (
    <>
      <button onClick={() => input.current.click()} className="flex items-center gap-1 text-zinc-400 hover:text-zinc-100" style={{ fontSize: 14 }}><Upload size={15} /> Import</button>
      <input ref={input} type="file" accept=".json,application/json" onChange={pickFile} className="hidden" />
      {step && (
        <Modal title="Import backup" subtitle={step.error ? "Nothing was changed" : step.done ? "Import complete" : "Check what's in this file first"} onClose={close}>
          {step.error && <p className="text-rose-400" style={{ fontSize: 14 }}>{step.error}</p>}
          {step.done && <p className="text-zinc-300" style={{ fontSize: 14 }}>Your previous data was saved as {step.done}.</p>}
          {b && (
            <>
              <div className="space-y-2">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3" style={{ fontSize: 13 }}><span className="text-zinc-500 shrink-0">{label}</span><span className="text-zinc-200 text-right">{value}</span></div>
                ))}
              </div>
              <p className="text-amber-400 mt-4" style={{ fontSize: 13 }}>
                This replaces everything on this device: routine, logs, ratings and unsaved sets.
                {b.version > 1 ? " Settings are replaced too." : " This older file has no ratings or unsaved sets, so those will be cleared. Your unit and bodyweight stay."}
                {b.data.customExercises ? " Your custom exercises are replaced too." : " It has no list of custom exercises, so yours stay and any in its routine are added."}
              </p>
              <p className="text-zinc-500 mt-2" style={{ fontSize: 12 }}>{usesShareSheet() ? "First you'll be asked to save a backup of your current data. If you cancel that, nothing is imported." : "A backup of your current data downloads first."}</p>
            </>
          )}
          <div className="flex gap-2 mt-4">
            <button onClick={close} disabled={step.busy} className="flex-1 rounded-lg border border-zinc-700 py-2 text-zinc-300 hover:bg-zinc-800" style={{ fontSize: 14 }}>{b ? "Cancel" : "Close"}</button>
            {b && <button onClick={replace} disabled={step.busy} className="flex-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 py-2 text-white font-medium" style={{ fontSize: 14 }}>{step.busy ? "Importing…" : "Replace my data"}</button>}
          </div>
        </Modal>
      )}
    </>
  );
}

function RoutineView({ program, logs, week, unit, setUnit, persistProgram, persistLogs, bodyweight, persistBodyweight, clearDrafts, clearFeedback, exportData, importData, customs, persistCustoms }) {
  const [editing, setEditing] = useState(null);
  const [picker, setPicker] = useState(null); // dayId for exercise picker
  const [splitOpen, setSplitOpen] = useState(false);
  const [added, setAdded] = useState(null); // id of the exercise just added, highlighted briefly
  const addedRow = useRef(null);
  useEffect(() => {
    if (!added) return;
    addedRow.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    const t = setTimeout(() => setAdded(null), 2500);
    return () => clearTimeout(t);
  }, [added]);

  const setMeso = (patch) => persistProgram({ ...program, meso: { ...program.meso, ...patch } });
  const addDay = () => persistProgram({ ...program, days: [...program.days, { id: uid(), name: "New Day", weekday: null, exercises: [] }] });
  const patchDay = (id, patch) => persistProgram({ ...program, days: program.days.map((d) => d.id === id ? { ...d, ...patch } : d) });
  const removeDay = (id) => persistProgram({ ...program, days: program.days.filter((d) => d.id !== id) });
  const moveDay = (id, dir) => {
    const i = program.days.findIndex((d) => d.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= program.days.length) return;
    const days = [...program.days]; [days[i], days[j]] = [days[j], days[i]];
    persistProgram({ ...program, days });
  };
  const updateExercise = (dayId, exId, patch) => persistProgram({ ...program, days: program.days.map((d) => d.id === dayId ? { ...d, exercises: d.exercises.map((e) => e.id === exId ? { ...e, ...patch } : e) } : d) });
  const removeExercise = (dayId, exId) => persistProgram({ ...program, days: program.days.map((d) => d.id === dayId ? { ...d, exercises: d.exercises.filter((e) => e.id !== exId) } : d) });
  const moveExercise = (dayId, exId, dir) => persistProgram({ ...program, days: program.days.map((d) => {
    if (d.id !== dayId) return d;
    const i = d.exercises.findIndex((e) => e.id === exId), j = i + dir;
    if (i < 0 || j < 0 || j >= d.exercises.length) return d;
    const ex = [...d.exercises]; [ex[i], ex[j]] = [ex[j], ex[i]]; return { ...d, exercises: ex };
  }) });
  const applyStyle = (dayId, exId, key) => {
    if (key === "custom") { updateExercise(dayId, exId, { style: "custom" }); return; }
    const s = STYLES[key]; updateExercise(dayId, exId, { style: key, repLow: s.low, repHigh: s.high, inc: s.inc });
  };
  // Adds to the day whose picker is open, then shows the new exercise there. False if the user backs out.
  const addExercise = (entry) => {
    const day = program.days.find((d) => d.id === picker);
    if (day.exercises.some((e) => sameLift(e.name, entry.name)) && !window.confirm(`${entry.name} is already in ${day.name}. Add it again?`)) return false;
    const ex = entry.sets ? { ...entry, id: uid() } : exFromLib(entry); // customs carry their own settings
    persistProgram({ ...program, days: program.days.map((d) => d.id === picker ? { ...d, exercises: [...d.exercises, ex] } : d) });
    setPicker(null); setAdded(ex.id);
    return true;
  };
  const applySplit = (split) => {
    if (window.confirm(`Replace your routine with "${split.name} · ${split.days.length} day${split.days.length === 1 ? "" : "s"}"? Your logged history is kept.`)) {
      persistProgram(buildSplit(split, program, logs)); setSplitOpen(false);
    }
  };
  const resetAll = () => { if (window.confirm("Erase all logs, ratings and custom exercises, and reset to the sample routine? This can't be undone.")) { persistProgram(seedProgram()); persistLogs({}); clearDrafts(); clearFeedback(); persistCustoms([]); } };

  const m = program.meso;
  const changeLabel = (ex) => {
    const net = m.addSet ? 0 : blockChanges(program, week).filter((d) => d.exerciseId === ex.id).reduce((a, d) => a + d.change, 0);
    return net ? ` (${net > 0 ? "+" : "−"}${Math.abs(net)} this block) ` : "";
  };
  return (
    <div className="space-y-6">
      <button onClick={() => setSplitOpen(true)} className="flex items-center justify-center gap-2 w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white py-3 font-medium" style={{ fontSize: 14 }}>
        <Library size={16} /> Choose a split / template
      </button>

      <div className="rounded-xl border border-zinc-800 p-4" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
        <Eyebrow>Mesocycle</Eyebrow>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <NumField label="Block length (weeks)" value={m.length} min={1} max={52} onChange={(v) => setMeso({ length: v })} />
          <NumField label="Start RIR" value={m.startRIR} min={0} max={10} onChange={(v) => setMeso({ startRIR: v })} />
          <ToggleField label="Last week is deload" value={m.deload} onChange={(v) => setMeso({ deload: v })} />
          <ToggleField label="Auto-add a set each week" value={m.addSet} onChange={(v) => setMeso({ addSet: v })} />
          <NumField label="Max sets per exercise" value={maxSetsOf(program)} min={1} max={20} onChange={(v) => setMeso({ maxSets: v })} />
        </div>
        <p className="text-zinc-500 mt-3" style={{ fontSize: 11 }}>RIR drops one per week ({m.startRIR}→0), then the deload week backs off load and sets.</p>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-y-2">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Eyebrow>Units</Eyebrow>
            <div className="flex rounded-lg border border-zinc-800 overflow-hidden">
              {["lb", "kg"].map((u) => <button key={u} onClick={() => setUnit(u)} className={"px-3 py-1 " + (unit === u ? "bg-indigo-500 text-white" : "bg-zinc-900 text-zinc-400")} style={{ fontSize: 14 }}>{u}</button>)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Eyebrow>Bodyweight</Eyebrow>
            <NumInput label="Bodyweight" value={bodyweight} min={1} max={1500} step={0.01} onChange={persistBodyweight} className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 13, width: 76 }} />
            <span className="text-zinc-500" style={tiny}>{unit}</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button onClick={exportData} className="flex items-center gap-1 text-zinc-400 hover:text-zinc-100" style={{ fontSize: 14 }}><Download size={15} /> Export</button>
          <ImportBackup importData={importData} />
        </div>
      </div>

      <VolumeTargets program={program} persistProgram={persistProgram} />

      {program.days.map((day, di) => (
        <div key={day.id} className="rounded-xl border border-zinc-800" style={{ backgroundColor: "rgba(24,24,27,0.6)" }}>
          <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-800">
            <div className="flex flex-col shrink-0">
              <button onClick={() => moveDay(day.id, -1)} disabled={di === 0} className={di === 0 ? "text-zinc-800" : "text-zinc-600 hover:text-zinc-300"}><ChevronUp size={14} /></button>
              <button onClick={() => moveDay(day.id, 1)} disabled={di === program.days.length - 1} className={di === program.days.length - 1 ? "text-zinc-800" : "text-zinc-600 hover:text-zinc-300"}><ChevronDown size={14} /></button>
            </div>
            <input value={day.name} onChange={(e) => patchDay(day.id, { name: e.target.value })} aria-label="Day name" className="bg-transparent font-semibold focus:outline-none focus:bg-zinc-800 rounded px-1 flex-1" style={{ minWidth: 0 }} />
            <select value={day.weekday || ""} onChange={(e) => patchDay(day.id, { weekday: e.target.value || null })} aria-label="Weekday" className="shrink-0 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-zinc-300 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 13 }}>
              <option value="">— day —</option>{WEEKDAYS.map((wd) => <option key={wd} value={wd}>{wd}</option>)}
            </select>
            <button onClick={() => removeDay(day.id)} aria-label="Delete day" className="shrink-0 text-zinc-600 hover:text-rose-400"><Trash2 size={15} /></button>
          </div>
          <div>
            {day.exercises.map((ex, ei) => (
              <div key={ex.id} ref={added === ex.id ? addedRow : null} className="px-4 py-3 border-b border-zinc-800" style={{ transition: "background-color .5s", backgroundColor: added === ex.id ? "rgba(99,102,241,0.3)" : "transparent" }}>
                {editing === ex.id ? (
                  <div className="space-y-2">
                    <input value={ex.name} onChange={(e) => updateExercise(day.id, ex.id, { name: e.target.value })} placeholder="Exercise name" className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }} />
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(STYLES).map(([k, v]) => (
                        <button key={k} onClick={() => applyStyle(day.id, ex.id, k)} className={"px-2 py-1 rounded-md border " + (ex.style === k ? "bg-indigo-500 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-800 text-zinc-400")} style={{ fontSize: 11 }}>{v.label} {v.low}–{v.high}</button>
                      ))}
                      <button onClick={() => applyStyle(day.id, ex.id, "custom")} className={"px-2 py-1 rounded-md border " + (ex.style === "custom" ? "bg-indigo-500 border-indigo-500 text-white" : "bg-zinc-900 border-zinc-800 text-zinc-400")} style={{ fontSize: 11 }}>Custom</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-zinc-500" style={tiny}>Muscle
                        <select value={ex.muscle} onChange={(e) => updateExercise(day.id, ex.id, { muscle: e.target.value })} className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }}>
                          {MUSCLES.map((mm) => <option key={mm}>{mm}</option>)}
                        </select>
                      </label>
                      <label className="text-zinc-500" style={tiny}>Equipment
                        <select value={ex.equipment || "Barbell"} onChange={(e) => updateExercise(day.id, ex.id, { equipment: e.target.value })} className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }}>
                          {EQUIPMENT.map((eq) => <option key={eq}>{eq}</option>)}
                        </select>
                      </label>
                      <NumField label="Sets" value={ex.sets} min={1} max={20} onChange={(v) => updateExercise(day.id, ex.id, { sets: v })} />
                      <NumField label="Rep low" value={ex.repLow} min={1} max={ex.repHigh} onChange={(v) => updateExercise(day.id, ex.id, { repLow: v, style: styleFromRange(v, ex.repHigh) })} />
                      <NumField label="Rep high" value={ex.repHigh} min={ex.repLow} max={100} onChange={(v) => updateExercise(day.id, ex.id, { repHigh: v, style: styleFromRange(ex.repLow, v) })} />
                      <NumField label={"Weight step (" + unit + ")"} value={ex.inc} min={0.25} max={100} step={0.25} onChange={(v) => updateExercise(day.id, ex.id, { inc: v })} />
                    </div>
                    <button onClick={() => setEditing(null)} className="text-indigo-400 hover:text-indigo-300" style={{ fontSize: 14 }}>Done</button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
                      <div className="flex flex-col shrink-0">
                        <button onClick={() => moveExercise(day.id, ex.id, -1)} disabled={ei === 0} className={ei === 0 ? "text-zinc-800" : "text-zinc-600 hover:text-zinc-300"}><ChevronUp size={13} /></button>
                        <button onClick={() => moveExercise(day.id, ex.id, 1)} disabled={ei === day.exercises.length - 1} className={ei === day.exercises.length - 1 ? "text-zinc-800" : "text-zinc-600 hover:text-zinc-300"}><ChevronDown size={13} /></button>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="font-medium break-words" style={{ fontSize: 14 }}>{ex.name}</div>
                        <div className="flex items-center flex-wrap gap-1 mt-0.5">
                          {ex.equipment && <span className="rounded px-1 font-medium" style={{ fontSize: 10, backgroundColor: equipColor(ex.equipment) + "22", color: equipColor(ex.equipment) }}>{ex.equipment}</span>}
                          <span className="text-zinc-500 font-mono" style={tiny}>{ex.muscle} · {ex.sets}{changeLabel(ex)}×{ex.repLow}–{ex.repHigh} · +{ex.inc}{unit}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => setEditing(ex.id)} className="text-zinc-500 hover:text-zinc-200"><Pencil size={14} /></button>
                      <button onClick={() => removeExercise(day.id, ex.id)} className="text-zinc-600 hover:text-rose-400"><Trash2 size={14} /></button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <button onClick={() => setPicker(day.id)} className="flex items-center gap-1 px-4 py-3 text-zinc-400 hover:text-zinc-100 w-full" style={{ fontSize: 14 }}><Plus size={14} /> Add exercise</button>
        </div>
      ))}

      <button onClick={addDay} className="flex items-center justify-center gap-2 w-full rounded-xl border border-dashed border-zinc-700 py-3 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200" style={{ fontSize: 14 }}><Plus size={15} /> Add workout day</button>
      <button onClick={resetAll} className="text-zinc-600 hover:text-rose-400" style={{ fontSize: 12 }}>Reset everything</button>

      {splitOpen && <SplitPicker onApply={applySplit} onClose={() => setSplitOpen(false)} />}
      {picker && <ExercisePicker day={program.days.find((d) => d.id === picker)} unit={unit} customs={customs} persistCustoms={persistCustoms} onAdd={addExercise} onClose={() => setPicker(null)} />}
    </div>
  );
}

/* Number box that can be emptied and retyped. Saves as you type, but only valid values: while the text is
   empty or invalid, the value from before this edit is kept, and the box shows it again when you leave. */
function NumInput({ label, value, onChange, min, max, step = 1, onInvalid, ...rest }) {
  const [edit, setEdit] = useState(null); // { text, start, saved }
  const open = edit && edit.saved === value ? edit : null; // dropped if something else changed the value
  const change = (e) => {
    const text = e.target.value, n = Number(text);
    const valid = text !== "" && n >= min && n <= max && Math.abs(n / step - Math.round(n / step)) < 1e-6;
    const start = open ? open.start : value;
    const saved = valid ? n : start;
    setEdit({ text, start, saved });
    onInvalid?.(text !== "" && !valid);
    if (saved !== value) onChange(saved);
  };
  return <input type="number" step="any" inputMode={step === 1 ? "numeric" : "decimal"} aria-label={label} placeholder="—" value={open ? open.text : String(value ?? "")}
    onChange={change} onBlur={() => { setEdit(null); onInvalid?.(false); }} {...rest} />;
}
function NumField({ label, ...props }) {
  const [invalid, setInvalid] = useState(false);
  const { min, max, step = 1 } = props;
  return (
    <label className="text-zinc-500" style={tiny}>{label}
      <NumInput label={label} {...props} onInvalid={setInvalid} className="mt-1 w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 font-mono text-zinc-100 focus:border-indigo-500 focus:outline-none" style={{ fontSize: 14 }} />
      {invalid && <span className="text-amber-400">Use {min} to {max}{step !== 1 ? `, in steps of ${step}` : ""}</span>}
    </label>
  );
}
function ToggleField({ label, value, onChange }) {
  return (
    <button onClick={() => onChange(!value)} className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-left">
      <span className="text-zinc-300" style={tiny}>{label}</span>
      <span className="rounded-full transition-colors" style={{ width: 36, height: 20, backgroundColor: value ? "#6366f1" : "#3f3f46", position: "relative" }}>
        <span style={{ position: "absolute", top: 2, left: value ? 18 : 2, width: 16, height: 16, borderRadius: 999, background: "#fff", transition: "left .15s" }} />
      </span>
    </button>
  );
}
