import { useMemo, useState } from 'react';
import { addDays, addMonths, addWeeks, addYears, format, startOfMonth, subMonths } from 'date-fns';
import { Wallet, Plus, Trash2, TrendingUp, TrendingDown, PiggyBank, Repeat } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Legend } from 'recharts';
import { useCol, upsert, patch, remove } from '../lib/store';
import { useSettings } from '../lib/settings';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { toast } from '../lib/bus';
import { cn, dstr, money, pd, sum, todayStr, download, toCSV } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Input, Field, Modal, Empty, ProgressBar, Select, Stat, ColorPicker, Section, Chip } from '../components/ui';
import type { SavingsGoal, Subscription, Transaction } from '../lib/types';

const EXPENSE_CATS = ['Housing', 'Food', 'Groceries', 'Transport', 'Utilities', 'Health', 'Shopping', 'Entertainment', 'Subscriptions', 'Education', 'Travel', 'Gifts', 'Other'];
const INCOME_CATS = ['Salary', 'Freelance', 'Business', 'Investments', 'Gift', 'Other'];
const PALETTE = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#f43f5e', '#d946ef', '#64748b', '#a855f7', '#14b8a6', '#eab308'];
const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11 };
type Tab = 'overview' | 'transactions' | 'budgets' | 'savings' | 'networth' | 'subs';

export default function Finance() {
  const [tab, setTab] = useState<Tab>('overview');
  const [adding, setAdding] = useState<Partial<Transaction> | null>(null);
  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Wallet size={20} />}
        title="Finance"
        subtitle="What gets measured gets managed. Know where every dollar goes."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setAdding({ type: 'expense', date: todayStr(), category: 'Food' })}>
            Transaction
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'transactions', label: 'Transactions' },
          { key: 'budgets', label: 'Budgets' },
          { key: 'savings', label: 'Savings' },
          { key: 'networth', label: 'Net worth' },
          { key: 'subs', label: 'Subscriptions' },
        ]}
      />
      {tab === 'overview' && <Overview />}
      {tab === 'transactions' && <TxList onEdit={setAdding} />}
      {tab === 'budgets' && <Budgets />}
      {tab === 'savings' && <Savings />}
      {tab === 'networth' && <NetWorthTab />}
      {tab === 'subs' && <Subs />}
      <TxEditor tx={adding} onClose={() => setAdding(null)} />
    </div>
  );
}

function useMoney() {
  const [s] = useSettings();
  return (n: number, compact = false) => money(n, s.currency, compact);
}

