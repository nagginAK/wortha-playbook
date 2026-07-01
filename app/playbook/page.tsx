'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';

// ─── Week helpers ─────────────────────────────────────────────────────────────

function getISOWeek(date: Date): { week: number; year: number } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday of the ISO week
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return { week, year: d.getUTCFullYear() };
}

function getMeetingMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon
  if (day === 1) return d;
  const diff = day === 0 ? 1 : 8 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatMeetingDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function nowTime() {
  return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = 'agenda' | 'pl' | 'performance' | 'goals' | 'actions';

interface AgendaItem {
  id: string;
  title: string;
  duration: string;
  notes: string;
  complete: boolean;
}

interface PLData {
  // Sales
  sales: string;
  salesGoal: string;
  // Gross Profit
  gp: string;
  gpGoal: string;
  // Shrink
  shrink: string;
  shrinkGoal: string;
  // Labor
  laborHours: string;
  laborBudget: string;
  // Narrative
  highlights: string;
  concerns: string;
}

interface PerfMetric {
  id: string;
  label: string;
  actual: string;
  goal: string;
  unit: string;
}

interface Goal {
  id: string;
  text: string;
  owner: string;
  complete: boolean;
  carried: boolean;
}

interface Action {
  id: string;
  task: string;
  owner: string;
  due: string;
  complete: boolean;
}

interface WeekData {
  weekNumber: number;
  year: number;
  agenda: AgendaItem[];
  pl: PLData;
  performance: PerfMetric[];
  goals: Goal[];
  actions: Action[];
  meetingComplete: boolean;
  meetingCompletedAt: string;
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

const DEFAULT_AGENDA: AgendaItem[] = [
  { id: 'a1', title: 'Open & Attendance', duration: '2 min', notes: '', complete: false },
  { id: 'a2', title: 'P&L Review', duration: '10 min', notes: '', complete: false },
  { id: 'a3', title: 'Department Performance', duration: '10 min', notes: '', complete: false },
  { id: 'a4', title: 'Goals Review', duration: '5 min', notes: '', complete: false },
  { id: 'a5', title: 'Action Items', duration: '10 min', notes: '', complete: false },
  { id: 'a6', title: 'Wrap Up', duration: '3 min', notes: '', complete: false },
];

const DEFAULT_PERF: PerfMetric[] = [
  { id: 'p1', label: 'Sales / Man Hour', actual: '', goal: '', unit: '$' },
  { id: 'p2', label: 'Shrink %', actual: '', goal: '', unit: '%' },
  { id: 'p3', label: 'GP %', actual: '', goal: '', unit: '%' },
  { id: 'p4', label: 'Transactions', actual: '', goal: '', unit: '' },
];

const DEFAULT_PL: PLData = {
  sales: '', salesGoal: '',
  gp: '', gpGoal: '',
  shrink: '', shrinkGoal: '',
  laborHours: '', laborBudget: '',
  highlights: '', concerns: '',
};

function defaultWeek(weekNumber: number, year: number): WeekData {
  return {
    weekNumber, year,
    agenda: DEFAULT_AGENDA.map((a) => ({ ...a })),
    pl: { ...DEFAULT_PL },
    performance: DEFAULT_PERF.map((p) => ({ ...p })),
    goals: [],
    actions: [],
    meetingComplete: false,
    meetingCompletedAt: '',
  };
}

// ─── Delta helper ─────────────────────────────────────────────────────────────

function delta(actual: string, goal: string, higherIsBetter = true): { text: string; positive: boolean } | null {
  const a = parseFloat(actual.replace(/[$,%]/g, ''));
  const g = parseFloat(goal.replace(/[$,%]/g, ''));
  if (isNaN(a) || isNaN(g) || g === 0) return null;
  const diff = a - g;
  const pct = ((Math.abs(diff) / g) * 100).toFixed(1);
  const positive = higherIsBetter ? diff >= 0 : diff <= 0;
  const sign = diff >= 0 ? '+' : '-';
  return { text: `${sign}${pct}%`, positive };
}

// ─── Shared UI ────────────────────────────────────────────────────────────────

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-mono tracking-[0.25em] uppercase text-zinc-500 mb-1.5">
      {children}
    </p>
  );
}

