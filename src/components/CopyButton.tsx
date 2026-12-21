import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  text: string;
  label: string;
  copiedLabel?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  onCopied?: (label: string) => void;
  className?: string;
}

export function CopyButton({
  text,
  label,
  copiedLabel = 'Copied!',
  variant = 'secondary',
  size = 'sm',
  onCopied,
  className = '',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for restricted clipboard contexts
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    onCopied?.(label);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50';
  const sizes = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm';
  const variants = copied
    ? 'bg-emerald-600 text-white border border-emerald-600'
    : variant === 'primary'
      ? 'bg-sky-600 hover:bg-sky-700 text-white border border-sky-600'
      : variant === 'ghost'
        ? 'bg-transparent hover:bg-slate-100 text-slate-700 border border-transparent'
        : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300';

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${base} ${sizes} ${variants} ${className}`}
      aria-label={copied ? copiedLabel : label}
    >
      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}
