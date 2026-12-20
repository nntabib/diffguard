import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Copy,
  Cpu,
  DollarSign,
  ExternalLink,
  Gauge,
  HardDrive,
  HelpCircle,
  Loader2,
  MemoryStick,
  Monitor,
  Network,
  ShieldAlert,
  Terminal,
  Trash2,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {HARDWARE_SUGGESTIONS, type HardwarePartKey} from '../data/hardwareSuggestions';
import {
  type HardwareCheckResult,
  type HardwareComponentCheck,
  type HardwarePricesResult,
  type HardwareStatus,
  type HardwareVerdict,
} from '../types/diffguard';
import {formatRelativeTime} from '../utils/diffParser';

interface HardwareGuardProps {
  onCopyText: (text: string, label: string) => void;
  onNotify?: (message: string) => void;
  onActiveSectionChange?: (section: 'core' | 'power' | 'system' | 'report' | 'prices') => void;
}

type BuildPartsForm = Record<HardwarePartKey, string>;

const EMPTY_PARTS: BuildPartsForm = {
  cpu: '',
  gpu: '',
  motherboard: '',
  ram: '',
  psu: '',
  storage: '',
  cooler: '',
  case: '',
  os: '',
  monitor: '',
  networking: '',
};

interface PartFieldConfig {
  key: HardwarePartKey;
  index: number;
  label: string;
  placeholder: string;
}

const PART_FIELDS: PartFieldConfig[] = [
  {key: 'cpu', index: 1, label: 'CPU (Processor)', placeholder: 'Type CPU name, e.g. Ryzen 7 7800X3D'},
  {key: 'gpu', index: 2, label: 'GPU (Graphics Card)', placeholder: 'Type GPU name, e.g. RTX 4070 Ti Super'},
  {key: 'motherboard', index: 3, label: 'Motherboard', placeholder: 'Type board, e.g. B650 Tomahawk WiFi'},
  {key: 'ram', index: 4, label: 'RAM (Memory)', placeholder: 'Type RAM kit, e.g. 32GB DDR5-6000'},
  {key: 'psu', index: 5, label: 'PSU (Power Supply)', placeholder: 'Type PSU, e.g. 850W Gold ATX 3.1'},
  {key: 'storage', index: 6, label: 'Storage (SSD/HDD)', placeholder: 'Type drive, e.g. Samsung 990 Pro 2TB'},
  {key: 'cooler', index: 7, label: 'CPU Cooler', placeholder: 'Type cooler, e.g. Phantom Spirit 120'},
  {key: 'case', index: 8, label: 'Case (Chassis)', placeholder: 'Type case, e.g. Fractal North / 4000D'},
  {key: 'os', index: 9, label: 'OS & Drivers', placeholder: 'Type OS, e.g. Ubuntu 24.04 or Windows 11'},
  {key: 'monitor', index: 10, label: 'Monitor / Display', placeholder: 'Type display, e.g. 27" 1440p 165Hz'},
  {key: 'networking', index: 11, label: 'Networking & Peripherals', placeholder: 'Type Wi-Fi card, dock, or UPS'},
];

const PART_GROUPS: Array<{
  id: 'core' | 'power' | 'system';
  anchorId: string;
  title: string;
  keys: HardwarePartKey[];
}> = [
  {id: 'core', anchorId: 'hw-section-core', title: 'Core Components', keys: ['cpu', 'gpu', 'motherboard', 'ram']},
  {id: 'power', anchorId: 'hw-section-power', title: 'Power, Storage & Cooling', keys: ['psu', 'storage', 'cooler']},
  {id: 'system', anchorId: 'hw-section-system', title: 'Case, OS, Display & Network', keys: ['case', 'os', 'monitor', 'networking']},
];

const OS_OPTIONS = ['Unspecified', 'Linux', 'Windows 11', 'Dual Boot (Linux + Win)'];