function SectionHead({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-mono tracking-[0.25em] uppercase text-zinc-500 mb-3">
      {children}
    </p>
  );
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-zinc-900 rounded-2xl p-4 ${className}`}>{children}</div>;
}

function Field({
  label, value, onChange, placeholder, type = 'text', prefix,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; prefix?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-1.5">
        {prefix && <span className="text-zinc-500 text-sm">{prefix}</span>}
        <input
          type={type}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
        />
      </div>
    </div>
  );
}

// ─── Tab: Agenda ──────────────────────────────────────────────────────────────

function AgendaTab({ data, save }: { data: WeekData; save: (d: WeekData) => void }) {
  const done = data.agenda.filter((a) => a.complete).length;
  const [expanded, setExpanded] = useState<string | null>(null);

  const toggle = (id: string) => {
    save({
      ...data,
      agenda: data.agenda.map((a) => a.id === id ? { ...a, complete: !a.complete } : a),
    });
  };

  const updateNotes = (id: string, notes: string) => {
    save({
      ...data,
      agenda: data.agenda.map((a) => a.id === id ? { ...a, notes } : a),
    });
  };

  const completeMeeting = () => {
    save({ ...data, meetingComplete: true, meetingCompletedAt: nowTime() });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <SectionHead>Meeting Agenda</SectionHead>
        <span className="text-xs font-mono text-zinc-500">{done}/{data.agenda.length}</span>
      </div>

      <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-amber-400 rounded-full transition-all duration-300"
          style={{ width: `${(done / data.agenda.length) * 100}%` }}
        />
      </div>

      <Card className="p-0 overflow-hidden">
        {data.agenda.map((item, i) => (
          <div
            key={item.id}
            className={i < data.agenda.length - 1 ? 'border-b border-zinc-800' : ''}
          >
            <div
              className={`flex items-center gap-3 px-4 py-4 cursor-pointer transition-colors ${
                item.complete ? 'bg-amber-400/5' : 'hover:bg-zinc-800/40'
              }`}
              onClick={() => setExpanded(expanded === item.id ? null : item.id)}
            >
              <button
                onClick={(e) => { e.stopPropagation(); toggle(item.id); }}
                className={`w-5 h-5 rounded-md flex-shrink-0 flex items-center justify-center transition-colors ${
                  item.complete ? 'bg-amber-400' : 'bg-zinc-800 border border-zinc-700'
                }`}
              >
                {item.complete && (
                  <svg className="w-3 h-3 text-black" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={2.5}>
                    <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${item.complete ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                  {item.title}
                </p>
              </div>
              <span className="text-[10px] font-mono text-zinc-600 flex-shrink-0">{item.duration}</span>
              <span className="text-zinc-600 text-xs">{expanded === item.id ? '▲' : '▼'}</span>
            </div>

            {expanded === item.id && (
              <div className="px-4 pb-4 bg-zinc-900/50">
                <Label>Notes</Label>
                <textarea
                  value={item.notes}
                  onChange={(e) => updateNotes(item.id, e.target.value)}
                  placeholder="Notes for this agenda item..."
                  rows={3}
                  className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40 resize-none"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
            )}
          </div>
        ))}
      </Card>

      {!data.meetingComplete ? (
        done === data.agenda.length && (
          <button
            onClick={completeMeeting}
            className="w-full py-4 rounded-2xl bg-amber-400 text-black font-semibold text-sm hover:bg-amber-300 transition-colors"
          >
            Complete Meeting
          </button>
        )
      ) : (
        <div className="flex items-center gap-3 bg-amber-400/10 border border-amber-400/20 rounded-xl px-4 py-4">
          <div className="w-8 h-8 rounded-full bg-amber-400/20 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth={2}>
              <path d="M3 8l4 4 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-amber-400">Meeting complete</p>
            <p className="text-xs text-amber-500/60">{data.meetingCompletedAt}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Tab: P&L Review ─────────────────────────────────────────────────────────

function PLTab({ data, save }: { data: WeekData; save: (d: WeekData) => void }) {
  const pl = data.pl;
  const set = (key: keyof PLData, val: string) =>
    save({ ...data, pl: { ...pl, [key]: val } });

  const MetricRow = ({
    label, actual, goal, actualKey, goalKey, prefix = '$', higherIsBetter = true,
  }: {
    label: string; actual: string; goal: string;
    actualKey: keyof PLData; goalKey: keyof PLData;
    prefix?: string; higherIsBetter?: boolean;
  }) => {
    const d = delta(actual, goal, higherIsBetter);
    return (
      <div className="grid grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div>
          <Label>{label} — Actual</Label>
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500 text-sm">{prefix}</span>
            <input
              type="text"
              inputMode="decimal"
              value={actual}
              onChange={(e) => set(actualKey, e.target.value)}
              placeholder="0"
              className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
            />
          </div>
        </div>
        <div>
          <Label>Goal</Label>
          <div className="flex items-center gap-1.5">
            <span className="text-zinc-500 text-sm">{prefix}</span>
            <input
              type="text"
              inputMode="decimal"
              value={goal}
              onChange={(e) => set(goalKey, e.target.value)}
              placeholder="0"
              className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
            />
          </div>
        </div>
        <div className="pb-1">
          {d ? (
            <span className={`text-xs font-mono font-semibold px-2 py-1 rounded-lg ${
              d.positive ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
            }`}>
              {d.text}
            </span>
          ) : (
            <span className="text-xs font-mono text-zinc-700 px-2 py-1">—</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <SectionHead>Week {data.weekNumber} · P&amp;L Review</SectionHead>

      <Card className="space-y-5">
        <MetricRow
          label="Sales" actual={pl.sales} goal={pl.salesGoal}
          actualKey="sales" goalKey="salesGoal" prefix="$"
        />
        <MetricRow
          label="Gross Profit" actual={pl.gp} goal={pl.gpGoal}
          actualKey="gp" goalKey="gpGoal" prefix="$"
        />
        <MetricRow
          label="Shrink" actual={pl.shrink} goal={pl.shrinkGoal}
          actualKey="shrink" goalKey="shrinkGoal" prefix="$" higherIsBetter={false}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field
            label="Labor Hours" value={pl.laborHours}
            onChange={(v) => set('laborHours', v)} placeholder="0" prefix="hrs"
          />
          <Field
            label="Labor Budget" value={pl.laborBudget}
            onChange={(v) => set('laborBudget', v)} placeholder="0" prefix="hrs"
          />
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <Label>Highlights</Label>
          <textarea
            value={pl.highlights}
            onChange={(e) => set('highlights', e.target.value)}
            placeholder="What went well this week..."
            rows={3}
            className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40 resize-none"
          />
        </div>
        <div>
          <Label>Concerns / Focus Areas</Label>
          <textarea
            value={pl.concerns}
            onChange={(e) => set('concerns', e.target.value)}
            placeholder="Issues to address, follow-ups needed..."
            rows={3}
            className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40 resize-none"
          />
        </div>
      </Card>
    </div>
  );
}

// ─── Tab: Performance ─────────────────────────────────────────────────────────

function PerformanceTab({ data, save }: { data: WeekData; save: (d: WeekData) => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ label: '', actual: '', goal: '', unit: '' });

  const updateMetric = (id: string, key: keyof PerfMetric, val: string) => {
    save({
      ...data,
      performance: data.performance.map((m) => m.id === id ? { ...m, [key]: val } : m),
    });
  };

  const addMetric = () => {
    if (!draft.label) return;
    save({
      ...data,
      performance: [...data.performance, { id: uid(), ...draft }],
    });
    setDraft({ label: '', actual: '', goal: '', unit: '' });
    setShowAdd(false);
  };

  const removeMetric = (id: string) => {
    save({ ...data, performance: data.performance.filter((m) => m.id !== id) });
  };

  return (
    <div className="space-y-4">
      <SectionHead>Department Performance</SectionHead>

      {data.performance.map((metric) => {
        const d = delta(metric.actual, metric.goal, metric.label !== 'Shrink %');
        return (
          <Card key={metric.id}>
            <div className="flex items-start justify-between mb-3">
              <p className="text-sm font-medium text-zinc-100">{metric.label}</p>
              <div className="flex items-center gap-2">
                {d && (
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                    d.positive ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'
                  }`}>
                    {d.text}
                  </span>
                )}
                <button
                  onClick={() => removeMetric(metric.id)}
                  className="text-zinc-700 hover:text-red-400 transition-colors text-lg leading-none"
                >
                  ×
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Actual{metric.unit ? ` (${metric.unit})` : ''}</Label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={metric.actual}
                  onChange={(e) => updateMetric(metric.id, 'actual', e.target.value)}
                  placeholder="—"
                  className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
                />
              </div>
              <div>
                <Label>Goal</Label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={metric.goal}
                  onChange={(e) => updateMetric(metric.id, 'goal', e.target.value)}
                  placeholder="—"
                  className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
                />
              </div>
            </div>
          </Card>
        );
      })}

      {showAdd ? (
        <Card className="space-y-3">
          <p className="text-xs font-mono tracking-widest uppercase text-zinc-500">New Metric</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label>Metric Name</Label>
              <input
                type="text"
                value={draft.label}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                placeholder="e.g. Items per Transaction"
                className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
              />
            </div>
            <div>
              <Label>Unit</Label>
              <input
                type="text"
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                placeholder="$, %, hrs"
                className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
              />
            </div>
            <div>
              <Label>Goal</Label>
              <input
                type="text"
                value={draft.goal}
                onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
                placeholder="Target"
                className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setShowAdd(false); setDraft({ label: '', actual: '', goal: '', unit: '' }); }}
              className="flex-1 py-2.5 rounded-xl text-sm text-zinc-400 bg-zinc-800 hover:bg-zinc-700"
            >
              Cancel
            </button>
            <button
              onClick={addMetric}
              disabled={!draft.label}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-amber-400 text-black hover:bg-amber-300 disabled:opacity-30"
            >
              Add
            </button>
          </div>
        </Card>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:border-amber-400/50 hover:text-amber-400 transition-colors"
        >
          <span className="text-lg leading-none">+</span> Add Metric
        </button>
      )}
    </div>
  );
}

