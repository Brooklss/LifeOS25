import { useRef } from 'react';
import { motion } from 'framer-motion';
import { format, isPast, isToday, isTomorrow } from 'date-fns';
import { Calendar, Repeat, Hourglass, AtSign, Timer, ListTree } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, Chip } from './ui';
import { PRIORITY_COLORS } from './TaskEditor';
import { completeTask } from '../lib/actions';
import { timer } from '../lib/timer';
import { getSettings } from '../lib/settings';
import { cn, pd, todayStr } from '../lib/utils';
import type { Project, Task } from '../lib/types';

export function dueLabel(t: Task) {
  if (!t.due) return null;
  const d = pd(t.due);
  const overdue = t.due < todayStr() && t.status !== 'done' && !getSettings().minimalMode; // a passed date is just a date
  const label = isToday(d) ? 'Today' : isTomorrow(d) ? 'Tomorrow' : isPast(d) ? format(d, 'MMM d') : format(d, 'EEE, MMM d');
  return { label: `${label}${t.dueTime ? ` ${t.dueTime}` : ''}`, overdue };
}

export function TaskItem({ task, project, onOpen, subCount, draggable, compact }: { task: Task; project?: Project; onOpen?: (t: Task) => void; subCount?: number; draggable?: boolean; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const done = task.status === 'done';
  const due = dueLabel(task);
  return (
    <motion.div
      layout
      ref={ref}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
      draggable={draggable}
      onDragStart={(e) => {
        const ev = e as unknown as React.DragEvent;
        ev.dataTransfer?.setData('text/task', task.id);
      }}
      onClick={() => onOpen?.(task)}
      className={cn(
        'group flex items-start gap-3 px-3 py-2.5 rounded-2xl border border-transparent hover:border-line hover:bg-surface-2/70 transition cursor-pointer',
        done && 'opacity-55',
      )}
    >
      <div className="pt-0.5">
        <CheckCircle
          label={task.title}
          checked={done}
          color={task.priority < 3 ? PRIORITY_COLORS[task.priority] : undefined}
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            void completeTask(task, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
          size={22}
        />
      </div>
      <div className="flex-1 min-w-0">
        <div className={cn('text-sm font-medium leading-snug', done && 'line-through text-muted')}>
          {task.frog && <span className="mr-1">🐸</span>}
          {task.title}
        </div>
        {!compact && (
          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs text-muted empty:hidden">
            {due && (
              <span className={cn('flex items-center gap-1', due.overdue && 'text-rose-400 font-medium')}>
                <Calendar size={11} /> {due.label}
              </span>
            )}
            {task.recurrence && <Repeat size={11} aria-label="Repeats" />}
            {task.estimate ? (
              <span className="flex items-center gap-1">
                <Hourglass size={11} /> {task.estimate}m
              </span>
            ) : null}
            {task.context && (
              <span className="flex items-center gap-0.5">
                <AtSign size={11} />
                {task.context}
              </span>
            )}
            {subCount ? (
              <span className="flex items-center gap-1">
                <ListTree size={11} /> {subCount}
              </span>
            ) : null}
            {project && <Chip color={project.color}>{project.name}</Chip>}
            {task.tags?.map((t) => (
              <span key={t} className="text-accent/80">
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>
      {!done && (
        <button
          title="Focus on this"
          onClick={(e) => {
            e.stopPropagation();
            timer.setTask(task.id);
            nav('/focus');
          }}
          className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-accent hover:bg-surface-3 transition"
        >
          <Timer size={15} />
        </button>
      )}
    </motion.div>
  );
}
