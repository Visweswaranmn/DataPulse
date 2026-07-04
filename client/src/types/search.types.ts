import type { LucideIcon } from 'lucide-react';

export type SearchCategory = 'report' | 'upload' | 'user' | 'product' | 'customer' | 'tenant' | 'page';

export interface SearchResultItem {
  id:        string;
  category:  SearchCategory;
  title:     string;
  subtitle?: string;
  link:      string;
  /** Client-only — static "page" results carry their own icon; server results get a category default. */
  icon?:     LucideIcon;
}

export interface GlobalSearchResult {
  reports:   SearchResultItem[];
  uploads:   SearchResultItem[];
  users:     SearchResultItem[];
  products:  SearchResultItem[];
  customers: SearchResultItem[];
  tenants:   SearchResultItem[];
}
