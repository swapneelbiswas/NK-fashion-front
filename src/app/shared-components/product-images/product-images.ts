import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { ProductImageResponse } from '@models/nk-fashion.model';
import { ProductService } from '@services/product/product.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

/** Photos of a product, for administrators. */
@Component({
  selector: 'app-product-images',
  standalone: true,
  imports: [PanelStatus],
  templateUrl: './product-images.html',
  styleUrl: './product-images.scss',
})
export class ProductImages extends PanelBase implements OnChanges {
  @Input({ required: true }) public productId!: number;
  public images: ProductImageResponse[] | null = null;

  constructor(
    cd: ChangeDetectorRef,
    private readonly productService: ProductService,
  ) {
    super(cd);
  }

  /**
   * Loads the photos when another product is chosen.
   */
  public ngOnChanges(): void {
    this.images = null;
    this.message = null;
    this.reload();
  }

  /**
   * Uploads the chosen photos.
   *
   * @param event Change event of the file input.
   */
  public upload(event: Event): void {
    const input: HTMLInputElement = event.target as HTMLInputElement;
    const files: File[] = [...(input.files ?? [])];
    // Lets the same file be chosen again after an error.
    input.value = String();
    if (files.length === 0) return;
    this.save(this.productService.uploadProductImages(this.productId, files), 'The photos were added.', (): void =>
      this.reload(),
    );
  }

  /**
   * Shows a photo first in the shop.
   *
   * @param image The photo.
   */
  public makeMain(image: ProductImageResponse): void {
    this.save(this.productService.setPrimaryImage(this.productId, image.id), 'The main photo was changed.', (): void =>
      this.reload(),
    );
  }

  /**
   * Deletes a photo after asking.
   *
   * @param image The photo.
   */
  public remove(image: ProductImageResponse): void {
    if (!confirm('Delete this photo? This cannot be undone.')) return;
    this.save(this.productService.deleteProductImage(this.productId, image.id), 'The photo was deleted.', (): void =>
      this.reload(),
    );
  }

  /**
   * Loads the photos.
   */
  private reload(): void {
    this.load(this.productService.getProductImages(this.productId), (images: ProductImageResponse[]): void => {
      this.images = images;
    });
  }
}
