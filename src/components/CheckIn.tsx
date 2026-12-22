import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { Button, Input, Modal } from './ui';
import { WeekNote } from './GoalSheet';
import { NumberBox, Scale, TrackerWeek, WeekAnswer, trackerOf } from './WeekAnswer';
import { useCol } from '../lib/store';
import { useSettings } from '../lib/settings';
import { FEELINGS, findCheckin, goalMethod, goalSteps, goalTargets, isCounted, readGoal, rhythmCount, timesAWeek, type GoalCtx } from '../lib/goals';
import { saveWeek, useGoalCtx, useWeekFacts } from '../lib/goalActions';
import { quarterBounds, trackerMetricType } from '../lib/trackers';
import { dayLabel, weekEnd, weekLabel, weekOf } from '../lib/weeks';
import { cn, dstr } from '../lib/utils';
import type { Goal, MetricType, TrackerDef } from '../lib/types';

export const ENERGY = ['empty', 'low', 'okay', 'good', 'full'];

export interface CheckInPlan {
  week: string;
  goalIds: string[]; // fixed when it opens, so nothing shifts while answering
}

/** One small question at a time, a week at a time. Everything saves as you answer and nothing has to be answered. */
export function CheckIn({ plan, next, nextQuarter, onClose }: { plan: CheckInPlan | null; next: string; nextQuarter?: { key: string; open: () => void }; onClose: () => void }) {
  return (
    <Modal open={!!plan} onClose={onClose} title={plan ? (plan.week === weekOf(new Date()) ? 'This week' : weekLabel(plan.week)) : ''}>
      {plan && <Flow key={plan.week} plan={plan} next={next} nextQuarter={nextQuarter} onClose={onClose} />}
    </Modal>
  );
}

interface Card {
  key: string;
  about?: string;
  question: string;
  hint?: string;
  answered: boolean;
  body: ReactNode;
}

