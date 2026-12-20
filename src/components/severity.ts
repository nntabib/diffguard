import {type RiskLevel} from '../types/diffguard';

export const SEVERITY_META: Record<
  RiskLevel,
  {
    label: string;
    textClass: string;
    subtleBgClass: string;
    ringClass: string;
    dotColor: string;
    order: number;
  }
> = {
  critical: {
    label: 'Critical',
    textClass: 'text-[#F87171]',
    subtleBgClass: 'bg-[#F87171]/[0.08]',
    ringClass: 'border-[#F87171]/30',
    dotColor: '#F87171',
    order: 0,
  },
  high: {
    label: 'High',
    textClass: 'text-[#FB923C]',
    subtleBgClass: 'bg-[#FB923C]/[0.08]',
    ringClass: 'border-[#FB923C]/30',
    dotColor: '#FB923C',
    order: 1,
  },
  moderate: {
    label: 'Moderate',
    textClass: 'text-[#FBBF24]',
    subtleBgClass: 'bg-[#FBBF24]/[0.08]',
    ringClass: 'border-[#FBBF24]/30',
    dotColor: '#FBBF24',
    order: 2,
  },
  low: {
    label: 'Low',
    textClass: 'text-[#38BDF8]',
    subtleBgClass: 'bg-[#38BDF8]/[0.08]',
    ringClass: 'border-[#38BDF8]/30',
    dotColor: '#38BDF8',
    order: 3,
  },
};

export const PRIORITY_META: Record<
  'high' | 'medium' | 'low',
  {label: string; textClass: string}
> = {
  high: {label: 'High priority', textClass: 'text-[#F87171]'},
  medium: {label: 'Medium priority', textClass: 'text-[#FBBF24]'},
  low: {label: 'Low priority', textClass: 'text-[#38BDF8]'},
};

export const VERDICT_META: Record<
  string,
  {textClass: string; surfaceClass: string; borderClass: string}
> = {
  'Block merge': {
    textClass: 'text-[#F87171]',
    surfaceClass: 'bg-[#F87171]/[0.09]',
    borderClass: 'border-[#F87171]/25',
  },
  'Needs changes': {
    textClass: 'text-[#FB923C]',
    surfaceClass: 'bg-[#FB923C]/[0.09]',
    borderClass: 'border-[#FB923C]/25',
  },
  'Approve with notes': {
    textClass: 'text-[#FBBF24]',
    surfaceClass: 'bg-[#FBBF24]/[0.09]',
    borderClass: 'border-[#FBBF24]/25',
  },
  'Safe to merge': {
    textClass: 'text-[#34D399]',
    surfaceClass: 'bg-[#34D399]/[0.09]',
    borderClass: 'border-[#34D399]/25',
  },
};
