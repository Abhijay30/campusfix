// Mirrors server/src/config/constants.js — labels for display.

export const CATEGORIES = {
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  it_network: 'IT / Network',
  furniture: 'Furniture',
  cleanliness: 'Cleanliness',
  hostel: 'Hostel',
  other: 'Other',
};

export const PRIORITIES = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

/** Shown on the new-ticket form so students know what each level means. */
export const PRIORITY_HINTS = {
  low: 'Fix within a week',
  medium: 'Fix within 3 days',
  high: 'Fix within 24 hours',
  urgent: 'Safety risk or blocks a class/exam — 4 hours',
};

export const STATUSES = {
  open: 'Open',
  assigned: 'Assigned',
  in_progress: 'In progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const ROLES = {
  student: 'Student',
  staff: 'Maintenance staff',
  admin: 'Admin',
};

export const SORTS = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  priority: 'Highest priority',
  due: 'Due soonest',
};
