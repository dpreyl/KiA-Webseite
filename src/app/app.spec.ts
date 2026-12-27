import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: HttpClient,
          useValue: {
            get: (url: string) => {
              if (url.endsWith('/pages.json')) {
                return of([
                  {
                    path: '/kontakt',
                    title: 'Kontakt',
                    html: '<form action="https://www.kirche-im-aufbruch.de/subscribe" method="post"><label for="email">E-Mail</label><input id="email" name="email" type="email" required></form>',
                  },
                ]);
              }

              return of(url.endsWith('/events.json') ? [] : null);
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the site shell', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.site-header')).toBeTruthy();
  });

  it('renders the original form controls from processed page content', () => {
    const originalPath = window.location.pathname;
    window.history.pushState({}, '', '/kontakt');

    try {
      const fixture = TestBed.createComponent(App);
      fixture.detectChanges();
      const form = (fixture.nativeElement as HTMLElement).querySelector('.rich-content form');
      const emailInput = form?.querySelector<HTMLInputElement>('input[name="email"]');

      expect(form).toBeTruthy();
      expect(emailInput).toBeTruthy();
      expect(emailInput?.required).toBe(true);
    } finally {
      window.history.replaceState({}, '', originalPath);
    }
  });
});
