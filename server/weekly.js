// The current ISO week (its Monday 00:00 UTC, as a day number).
import { weekStart } from '../shared/weekly.js';

export const thisWeek = () => weekStart();