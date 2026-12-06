import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { escapeIterations } from './julia';

describe('Julia set escape iterations', () => {
  it('keeps bounded points through the iteration limit', () => {
    expect(escapeIterations(0, 0, 0, 0, 100)).toBe(100);
    expect(escapeIterations(1, 0, 0, 0, 100)).toBe(100);
  });

  it('counts iterations until the point escapes', () => {
    expect(escapeIterations(3, 0, 0, 0, 100)).toBe(0);
    expect(escapeIterations(2, 0, 0, 0, 100)).toBe(1);
    expect(escapeIterations(0, 0, 1, 0, 100)).toBe(3);
    expect(escapeIterations(0, 0, 0, 1, 100)).toBe(100);
  });
});

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let callbacks: Map<number, FrameRequestCallback>;
  let nextFrame: number;
  let resizeObserver: jasmine.SpyObj<ResizeObserver>;
  let resizeCallback: ResizeObserverCallback;
  let bounds: jasmine.Spy;
  let preference: MediaQueryList;
  let reducedMotion: boolean;
  let hidden: boolean;
  let putImageData: jasmine.Spy;

  beforeEach(async () => {
    callbacks = new Map();
    nextFrame = 0;
    reducedMotion = false;
    hidden = false;
    spyOn(window, 'requestAnimationFrame').and.callFake((callback) => {
      const id = ++nextFrame;
      callbacks.set(id, callback);
      return id;
    });
    spyOn(window, 'cancelAnimationFrame').and.callFake((id) => {
      callbacks.delete(id);
    });
    spyOnProperty(document, 'hidden', 'get').and.callFake(() => hidden);
    preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    spyOnProperty(preference, 'matches', 'get').and.callFake(() => reducedMotion);
    spyOn(window, 'matchMedia').and.returnValue(preference);
    resizeObserver = jasmine.createSpyObj<ResizeObserver>('ResizeObserver', [
      'observe', 'unobserve', 'disconnect',
    ]);
    const observerConstructor = spyOn(window, 'ResizeObserver').and.returnValue(resizeObserver);
    bounds = spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').and.returnValue(
      { width: 40, height: 30 } as DOMRect,
    );
    await TestBed.configureTestingModule({ imports: [AppComponent] }).compileComponents();
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    resizeCallback = observerConstructor.calls.mostRecent().args[0];
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    putImageData = spyOn(canvas.getContext('2d')!, 'putImageData').and.callThrough();
  });

  function runFrame(timestamp: number): void {
    const entry = callbacks.entries().next().value;
    expect(entry).toBeDefined();
    if (!entry) return;
    const [id, callback] = entry;
    callbacks.delete(id);
    callback(timestamp);
  }

  function renderImage(timestamp: number): ImageData {
    const targetCount = putImageData.calls.count() + 1;
    let remaining = 100;
    while (putImageData.calls.count() < targetCount && callbacks.size && remaining-- > 0) {
      runFrame(timestamp);
    }
    expect(putImageData.calls.count()).toBe(targetCount);
    return putImageData.calls.mostRecent().args[0] as ImageData;
  }

  function expectedPixels(width: number, height: number, imaginary: number, zoom: number): number[] {
    const pixels = new Uint8ClampedArray(width * height * 4);
    const unitsPerPixel = 3.2 / (Math.min(width, height) * zoom);
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const x = (column + 0.5 - width / 2) * unitsPerPixel;
        const y = (height / 2 - row - 0.5) * unitsPerPixel;
        const iterations = escapeIterations(x, y, -0.8, imaginary, 100);
        const offset = (row * width + column) * 4;
        if (iterations === 100) {
          pixels.set([8, 11, 26, 255], offset);
        } else {
          const t = iterations / 100;
          pixels.set([
            Math.min(255, 18 + 950 * Math.sqrt(t)),
            Math.min(255, 18 + 500 * t),
            Math.min(255, 45 + 800 * Math.sqrt(t)),
            255,
          ], offset);
        }
      }
    }
    return Array.from(pixels);
  }

  it('shows a landing heading, GitHub link, and decorative background', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe('Florian Gubler');
    const githubLink = element.querySelector('a');
    expect(githubLink?.textContent?.trim()).toBe('GitHub');
    expect(githubLink?.getAttribute('href')).toBe('https://github.com/FlorianGubler/');
    expect(element.querySelector('.flowers-link')?.getAttribute('href')).toBe('/flowers');
    expect(element.querySelector('.flowers-link')?.getAttribute('aria-label')).toBe('Visit the flower garden');
    expect(element.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelector('input')).toBeNull();
    expect(renderImage(0).width).toBeGreaterThan(0);
    expect(callbacks.size).toBe(1);
  });

  it('animates the imaginary part and zoom and returns to the start of the loop', () => {
    const start = renderImage(0);
    const initialPixels = Array.from(start.data);
    expect(initialPixels).toEqual(expectedPixels(start.width, start.height, 0.156, 1));

    const quarter = renderImage(6_000);
    expect(Array.from(quarter.data)).toEqual(expectedPixels(quarter.width, quarter.height, 0.191, 1.3));
    expect(Array.from(quarter.data)).not.toEqual(initialPixels);

    const half = renderImage(12_000);
    expect(Array.from(half.data)).toEqual(expectedPixels(half.width, half.height, 0.156, 1.6));
    expect(Array.from(renderImage(24_000).data)).toEqual(initialPixels);
  });

  it('stops animating for reduced motion and resumes when the preference changes', () => {
    reducedMotion = true;
    preference.dispatchEvent(new Event('change'));
    const still = Array.from(renderImage(0).data);
    expect(callbacks.size).toBe(0);

    resizeCallback([], resizeObserver);
    expect(Array.from(renderImage(10_000).data)).toEqual(still);
    expect(callbacks.size).toBe(0);

    reducedMotion = false;
    preference.dispatchEvent(new Event('change'));
    expect(Array.from(renderImage(20_000).data)).toEqual(still);
    expect(Array.from(renderImage(26_000).data)).not.toEqual(still);
    expect(callbacks.size).toBe(1);
  });

  it('pauses while hidden and resumes without advancing through hidden time', () => {
    renderImage(0);
    const beforeHide = Array.from(renderImage(6_000).data);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(callbacks.size).toBe(0);

    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(Array.from(renderImage(60_000).data)).toEqual(beforeHide);
    expect(Array.from(renderImage(66_000).data)).not.toEqual(beforeHide);
  });

  it('resizes the canvas, caps its resolution, and cancels pending work on destruction', () => {
    bounds.and.returnValue({ width: 4000, height: 2000 } as DOMRect);
    resizeCallback([], resizeObserver);
    expect(callbacks.size).toBe(1);
    runFrame(0);
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(500_000);
    expect(canvas.width / canvas.height).toBeCloseTo(2, 1);
    fixture.destroy();
    expect(callbacks.size).toBe(0);
    expect(resizeObserver.disconnect).toHaveBeenCalled();
    preference.dispatchEvent(new Event('change'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(callbacks.size).toBe(0);
  });
});

describe('AppComponent without canvas support', () => {
  it('shows an explicit error and preserves the heading', async () => {
    spyOn(HTMLCanvasElement.prototype, 'getContext').and.returnValue(null);
    await TestBed.configureTestingModule({ imports: [AppComponent] }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('canvas is unavailable');
    expect(element.querySelector('h1')?.textContent).toBe('Florian Gubler');
    fixture.destroy();
  });
});

describe('AppComponent on the server', () => {
  it('does not access canvas APIs', async () => {
    const getContext = spyOn(HTMLCanvasElement.prototype, 'getContext').and.callThrough();
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(getContext).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