// ─── Tab: Goals ───────────────────────────────────────────────────────────────

function GoalsTab({ data, save }: { data: WeekData; save: (d: WeekData) => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ text: '', owner: '', carried: false });

  const addGoal = () => {
    if (!draft.text) return;
    save({
      ...data,
      goals: [...data.goals, { id: uid(), complete: false, ...draft }],
    });
    setDraft({ text: '', owner: '', carried: false });
    setShowAdd(false);
  };

  const toggleGoal = (id: string) => {
    save({
      ...data,
      goals: data.goals.map((g) => g.id === id ? { ...g, complete: !g.complete } : g),
    });
  };

  const removeGoal = (id: string) => {
    save({ ...data, goals: data.goals.filter((g) => g.id !== id) });
  };

  const open = data.goals.filter((g) => !g.complete);
  const complete = data.goals.filter((g) => g.complete);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <SectionHead>Week {data.weekNumber} Goals</SectionHead>
        <span className="text-xs font-mono text-zinc-500">
          {complete.length}/{data.goals.length} done
        </span>
      </div>

      {open.length === 0 && complete.length === 0 && !showAdd && (
        <p className="text-center text-sm text-zinc-600 py-6">No goals set</p>
      )}

      {open.map((goal) => (
        <Card key={goal.id}>
          <div className="flex items-start gap-3">
            <button
              onClick={() => toggleGoal(goal.id)}
              className="w-5 h-5 rounded-md flex-shrink-0 mt-0.5 bg-zinc-800 border border-zinc-700 hover:border-amber-400/50 transition-colors"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-zinc-100">{goal.text}</p>
              {goal.owner && <p className="text-xs text-zinc-500 mt-0.5">{goal.owner}</p>}
              {goal.carried && (
                <span className="text-[10px] font-mono tracking-wider uppercase px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-400 mt-1 inline-block">
                  Carry-over
                </span>
              )}
            </div>
            <button
              onClick={() => removeGoal(goal.id)}
              className="text-zinc-700 hover:text-red-400 transition-colors text-lg leading-none flex-shrink-0"
            >
              ×
            </button>
          </div>
        </Card>
      ))}

      {showAdd ? (
        <Card className="space-y-3">
          <p className="text-xs font-mono tracking-widest uppercase text-zinc-500">New Goal</p>
          <div>
            <Label>Goal</Label>
            <input
              type="text"
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              placeholder="What needs to happen this week"
              className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
            />
          </div>
          <div>
            <Label>Owner</Label>
            <input
              type="text"
              value={draft.owner}
              onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
              placeholder="Name or role"
              className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
            />
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            <div
              onClick={() => setDraft({ ...draft, carried: !draft.carried })}
              className={`w-9 h-5 rounded-full transition-colors relative ${draft.carried ? 'bg-amber-400' : 'bg-zinc-700'}`}
            >
              <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${draft.carried ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-sm text-zinc-400">Carry-over from last week</span>
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => { setShowAdd(false); setDraft({ text: '', owner: '', carried: false }); }}
              className="flex-1 py-2.5 rounded-xl text-sm text-zinc-400 bg-zinc-800 hover:bg-zinc-700"
            >
              Cancel
            </button>
            <button
              onClick={addGoal}
              disabled={!draft.text}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-amber-400 text-black hover:bg-amber-300 disabled:opacity-30"
            >
              Add Goal
            </button>
          </div>
        </Card>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:border-amber-400/50 hover:text-amber-400 transition-colors"
        >
          <span className="text-lg leading-none">+</span> Add Goal
        </button>
      )}

      {complete.length > 0 && (
        <>
          <SectionHead>Completed</SectionHead>
          {complete.map((goal) => (
            <div
              key={goal.id}
              onClick={() => toggleGoal(goal.id)}
              className="flex items-center gap-3 px-4 py-3 bg-zinc-900/50 rounded-xl cursor-pointer opacity-50 hover:opacity-70 transition-opacity"
            >
              <div className="w-5 h-5 rounded-md flex-shrink-0 bg-amber-400 flex items-center justify-center">
                <svg className="w-3 h-3 text-black" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <p className="text-sm text-zinc-400 line-through flex-1">{goal.text}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ─── Tab: Actions ─────────────────────────────────────────────────────────────

function ActionsTab({ data, save }: { data: WeekData; save: (d: WeekData) => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({ task: '', owner: '', due: '' });

  const addAction = () => {
    if (!draft.task) return;
    save({
      ...data,
      actions: [...data.actions, { id: uid(), complete: false, ...draft }],
    });
    setDraft({ task: '', owner: '', due: '' });
    setShowAdd(false);
  };

  const toggleAction = (id: string) => {
    save({
      ...data,
      actions: data.actions.map((a) => a.id === id ? { ...a, complete: !a.complete } : a),
    });
  };

  const removeAction = (id: string) => {
    save({ ...data, actions: data.actions.filter((a) => a.id !== id) });
  };

  const open = data.actions.filter((a) => !a.complete);
  const done = data.actions.filter((a) => a.complete);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <SectionHead>Action Items</SectionHead>
        <span className="text-xs font-mono text-zinc-500">
          {open.length} open · {done.length} done
        </span>
      </div>

      {open.length === 0 && done.length === 0 && !showAdd && (
        <p className="text-center text-sm text-zinc-600 py-6">No actions yet</p>
      )}

      {open.map((action) => (
        <Card key={action.id}>
          <div className="flex items-start gap-3">
            <button
              onClick={() => toggleAction(action.id)}
              className="w-5 h-5 rounded-md flex-shrink-0 mt-0.5 bg-zinc-800 border border-zinc-700 hover:border-amber-400/50 transition-colors"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm text-zinc-100">{action.task}</p>
              <div className="flex gap-3 mt-1">
                {action.owner && (
                  <span className="text-[10px] font-mono text-zinc-500">{action.owner}</span>
                )}
                {action.due && (
                  <span className="text-[10px] font-mono text-amber-400/70">Due: {action.due}</span>
                )}
              </div>
            </div>
            <button
              onClick={() => removeAction(action.id)}
              className="text-zinc-700 hover:text-red-400 transition-colors text-lg leading-none flex-shrink-0"
            >
              ×
            </button>
          </div>
        </Card>
      ))}

      {showAdd ? (
        <Card className="space-y-3">
          <p className="text-xs font-mono tracking-widest uppercase text-zinc-500">New Action</p>
          <div>
            <Label>Task</Label>
            <input
              type="text"
              value={draft.task}
              onChange={(e) => setDraft({ ...draft, task: e.target.value })}
              placeholder="What needs to be done"
              className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Owner</Label>
              <input
                type="text"
                value={draft.owner}
                onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
                placeholder="Name"
                className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
              />
            </div>
            <div>
              <Label>Due Date</Label>
              <input
                type="text"
                value={draft.due}
                onChange={(e) => setDraft({ ...draft, due: e.target.value })}
                placeholder="e.g. Fri 7/4"
                className="w-full bg-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none focus:ring-1 focus:ring-amber-400/40"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { setShowAdd(false); setDraft({ task: '', owner: '', due: '' }); }}
              className="flex-1 py-2.5 rounded-xl text-sm text-zinc-400 bg-zinc-800 hover:bg-zinc-700"
            >
              Cancel
            </button>
            <button
              onClick={addAction}
              disabled={!draft.task}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-amber-400 text-black hover:bg-amber-300 disabled:opacity-30"
            >
              Add Action
            </button>
          </div>
        </Card>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-zinc-700 text-sm text-zinc-400 hover:border-amber-400/50 hover:text-amber-400 transition-colors"
        >
          <span className="text-lg leading-none">+</span> Add Action
        </button>
      )}

      {done.length > 0 && (
        <>
          <div className="border-t border-zinc-800 pt-4">
            <SectionHead>Completed</SectionHead>
          </div>
          {done.map((action) => (
            <div
              key={action.id}
              onClick={() => toggleAction(action.id)}
              className="flex items-center gap-3 px-4 py-3 bg-zinc-900/50 rounded-xl cursor-pointer opacity-50 hover:opacity-70 transition-opacity"
            >
              <div className="w-5 h-5 rounded-md flex-shrink-0 bg-amber-400 flex items-center justify-center">
                <svg className="w-3 h-3 text-black" fill="none" viewBox="0 0 12 12" stroke="currentColor" strokeWidth={2.5}>
                  <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-zinc-400 line-through">{action.task}</p>
                {action.owner && <p className="text-xs text-zinc-600">{action.owner}</p>}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────

export default function PlaybookPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [tab, setTab] = useState<Tab>('agenda');
  const [data, setData] = useState<WeekData | null>(null);

  const { week, year } = getISOWeek(new Date());
  const storageKey = `wortha-playbook-w${week}-${year}`;
  const meetingDate = getMeetingMonday(new Date());

  useEffect(() => {
    if (!sessionStorage.getItem('wortha-auth')) {
      router.replace('/');
      return;
    }
    setAuthed(true);
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try { setData(JSON.parse(stored)); return; } catch { /* ignore */ }
    }
    setData(defaultWeek(week, year));
  }, [router, storageKey, week, year]);

  const save = useCallback(
    (updated: WeekData) => {
      setData(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));
    },
    [storageKey]
  );

  if (!authed || !data) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'agenda', label: 'Agenda' },
    { id: 'pl', label: 'P&L' },
    { id: 'performance', label: 'Perf' },
    { id: 'goals', label: 'Goals' },
    { id: 'actions', label: 'Actions' },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-zinc-950/95 backdrop-blur border-b border-zinc-800/50 px-4 py-3">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div>
            <p className="text-[10px] font-mono tracking-[0.3em] uppercase text-zinc-600">Wortha</p>
            <p className="text-sm font-semibold text-zinc-100 leading-tight">Playbook</p>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-2 justify-end">
              <span className="text-xs font-mono font-semibold text-amber-400">
                Week {data.weekNumber}
              </span>
              {data.meetingComplete && (
                <span className="text-[10px] font-mono tracking-widest uppercase text-green-400">● Done</span>
              )}
            </div>
            <p className="text-xs text-zinc-500">{formatMeetingDate(meetingDate)}</p>
          </div>
        </div>
      </header>

      {/* Tab bar */}
      <nav className="sticky top-[57px] z-10 bg-zinc-950/95 backdrop-blur border-b border-zinc-800/50">
        <div className="flex max-w-lg mx-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 py-3 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Content */}
      <main className="flex-1 px-4 py-6 max-w-lg mx-auto w-full pb-8">
        {tab === 'agenda' && <AgendaTab data={data} save={save} />}
        {tab === 'pl' && <PLTab data={data} save={save} />}
        {tab === 'performance' && <PerformanceTab data={data} save={save} />}
        {tab === 'goals' && <GoalsTab data={data} save={save} />}
        {tab === 'actions' && <ActionsTab data={data} save={save} />}
      </main>
    </div>
  );
}
