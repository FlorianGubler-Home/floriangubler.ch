import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
} from '@angular/core';
import { escapeIterations } from './julia';

const REAL = -0.8;
const DEFAULT_IMAGINARY = 0.156;
const LOOP_DURATION = 24_000;
const MAX_ITERATIONS = 100;
const MAX_PIXELS = 500_000;

@Component({
  selector: 'app-landing',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.component.scss',
})
export class AppComponent implements AfterViewInit, OnDestroy {
  @ViewChild('fractal') private fractal?: ElementRef<HTMLCanvasElement>;

  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private observer?: ResizeObserver;
  private frame?: number;
  private context?: CanvasRenderingContext2D;
  private motionPreference?: MediaQueryList;
  private elapsed = 0;
  private lastTimestamp?: number;
  private readonly onWindowResize = () => this.scheduleRender();
  private readonly onMotionChange = () => {
    this.lastTimestamp = undefined;
    this.scheduleRender();
  };
  private readonly onVisibilityChange = () => {
    this.lastTimestamp = undefined;
    if (document.hidden) {
      this.cancelFrame();
    } else {
      this.scheduleRender();
    }
  };

  renderError = false;

  ngAfterViewInit(): void {
    if (!this.isBrowser || !this.fractal) {
      return;
    }

    const canvas = this.fractal.nativeElement;
    const context = canvas.getContext('2d');
    if (!context) {
      this.renderError = true;
      this.changeDetector.detectChanges();
      return;
    }
    this.context = context;

    this.zone.runOutsideAngular(() => {
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.scheduleRender());
        this.observer.observe(canvas);
      } else {
        window.addEventListener('resize', this.onWindowResize);
      }
      if (typeof window.matchMedia === 'function') {
        this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.motionPreference.addEventListener('change', this.onMotionChange);
      }
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.scheduleRender();
    });
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) {
      return;
    }
    this.observer?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    this.motionPreference?.removeEventListener('change', this.onMotionChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.cancelFrame();
  }

  private cancelFrame(): void {
    if (this.frame !== undefined) {
      window.cancelAnimationFrame(this.frame);
      this.frame = undefined;
    }
  }

  private scheduleRender(): void {
    if (!this.context || !this.fractal || document.hidden) {
      return;
    }
    this.cancelFrame();
    this.zone.runOutsideAngular(() => {
      this.frame = window.requestAnimationFrame((timestamp) => this.render(timestamp));
    });
  }

  private render(timestamp: number): void {
    this.frame = undefined;
    const canvas = this.fractal?.nativeElement;
    const context = this.context;
    if (!canvas || !context || document.hidden) {
      return;
    }

    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const scale = Math.min(pixelRatio, Math.sqrt(MAX_PIXELS / (bounds.width * bounds.height)));
    const width = Math.max(1, Math.floor(bounds.width * scale));
    const height = Math.max(1, Math.floor(bounds.height * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    if (!this.motionPreference?.matches && this.lastTimestamp !== undefined) {
      this.elapsed = (this.elapsed + timestamp - this.lastTimestamp) % LOOP_DURATION;
    }
    this.lastTimestamp = timestamp;
    const phase = 2 * Math.PI * this.elapsed / LOOP_DURATION;
    const imaginary = DEFAULT_IMAGINARY + 0.035 * Math.sin(phase);
    const zoom = 1 + 0.3 * (1 - Math.cos(phase));
    const image = context.createImageData(width, height);
    const unitsPerPixel = 3.2 / (Math.min(width, height) * zoom);
    let row = 0;

    const renderRows = () => {
      const deadline = performance.now() + 8;
      do {
        const y = (height / 2 - row - 0.5) * unitsPerPixel;
        for (let column = 0; column < width; column++) {
          const x = (column + 0.5 - width / 2) * unitsPerPixel;
          const iterations = escapeIterations(x, y, REAL, imaginary, MAX_ITERATIONS);
          const offset = (row * width + column) * 4;
          if (iterations === MAX_ITERATIONS) {
            image.data[offset] = 8;
            image.data[offset + 1] = 11;
            image.data[offset + 2] = 26;
          } else {
            const t = iterations / MAX_ITERATIONS;
            image.data[offset] = Math.min(255, 18 + 950 * Math.sqrt(t));
            image.data[offset + 1] = Math.min(255, 18 + 500 * t);
            image.data[offset + 2] = Math.min(255, 45 + 800 * Math.sqrt(t));
          }
          image.data[offset + 3] = 255;
        }
        row++;
      } while (row < height && performance.now() < deadline);

      if (row < height) {
        this.frame = window.requestAnimationFrame(renderRows);
      } else {
        context.putImageData(image, 0, 0);
        this.frame = this.motionPreference?.matches
          ? undefined
          : window.requestAnimationFrame((nextTimestamp) => this.render(nextTimestamp));
      }
    };
    renderRows();
  }
}
