import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StoreLocationResponse } from '@models/nk-fashion.model';
import { JewelleryService } from '@services/jewellery/jewellery.service';
import { PanelBase } from '@utils/panel-base';

/** Puts a new jewellery piece in stock at a store. It can't be sold before that. */
@Component({
  selector: 'app-receive-piece',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './receive-piece.html',
  styleUrl: './receive-piece.scss',
})
export class ReceivePiece extends PanelBase {
  @Input({ required: true }) public pieceId!: number;
  @Input({ required: true }) public stores!: StoreLocationResponse[];
  public storeId: number | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly jewellery: JewelleryService,
  ) {
    super(cd);
  }

  /**
   * Saves the store the piece is at.
   */
  public receive(): void {
    if (!this.storeId) return;
    this.save(
      this.jewellery.receiveStock({ jewelleryItemId: this.pieceId, storeLocationId: this.storeId }),
      'In stock',
      (): void => undefined,
    );
  }
}
