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

  beforeEach(async () => {
    callbacks = new Map();
    nextFrame = 0;
    spyOn(window, 'requestAnimationFrame').and.callFake((callback) => {
      const id = ++nextFrame;
      callbacks.set(id, callback);
      return id;
    });
    spyOn(window, 'cancelAnimationFrame').and.callFake((id) => {
      callbacks.delete(id);
    });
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
  });

  function flushFrames(): void {
    let remaining = 100;
    while (callbacks.size && remaining-- > 0) {
      const [id, callback] = callbacks.entries().next().value!;
      callbacks.delete(id);
      callback(0);
    }
    expect(callbacks.size).toBe(0);
  }

  it('renders the Julia set and exposes the default controls', () => {
    const element = fixture.nativeElement as HTMLElement;
    const canvas = element.querySelector('canvas')!;
    const putImageData = spyOn(canvas.getContext('2d')!, 'putImageData').and.callThrough();
    flushFrames();

    expect(element.querySelector('h1')?.textContent).toContain('Julia set');
    expect(fixture.componentInstance.real).toBe(-0.8);
    expect(fixture.componentInstance.imaginary).toBe(0.156);
    expect(fixture.componentInstance.zoom).toBe(1);
    expect(putImageData).toHaveBeenCalled();
    expect(canvas.width).toBeGreaterThan(0);
    expect(canvas.height).toBeGreaterThan(0);
  });

  it('updates from sliders and resets all settings', () => {
    const element = fixture.nativeElement as HTMLElement;
    const real = element.querySelector<HTMLInputElement>('#real')!;
    const imaginary = element.querySelector<HTMLInputElement>('#imaginary')!;
    const zoom = element.querySelector<HTMLInputElement>('#zoom')!;
    real.value = '0.2';
    real.dispatchEvent(new Event('input'));
    imaginary.value = '-0.3';
    imaginary.dispatchEvent(new Event('input'));
    zoom.value = '2';
    zoom.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.real).toBe(0.2);
    expect(fixture.componentInstance.imaginary).toBe(-0.3);
    expect(fixture.componentInstance.zoom).toBe(2);
    expect(element.querySelector('output[for="zoom"]')?.textContent).toContain('2.0');
    expect(callbacks.size).toBe(1);

    element.querySelector<HTMLButtonElement>('.reset')!.click();
    fixture.detectChanges();
    expect(real.valueAsNumber).toBe(-0.8);
    expect(imaginary.valueAsNumber).toBe(0.156);
    expect(zoom.valueAsNumber).toBe(1);
    flushFrames();
  });

  it('cancels pending work on destruction', () => {
    expect(callbacks.size).toBe(1);
    fixture.destroy();
    expect(callbacks.size).toBe(0);
    expect(resizeObserver.disconnect).toHaveBeenCalled();
  });

  it('updates the displayed pixels when the parameter changes', () => {
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    const putImageData = spyOn(canvas.getContext('2d')!, 'putImageData').and.callThrough();
    flushFrames();
    const original = putImageData.calls.mostRecent().args[0].data.slice();
    fixture.componentInstance.setReal(0);
    fixture.componentInstance.setImaginary(0);
    flushFrames();
    const updated = putImageData.calls.mostRecent().args[0].data;
    expect(Array.from(updated)).not.toEqual(Array.from(original));
  });

  it('resizes the canvas and caps its resolution', () => {
    bounds.and.returnValue({ width: 4000, height: 2000 } as DOMRect);
    resizeCallback([], resizeObserver);
    expect(callbacks.size).toBe(1);
    const [id, callback] = callbacks.entries().next().value!;
    callbacks.delete(id);
    callback(0);
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas')!;
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(500_000);
    expect(canvas.width / canvas.height).toBeCloseTo(2, 1);
    fixture.destroy();
    expect(callbacks.size).toBe(0);
  });
});

describe('AppComponent without canvas support', () => {
  it('shows an explicit error', async () => {
    spyOn(HTMLCanvasElement.prototype, 'getContext').and.returnValue(null);
    await TestBed.configureTestingModule({ imports: [AppComponent] }).compileComponents();
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent)
      .toContain('canvas is unavailable');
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