function Overview() {
  const tx = useCol('transactions');
  const fmt = useMoney();
  const month = format(new Date(), 'yyyy-MM');
  const mtx = tx.filter((t) => t.date.startsWith(month));
  const income = sum(mtx.filter((t) => t.type === 'income').map((t) => t.amount));
  const expense = sum(mtx.filter((t) => t.type === 'expense').map((t) => t.amount));
  const rate = income ? (income - expense) / income : 0;
  const byCat = Object.entries(
    mtx
      .filter((t) => t.type === 'expense')
      .reduce<Record<string, number>>((m, t) => ((m[t.category] = (m[t.category] ?? 0) + t.amount), m), {}),
  )
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(startOfMonth(new Date()), 5 - i);
    const k = format(d, 'yyyy-MM');
    const m = tx.filter((t) => t.date.startsWith(k));
    return { month: format(d, 'MMM'), income: sum(m.filter((t) => t.type === 'income').map((t) => t.amount)), expense: sum(m.filter((t) => t.type === 'expense').map((t) => t.amount)) };
  });
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Income (month)" value={fmt(income)} icon={<TrendingUp size={16} />} color="#10b981" />
        <Stat label="Spent (month)" value={fmt(expense)} icon={<TrendingDown size={16} />} color="#f43f5e" />
        <Stat label="Net" value={fmt(income - expense)} color={income - expense >= 0 ? '#10b981' : '#f43f5e'} />
        <Stat label="Savings rate" value={`${Math.round(rate * 100)}%`} sub={rate >= 0.2 ? 'Excellent 🔥' : rate > 0 ? 'Aim for 20%+' : '–'} />
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <Section title="Cash flow · 6 months">
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={months}>
                  <XAxis dataKey="month" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} width={45} tickFormatter={(v) => fmt(v, true)} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => fmt(Number(v))} />
                  <Legend />
                  <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
        <Card>
          <Section title="Spending by category · this month">
            {byCat.length ? (
              <div className="flex items-center gap-4">
                <div className="h-56 w-1/2">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={byCat} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="90%" paddingAngle={2} stroke="none">
                        {byCat.map((_, i) => (
                          <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tip} formatter={(v) => fmt(Number(v))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 space-y-1.5 text-sm">
                  {byCat.slice(0, 8).map((c, i) => (
                    <div key={c.name} className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span className="flex-1 truncate">{c.name}</span>
                      <span className="text-muted tabular-nums">{fmt(c.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Empty icon="🧾" title="No spending logged this month" />
            )}
          </Section>
        </Card>
      </div>
    </div>
  );
}

function TxList({ onEdit }: { onEdit: (t: Transaction) => void }) {
  const tx = useCol('transactions');
  const fmt = useMoney();
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [q, setQ] = useState('');
  const list = tx
    .filter((t) => filter === 'all' || t.type === filter)
    .filter((t) => !q || `${t.category} ${t.note ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const byDate = list.reduce<Record<string, Transaction[]>>((m, t) => ((m[t.date] ??= []).push(t), m), {});
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <Tabs size="sm" value={filter} onChange={setFilter} tabs={[{ key: 'all', label: 'All' }, { key: 'expense', label: 'Expenses' }, { key: 'income', label: 'Income' }]} />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="!w-48" />
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={() => download(`transactions-${todayStr()}.csv`, toCSV(list.map(({ date, type, category, amount, note }) => ({ date, type, category, amount, note: note ?? '' }))), 'text/csv')}>
          Export CSV
        </Button>
      </div>
      {Object.entries(byDate).map(([d, ts]) => (
        <div key={d}>
          <div className="text-xs text-muted font-semibold mb-1 px-1">{format(pd(d), 'EEEE, MMM d')}</div>
          <Card className="!p-1">
            {ts.map((t) => (
              <button key={t.id} onClick={() => onEdit(t)} className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-surface-2 text-left">
                <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center', t.type === 'income' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400')}>{t.type === 'income' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{t.category}</div>
                  {t.note && <div className="text-xs text-muted truncate">{t.note}</div>}
                </div>
                <div className={cn('font-semibold tabular-nums', t.type === 'income' ? 'text-emerald-400' : '')}>
                  {t.type === 'income' ? '+' : '−'}
                  {fmt(t.amount)}
                </div>
              </button>
            ))}
          </Card>
        </div>
      ))}
      {!list.length && (
        <Card>
          <Empty icon="💸" title="No transactions" body="Log income and expenses. A few seconds a day gives you total clarity." />
        </Card>
      )}
    </div>
  );
}

function TxEditor({ tx, onClose }: { tx: Partial<Transaction> | null; onClose: () => void }) {
  const [t, setT] = useState<Partial<Transaction>>({});
  const [key, setKey] = useState('');
  const k = tx ? tx.id ?? `new-${tx.type}` : '';
  if (k !== key) {
    setKey(k);
    if (tx) setT(tx);
  }
  const cats = t.type === 'income' ? INCOME_CATS : EXPENSE_CATS;
  const save = async () => {
    if (!t.amount || t.amount <= 0) return toast('Enter an amount', undefined, 'error');
    await upsert('transactions', t as Transaction);
    if (!tx?.id) await award(2, 'Logged a transaction', 'wealth');
    onClose();
  };
  return (
    <Modal
      open={!!tx}
      onClose={onClose}
      title={tx?.id ? 'Edit transaction' : 'New transaction'}
      footer={
        <>
          {tx?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void remove('transactions', tx.id!);
                onClose();
              }}
            />
          )}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Tabs value={t.type ?? 'expense'} onChange={(type) => setT({ ...t, type, category: type === 'income' ? 'Salary' : 'Food' })} tabs={[{ key: 'expense', label: 'Expense' }, { key: 'income', label: 'Income' }]} />
        <Input autoFocus type="number" step="0.01" inputMode="decimal" value={t.amount ?? ''} onChange={(e) => setT({ ...t, amount: Number(e.target.value) })} placeholder="0.00" className="!text-3xl font-black text-center !py-4" onKeyDown={(e) => e.key === 'Enter' && void save()} />
        <div className="flex flex-wrap gap-1.5">
          {cats.map((c) => (
            <Chip key={c} active={t.category === c} onClick={() => setT({ ...t, category: c })}>
              {c}
            </Chip>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input type="date" value={t.date ?? ''} onChange={(e) => setT({ ...t, date: e.target.value })} />
          <Input value={t.note ?? ''} onChange={(e) => setT({ ...t, note: e.target.value })} placeholder="Note" />
        </div>
      </div>
    </Modal>
  );
}

function Budgets() {
  const budgets = useCol('budgets');
  const tx = useCol('transactions');
  const fmt = useMoney();
  const [cat, setCat] = useState(EXPENSE_CATS[0]);
  const [limit, setLimit] = useState('');
  const month = format(new Date(), 'yyyy-MM');
  const spent = (c: string) => sum(tx.filter((t) => t.type === 'expense' && t.category === c && t.date.startsWith(month)).map((t) => t.amount));
  const dayPct = new Date().getDate() / new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap gap-2 items-end">
        <Field label="Category">
          <Select value={cat} onChange={(e) => setCat(e.target.value)}>
            {EXPENSE_CATS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Monthly limit">
          <Input type="number" value={limit} onChange={(e) => setLimit(e.target.value)} className="!w-32" />
        </Field>
        <Button
          variant="primary"
          onClick={async () => {
            if (!Number(limit)) return;
            await upsert('budgets', { id: `budget_${cat}`, category: cat, limit: Number(limit) });
            setLimit('');
          }}
        >
          Set budget
        </Button>
      </Card>
      <div className="grid md:grid-cols-2 gap-3">
        {budgets.map((b) => {
          const s = spent(b.category);
          const pct = s / b.limit;
          const color = pct > 1 ? '#f43f5e' : pct > dayPct + 0.1 ? '#f59e0b' : '#10b981';
          return (
            <Card key={b.id} className="!p-4 group">
              <div className="flex justify-between items-center mb-2">
                <span className="font-semibold">{b.category}</span>
                <span className="text-sm tabular-nums">
                  <b style={{ color }}>{fmt(s)}</b> <span className="text-muted">/ {fmt(b.limit)}</span>
                </span>
                <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400 ml-2" onClick={() => void remove('budgets', b.id)} aria-label="Delete budget">
                  <Trash2 size={13} />
                </button>
              </div>
              <div className="relative">
                <ProgressBar value={Math.min(1, pct)} color={color} height={10} />
                <div className="absolute top-[-3px] bottom-[-3px] w-0.5 bg-fg/50" style={{ left: `${dayPct * 100}%` }} title="Where you should be today" />
              </div>
              <div className="text-xs text-muted mt-1.5">{pct > 1 ? `Over by ${fmt(s - b.limit)}` : `${fmt(b.limit - s)} left`}</div>
            </Card>
          );
        })}
      </div>
      {!budgets.length && (
        <Card>
          <Empty icon="🎯" title="No budgets yet" body="Give every category a monthly limit. The white marker shows where you should be by today." />
        </Card>
      )}
    </div>
  );
}

function Savings() {
  const goals = useCol('savings');
  const fmt = useMoney();
  const [editing, setEditing] = useState<Partial<SavingsGoal> | null>(null);
  const [contrib, setContrib] = useState<Record<string, string>>({});
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="primary" icon={<PiggyBank size={15} />} onClick={() => setEditing({ current: 0, target: 1000, color: PALETTE[goals.length % PALETTE.length], icon: '🎯' })}>
          New savings goal
        </Button>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {goals.map((g) => {
          const pct = g.current / g.target;
          const months = g.deadline ? Math.max(1, (pd(g.deadline).getTime() - Date.now()) / (30 * 86400000)) : 0;
          return (
            <Card key={g.id}>
              <div className="flex items-center gap-3">
                <span className="text-3xl">{g.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{g.name}</div>
                  <div className="text-xs text-muted">{g.deadline ? `by ${format(pd(g.deadline), 'MMM yyyy')} · ${fmt(Math.max(0, (g.target - g.current) / months))}/mo` : 'No deadline'}</div>
                </div>
                <button className="text-xs text-muted hover:text-fg" onClick={() => setEditing(g)}>
                  Edit
                </button>
              </div>
              <div className="my-3">
                <div className="flex justify-between text-sm mb-1">
                  <b>{fmt(g.current)}</b>
                  <span className="text-muted">{fmt(g.target)}</span>
                </div>
                <ProgressBar value={pct} color={g.color} height={10} glow />
              </div>
              <div className="flex gap-2">
                <Input type="number" value={contrib[g.id] ?? ''} onChange={(e) => setContrib({ ...contrib, [g.id]: e.target.value })} placeholder="Amount" className="!py-1.5" />
                <Button
                  size="sm"
                  variant="soft"
                  onClick={async () => {
                    const v = Number(contrib[g.id]);
                    if (!v) return;
                    const n = g.current + v;
                    await patch('savings', g.id, { current: n });
                    await award(5, `Saved toward ${g.name}`, 'wealth');
                    if (g.current < g.target && n >= g.target) {
                      await award(100, `Savings goal reached: ${g.name}`, 'wealth');
                      confetti(2.5);
                      toast('Savings goal reached! 🎉', g.name, 'success');
                    }
                    setContrib({ ...contrib, [g.id]: '' });
                  }}
                >
                  Add
                </Button>
              </div>
            </Card>
          );
        })}
        {!goals.length && (
          <Card className="col-span-full">
            <Empty icon="🐷" title="Save with purpose" body="Emergency fund, a trip, a new laptop. Name it and watch it fill up." />
          </Card>
        )}
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit goal' : 'New savings goal'}
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void remove('savings', editing.id!);
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.name?.trim()) return;
                await upsert('savings', editing as SavingsGoal);
                setEditing(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Input value={editing.icon ?? ''} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} className="!w-16 text-center text-xl" />
              <Input autoFocus value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Emergency fund" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Target">
                <Input type="number" value={editing.target} onChange={(e) => setEditing({ ...editing, target: Number(e.target.value) })} />
              </Field>
              <Field label="Saved so far">
                <Input type="number" value={editing.current} onChange={(e) => setEditing({ ...editing, current: Number(e.target.value) })} />
              </Field>
              <Field label="Deadline">
                <Input type="date" value={editing.deadline ?? ''} onChange={(e) => setEditing({ ...editing, deadline: e.target.value || undefined })} />
              </Field>
            </div>
            <ColorPicker colors={PALETTE.slice(0, 8)} value={editing.color ?? PALETTE[0]} onChange={(color) => setEditing({ ...editing, color })} />
          </div>
        )}
      </Modal>
    </div>
  );
}

function NetWorthTab() {
  const nw = useCol('netWorth');
  const fmt = useMoney();
  const [assets, setAssets] = useState('');
  const [liab, setLiab] = useState('');
  const sorted = [...nw].sort((a, b) => a.date.localeCompare(b.date));
  const data = sorted.map((n) => ({ date: format(pd(n.date), 'MMM yy'), net: n.assets - n.liabilities, assets: n.assets, liabilities: n.liabilities }));
  const last = sorted[sorted.length - 1];
  const prev = sorted[sorted.length - 2];
  const change = last && prev ? last.assets - last.liabilities - (prev.assets - prev.liabilities) : 0;
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-3 gap-3">
        <Stat label="Net worth" value={last ? fmt(last.assets - last.liabilities) : '–'} sub={prev ? `${change >= 0 ? '▲' : '▼'} ${fmt(Math.abs(change))} since last` : undefined} color={change >= 0 ? '#10b981' : '#f43f5e'} />
        <Stat label="Assets" value={last ? fmt(last.assets) : '–'} />
        <Stat label="Liabilities" value={last ? fmt(last.liabilities) : '–'} />
      </div>
      <Card>
        <div className="font-semibold mb-3">Monthly snapshot</div>
        <div className="flex flex-wrap gap-2">
          <Input type="number" value={assets} onChange={(e) => setAssets(e.target.value)} placeholder="Total assets" className="!w-40" />
          <Input type="number" value={liab} onChange={(e) => setLiab(e.target.value)} placeholder="Total liabilities" className="!w-40" />
          <Button
            variant="primary"
            onClick={async () => {
              if (!assets) return;
              const month = format(new Date(), 'yyyy-MM');
              await upsert('netWorth', { id: `nw_${month}`, date: `${month}-01`, assets: Number(assets), liabilities: Number(liab) || 0 });
              await award(10, 'Net worth snapshot', 'wealth');
              setAssets('');
              setLiab('');
            }}
          >
            Save this month
          </Button>
        </div>
      </Card>
      {data.length > 1 ? (
        <Card>
          <div className="h-72">
            <ResponsiveContainer>
              <AreaChart data={data}>
                <defs>
                  <linearGradient id="nwg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--accent)" stopOpacity={0.5} />
                    <stop offset="1" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={axis} axisLine={false} tickLine={false} />
                <YAxis tick={axis} axisLine={false} tickLine={false} width={50} tickFormatter={(v) => fmt(v, true)} />
                <Tooltip contentStyle={tip} formatter={(v) => fmt(Number(v))} />
                <Area dataKey="net" stroke="var(--accent)" strokeWidth={2.5} fill="url(#nwg)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : (
        <Card>
          <Empty icon="📈" title="Track your net worth monthly" body="Add a snapshot each month. Watching this line climb is incredibly motivating." />
        </Card>
      )}
    </div>
  );
}

function Subs() {
  const subs = useCol('subscriptions');
  const fmt = useMoney();
  const [editing, setEditing] = useState<Partial<Subscription> | null>(null);
  const monthly = (s: Subscription) => (s.cycle === 'monthly' ? s.amount : s.cycle === 'yearly' ? s.amount / 12 : (s.amount * 52) / 12);
  const active = subs.filter((s) => s.active);
  const totalM = sum(active.map(monthly));
  const rollForward = (s: Subscription) => {
    let d = pd(s.nextRenewal);
    while (dstr(d) < todayStr()) d = s.cycle === 'monthly' ? addMonths(d, 1) : s.cycle === 'yearly' ? addYears(d, 1) : addWeeks(d, 1);
    return dstr(d);
  };
  const sorted = useMemo(() => [...subs].map((s) => ({ ...s, nextRenewal: rollForward(s) })).sort((a, b) => Number(b.active) - Number(a.active) || a.nextRenewal.localeCompare(b.nextRenewal)), [subs]);
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-3">
        <Stat label="Monthly" value={fmt(totalM)} />
        <Stat label="Yearly" value={fmt(totalM * 12)} />
        <Stat label="Active" value={active.length} />
      </div>
      <div className="flex justify-end">
        <Button variant="primary" icon={<Repeat size={15} />} onClick={() => setEditing({ cycle: 'monthly', active: true, nextRenewal: todayStr(), amount: 9.99 })}>
          Add subscription
        </Button>
      </div>
      <Card className="!p-1">
        {sorted.map((s) => {
          const soon = s.active && s.nextRenewal <= dstr(addDays(new Date(), 7));
          return (
            <button key={s.id} onClick={() => setEditing(s)} className={cn('w-full flex items-center gap-3 p-3 rounded-xl hover:bg-surface-2 text-left', !s.active && 'opacity-50')}>
              <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center font-bold">{s.name[0]}</div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{s.name}</div>
                <div className={cn('text-xs', soon ? 'text-amber-400' : 'text-muted')}>{s.active ? `Renews ${format(pd(s.nextRenewal), 'MMM d')}` : 'Cancelled'}</div>
              </div>
              <div className="text-right">
                <div className="font-semibold tabular-nums">{fmt(s.amount)}</div>
                <div className="text-[10px] text-muted">/{s.cycle.replace('ly', '')}</div>
              </div>
            </button>
          );
        })}
        {!subs.length && <Empty icon="🔁" title="No subscriptions tracked" body="Most people underestimate their subscriptions by 2–3×. List them all." />}
      </Card>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit subscription' : 'Add subscription'}
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void remove('subscriptions', editing.id!);
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.name?.trim()) return;
                await upsert('subscriptions', editing as Subscription);
                setEditing(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Input autoFocus value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Netflix, Spotify…" />
            <div className="grid grid-cols-3 gap-3">
              <Field label="Amount">
                <Input type="number" step="0.01" value={editing.amount} onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })} />
              </Field>
              <Field label="Cycle">
                <Select value={editing.cycle} onChange={(e) => setEditing({ ...editing, cycle: e.target.value as Subscription['cycle'] })}>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </Field>
              <Field label="Next renewal">
                <Input type="date" value={editing.nextRenewal} onChange={(e) => setEditing({ ...editing, nextRenewal: e.target.value })} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} /> Active
            </label>
          </div>
        )}
      </Modal>
    </div>
  );
}
