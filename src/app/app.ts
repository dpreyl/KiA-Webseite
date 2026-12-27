import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

interface LinkItem {
  label: string;
  href: string;
}

interface NavigationGroup extends LinkItem {
  children?: LinkItem[];
}

interface SiteSettings {
  utility: LinkItem[];
  navigation: NavigationGroup[];
  footer: LinkItem[];
  logo: string;
}

interface HomeCard extends LinkItem {
  image: string;
  alt: string;
  cta: string;
}

interface HomeValue {
  title: string;
  text: string;
}

interface HomeNews extends LinkItem {
  date: string;
}

interface HomeContent {
  title: string;
  featuredEventsTitle: string;
  moreLabel: string;
  eventMoreLabel: string;
  introduction: string;
  community: string;
  invitation: string;
  image: string;
  featureCards: HomeCard[];
  values: HomeValue[];
  latestTitle: string;
  latest: HomeNews[];
  moreCards: HomeCard[];
  programTitle: string;
  programHeading: string;
  categoriesTitle: string;
  allCategoriesLabel: string;
  periodLabel: string;
}

interface SitePage {
  path: string;
  title: string;
  html: SafeHtml;
}

interface EventItem {
  slug: string;
  path: string;
  title: string;
  subtitle: string;
  date: string;
  calendarDate: string;
  startDate: string;
  endDate: string;
  category: string;
  summary: string;
  featured: boolean;
  showInProgram: boolean;
  image: string;
  html: SafeHtml;
}

type SitePageData = Omit<SitePage, 'html'> & { html: string };
type EventItemData = Omit<EventItem, 'html'> & { html: string };

@Component({
  selector: 'app-root',
  imports: [],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly http = inject(HttpClient);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly settings = signal<SiteSettings | null>(null);
  protected readonly home = signal<HomeContent | null>(null);
  protected readonly pages = signal<SitePage[]>([]);
  protected readonly events = signal<EventItem[]>([]);
  protected readonly menuOpen = signal(false);
  protected readonly selectedCategory = signal('');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly currentPath = signal(this.normalizePath(window.location.pathname));

  protected readonly categories = computed(() => [
    ...new Set(
      this.events()
        .map((event) => event.category)
        .filter(Boolean),
    ),
  ]);

  protected readonly isHome = computed(
    () => this.currentPath() === '/' || this.currentPath() === '/start',
  );
  protected readonly isProgram = computed(
    () => this.currentPath() === '/veranstaltungen/uebersicht',
  );
  protected readonly currentEvent = computed(() =>
    this.events().find((event) => this.normalizePath(event.path) === this.currentPath()),
  );
  protected readonly currentPage = computed(() =>
    this.pages().find((page) => this.normalizePath(page.path) === this.currentPath()),
  );
  protected readonly featuredEvents = computed(() =>
    this.events()
      .filter((event) => event.featured && event.showInProgram)
      .slice(0, 3),
  );
  protected readonly previewEvents = computed(() =>
    this.events()
      .filter((event) => event.showInProgram)
      .slice(0, 5),
  );
  protected readonly visibleEvents = computed(() => {
    const category = this.selectedCategory();
    const from = this.dateFrom();
    const to = this.dateTo();

    return this.events().filter((event) => {
      if (!event.showInProgram) {
        return false;
      }
      const categoryMatches = !category || event.category === category;
      const fromMatches = !from || event.endDate >= from;
      const toMatches = !to || event.startDate <= to;
      return categoryMatches && fromMatches && toMatches;
    });
  });

  constructor() {
    this.http.get<SiteSettings>('/content/site.json').subscribe((settings) => {
      this.settings.set(settings);
    });
    this.http.get<HomeContent>('/content/home.json').subscribe((home) => {
      this.home.set(home);
    });
    this.http.get<SitePageData[]>('/content/pages.json').subscribe((pages) => {
      // The build sanitizer is the trust boundary; Angular's default sanitizer removes forms.
      this.pages.set(
        pages.map(({ html, ...page }) => ({
          ...page,
          html: this.sanitizer.bypassSecurityTrustHtml(html),
        })),
      );
    });
    this.http.get<EventItemData[]>('/content/events.json').subscribe((events) => {
      this.events.set(
        events.map(({ html, ...event }) => ({
          ...event,
          html: this.sanitizer.bypassSecurityTrustHtml(html),
        })),
      );
    });
    window.addEventListener('popstate', () => {
      this.currentPath.set(this.normalizePath(window.location.pathname));
      this.menuOpen.set(false);
    });
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  protected resetDates(): void {
    this.dateFrom.set('');
    this.dateTo.set('');
  }

  protected isActive(path: string): boolean {
    return this.normalizePath(path) === this.currentPath();
  }

  private normalizePath(path: string): string {
    const decodedPath = decodeURIComponent(path);
    const normalized = decodedPath.replace(/\/+$/, '');
    return normalized || '/';
  }
}
