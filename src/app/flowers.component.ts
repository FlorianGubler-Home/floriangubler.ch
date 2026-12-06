import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, inject, NgZone, OnDestroy, PLATFORM_ID, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { animateBraille } from './braille-motion';

@Component({
  selector: 'app-flowers',
  templateUrl: './flowers.component.html',
  styleUrl: './flowers.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlowersComponent implements AfterViewInit, OnDestroy {
  @ViewChild('flowerArt') private flowerArt?: ElementRef<HTMLPreElement>;
  @ViewChild('foliageArt') private foliageArt?: ElementRef<HTMLPreElement>;
  @ViewChildren('leafArt') private leafArt?: QueryList<ElementRef<HTMLPreElement>>;
  readonly leafCopies = [0, 1];
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly zone = inject(NgZone);
  private preference?: MediaQueryList;
  private frame?: number;
  private source = '';
  private foliageSource = '';
  private leafSources: string[] = [];
  private elapsed = 0;
  private lastTimestamp?: number;
  private lastRender = 0;
  private readonly onChange = () => {
    this.lastTimestamp = undefined;
    this.cancelFrame();
    if (this.preference?.matches && this.flowerArt) {
      this.flowerArt.nativeElement.textContent = this.source;
      if (this.foliageArt) this.foliageArt.nativeElement.textContent = this.foliageSource;
      this.leafArt?.forEach((leaf, index) => leaf.nativeElement.textContent = this.leafSources[index]);
    } else {
      this.schedule();
    }
  };

  ngAfterViewInit(): void {
    if (!this.isBrowser || !this.flowerArt) return;
    this.source = this.flowerArt.nativeElement.textContent ?? '';
    this.foliageSource = this.foliageArt?.nativeElement.textContent ?? '';
    this.leafSources = this.leafArt?.map((leaf) => leaf.nativeElement.textContent ?? '') ?? [];
    this.zone.runOutsideAngular(() => {
      if (typeof window.matchMedia === 'function') {
        this.preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.preference.addEventListener('change', this.onChange);
      }
      document.addEventListener('visibilitychange', this.onChange);
      this.schedule();
    });
  }

  ngOnDestroy(): void {
    if (!this.isBrowser) return;
    this.cancelFrame();
    this.preference?.removeEventListener('change', this.onChange);
    document.removeEventListener('visibilitychange', this.onChange);
  }

  private cancelFrame(): void {
    if (this.frame !== undefined) window.cancelAnimationFrame(this.frame);
    this.frame = undefined;
  }

  private schedule(): void {
    if (document.hidden || this.preference?.matches || !this.flowerArt) return;
    this.frame = window.requestAnimationFrame((timestamp) => {
      this.frame = undefined;
      if (this.lastTimestamp !== undefined) this.elapsed += timestamp - this.lastTimestamp;
      this.lastTimestamp = timestamp;
      if (timestamp - this.lastRender >= 65) {
        this.flowerArt!.nativeElement.textContent = animateBraille(this.source, this.elapsed / 2400);
        if (this.foliageArt) {
          this.foliageArt.nativeElement.textContent = animateBraille(this.foliageSource, this.elapsed / 2900 + 1);
        }
        this.leafArt?.forEach((leaf, index) => {
          leaf.nativeElement.textContent = animateBraille(
            this.leafSources[index], this.elapsed / 3100 + index * 1.5, index === 1 ? 'top' : 'bottom',
          );
        });
        this.lastRender = timestamp;
      }
      this.schedule();
    });
  }
}
