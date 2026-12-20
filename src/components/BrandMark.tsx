import {useState} from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  fullPoster?: boolean;
}

const LOGO_PATH = '/assets/aistudio/Gemini_Generated_Image_520170f820644c32_41c5751e.jpeg';

export function BrandMark({size = 'sm', showWordmark = false, fullPoster = false}: BrandMarkProps) {
  const [failed, setFailed] = useState(false);

  const dimension =
    size === 'lg' ? 'h-24 w-24 rounded-2xl' : size === 'md' ? 'h-9 w-9 rounded-lg' : 'h-7 w-7 rounded-md';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`relative overflow-hidden bg-[#090C12] ring-1 ring-white/10 shrink-0 flex items-center justify-center ${
          fullPoster ? 'h-32 w-32 rounded-2xl' : dimension
        }`}
      >
        {!failed ? (
          <img
            src={LOGO_PATH}
            alt="DiffGuard logo"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={
              fullPoster
                ? 'h-full w-full object-cover object-center scale-[1.12]'
                : 'h-full w-full object-cover object-center scale-[1.35]'
            }
          />
        ) : (
          <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
            <polygon
              points="16,3 28,10 28,22 16,29 4,22 4,10"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.2"
            />
            <path d="M10 16h6M13 13v6" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M18.5 16h4.5" stroke="#F87171" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        )}
      </span>
      {showWordmark && (
        <span className="font-display text-[17px] font-bold tracking-tight text-white">
          DiffGuard
        </span>
      )}
    </span>
  );
}
