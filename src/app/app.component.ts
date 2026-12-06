import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { escapeIterations } from './julia';

const DEFAULT_REAL = -0.8;
const DEFAULT_IMAGINARY = 0.156;
const DEFAULT_ZOOM = 1;
const MAX_ITERATIONS = 100;
const MAX_PIXELS = 500_000;

@Component({
  selector: 'app-root',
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
  private readonly onWindowResize = () => this.scheduleRender();

  real = DEFAULT_REAL;
  imaginary = DEFAULT_IMAGINARY;
  zoom = DEFAULT_ZOOM;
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

    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.scheduleRender());
      this.observer.observe(canvas);
    } else {
      window.addEventListener('resize', this.onWindowResize);
    }
    this.scheduleRender();
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) {
      return;
    }
    this.observer?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    if (this.frame !== undefined) {
      window.cancelAnimationFrame(this.frame);
    }
  }

  setReal(value: number): void {
    if (Number.isFinite(value) && value >= -1 && value <= 1) {
      this.real = value;
      this.scheduleRender();
    }
  }

  setImaginary(value: number): void {
    if (Number.isFinite(value) && value >= -1 && value <= 1) {
      this.imaginary = value;
      this.scheduleRender();
    }
  }

  setZoom(value: number): void {
    if (Number.isFinite(value) && value >= 0.5 && value <= 8) {
      this.zoom = value;
      this.scheduleRender();
    }
  }

  reset(): void {
    this.real = DEFAULT_REAL;
    this.imaginary = DEFAULT_IMAGINARY;
    this.zoom = DEFAULT_ZOOM;
    this.scheduleRender();
  }

  private scheduleRender(): void {
    if (!this.isBrowser || !this.context || !this.fractal) {
      return;
    }
    if (this.frame !== undefined) {
      window.cancelAnimationFrame(this.frame);
    }
    this.zone.runOutsideAngular(() => {
      this.frame = window.requestAnimationFrame(() => this.render());
    });
  }

  private render(): void {
    const canvas = this.fractal?.nativeElement;
    const context = this.context;
    if (!canvas || !context) {
      return;
    }

    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      this.frame = undefined;
      return;
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const scale = Math.min(pixelRatio, Math.sqrt(MAX_PIXELS / (bounds.width * bounds.height)));
    const width = Math.max(1, Math.floor(bounds.width * scale));
    const height = Math.max(1, Math.floor(bounds.height * scale));
    canvas.width = width;
    canvas.height = height;
    const image = context.createImageData(width, height);
    const real = this.real;
    const imaginary = this.imaginary;
    const unitsPerPixel = 3.2 / (Math.min(width, height) * this.zoom);
    let row = 0;

    const renderRows = () => {
      const deadline = performance.now() + 8;
      do {
        const y = (height / 2 - row - 0.5) * unitsPerPixel;
        for (let column = 0; column < width; column++) {
          const x = (column + 0.5 - width / 2) * unitsPerPixel;
          const iterations = escapeIterations(x, y, real, imaginary, MAX_ITERATIONS);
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
        this.frame = undefined;
      }
    };
    renderRows();
  }
}
