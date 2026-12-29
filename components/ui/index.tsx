// shadcn/ui-style primitives (copied pattern, not the CLI: the registry is
// an external service). Styled with the design tokens of app/globals.css
// (product redesign 2026-12-20): rounded-lg controls, rounded-2xl cards,
// one focus ring, soft tinted badges.
import * as React from "react";
import Link from "@/components/Link";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-esn text-white shadow-sm hover:bg-esn-dark",
        /** A quieter action next to a primary one: tinted, no border. */
        secondary: "bg-esn/[0.07] text-esn hover:bg-esn/[0.12]",
        outline: "border border-gray-300 bg-white text-gray-800 shadow-sm hover:border-gray-400 hover:bg-gray-50",
        ghost: "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
        destructive: "bg-red-600 text-white hover:bg-red-700",
        success: "bg-emerald-700 text-white hover:bg-emerald-800",
        link: "text-esn underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-[13px]",
        lg: "h-11 px-5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export function Button({
  className,
  variant,
  size,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-gray-200 bg-white shadow-card", className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-wrap items-center gap-2 px-5 pt-5 pb-3", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-base font-semibold text-gray-900 mr-auto", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...props} />;
}

// One badge style: a soft tint with a hairline ring of the same hue (no mix of bordered and borderless).
const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", {
  variants: {
    tone: {
      gray: "bg-gray-100 text-gray-700 ring-gray-500/10",
      blue: "bg-esn/[0.07] text-esn ring-esn/15",
      green: "bg-success-soft text-emerald-800 ring-emerald-600/20",
      amber: "bg-warning-soft text-amber-800 ring-amber-600/20",
      red: "bg-red-50 text-red-700 ring-red-600/15",
      purple: "bg-fuchsia-50 text-fuchsia-800 ring-fuchsia-600/15",
    },
  },
  defaultVariants: { tone: "gray" },
});

export function Badge({ className, tone, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

const field =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-[border-color,box-shadow] placeholder:text-gray-400 hover:border-gray-400 focus:border-esn-secondary focus:outline-none focus:ring-4 focus:ring-ring/15 disabled:bg-gray-50 disabled:text-gray-500 aria-[invalid=true]:border-red-500";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref
) {
  return <input ref={ref} className={cn(field, className)} {...props} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(field, "min-h-20", className)} {...props} />;
  }
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...props },
  ref
) {
  return <select ref={ref} className={cn(field, "pr-8", className)} {...props} />;
});

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("block text-sm font-semibold text-gray-800 mb-1.5", className)} {...props} />;
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function Alert({ tone = "info", className, ...props }: React.HTMLAttributes<HTMLDivElement> & { tone?: "info" | "error" | "warning" | "success" }) {
  const tones = {
    info: "border-esn/20 bg-esn/5 text-esn-dark",
    error: "border-red-200 bg-red-50 text-red-700",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    success: "border-emerald-200 bg-success-soft text-emerald-800",
  };
  return <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border px-3.5 py-2.5 text-sm", tones[tone], className)} {...props} />;
}

/** The page's title row: a 28–30 px title, one line of context, the page's actions on the right. */
export function PageHeader({ title, description, children }: { title: string; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-x-4 gap-y-3 sm:mb-8">
      <div className="mr-auto min-w-0">
        <h1 className="break-words text-[1.75rem] font-bold leading-tight tracking-tight text-gray-900 sm:text-[1.875rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-gray-500">{description}</p>}
      </div>
      {/* Never wider than the page: in Safari a long month list pushed it aside on phones (2026-12-26). */}
      {children && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/**
 * Nothing to show: a short sentence, or with `title` a centred block with an
 * icon, a line of explanation and the action that helps.
 */
export function EmptyState({ children, title, icon: Icon, action, className }: { children?: React.ReactNode; title?: string; icon?: React.ComponentType<{ className?: string }>; action?: React.ReactNode; className?: string }) {
  if (!title && !Icon && !action) return <p className={cn("py-6 text-center text-sm text-gray-500", className)}>{children}</p>;
  return (
    <div className={cn("flex flex-col items-center px-4 py-10 text-center", className)}>
      {Icon && (
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-esn/[0.06] text-esn" aria-hidden="true">
          <Icon className="h-5 w-5" />
        </span>
      )}
      {title && <p className="font-semibold text-gray-900">{title}</p>}
      {children && <p className="mt-1 max-w-md text-sm text-gray-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const STAT_TONE = {
  blue: "bg-esn/[0.07] text-esn",
  orange: "bg-warning-soft text-[#B4610E]",
  green: "bg-success-soft text-emerald-700",
  magenta: "bg-fuchsia-50 text-fuchsia-700",
} as const;

/**
 * A figure with its label (Home's overview, Expenses): an icon in a tinted
 * square, the number large, a line of context. With `href` the whole card is
 * a link and lifts on hover.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "blue",
  href,
  testId,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof STAT_TONE;
  href?: string;
  testId?: string;
  className?: string;
}) {
  // Phones: three small tiles in a row (icon above the number, no hint), so the priorities stay near the top.
  const body = (
    <>
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 sm:rounded-xl", STAT_TONE[tone])} aria-hidden="true">
        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="order-2 block text-xs font-medium leading-snug text-gray-500 sm:order-1 sm:text-[13px]">{label}</span>
        <span className="order-1 block text-xl font-bold leading-tight tabular-nums tracking-tight text-gray-900 sm:order-2 sm:text-2xl">{value}</span>
        {hint && <span className="order-3 hidden truncate text-xs text-gray-500 sm:block">{hint}</span>}
      </span>
    </>
  );
  const box = "flex min-w-0 flex-col items-start gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-card sm:flex-row sm:items-center sm:gap-3.5 sm:p-5";
  return href ? (
    <Link
      href={href}
      className={cn(box, "transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
      data-testid={testId}
    >
      {body}
    </Link>
  ) : (
    <div className={cn(box, className)} data-testid={testId}>
      {body}
    </div>
  );
}