function Flow({ plan, next, nextQuarter, onClose }: { plan: CheckInPlan; next: string; nextQuarter?: { key: string; open: () => void }; onClose: () => void }) {
  const { week } = plan;
  const goals = useCol('goals');
  const ctx = useGoalCtx();
  const facts = useWeekFacts()(week);
  const [s] = useSettings();
  const [at, setAt] = useState(0);
  const [day] = useState(next); // the day it comes back, before this one is marked done

  const asked = plan.goalIds.map((id) => goals.find((g) => g.id === id)).filter((g): g is Goal => !!g);
  const numbers = ownNumbers(asked, ctx, s.pinnedMetrics);
  const logged = (type: MetricType) => ctx.metrics.some((m) => m.type === type && m.date >= week && m.date <= weekEnd(week));

  const cards: Card[] = [
    ...asked.map((g) => ({
      key: g.id,
      about: g.title,
      ...ask(g, week, ctx),
      body: (
        <div className="space-y-5">
          <WeekAnswer goal={g} week={week} ctx={ctx} />
          <WeekNote goalId={g.id} week={week} note={findCheckin(g.id, week, ctx)?.note} />
        </div>
      ),
    })),
    {
      key: 'you',
      question: 'And how were you?',
      answered: facts.mood != null || facts.energy != null || facts.sleep != null || !!facts.note,
      body: (
        <div className="space-y-5">
          <Row label="Mood" from={facts.counted.mood && 'from your daily check-ins'}>
            <Scale label="Mood" words={FEELINGS} value={facts.mood && Math.round(facts.mood)} onChange={(mood) => void saveWeek(week, { mood })} />
          </Row>
          <Row label="Energy" from={facts.counted.energy && 'from your daily check-ins'}>
            <Scale label="Energy" words={ENERGY} value={facts.energy && Math.round(facts.energy)} onChange={(energy) => void saveWeek(week, { energy })} />
          </Row>
          <Row label="Sleep" from={facts.counted.sleep && 'from your sleep log'}>
            <NumberBox label="Hours of sleep a night" value={facts.sleep} placeholder="7.5" stepper step={0.5} unit="hours a night" onCommit={(sleep) => saveWeek(week, { sleep: Math.min(24, Math.max(0, sleep)) })} />
          </Row>
          <Remember week={week} note={facts.note} />
        </div>
      ),
    },
    ...(numbers.length
      ? [
          {
            key: 'numbers',
            question: 'Anything for your numbers?',
            answered: numbers.some((n) => logged(n.type)),
            body: (
              <div className="space-y-5">
                {numbers.map((n) => (
                  <Row key={n.type} label={n.name}>
                    <TrackerWeek {...n} label={n.name} week={week} metrics={ctx.metrics} />
                  </Row>
                ))}
              </div>
            ),
          },
        ]
      : []),
  ];

  const finish = async () => {
    await saveWeek(week, { done: true, doneAt: Date.now() });
    setAt(cards.length);
  };

  if (at >= cards.length)
    return (
      <div className="space-y-6 pb-2">
        <div>
          <h4 className="text-2xl font-semibold tracking-tight">That is it</h4>
          <p className="text-muted mt-1">Nothing more to fill in until {dayLabel(day)}.</p>
        </div>
        {asked.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {asked.map((g) => (
              <li key={g.id} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                <span className="min-w-0 break-words">{g.title}</span>
                <span className="text-muted tabular-nums text-right shrink-0">{readGoal(g, ctx).words}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {nextQuarter && (
            <Button
              onClick={() => {
                onClose();
                nextQuarter.open();
              }}
            >
              Look ahead to {quarterBounds(nextQuarter.key).label}
            </Button>
          )}
          <Button variant="primary" autoFocus onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    );

  const card = cards[at];
  return (
    <div className="flex flex-col min-h-[21rem]">
      <div className="flex gap-[3px] mb-7" role="img" aria-label={`Question ${at + 1} of ${cards.length}`}>
        {cards.map((c, i) => (
          <span key={c.key} className={cn('flex-1 h-1 rounded-full transition-colors', i <= at ? 'bg-fg' : 'bg-surface-3')} />
        ))}
      </div>
      <motion.div key={card.key} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.18 }} className="flex-1">
        {card.about && <p className="text-muted mb-1">{card.about}</p>}
        <h4 className="text-2xl font-semibold tracking-tight">{card.question}</h4>
        {card.hint && <p className="text-sm text-muted mt-1">{card.hint}</p>}
        <div className="mt-6">{card.body}</div>
      </motion.div>
      <div className="flex items-center justify-between gap-2 mt-8">
        <Button variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => setAt(at - 1)} className={cn('-ml-3.5', at === 0 && 'invisible')}>
          Back
        </Button>
        <Button variant="primary" size="lg" className="min-w-36 !text-sm" onClick={() => (at === cards.length - 1 ? void finish() : setAt(at + 1))}>
          {card.answered ? (at === cards.length - 1 ? 'Done' : 'Next') : card.about ? 'Nothing new' : 'Skip'}
        </Button>
      </div>
    </div>
  );
}

/** The question that fits how the goal is measured, and whether this week already has an answer. */
function ask(g: Goal, week: string, ctx: GoalCtx): Pick<Card, 'question' | 'hint' | 'answered'> {
  const said = findCheckin(g.id, week, ctx);
  switch (goalMethod(g)) {
    case 'steps': {
      const inWeek = (d: string) => d >= week && d <= weekEnd(week);
      return { question: 'What got done?', answered: !!said?.note || goalSteps(g.id, ctx.tasks).some((t) => t.status === 'done' && !!t.completedAt && inWeek(dstr(new Date(t.completedAt)))) };
    }
    case 'rhythm': {
      const per = g.rhythm?.perWeek ?? 1;
      return { question: 'How many times?', hint: `The plan is ${per === 7 ? 'every day' : timesAWeek(per)}`, answered: !!said?.note || rhythmCount(g, week, ctx) != null };
    }
    case 'feeling':
      return { question: 'How did it feel?', answered: !!said?.note || said?.value != null };
    default: {
      const targets = goalTargets(g);
      const fed = targets.map((t) => trackerOf(t.source, ctx.trackers));
      const counted = targets.every(isCounted);
      const adds = targets.length === 1 && fed[0] && fed[0].kind !== 'number' && fed[0].kind !== 'rating';
      return { question: counted && !fed.some(Boolean) ? 'Here is where it stands' : adds ? 'How much?' : 'Where is it now?', answered: !!said?.note || !!said?.values || counted };
    }
  }
}

/** Trackers marked to be asked about weekly, minus the ones a goal already asks about. */
function ownNumbers(asked: Goal[], ctx: GoalCtx, pinned: string[]): { type: MetricType; kind: TrackerDef['kind']; unit?: string; name: string }[] {
  const used = new Set(asked.flatMap((g) => [g.rhythm?.source as string | undefined, ...goalTargets(g).map((t) => t.source as string | undefined)]).map((src) => trackerOf(src, ctx.trackers)?.type));
  return [
    ...(pinned.includes('weight') ? [trackerOf('metric:weight', [])!] : []),
    ...ctx.trackers.filter((t) => t.pinnedToday && !t.archived).map((t) => ({ type: trackerMetricType(t.id), kind: t.kind, unit: t.unit, name: t.name })),
  ].filter((n) => !used.has(n.type));
}

function Row({ label, from, children }: { label: string; from?: string | false; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">
        {label}
        {from && <span className="text-muted font-normal">, {from}</span>}
      </div>
      {children}
    </div>
  );
}

function Remember({ week, note }: { week: string; note?: string }) {
  const [text, setText] = useState(note ?? '');
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text.trim() !== (note ?? '') && void saveWeek(week, { note: text.trim() || undefined })}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      placeholder="Anything worth remembering?"
      aria-label="Note about the week"
    />
  );
}
