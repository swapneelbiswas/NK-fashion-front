import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';
import { ProductVariantResponse, VariantBarcodeResponse } from '@models/nk-fashion.model';
import { BarcodeService } from '@services/barcode/barcode.service';
import { ProductService } from '@services/product/product.service';
import { PanelBase } from '@utils/panel-base';

/** Button that downloads a variant's barcode label, and creates the barcode if needed. */
@Component({
  selector: 'app-barcode-label',
  standalone: true,
  templateUrl: './barcode-label.html',
  styleUrl: './barcode-label.scss',
})
export class BarcodeLabel extends PanelBase {
  @Input({ required: true }) public variant!: ProductVariantResponse;

  constructor(
    cd: ChangeDetectorRef,
    private readonly productService: ProductService,
    private readonly barcodes: BarcodeService,
  ) {
    super(cd);
  }

  /**
   * Downloads the label as a PDF.
   */
  public download(): void {
    const variant: ProductVariantResponse = this.variant;
    const barcode$: Observable<VariantBarcodeResponse> = variant.barcode
      ? of({ productVariantId: variant.id, barcode: variant.barcode })
      : this.productService.createVariantBarcode(variant.productId, variant.id);
    this.save(
      barcode$.pipe(
        switchMap(({ barcode }: VariantBarcodeResponse): Observable<Blob> => {
          variant.barcode = barcode;
          return this.barcodes.getLabel(barcode);
        }),
      ),
      String(),
      (pdf: Blob): void => {
        const link: HTMLAnchorElement = document.createElement('a');
        link.href = URL.createObjectURL(pdf);
        link.download = `${variant.sku}.pdf`;
        link.click();
        setTimeout((): void => URL.revokeObjectURL(link.href), 1000);
      },
    );
  }
}
