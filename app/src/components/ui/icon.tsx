import type { SVGProps } from "react";

/** Line icons adapted from the BroncoPickup-UI.html symbol set. Decorative by default. */
const paths = {
  ball: (
    <>
      <circle cx="12" cy="12" r="8.5" strokeWidth="1.8" />
      <path d="M5.7 6.2c3 2.2 5.7 6.1 6.4 11.8M18.4 5.8c-3.1 2.6-5.6 6.5-6.6 12.2M3.6 12.2c4.1-1.6 12.4-1.5 16.8.1" strokeWidth="1.5" />
    </>
  ),
  home: (
    <>
      {/* Symmetric about x=12; the walls meet the roof line (y=8.7 at x=6 and x=18). The UI reference's
          version had the left wall inset under the eave and the right wall flush with it. */}
      <path d="m3 11 9-7 9 7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 8.7V20h12V8.7" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M10 20v-5.5h4V20" strokeWidth="1.8" strokeLinejoin="round" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" strokeWidth="1.8" />
      <path d="M8 3v4m8-4v4M3 10h18" strokeWidth="1.8" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" strokeWidth="2" strokeLinecap="round" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" strokeWidth="1.8" />
      <path d="M4.5 21c.8-4.3 3.3-6.4 7.5-6.4s6.7 2.1 7.5 6.4" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" strokeWidth="1.8" />
      <path d="m16 16 5 5" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  filter: <path d="M4 6h16M7 12h10m-7 6h4" strokeWidth="1.8" strokeLinecap="round" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" strokeWidth="1.8" />
      <path d="M12 7v5l3.5 2" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5.3-8 11-8 11S4 15.3 4 10a8 8 0 1 1 16 0Z" strokeWidth="1.8" />
      <circle cx="12" cy="10" r="2.5" strokeWidth="1.8" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="9" r="3" strokeWidth="1.7" />
      <path d="M3.5 19c.5-3.4 2.3-5 5.5-5s5 1.6 5.5 5M15 6.5a3 3 0 0 1 0 5.8M16 14c2.7.2 4.2 1.9 4.5 5" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  arrow: <path d="M5 12h14m-5-5 5 5-5 5" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  back: <path d="M19 12H5m5-5-5 5 5 5" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />,
  message: (
    <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Z" strokeWidth="1.8" strokeLinejoin="round" />
  ),
  check: <path d="m5 12 4.5 4.5L19 7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  flag: <path d="M5 21V4m0 1h11l-2 4 2 4H5" strokeWidth="1.8" strokeLinejoin="round" />,
  x: <path d="m6 6 12 12M18 6 6 18" strokeWidth="1.9" strokeLinecap="round" />,
  edit: (
    <>
      <path d="m4 16-.7 4.7L8 20l11-11-4-4L4 16Z" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="m13.5 6.5 4 4" strokeWidth="1.8" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" strokeWidth="1.8" />
      <path d="M12 11v6M12 7.5v.5" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2.5 20h19L12 3Z" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 10v4.5M12 17.2v.3" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
} as const;

export type IconName = keyof typeof paths;

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
  /** Provide only when the icon conveys meaning not present in nearby text. */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      className={["shrink-0", className].filter(Boolean).join(" ")}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
