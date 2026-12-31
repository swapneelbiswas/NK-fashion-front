import { Component, Input } from '@angular/core';
import { PanelBase } from '@utils/panel-base';

/** Shows whether a panel is loading, saved something or failed. */
@Component({
  selector: 'app-panel-status',
  standalone: true,
  templateUrl: './panel-status.html',
  styleUrl: './panel-status.scss',
})
export class PanelStatus {
  @Input({ required: true }) public panel!: PanelBase;
}
