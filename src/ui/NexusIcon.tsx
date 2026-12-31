import type { SVGProps } from 'react';
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: string }) {
  const paths: Record<string, string> = {
    orbit:
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3v2m9 7h-2M12 21v-2M3 12h2',
    controls: 'M4 4h16v16H4zM8 12l3 3 5-6',
    readiness: 'M4 18h16M7 14V9m5 5V5m5 9v-7',
    crosswalk: 'M4 7h6m4 0h6M4 17h6m4 0h6M10 7l4 10m0-10-4 10',
    evidence: 'M4 6h6l2 2h8v12H4zM8 13h8m-8 3h5',
    risk: 'M12 3 2.8 20h18.4L12 3zM12 9v5m0 3v.5',
    calendar: 'M4 6h16v14H4zM8 3v5m8-5v5M4 10h16',
    audit: 'M7 4h10v3h3v13H4V7h3zM9 11h6m-6 4h6',
    activity: 'M3 12h4l3-7 4 14 3-7h4',
    report: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M16 16l4 4',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    external: 'M7 17 17 7M8 7h9v9',
    chevron: 'm9 6 6 6-6 6',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    expand: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    collapse: 'M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1',
    play: 'm8 5 12 7-12 7z',
    pause: 'M9 5v14m6-14v14',
    close: 'M6 6l12 12M18 6 6 18',
    link: 'M10 8 8 6a4 4 0 0 0-6 6l4 4a4 4 0 0 0 6 0l1-1m-2-6 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0l-1-1M8 16l8-8',
    check: 'm5 12 4 4L19 6',
    refresh: 'M20 8a8 8 0 1 0 .2 7M20 4v4h-4',
    user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21v-3a8 8 0 0 1 16 0v3',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4v5l4 2',
  };
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name] ?? paths.orbit} />
    </svg>
  );
}
