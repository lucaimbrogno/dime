"use client";

import { getMemberAvatarClass, getMemberInitial } from "@/lib/ui";

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string | null;
  isCurrentUser?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  xs: "w-5 h-5 text-[10px]",
  sm: "w-6 h-6 text-[11px]",
  md: "w-8 h-8 text-xs",
  lg: "w-14 h-14 text-lg",
};

export function MemberAvatar({
  name,
  avatarUrl,
  isCurrentUser,
  size = "sm",
}: MemberAvatarProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClass} rounded-full object-cover shrink-0 ring-1 ring-black/5 dark:ring-white/10`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} rounded-full font-bold inline-flex items-center justify-center shrink-0 ${getMemberAvatarClass(name, isCurrentUser)}`}
    >
      {getMemberInitial(name)}
    </span>
  );
}