const BUILD_PRESETS: Array<{
  id: string;
  label: string;
  mode: 'upgrade' | 'full';
  osPreference: string;
  note: string;
  parts: BuildPartsForm;
}> = [
  {
    id: 'budget-student',
    label: 'Budget Student Build',
    mode: 'full',
    osPreference: 'Windows 11',
    note: 'Affordable CS/engineering coursework & light 1080p gaming build.',
    parts: {
      cpu: 'AMD Ryzen 5 5600',
      gpu: 'AMD Radeon RX 6600 8GB',
      motherboard: 'MSI B550M PRO-VDH WiFi',
      ram: '16GB (2x8GB) DDR4-3200 CL16',
      psu: 'Corsair CX550 550W Bronze',
      storage: 'WD Blue SN580 1TB NVMe Gen 4',
      cooler: 'Thermalright Assassin X 120',
      case: 'Montech Air 100 ARGB mATX',
      os: 'Windows 11 Home',
      monitor: '24" 1080p 144Hz IPS',
      networking: 'Built-in Wi-Fi 5 + 1GbE',
    },
  },
  {
    id: 'college-lab',
    label: 'College Lab Upgrade',
    mode: 'upgrade',
    osPreference: 'Dual Boot (Linux + Win)',
    note: 'Swapping aging GPU in a shared university CS lab workstation for CAD & ML classes.',
    parts: {
      cpu: 'Intel Core i5-12400',
      gpu: 'NVIDIA RTX 4060 Ti 16GB',
      motherboard: 'ASUS Prime B660M-A D4',
      ram: '32GB (2x16GB) DDR4-3200',
      psu: 'EVGA 500W BR (Existing Lab PSU)',
      storage: 'Samsung 980 1TB NVMe Gen 3',
      cooler: 'Stock Intel Laminar RM1',
      case: 'Fractal Design Focus 2 Mid-Tower',
      os: 'Ubuntu 24.04 LTS + Windows 11 Pro',
      monitor: '27" 1440p 60Hz Lab Display',
      networking: 'Campus 1GbE Ethernet + UPS 600VA',
    },
  },
  {
    id: 'linux-dual-boot',
    label: 'Linux Dual-Boot Setup',
    mode: 'full',
    osPreference: 'Dual Boot (Linux + Win)',
    note: 'Checking AMD Mesa/Wayland drivers, Secure Boot signing, and separate NVMe drives.',
    parts: {
      cpu: 'AMD Ryzen 5 7600',
      gpu: 'AMD Radeon RX 7700 XT 12GB',
      motherboard: 'MSI B650 Gaming Plus WiFi',
      ram: '32GB (2x16GB) DDR5-6000 CL30',
      psu: 'Seasonic Focus GX-750 750W ATX 3.0',
      storage: '2x WD Black SN850X 1TB NVMe Gen 4',
      cooler: 'Thermalright Peerless Assassin 120 SE',
      case: 'Corsair 4000D Airflow',
      os: 'Fedora 41 + Windows 11 Dual Boot',
      monitor: '27" 1440p 165Hz IPS',
      networking: 'Built-in Wi-Fi 6E + 2.5GbE',
    },
  },
  {
    id: 'club-ai',
    label: 'Club AI / Makerspace Rig',
    mode: 'full',
    osPreference: 'Linux',
    note: 'Shared student club machine for CUDA training, Docker labs, and local LLMs.',
    parts: {
      cpu: 'AMD Ryzen 7 7700',
      gpu: 'NVIDIA RTX 4070 Ti Super 16GB',
      motherboard: 'MSI MAG B650 Tomahawk WiFi',
      ram: '64GB (2x32GB) DDR5-5600 EXPO',
      psu: 'Corsair RM850e 850W ATX 3.0',
      storage: 'Samsung 990 Pro 2TB NVMe Gen 4',
      cooler: 'Thermalright Phantom Spirit 120 SE',
      case: 'Lian Li Lancool 216',
      os: 'Ubuntu 24.04 LTS (CUDA + Docker)',
      monitor: '27" 1440p 144Hz IPS',
      networking: '2.5GbE + CyberPower 1000VA UPS',
    },
  },
];

const CURRENCY_OPTIONS = [
  {code: 'USD', label: 'USD ($)', symbol: '$'},
  {code: 'EUR', label: 'EUR (€)', symbol: '€'},
  {code: 'GBP', label: 'GBP (£)', symbol: '£'},
  {code: 'BDT', label: 'BDT (৳)', symbol: '৳'},
  {code: 'INR', label: 'INR (₹)', symbol: '₹'},
  {code: 'CAD', label: 'CAD ($)', symbol: 'CA$'},
  {code: 'AUD', label: 'AUD ($)', symbol: 'A$'},
];

function formatMoney(amount: number, currency: string): string {
  const sym = CURRENCY_OPTIONS.find((c) => c.code === currency)?.symbol ?? `${currency} `;
  return `${sym}${Math.round(amount).toLocaleString()}`;
}

