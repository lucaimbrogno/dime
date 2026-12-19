import { useId } from "react";

interface DimeLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "w-8 h-8 rounded-[9px]",
  md: "w-9 h-9 rounded-xl",
  lg: "w-12 h-12 rounded-2xl",
};

export function DimeLogo({ size = "md", className = "" }: DimeLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `dime-bg-${uid}`;
  const mintId = `dime-mint-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 144 144"
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10 ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#064e3b" />
        </linearGradient>
        <linearGradient id={mintId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      <rect width="144" height="144" fill={`url(#${bgId})`} />
      <rect x="36" y="32" width="22" height="80" rx="11" fill="#ffffff" />
      <path
        d="M 68 32 L 75 32 A 40 40 0 0 1 75 112 L 68 112 L 68 90 L 75 90 A 18 18 0 0 0 75 54 L 68 54 Z"
        fill={`url(#${mintId})`}
      />
    </svg>
  );
}
