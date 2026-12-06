import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-flowers',
  templateUrl: './flowers.component.html',
  styleUrl: './flowers.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlowersComponent {}