function safeSourceHref(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

const VERDICT_STYLE: Record<
  HardwareVerdict,
  {textClass: string; surfaceClass: string; borderClass: string; stroke: string}
> = {
  SAFE: {
    textClass: 'text-[#34D399]',
    surfaceClass: 'bg-[#34D399]/[0.10]',
    borderClass: 'border-[#34D399]/35',
    stroke: '#34D399',
  },
  BOTTLENECK: {
    textClass: 'text-[#38BDF8]',
    surfaceClass: 'bg-[#38BDF8]/[0.10]',
    borderClass: 'border-[#38BDF8]/35',
    stroke: '#38BDF8',
  },
  WARNING: {
    textClass: 'text-[#FBBF24]',
    surfaceClass: 'bg-[#FBBF24]/[0.10]',
    borderClass: 'border-[#FBBF24]/35',
    stroke: '#FBBF24',
  },
  'CRITICAL (Do Not Install)': {
    textClass: 'text-[#F87171]',
    surfaceClass: 'bg-[#F87171]/[0.12]',
    borderClass: 'border-[#F87171]/40',
    stroke: '#F87171',
  },
};

const STATUS_META: Record<
  HardwareStatus,
  {textClass: string; bgClass: string; borderClass: string}
> = {
  OK: {
    textClass: 'text-[#34D399]',
    bgClass: 'bg-[#34D399]/[0.10]',
    borderClass: 'border-[#34D399]/30',
  },
  WARN: {
    textClass: 'text-[#FBBF24]',
    bgClass: 'bg-[#FBBF24]/[0.10]',
    borderClass: 'border-[#FBBF24]/30',
  },
  FAIL: {
    textClass: 'text-[#F87171]',
    bgClass: 'bg-[#F87171]/[0.10]',
    borderClass: 'border-[#F87171]/30',
  },
  UNKNOWN: {
    textClass: 'text-slate-300',
    bgClass: 'bg-white/[0.05]',
    borderClass: 'border-white/15',
  },
};

const HARDWARE_HISTORY_KEY = 'diffguard_hardware_checks_v1';

function loadHardwareHistory(): HardwareCheckResult[] {
  try {
    const raw = window.localStorage.getItem(HARDWARE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function CategoryIcon({index}: {index: number}) {
  const cls = 'h-4 w-4 text-slate-400 shrink-0';
  switch (index) {
    case 1:
      return <Cpu className={cls} />;
    case 2:
      return <Gauge className={cls} />;
    case 3:
      return <Wrench className={cls} />;
    case 4:
      return <MemoryStick className={cls} />;
    case 5:
      return <Zap className={cls} />;
    case 6:
      return <HardDrive className={cls} />;
    case 7:
      return <Wind className={cls} />;
    case 8:
      return <Box className={cls} />;
    case 9:
      return <Terminal className={cls} />;
    case 10:
      return <Monitor className={cls} />;
    default:
      return <Network className={cls} />;
  }
}

function StatusGlyph({status}: {status: HardwareStatus}) {
  if (status === 'OK') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />;
  if (status === 'WARN') return <AlertTriangle className="h-3.5 w-3.5 shrink-0" />;
  if (status === 'FAIL') return <AlertOctagon className="h-3.5 w-3.5 shrink-0" />;
  return <HelpCircle className="h-3.5 w-3.5 shrink-0" />;
}

function formatMarkdownReport(result: HardwareCheckResult): string {
  const lines = [
    `- **Overall Verdict:** \`${result.verdict}\``,
    `- **Risk Score:** \`${result.riskScore}/100\` (higher = more risk)`,
    `- **Component-by-Component Breakdown:**`,
    ...result.components.map(
      (c) => `  ${c.index}. **${c.category}** — \`${c.status}\`: ${c.detail}`,
    ),
    `- **Top 3 Risks Before Buying/Installing:**`,
    ...result.topRisks.map((r) => `  - ${r}`),
    `- **Recommended Companion Upgrades:**`,
    ...(result.companionUpgrades.length > 0
      ? result.companionUpgrades.map((u) => `  - ${u}`)
      : ['  - None required for safe operation.']),
  ];
  return lines.join('\n');
}

function filterSuggestions(list: string[], query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return list.slice(0, 6);
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: Array<{name: string; rank: number}> = [];
  for (const name of list) {
    const lower = name.toLowerCase();
    if (!tokens.every((t) => lower.includes(t))) continue;
    const rank = lower.startsWith(trimmed) ? 0 : lower.includes(trimmed) ? 1 : 2;
    scored.push({name, rank});
  }
  return scored
    .sort((a, b) => a.rank - b.rank || a.name.length - b.name.length)
    .slice(0, 7)
    .map((s) => s.name);
}

interface PartAutocompleteInputProps {
  field: PartFieldConfig;
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
}

function PartAutocompleteInput({
  field,
  value,
  onChange,
  suggestions,
}: PartAutocompleteInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(
    () => filterSuggestions(suggestions, value),
    [suggestions, value],
  );

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const showDropdown = open && matches.length > 0 && !(matches.length === 1 && matches[0] === value);
  const listboxId = `hw-suggestions-${field.key}`;

  const handleSelect = (choice: string) => {
    onChange(choice);
    setOpen(false);
    setActiveIdx(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (e.key === 'ArrowDown' && matches.length > 0) {
        setOpen(true);
        setActiveIdx(0);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % matches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? matches.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0 && matches[activeIdx]) {
      e.preventDefault();
      handleSelect(matches[activeIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIdx(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1">
        <label
          htmlFor={`hw-input-${field.key}`}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-200"
        >
          <span className="font-mono text-[10px] text-slate-500 w-4 tabular-nums">
            {field.index}.
          </span>
          <CategoryIcon index={field.index} />
          <span>{field.label}</span>
        </label>
        {value.trim() && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(true);
              setActiveIdx(-1);
            }}
            aria-label={`Clear ${field.label}`}
            className="text-slate-500 hover:text-slate-200 transition-colors p-0.5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <input
        id={`hw-input-${field.key}`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        autoComplete="off"
        value={value}
        onFocus={() => {
          setOpen(true);
          setActiveIdx(-1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIdx(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={field.placeholder}
        className={`w-full min-h-[40px] px-3 rounded-lg bg-[#090C12] border text-xs sm:text-[13px] text-white placeholder:text-slate-600 focus:outline-none transition-colors ${
          value.trim()
            ? 'border-[#38BDF8]/40 focus:border-[#38BDF8]'
            : 'border-white/10 focus:border-[#38BDF8]'
        }`}
      />

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-30 left-0 right-0 mt-1 max-h-52 overflow-y-auto rounded-xl border border-white/15 bg-[#121823] shadow-2xl py-1 animate-card-reveal"
        >
          {matches.map((suggestion, idx) => {
            const isHighlighted = idx === activeIdx;
            return (
              <li
                key={suggestion}
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(suggestion);
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`px-3 py-2 text-xs cursor-pointer transition-colors ${
                  isHighlighted
                    ? 'bg-[#38BDF8]/20 text-white'
                    : 'text-slate-200 hover:bg-white/[0.06]'
                }`}
              >
                {suggestion}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function HardwareGuard({
  onCopyText,
  onNotify,
  onActiveSectionChange,
}: HardwareGuardProps) {
  const [mode, setMode] = useState<'upgrade' | 'full'>('upgrade');
  const [osPreference, setOsPreference] = useState<string>('Unspecified');
  const [description, setDescription] = useState('');
  const [parts, setParts] = useState<BuildPartsForm>(EMPTY_PARTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HardwareCheckResult[]>(loadHardwareHistory);
  const [result, setResult] = useState<HardwareCheckResult | null>(null);
  const [currency, setCurrency] = useState('USD');
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [pricesResult, setPricesResult] = useState<HardwarePricesResult | null>(null);
  const [priceProgress, setPriceProgress] = useState<{done: number; total: number} | null>(null);
  const [priceElapsed, setPriceElapsed] = useState(0);
  const priceAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      priceAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!priceLoading) return;
    const startedAt = Date.now();
    setPriceElapsed(0);
    const id = window.setInterval(() => {
      setPriceElapsed((Date.now() - startedAt) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [priceLoading]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HARDWARE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  const filledPartsCount = Object.values(parts).filter((v) => v.trim().length > 0).length;

  const updatePart = (key: HardwarePartKey, val: string) => {
    setParts((prev) => ({...prev, [key]: val}));
    if (key === 'os' && osPreference === 'Unspecified') {
      const lower = val.toLowerCase();
      if (/dual boot/.test(lower)) setOsPreference('Dual Boot (Linux + Win)');
      else if (/ubuntu|fedora|arch|pop!_os|debian|mint|cachyos|bazzite|nixos|opensuse|linux/.test(lower)) {
        setOsPreference('Linux');
      } else if (/windows/.test(lower)) {
        setOsPreference('Windows 11');
      }
    }
  };

  const handleClear = () => {
    priceAbortRef.current?.abort();
    setDescription('');
    setParts(EMPTY_PARTS);
    setOsPreference('Unspecified');
    setResult(null);
    setError(null);
    setPricesResult(null);
    setPriceError(null);
    setPriceProgress(null);
    setPriceLoading(false);
  };

  const handleFetchPrices = async () => {
    if (filledPartsCount === 0) {
      setPriceError('Pick or type at least one PC component above to look up real prices.');
      return;
    }

    priceAbortRef.current?.abort();
    const controller = new AbortController();
    priceAbortRef.current = controller;

    setPriceLoading(true);
    setPriceError(null);
    setPricesResult(null);
    setPriceProgress({done: 0, total: filledPartsCount});
    onActiveSectionChange?.('prices');
    window.setTimeout(() => {
      document.getElementById('hw-section-prices')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);

    try {
      const res = await fetch('/api/hardware-prices', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({parts, currency, stream: true}),
        signal: controller.signal,
      });

      if (!res.ok) {
        let msg = 'Could not look up real prices right now.';
        try {
          const errData = await res.json();
          if (errData?.error) msg = String(errData.error);
        } catch {
          // keep fallback error
        }
        throw new Error(msg);
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/x-ndjson') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const {value, done} = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, {stream: true});
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;
            try {
              const evt = JSON.parse(trimmedLine) as Record<string, unknown>;
              const doneCount = Number(evt.completedCount) || 0;
              const totalCount = Number(evt.totalParts) || filledPartsCount;
              setPriceProgress({done: doneCount, total: totalCount});
              if (Array.isArray(evt.items) && evt.items.length > 0) {
                setPricesResult({
                  currency: String(evt.currency || currency),
                  items: evt.items as HardwarePricesResult['items'],
                  estimatedTotalLow: Number(evt.estimatedTotalLow) || 0,
                  estimatedTotalHigh: Number(evt.estimatedTotalHigh) || 0,
                  sources: Array.isArray(evt.sources)
                    ? (evt.sources as HardwarePricesResult['sources'])
                    : [],
                  checkedAt:
                    typeof evt.checkedAt === 'string' ? evt.checkedAt : new Date().toISOString(),
                });
              }
            } catch {
              // ignore malformed partial chunk
            }
          }
        }
      } else {
        const data = await res.json();
        setPricesResult(data as HardwarePricesResult);
      }

      if (!controller.signal.aborted && onNotify) {
        onNotify('Live component prices updated');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setPriceError(err instanceof Error ? err.message : 'Unable to fetch real prices right now.');
    } finally {
      if (priceAbortRef.current === controller) {
        setPriceLoading(false);
        setPriceProgress(null);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = description.trim();
    if (!trimmed && filledPartsCount === 0) {
      setError('Fill in at least one component section or add notes about your PC build.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/hardware-check', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          mode,
          osPreference,
          description: trimmed,
          parts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not analyze this PC build right now.');
      }

      const summaryInput =
        Object.entries(parts)
          .filter(([, v]) => v.trim())
          .map(([k, v]) => `${k.toUpperCase()}: ${v.trim()}`)
          .slice(0, 2)
          .join(' · ') ||
        trimmed.split(/\r?\n/)[0]?.slice(0, 120) ||
        'PC hardware check';

      const nextResult: HardwareCheckResult = {
        id: `hw-${Date.now()}`,
        mode,
        osPreference,
        summaryInput,
        verdict: data.verdict as HardwareVerdict,
        riskScore: Math.min(100, Math.max(0, Math.round(Number(data.riskScore) || 0))),
        components: (Array.isArray(data.components) ? data.components : []) as HardwareComponentCheck[],
        topRisks: Array.isArray(data.topRisks) ? data.topRisks.map(String) : [],
        companionUpgrades: Array.isArray(data.companionUpgrades)
          ? data.companionUpgrades.map(String)
          : [],
        checkedAt: new Date().toISOString(),
      };

      setResult(nextResult);
      setHistory((prev) => [nextResult, ...prev].slice(0, 12));
      if (onNotify) onNotify(`Hardware check complete — ${nextResult.verdict}`);
      if (onActiveSectionChange) onActiveSectionChange('report');
      window.setTimeout(() => {
        document.getElementById('hw-section-report')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run hardware check right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadHistory = (item: HardwareCheckResult) => {
    setResult(item);
    setMode(item.mode);
    setOsPreference(item.osPreference);
    setError(null);
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (result?.id === id) setResult(null);
  };

  const verdictStyle = result ? VERDICT_STYLE[result.verdict] ?? VERDICT_STYLE.WARNING : null;
  const scoreOffset = result ? 100 - result.riskScore : 100;

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          PC &amp; Linux/OS Hardware Guard
        </h1>
        <p className="text-sm text-slate-400">
          Simulate budget student builds, college computer lab upgrades, and Linux dual-boot setups
          across all 11 components. Every blank part is flagged with unique checks before you buy.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: All 11 Dedicated Component Sections */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-white/10 bg-[#121823] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="h-4 w-4 text-[#38BDF8] shrink-0" />
              <span className="text-xs font-semibold text-white truncate">
                All 11 Component Sections
              </span>
              <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums shrink-0">
                {filledPartsCount}/11
              </span>
            </div>
            {(description || filledPartsCount > 0 || result) && (
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[32px] px-2.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          <div className="p-4 space-y-5">
            {/* Student & Lab Build Presets */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-400 block">
                Student &amp; lab presets
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {BUILD_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setMode(preset.mode);
                      setOsPreference(preset.osPreference);
                      setParts({...preset.parts});
                      setDescription(preset.note);
                      setError(null);
                      if (onNotify) onNotify(`Loaded preset: ${preset.label}`);
                    }}
                    className="btn-press px-2.5 py-2 rounded-lg text-[11px] font-medium border border-white/10 bg-[#090C12] text-slate-300 hover:text-white hover:border-[#38BDF8]/50 text-left transition-colors leading-tight"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode Toggle */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090C12] border border-white/10">
              <button
                type="button"
                onClick={() => setMode('upgrade')}
                className={`btn-press min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'upgrade'
                    ? 'bg-[#1A2332] text-white border border-white/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Upgrade / Swap
              </button>
              <button
                type="button"
                onClick={() => setMode('full')}
                className={`btn-press min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'full'
                    ? 'bg-[#1A2332] text-white border border-white/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Full Build
              </button>
            </div>

            {/* OS Quick Filter */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-400 block">
                Target operating system
              </span>
              <div className="flex flex-wrap gap-1.5">
                {OS_OPTIONS.map((opt) => {
                  const active = osPreference === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setOsPreference(opt)}
                      className={`btn-press px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        active
                          ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#7DD3FC]'
                          : 'bg-[#090C12] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grouped Component Sections (All 11 Always Visible with Typeahead Suggestions) */}
            <div className="space-y-4">
              {PART_GROUPS.map((group) => (
                <div
                  key={group.title}
                  id={group.anchorId}
                  onFocus={() => onActiveSectionChange?.(group.id)}
                  className="scroll-mt-16 lg:scroll-mt-24 rounded-xl border border-white/[0.08] bg-[#0B0F17] p-3.5 space-y-3"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </div>
                  <div className="space-y-3">
                    {group.keys.map((key) => {
                      const field = PART_FIELDS.find((f) => f.key === key)!;
                      return (
                        <PartAutocompleteInput
                          key={field.key}
                          field={field}
                          value={parts[field.key]}
                          onChange={(val) => updatePart(field.key, val)}
                          suggestions={HARDWARE_SUGGESTIONS[field.key]}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Extra Notes */}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                Extra notes or current vs new swap (optional)
              </span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={
                  mode === 'upgrade'
                    ? 'e.g. Swapping old GTX 1660 Super to RTX 4070 Ti Super on current 550W PSU...'
                    : 'e.g. Used for 1440p gaming, CUDA AI workloads, and silent airflow...'
                }
                className="w-full p-3 rounded-xl bg-[#090C12] border border-white/10 text-xs leading-5 text-slate-100 placeholder:text-slate-600 focus:border-[#38BDF8] focus:outline-none resize-y"
              />
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-[#F87171]/35 bg-[#F87171]/[0.08] px-3.5 py-2.5 text-xs sm:text-sm text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] disabled:opacity-60 text-[#090C12] text-sm font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Auditing all 11 components...
                </>
              ) : (
                <>
                  Analyze build risk
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right: Strict Output Report Panel */}
        <section
          id="hw-section-report"
          className="scroll-mt-16 lg:scroll-mt-24 lg:col-span-7 lg:sticky lg:top-20 rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden min-h-[380px]"
        >
          {loading ? (
            <div className="p-8 sm:p-10 space-y-5 animate-fade-in">
              <div className="flex items-center justify-center gap-2.5 text-[#38BDF8]">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm font-semibold text-white">
                  Checking sockets, power, clearances & OS drivers...
                </span>
              </div>
              <div className="relative h-1.5 w-full max-w-xs mx-auto rounded-full bg-white/10 overflow-hidden">
                <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent animate-scan-sweep" />
              </div>
              <div className="space-y-2.5 max-w-lg mx-auto pt-2" aria-hidden="true">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-10 w-full rounded-xl bg-white/[0.04] border border-white/[0.06]"
                  />
                ))}
              </div>
            </div>
          ) : !result ? (
            <div className="p-8 sm:p-10 space-y-5">
              <div className="text-center space-y-2.5">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-[#38BDF8] mx-auto">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  11-point compatibility &amp; OS risk report appears here
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
                  Load a student or lab preset on the left, or type your own parts with live name
                  suggestions. Each report delivers a Verdict, 0–100 Risk Score, 11 distinct
                  component checks, Top 3 Risks, and Companion Upgrades.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-w-xl mx-auto">
                {PART_FIELDS.map((field) => {
                  const hasValue = parts[field.key].trim().length > 0;
                  return (
                    <div
                      key={field.key}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                        hasValue
                          ? 'border-[#34D399]/30 bg-[#34D399]/[0.06] text-white'
                          : 'border-white/[0.07] bg-[#0B0F17] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] text-slate-500 w-4 tabular-nums">
                          {field.index}.
                        </span>
                        <CategoryIcon index={field.index} />
                        <span className="truncate">{field.label}</span>
                      </div>
                      {hasValue && <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399] shrink-0" />}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div key={result.id} className="divide-y divide-white/10 animate-view-enter">
              {/* Verdict + Risk Score Header */}
              <div className="p-4 sm:p-5 bg-[#121823] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden="true">
                      <circle
                        cx="40"
                        cy="40"
                        r="33"
                        fill="none"
                        stroke="rgba(148,163,184,0.14)"
                        strokeWidth="7"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r="33"
                        fill="none"
                        stroke={verdictStyle?.stroke ?? '#FBBF24'}
                        strokeWidth="7"
                        strokeLinecap="round"
                        pathLength={100}
                        strokeDasharray="100"
                        strokeDashoffset={scoreOffset}
                        className="animate-rating-ring"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span
                        className={`font-mono text-xl font-bold leading-none tabular-nums ${
                          verdictStyle?.textClass ?? 'text-white'
                        }`}
                      >
                        {result.riskScore}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">risk</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Overall Verdict
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs sm:text-sm font-bold ${verdictStyle?.surfaceClass} ${verdictStyle?.borderClass} ${verdictStyle?.textClass}`}
                    >
                      {result.verdict}
                    </span>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      Risk Score: {result.riskScore}/100 · {result.osPreference}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onCopyText(formatMarkdownReport(result), 'Hardware risk report copied')
                  }
                  className="btn-press min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-lg border border-white/10 bg-[#090C12] hover:bg-white/5 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy report
                </button>
              </div>

              {/* 11-Component Breakdown */}
              <div className="p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-semibold text-white">
                  Component-by-Component Breakdown ({result.components.length}/11)
                </h2>
                <div className="divide-y divide-white/[0.07] rounded-xl border border-white/10 bg-[#0B0F17] overflow-hidden">
                  {result.components.map((comp, idx) => {
                    const sm = STATUS_META[comp.status] ?? STATUS_META.UNKNOWN;
                    return (
                      <div
                        key={`${result.id}-${comp.index}`}
                        className={`p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-start gap-2.5 animate-card-reveal ${
                          idx < 4 ? `animate-stagger-${idx + 1}` : ''
                        }`}
                      >
                        <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:w-56 shrink-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[11px] text-slate-500 w-4 tabular-nums">
                              {comp.index}.
                            </span>
                            <CategoryIcon index={comp.index} />
                            <span className="text-xs font-semibold text-slate-100 leading-snug">
                              {comp.category}
                            </span>
                          </div>
                          <span
                            className={`sm:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${sm.bgClass} ${sm.borderClass} ${sm.textClass}`}
                          >
                            <StatusGlyph status={comp.status} />
                            {comp.status}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0 flex items-start justify-between gap-3">
                          <p className="text-xs text-slate-300 leading-relaxed">{comp.detail}</p>
                          <span
                            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${sm.bgClass} ${sm.borderClass} ${sm.textClass}`}
                          >
                            <StatusGlyph status={comp.status} />
                            {comp.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top 3 Risks + Companion Upgrades */}
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
                <div className="p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-[#F87171] shrink-0" />
                    Top 3 Risks Before Buying/Installing
                  </h3>
                  <ul className="space-y-2">
                    {result.topRisks.map((risk, idx) => (
                      <li
                        key={`risk-${idx}`}
                        className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed"
                      >
                        <span className="font-mono text-[11px] font-bold text-[#F87171] mt-0.5 shrink-0 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#34D399] shrink-0" />
                    Recommended Companion Upgrades
                  </h3>
                  <ul className="space-y-2">
                    {result.companionUpgrades.length > 0 ? (
                      result.companionUpgrades.map((upg, idx) => (
                        <li
                          key={`upg-${idx}`}
                          className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] mt-1.5 shrink-0" />
                          <span>{upg}</span>
                        </li>
                      ))
                    ) : (
                      <li className="text-xs text-slate-400">
                        None required — this build looks balanced and safe.
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Real Market Price Section */}
      <section
        id="hw-section-prices"
        onFocus={() => onActiveSectionChange?.('prices')}
        className="scroll-mt-16 lg:scroll-mt-24 rounded-2xl border border-white/10 bg-[#0F141D] overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-white/10 bg-[#121823] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-base font-semibold text-white flex flex-wrap items-center gap-2">
              <DollarSign className="h-4 w-4 text-[#34D399] shrink-0" />
              <span>Component Real Market Prices</span>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md border border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]">
                Beta
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Beta · Looks up live retail price ranges for your {filledPartsCount}{' '}
              {filledPartsCount === 1 ? 'selected part' : 'selected parts'} using web search — verify
              final prices with local retailers.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="hw-currency-select">
              Currency
            </label>
            <select
              id="hw-currency-select"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-[#090C12] border border-white/10 text-xs font-medium text-slate-100 focus:border-[#38BDF8] focus:outline-none"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleFetchPrices}
              disabled={priceLoading}
              className="btn-press min-h-[40px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#34D399] hover:bg-[#6EE7B7] disabled:opacity-60 text-[#090C12] text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {priceLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking prices...
                </>
              ) : (
                <>
                  <DollarSign className="h-3.5 w-3.5" />
                  Check real prices
                </>
              )}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {priceError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F87171]/35 bg-[#F87171]/[0.08] px-3.5 py-2.5 text-xs sm:text-sm text-[#FCA5A5]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{priceError}</span>
            </div>
          )}

          {priceLoading && (
            <div className="rounded-xl border border-[#34D399]/25 bg-[#34D399]/[0.05] px-4 py-3 space-y-2.5 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-white font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#34D399] shrink-0" />
                  <span>
                    Searching {currency} prices in parallel
                    {priceProgress ? ` (${priceProgress.done}/${priceProgress.total} ready)` : '...'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#34D399] tabular-nums">
                  {priceElapsed.toFixed(1)}s
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                {priceProgress && priceProgress.total > 0 && priceProgress.done > 0 ? (
                  <div
                    className="h-full rounded-full bg-[#34D399] transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((priceProgress.done / priceProgress.total) * 100))}%`,
                    }}
                  />
                ) : (
                  <div className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#34D399] to-transparent animate-scan-sweep" />
                )}
              </div>
            </div>
          )}

          {!pricesResult && !priceLoading ? (
            <div className="py-8 text-center space-y-1.5">
              <p className="text-xs sm:text-sm text-slate-300 font-medium">
                No prices checked yet
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Fill in the component sections above and tap{' '}
                <span className="text-white font-medium">Check real prices</span> to stream live
                street prices in parallel with instant caching and source links.
              </p>
            </div>
          ) : pricesResult ? (
            <div className="space-y-4 animate-view-enter">
              <div className="rounded-xl border border-white/10 bg-[#0B0F17] divide-y divide-white/[0.07] overflow-hidden">
                {pricesResult.items.map((item, idx) => (
                  <div
                    key={`${item.category}-${idx}`}
                    className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono text-[11px] font-semibold text-[#38BDF8]">
                          {item.category}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-white truncate">{item.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.retailer}
                        {item.note ? ` · ${item.note}` : ''}
                      </div>
                    </div>

                    <div className="font-mono text-sm font-semibold text-[#34D399] tabular-nums whitespace-nowrap shrink-0">
                      {item.lowPrice === 0 && (item.highPrice === 0 || item.highPrice === null)
                        ? 'Free (Open Source)'
                        : item.priceText}
                    </div>
                  </div>
                ))}

                {/* Total Row */}
                <div className="p-4 bg-[#121823] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">Estimated Build Total</div>
                    <div className="text-[11px] text-slate-400">
                      Sum of listed parts in {pricesResult.currency} · Prices vary by region & stock
                    </div>
                  </div>
                  <div className="font-mono text-lg font-bold text-white tabular-nums">
                    {pricesResult.estimatedTotalLow === pricesResult.estimatedTotalHigh
                      ? formatMoney(pricesResult.estimatedTotalLow, pricesResult.currency)
                      : `${formatMoney(
                          pricesResult.estimatedTotalLow,
                          pricesResult.currency,
                        )} – ${formatMoney(pricesResult.estimatedTotalHigh, pricesResult.currency)}`}
                  </div>
                </div>
              </div>

              {pricesResult.sources.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Price sources
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {pricesResult.sources.map((src) => {
                      const href = safeSourceHref(src.url);
                      if (!href) return null;
                      return (
                        <a
                          key={href}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#0B0F17] hover:bg-white/5 text-[11px] text-slate-300 hover:text-white transition-colors max-w-[260px]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-slate-500" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* Recent Hardware Checks */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-300">Recent hardware checks</h2>
          <div className="rounded-2xl border border-white/10 bg-[#0F141D] divide-y divide-white/[0.06] overflow-hidden">
            {history.map((item) => {
              const vs = VERDICT_STYLE[item.verdict] ?? VERDICT_STYLE.WARNING;
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadHistory(item)}
                    className="flex-1 min-w-0 text-left space-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-semibold ${vs.textClass}`}>{item.verdict}</span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        Risk {item.riskScore}/100
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400">{item.osPreference}</span>
                      <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="hidden sm:inline text-slate-500 tabular-nums">
                        {formatRelativeTime(item.checkedAt)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 truncate">{item.summaryInput}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteHistory(item.id)}
                    aria-label="Delete hardware check"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#F87171] hover:bg-[#F87171]/10 transition-colors shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
