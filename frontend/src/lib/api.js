import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((cfg) => {
  const tok = localStorage.getItem("lr_token");
  if (tok) cfg.headers.Authorization = `Bearer ${tok}`;
  return cfg;
});

export const DEFAULT_COVER =
  "https://images.unsplash.com/photo-1621944192380-808416c390e2?crop=entropy&cs=srgb&fm=jpg&q=85&w=400";

export const ONBOARDING_HERO =
  "https://images.unsplash.com/photo-1771499931728-b0f578f46765?crop=entropy&cs=srgb&fm=jpg&q=85&w=1600";

export const BOOKSHELF_BG =
  "https://images.unsplash.com/photo-1601546101027-753e8037792d?crop=entropy&cs=srgb&fm=jpg&q=85&w=1600";

export const GENRES = [
  "Fantasy", "Science Fiction", "Mystery", "Thriller", "Romance",
  "Historical Fiction", "Literary Fiction", "Horror", "Memoir",
  "Biography", "Philosophy", "Self-Help", "Psychology", "Poetry",
  "Young Adult", "Classics", "Crime", "Adventure", "Magical Realism",
  "Dystopian", "Contemporary", "Essays",
];
