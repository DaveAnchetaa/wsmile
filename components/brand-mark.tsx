import { cn } from "@/lib/utils"

type BrandMarkProps = {
  className?: string
}

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      className={cn("shrink-0", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="64" height="64" rx="18" fill="#681D35" />
      <path
        d="M32 14.5c-5.1-4.1-13.7-3.2-17.1 3.4-4.1 7.9.4 19 3.8 27.1 2.2 5.3 5.7 5.4 7.5.4l2.7-7.2c1-2.7 3.2-2.7 4.2 0l2.7 7.2c1.8 5 5.3 4.9 7.5-.4 3.4-8.1 7.9-19.2 3.8-27.1-3.4-6.6-12-7.5-17.1-3.4Z"
        fill="#FFF9F6"
      />
      <path
        d="M22.5 33.8c2.7 3.3 5.9 4.8 9.5 4.8s6.8-1.5 9.5-4.8"
        stroke="#8C344C"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path d="m45.4 11.5 1.1 3.1 3.1 1.1-3.1 1.1-1.1 3.1-1.1-3.1-3.1-1.1 3.1-1.1 1.1-3.1Z" fill="#D9B77C" />
    </svg>
  )
}
