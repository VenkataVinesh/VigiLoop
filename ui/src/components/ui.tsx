/**
 * TCS design-system primitives, ported from "TCS Design System.zip" (components/*.jsx)
 * to Tailwind classes. Icons: lucide-react (the design system's flagged stand-in for
 * the official TCS icon set), bundled locally so the demo works offline.
 */
import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------------------------------------------------------------- Button

type ButtonVariant = "primary" | "brand" | "secondary" | "ghost";
type ButtonSize = "md" | "lg";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-dark-blue text-white hover:bg-dark-blue-hover",
  brand: "bg-tcs-yellow text-grey-900 hover:bg-tcs-yellow-hover",
  secondary: "bg-white text-dark-blue border border-dark-blue hover:bg-bluegrey-1",
  ghost: "bg-transparent text-dark-blue hover:bg-bluegrey-1",
};
const buttonSizes: Record<ButtonSize, string> = {
  md: "min-h-11 px-5 text-base",
  lg: "min-h-13 px-7 text-lg",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-tcs-md font-bold leading-tight transition-colors duration-200",
    "active:translate-y-px disabled:cursor-not-allowed disabled:bg-grey-200 disabled:text-grey-500 disabled:border-transparent",
    buttonVariants[variant],
    buttonSizes[size],
    extra,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
}) {
  return (
    <button className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon aria-hidden className="size-5 shrink-0" strokeWidth={2} />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Card

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-tcs-lg border border-grey-200 bg-white p-6 shadow-tcs-sm", className)} {...rest}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- Badge

export type Tone = "neutral" | "blue" | "yellow" | "green" | "orange" | "red";

const badgeTones: Record<Tone, string> = {
  neutral: "bg-grey-100 text-grey-800",
  blue: "bg-bluegrey-1 text-dark-blue",
  yellow: "bg-tcs-yellow text-grey-900",
  green: "bg-success-bg text-dark-green",
  orange: "bg-warning-bg text-orange-text",
  red: "bg-danger-bg text-red",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold leading-none tracking-wide",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------- IconCircle (TCS brand pattern)

export function IconCircle({
  icon: Icon,
  size = "md",
  className,
}: {
  icon: LucideIcon;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { sm: "size-9", md: "size-12", lg: "size-16" }[size];
  const inner = { sm: "size-5", md: "size-6", lg: "size-8" }[size];
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center rounded-full", dims, className ?? "bg-tcs-yellow text-grey-900")}>
      <Icon aria-hidden className={inner} strokeWidth={1.75} />
    </span>
  );
}

// ---------------------------------------------------------------- Notice (design system "Alert")

const noticeTones = {
  info: "bg-info-bg border-dark-blue",
  warning: "bg-warning-bg border-orange",
  danger: "bg-danger-bg border-red",
  success: "bg-success-bg border-dark-green",
} as const;

export function Notice({
  tone = "info",
  icon: Icon,
  title,
  children,
  className,
}: {
  tone?: keyof typeof noticeTones;
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" className={cx("flex gap-3 rounded-tcs-md border-l-4 px-4 py-3.5", noticeTones[tone], className)}>
      {Icon && <Icon aria-hidden className="mt-0.5 size-5 shrink-0" strokeWidth={2} />}
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="text-[0.95rem]">{children}</div>}
      </div>
    </div>
  );
}

export { cx };
