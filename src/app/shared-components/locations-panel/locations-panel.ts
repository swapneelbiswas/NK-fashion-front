import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { StoreLocationResponse, UpdateStoreLocationRequest } from '@models/nk-fashion.model';
import { StoreLocationService } from '@services/store-location/store-location.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/** Stores and warehouses, for administrators. */
@Component({
  selector: 'app-locations-panel',
  standalone: true,
  imports: [FormsModule, PanelStatus],
  templateUrl: './locations-panel.html',
  styleUrl: './locations-panel.scss',
})
export class LocationsPanel extends PanelBase implements OnInit {
  public locations: StoreLocationResponse[] | null = null;
  /** The location being edited, or `null` for a new one. */
  public editingId: number | null = null;
  /** The open form, or `null` if it is closed. */
  public form: UpdateStoreLocationRequest | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly locationService: StoreLocationService,
  ) {
    super(cd);
  }

  /**
   * Loads the locations.
   */
  public ngOnInit(): void {
    this.reload();
  }

  /**
   * Loads all locations, active or not.
   */
  public reload(): void {
    this.load(this.locationService.getLocations(), (locations: StoreLocationResponse[]): void => {
      this.locations = locations;
    });
  }

  /**
   * Opens the form.
   *
   * @param location The location to edit. Leave it out for a new one.
   */
  public edit(location?: StoreLocationResponse): void {
    this.editingId = location?.id ?? null;
    this.form = {
      name: location?.name ?? String(),
      code: location?.code ?? String(),
      locationType: location?.locationType ?? 'Store',
      isActive: location?.isActive ?? true,
    };
  }

  /**
   * Saves the form.
   */
  public submit(): void {
    if (!this.form) return;
    if (!this.form.name.trim() || !this.form.code.trim()) {
      this.error = 'Enter a name and a code.';
      return;
    }
    const request: Observable<unknown> = this.editingId
      ? this.locationService.updateLocation(this.editingId, this.form)
      : this.locationService.createLocation(this.form);
    this.save(request, 'The location was saved.', (): void => {
      this.form = null;
      this.reload();
    });
  }
}
