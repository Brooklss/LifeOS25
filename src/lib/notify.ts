export async function requestNotifications() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

export async function notify(title: string, body?: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: `${import.meta.env.BASE_URL}icon-192.png`, badge: `${import.meta.env.BASE_URL}icon-192.png` });
    else new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon-192.png` });
  } catch {
    /* ignore */
  }
}

// In-app reminder loop: fires reminders while the app is open (or installed and running).
const fired = new Set<string>();
export function startReminderLoop(getReminders: () => { key: string; time: string; title: string; body?: string }[]) {
  const check = () => {
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const day = now.toDateString();
    for (const r of getReminders()) {
      const k = `${day}|${r.key}|${r.time}`;
      if (r.time === hm && !fired.has(k)) {
        fired.add(k);
        void notify(r.title, r.body);
      }
    }
  };
  const id = window.setInterval(check, 20000);
  check();
  return () => clearInterval(id);
}
