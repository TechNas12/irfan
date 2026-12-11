import { RecommendRequest } from "./types";

export interface CarouselRowConfig {
  id: string;
  title: string;
  icon?: "trending" | "star" | "fire";
  filters: RecommendRequest["filters"];
  n: number;
  seeAllHref?: string;
}

/**
 * Compute a date string N months ago from today (YYYY-MM-DD format).
 * Used for dynamic "recent" filters like Trending Now.
 */
function monthsAgo(months: number): number {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return d.getFullYear();
}

/**
 * Homepage carousel row configuration.
 *
 * Each entry defines a horizontal carousel on the homepage.
 * To add/remove/reorder rows, just edit this array.
 * Use the HOMEPAGE_CONFIG_PROMPT.md LLM prompt to generate new entries.
 */
export const HOMEPAGE_ROWS: CarouselRowConfig[] = [
  {
    id: "trending",
    title: "New this season",
    icon: "trending",
    filters: {
      languages: ["en", "hi"],
      year_from: monthsAgo(3),
      year_to: new Date().getFullYear(),
    },
    n: 15,
  },
  {
    id: "action",
    title: "Action",
    icon: "fire",
    filters: { genres: ["Action"] },
    n: 15,
  },
  {
    id: "drama",
    title: "Drama",
    filters: { genres: ["Drama"] },
    n: 15,
  },
  {
    id: "comedy",
    title: "Comedy",
    filters: { genres: ["Comedy"] },
    n: 15,
  },
  {
    id: "scifi",
    title: "Science fiction",
    icon: "star",
    filters: { genres: ["Science Fiction"] },
    n: 15,
  },
  {
    id: "thriller",
    title: "Thrillers",
    filters: { genres: ["Thriller"] },
    n: 15,
  },
];
