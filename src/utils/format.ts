// Small display helpers shared by screens.

// 3.5 -> "3 h 30 min", 0.25 -> "15 min"
export function formatDuration(hours: number): string {
    if (!Number.isFinite(hours) || hours <= 0) return '0 min';
    const totalMinutes = Math.round(hours * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }
  
  // Timestamp -> "9:05 PM"
  export function formatClock(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }