import {Check, ShieldCheck, X} from 'lucide-react';

interface TermsModalProps {
  open: boolean;
  accepted: boolean;
  onClose: () => void;
  onAccept: () => void;
}

const TERMS_SECTIONS: Array<{title: string; body: string}> = [
  {
    title: '1. Advisory Purpose Only — DiffGuard Can Give Wrong Answers',
    body: 'DiffGuard provides automated code-diff risk checks, snippet ratings and fixes, 11-point PC & Linux/Windows compatibility reports, and beta retail price estimates. DiffGuard can make mistakes and give wrong, incomplete, or outdated answers—including missed bugs, false warnings, broken fixes, incorrect hardware/OS advice, or inaccurate prices. Always verify manufacturer spec sheets, physical clearances, power requirements, driver docs, and human code reviews before buying hardware, updating lab machines, or merging code.',
  },
  {
    title: '2. Acceptable Use',
    body: 'Do not paste private credentials or confidential data without permission, attempt to bypass GitHub ownership verification, or abuse rate-limited endpoints. Do not present advisory verdicts as certified engineering or electrical safety guarantees.',
  },
  {
    title: '3. Windows (.exe) & Android (.apk) Installers',
    body: 'Official installers (DiffGuard-Setup.exe and DiffGuard.apk) are built via GitHub Actions and distributed only on this repository’s GitHub Releases page. Installing either package requires accepting these Terms & Conditions. Unsigned hackathon builds may trigger a standard OS "Unknown Publisher" notice.',
  },
  {
    title: '4. Privacy & Local Storage',
    body: 'History, theme preference, tutorial completion, and Terms acceptance are stored locally in your browser/device storage. API keys remain strictly server-side and are never bundled into .exe or .apk files.',
  },
  {
    title: '5. No Warranty & Limitation of Liability',
    body: 'DiffGuard is provided "AS IS" without warranties of any kind. Project authors and contributors are not liable for hardware damage, data loss, overheating, failed builds, security incidents, or inaccurate retail prices resulting from reliance on DiffGuard outputs.',
  },
];

export function TermsModal({open, accepted, onClose, onAccept}: TermsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] rounded-2xl border border-white/10 bg-[#0F141D] shadow-2xl flex flex-col overflow-hidden animate-card-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/10 bg-[#121823] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 text-[#38BDF8] shrink-0" />
            <div className="min-w-0">
              <h2 id="terms-modal-title" className="text-base font-bold text-white truncate">
                Terms &amp; Conditions
              </h2>
              <p className="text-[11px] text-slate-400">
                Applies to Web, Windows Setup.exe &amp; Android APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms and Conditions"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {TERMS_SECTIONS.map((sec) => (
            <div key={sec.title} className="space-y-1">
              <h3 className="text-xs font-semibold text-white">{sec.title}</h3>
              <p className="text-xs leading-relaxed text-slate-400">{sec.body}</p>
            </div>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#0B0F17] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            {accepted ? (
              <span className="inline-flex items-center gap-1.5 text-[#34D399] font-medium">
                <Check className="h-3.5 w-3.5" />
                Accepted on this device
              </span>
            ) : (
              'Please review and accept before using installers'
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-press min-h-[38px] px-3.5 rounded-lg border border-white/10 bg-[#0F141D] hover:bg-[#1A2332] text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              onClick={onAccept}
              className="btn-press min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#090C12] text-xs font-semibold transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
              {accepted ? 'Accepted' : 'I Agree & Accept'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
