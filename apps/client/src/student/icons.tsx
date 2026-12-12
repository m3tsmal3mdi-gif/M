import Svg, { Circle, Path } from "react-native-svg";

import { colors, size } from "../theme/tokens";

/**
 * Line icons of the student interface, drawn from the supervisor's design file for the student
 * portal (docs/design/student-reference/), and of the teacher, supervisor and owner pages from
 * theirs (docs/design/*-reference/). Decorative: every icon sits beside its written label.
 */
export type IconName =
  | "quran"
  | "sunnah"
  | "tasks"
  | "calendar"
  | "attend"
  | "exams"
  | "bell"
  | "user"
  | "chevron"
  | "check"
  | "users"
  | "book"
  | "shield"
  | "chart"
  | "grid"
  | "megaphone"
  | "gear"
  | "layers"
  | "empty"
  | "menu"
  | "logout";

export function Icon({
  name,
  color = colors.primary,
  dimension = size.icon,
}: {
  name: IconName;
  color?: string;
  dimension?: number;
}) {
  const line = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg width={dimension} height={dimension} viewBox="0 0 24 24" aria-hidden>
      {name === "menu" ? (
        <Path {...line} strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
      ) : name === "logout" ? (
        <>
          <Path
            {...line}
            d="M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2"
          />
          <Path {...line} d="M10 12h10M17 9l3 3-3 3" />
        </>
      ) : name === "quran" ? (
        <>
          <Path
            {...line}
            d="M12 6.6C9.6 4.9 6.6 4.4 4 5.2v12.4c2.6-.8 5.6-.3 8 1.4 2.4-1.7 5.4-2.2 8-1.4V5.2c-2.6-.8-5.6-.3-8 1.4Z"
          />
          <Path {...line} d="M12 6.6v12.4" />
        </>
      ) : name === "sunnah" ? (
        <>
          <Path
            {...line}
            d="M12 3.4l2.1 4.5 4.9.6-3.6 3.4.9 4.8-4.3-2.4-4.3 2.4.9-4.8L5 8.5l4.9-.6L12 3.4Z"
          />
          <Path {...line} d="M8 20.6h8" />
        </>
      ) : name === "tasks" ? (
        <>
          <Path
            {...line}
            d="M7 4.5h10a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 16V8A3.5 3.5 0 0 1 7 4.5Z"
          />
          <Path {...line} d="M8 12.2l2.6 2.6L16 9.6" />
        </>
      ) : name === "calendar" ? (
        <>
          <Path
            {...line}
            d="M7 5h10a3.5 3.5 0 0 1 3.5 3.5V17a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V8.5A3.5 3.5 0 0 1 7 5Z"
          />
          <Path {...line} d="M8 3v4M16 3v4M3.5 10.5h17" />
        </>
      ) : name === "attend" ? (
        <>
          <Circle {...line} cx={10} cy={8} r={3.4} />
          <Path {...line} d="M3.8 20c0-3.4 2.8-5.6 6.2-5.6 1.2 0 2.3.3 3.2.8" />
          <Path {...line} d="M15 17.6l1.9 1.9 3.6-3.6" />
        </>
      ) : name === "exams" ? (
        <>
          <Path {...line} d="M4.8 20V11M12 20V5M19.2 20v-6" />
          <Path {...line} d="M3 20h18" />
        </>
      ) : name === "bell" ? (
        <>
          <Path
            {...line}
            d="M6.3 9.4a5.7 5.7 0 0 1 11.4 0c0 4.6 1.8 5.6 1.8 5.6H4.5s1.8-1 1.8-5.6Z"
          />
          <Path {...line} d="M10 18.6a2 2 0 0 0 4 0" />
        </>
      ) : name === "user" ? (
        <>
          <Circle {...line} cx={12} cy={8} r={4} />
          <Path {...line} d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
        </>
      ) : name === "chevron" ? (
        <Path {...line} strokeWidth={2} d="M14.5 6l-6 6 6 6" />
      ) : name === "check" ? (
        <Path {...line} strokeWidth={2.4} d="M5 12.6l4.4 4.4L19 7.6" />
      ) : name === "users" ? (
        <>
          <Circle {...line} cx={9} cy={8} r={3.5} />
          <Path {...line} d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <Circle {...line} cx={17} cy={9} r={2.5} />
          <Path {...line} d="M14.5 19a4.5 4.5 0 0 1 7 0" />
        </>
      ) : name === "book" ? (
        <>
          <Path {...line} d="M4 19.5V6a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
          <Path {...line} d="M8 8h8M8 12h5" />
        </>
      ) : name === "shield" ? (
        <>
          <Path {...line} d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
          <Path {...line} d="M9 12l2 2 4-4" />
        </>
      ) : name === "chart" ? (
        <>
          <Path {...line} d="M3 3v18h18" />
          <Path {...line} d="M7 14l4-4 3 3 5-6" />
        </>
      ) : name === "grid" ? (
        <Path {...line} d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
      ) : name === "megaphone" ? (
        <>
          <Path {...line} d="M3 10v4h3l7 4V6l-7 4H3z" />
          <Path {...line} d="M17 9a4 4 0 0 1 0 6" />
        </>
      ) : name === "gear" ? (
        <>
          <Circle {...line} cx={12} cy={12} r={3} />
          <Path
            {...line}
            d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"
          />
        </>
      ) : name === "layers" ? (
        <>
          <Path {...line} d="M12 3l9 5-9 5-9-5 9-5z" />
          <Path {...line} d="M3 13l9 5 9-5" />
        </>
      ) : (
        <>
          <Path
            {...line}
            d="M6 6h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"
          />
          <Path {...line} d="M3 11h18M8 3v4M16 3v4" />
        </>
      )}
    </Svg>
  );
}
