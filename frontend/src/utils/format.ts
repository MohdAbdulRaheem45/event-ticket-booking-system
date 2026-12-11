export function formatCurrency(amount: number): string {
  const hasDecimals = Math.round(amount * 100) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2
  }).format(amount);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

export function isEventStarted(iso: string, now: Date = new Date()): boolean {
  const eventMs = Date.parse(iso);
  if (Number.isNaN(eventMs)) {
    return true;
  }
  return eventMs <= now.getTime();
}

export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const diffMs = Date.parse(iso) - now.getTime();
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return 'Started';
  }

  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (totalHours < 1) {
    const minutes = Math.max(1, Math.ceil(diffMs / (1000 * 60)));
    return `In ${minutes}m`;
  }
  if (totalHours < 24) {
    return `In ${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  return days === 1 ? 'Tomorrow' : `In ${days} days`;
}

export function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(localValue: string): string {
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString();
}
