// Utility functions for dismissal time and smart tracking window

export interface TrackingWindow {
  isInWindow: boolean;
  dismissalTime: Date | null;
  windowStart: Date | null;
  windowEnd: Date | null;
  minutesUntilWindow: number | null;
  minutesUntilDismissal: number | null;
}

/**
 * Parse dismissal time string (HH:MM format) into today's date
 */
export function parseDismissalTime(dismissalTimeStr: string | null | undefined): Date | null {
  if (!dismissalTimeStr) return null;

  const [hours, minutes] = dismissalTimeStr.split(':').map(Number);
  if (isNaN(hours) || isNaN(minutes)) return null;

  const now = new Date();
  const dismissalTime = new Date(now);
  dismissalTime.setHours(hours, minutes, 0, 0);

  return dismissalTime;
}

/**
 * Check if current time is within the tracking window (30 mins before/after dismissal)
 */
export function getTrackingWindow(dismissalTimeStr: string | null | undefined): TrackingWindow {
  const dismissalTime = parseDismissalTime(dismissalTimeStr);

  if (!dismissalTime) {
    return {
      isInWindow: false,
      dismissalTime: null,
      windowStart: null,
      windowEnd: null,
      minutesUntilWindow: null,
      minutesUntilDismissal: null
    };
  }

  const now = new Date();
  const WINDOW_MINUTES = 30; // 30 minutes before and after

  // Calculate window start and end times
  const windowStart = new Date(dismissalTime);
  windowStart.setMinutes(windowStart.getMinutes() - WINDOW_MINUTES);

  const windowEnd = new Date(dismissalTime);
  windowEnd.setMinutes(windowEnd.getMinutes() + WINDOW_MINUTES);

  const isInWindow = now >= windowStart && now <= windowEnd;

  // Calculate minutes until window starts
  const minutesUntilWindow = isInWindow ? 0 : Math.max(0, Math.floor((windowStart.getTime() - now.getTime()) / (1000 * 60)));

  // Calculate minutes until dismissal
  const minutesUntilDismissal = Math.floor((dismissalTime.getTime() - now.getTime()) / (1000 * 60));

  return {
    isInWindow,
    dismissalTime,
    windowStart,
    windowEnd,
    minutesUntilWindow,
    minutesUntilDismissal
  };
}

/**
 * Format time for display (12-hour format)
 */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Get human-readable status message for tracking window
 */
export function getTrackingWindowMessage(window: TrackingWindow): string {
  if (!window.dismissalTime) {
    return 'School dismissal time not set';
  }

  if (window.isInWindow) {
    if (window.minutesUntilDismissal && window.minutesUntilDismissal > 0) {
      return `Dismissal in ${window.minutesUntilDismissal} minutes`;
    } else {
      return 'Dismissal time has passed';
    }
  }

  if (window.minutesUntilWindow && window.minutesUntilWindow > 60) {
    const hours = Math.floor(window.minutesUntilWindow / 60);
    const mins = window.minutesUntilWindow % 60;
    return `Tracking starts in ${hours}h ${mins}m`;
  } else if (window.minutesUntilWindow) {
    return `Tracking starts in ${window.minutesUntilWindow} minutes`;
  }

  return 'Tracking window has ended';
}
