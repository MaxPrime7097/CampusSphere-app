import React, { useState, useRef, useEffect } from 'react';
import { Globe, CaretDown as ChevronDown, Check } from "@phosphor-icons/react";
import { useLanguage } from '../hooks/useLanguage.ts';

export interface LanguageSwitcherProps {
  variant?: 'dropdown' | 'toggle' | 'minimal';
  theme?: 'auto' | 'dark';
  className?: string;
  showIcon?: boolean;
  showLabel?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'dropdown',
  theme = 'auto',
  className = '',
  showIcon = true,
  showLabel = true,
}) => {
  const { currentLanguage, changeLanguage, supportedLanguages } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeOption =
    supportedLanguages.find((lang) => lang.code === currentLanguage) || supportedLanguages[0];

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const isForcedDark = theme === 'dark';

  // Variant 1: Toggle pastilles (FR | EN) — épuré et ultra-rapide
  if (variant === 'toggle') {
    const containerTheme = isForcedDark
      ? 'border-zinc-800 bg-zinc-900/70'
      : 'border-zinc-200 bg-zinc-100/90 dark:border-zinc-800 dark:bg-zinc-900/70';

    return (
      <div
        className={`inline-flex items-center p-0.5 rounded-lg border backdrop-blur-sm ${containerTheme} ${className}`}
        role="group"
        aria-label="Language selector"
      >
        {supportedLanguages.map((lang) => {
          const isActive = lang.code === currentLanguage;
          const activeClasses = isForcedDark
            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30 shadow-xs'
            : 'bg-white text-zinc-950 border-zinc-300 shadow-xs dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30';
          const inactiveClasses = isForcedDark
            ? 'text-zinc-400 hover:text-white hover:bg-white/5 border-transparent'
            : 'text-zinc-600 hover:text-zinc-950 hover:bg-black/5 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/5 border-transparent';

          return (
            <button
              key={lang.code}
              type="button"
              aria-pressed={isActive}
              onClick={() => changeLanguage(lang.code)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all ${
                isActive ? activeClasses : inactiveClasses
              }`}
            >
              {lang.code.toUpperCase()}
            </button>
          );
        })}
      </div>
    );
  }

  // Variant 2: Minimal bouton switch
  if (variant === 'minimal') {
    const minimalTheme = isForcedDark
      ? 'text-zinc-300 hover:text-white hover:bg-white/5 border border-transparent hover:border-zinc-800'
      : 'text-zinc-700 hover:text-zinc-950 hover:bg-black/5 border border-transparent hover:border-zinc-200 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/5 dark:hover:border-zinc-800';

    return (
      <button
        type="button"
        onClick={() => {
          const currentIndex = supportedLanguages.findIndex((l) => l.code === currentLanguage);
          const nextIndex = (currentIndex + 1) % supportedLanguages.length;
          changeLanguage(supportedLanguages[nextIndex].code);
        }}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${minimalTheme} ${className}`}
        title={`Changer de langue (actuel : ${activeOption.label})`}
        aria-label={`Changer de langue (actuel : ${activeOption.label})`}
      >
        {showIcon && <Globe className="w-3.5 h-3.5 opacity-70" />}
        <span className="font-semibold uppercase">{activeOption.code}</span>
      </button>
    );
  }

  // Variant 3: Default Dropdown élégant
  const triggerTheme = isForcedDark
    ? 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 focus:ring-emerald-500/40'
    : 'border-zinc-200 hover:border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 focus:ring-zinc-400/50 dark:border-zinc-800 dark:hover:border-zinc-700 dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-zinc-200 dark:focus:ring-emerald-500/40';
  const menuTheme = isForcedDark
    ? 'border-zinc-800 bg-[#161618]'
    : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#161618]';
  const menuHeaderTheme = isForcedDark
    ? 'border-zinc-800 text-zinc-400'
    : 'border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400';

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-1 shadow-xs ${triggerTheme}`}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        {showIcon && <Globe className="w-3.5 h-3.5 opacity-70" />}
        {showLabel ? (
          <span>{activeOption.label}</span>
        ) : (
          <span className="font-semibold uppercase">{activeOption.code}</span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute right-0 mt-1.5 w-36 rounded-xl border shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100 ${menuTheme}`}
          role="menu"
        >
          <div className={`px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider border-b ${menuHeaderTheme}`}>
            Langue / Language
          </div>
          {supportedLanguages.map((lang) => {
            const isSelected = lang.code === currentLanguage;
            const itemClasses = isSelected
              ? isForcedDark
                ? 'bg-emerald-500/10 text-emerald-400 font-semibold'
                : 'bg-zinc-100 text-zinc-950 font-semibold dark:bg-emerald-500/10 dark:text-emerald-400'
              : isForcedDark
                ? 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800/80 dark:hover:text-white';
            const checkTheme = isForcedDark ? 'text-emerald-400' : 'text-zinc-900 dark:text-emerald-400';

            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  changeLanguage(lang.code);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${itemClasses}`}
                role="menuitem"
              >
                <span>{lang.nativeName}</span>
                {isSelected && (
                  <Check className={`w-3.5 h-3.5 ${checkTheme}`} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
