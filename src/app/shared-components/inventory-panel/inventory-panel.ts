import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable } from 'rxjs';
import {
  InventoryBalanceResponse,
  InventoryQuery,
  ProductResponse,
  ProductType,
  ProductVariantResponse,
  StockMovementResponse,
  StoreLocationResponse,
} from '@models/nk-fashion.model';
import { InventoryService } from '@services/inventory/inventory.service';
import { ProductService } from '@services/product/product.service';
import { StoreLocationService } from '@services/store-location/store-location.service';
import { PanelStatus } from '@shared-components/panel-status/panel-status';
import { PanelBase } from '@utils/panel-base';

type StockAction = 'receive' | 'adjust' | 'transfer';

/** At or below this many, a variant counts as running low. */
const LOW_STOCK: number = 5;

/** Fields of the form for all three actions. */
interface StockForm {
  action: StockAction;
  productId: number | null;
  variantId: number | null;
  /** Name of the variant when it was chosen in the table. */
  label: string | null;
  locationId: number | null;
  toLocationId: number | null;
  quantity: number;
  note: string;
}

/** What the panel shows. */
interface StockData {
  balances: InventoryBalanceResponse[];
  history: StockMovementResponse[];
  locations: StoreLocationResponse[];
}

/** Stock of clothing and accessories at every store, for administrators and managers. */
@Component({
  selector: 'app-inventory-panel',
  standalone: true,
  imports: [DatePipe, FormsModule, PanelStatus],
  templateUrl: './inventory-panel.html',
  styleUrl: './inventory-panel.scss',
})
export class InventoryPanel extends PanelBase implements OnInit {
  public readonly lowStock: number = LOW_STOCK;
  public data: StockData | null = null;
  public locationId: number | null = null;
  public onlyLow: boolean = false;
  public form: StockForm | null = null;

  /** Choices for receiving something that has no stock yet. */
  public products: ProductResponse[] = [];
  public variants: ProductVariantResponse[] = [];

  constructor(
    cd: ChangeDetectorRef,
    private readonly inventory: InventoryService,
    private readonly locationService: StoreLocationService,
    private readonly productService: ProductService,
  ) {
    super(cd);
  }

  /**
   * Loads the stock.
   */
  public ngOnInit(): void {
    this.reload();
  }

  /**
   * Loads the stock and its history at the chosen location.
   */
  public reload(): void {
    const query: InventoryQuery = { storeLocationId: this.locationId ?? undefined };
    this.load(
      forkJoin({
        balances: this.inventory.getBalances(query),
        history: this.inventory.getHistory(query),
        locations: this.locationService.getLocations(true),
      }),
      (data: StockData): void => {
        this.data = data;
      },
    );
  }

  /**
   * Rows of the stock table.
   *
   * @returns The balances that match the filter.
   */
  public get rows(): InventoryBalanceResponse[] {
    const balances: InventoryBalanceResponse[] = this.data?.balances ?? [];
    return this.onlyLow
      ? balances.filter((b: InventoryBalanceResponse): boolean => b.quantityAvailable <= LOW_STOCK)
      : balances;
  }

  /**
   * Opens the form.
   *
   * @param action What to do.
   * @param balance The row it is for. Leave it out to choose a product.
   */
  public start(action: StockAction, balance?: InventoryBalanceResponse): void {
    this.message = null;
    this.error = null;
    this.form = {
      action,
      productId: null,
      variantId: balance?.productVariantId ?? null,
      label: balance ? `${balance.productName} (${balance.sku})` : null,
      locationId: balance?.storeLocationId ?? this.locationId,
      toLocationId: null,
      quantity: 1,
      note: String(),
    };
    if (!balance && this.products.length === 0) {
      this.save(this.productService.getProducts({ isActive: true }), String(), (all: ProductResponse[]): void => {
        // Jewellery is stocked by the piece, not by variant.
        this.products = all.filter((p: ProductResponse): boolean => p.productType !== ProductType.Jewellery);
      });
    }
  }

  /**
   * Loads the variants of the chosen product.
   */
  public loadVariants(): void {
    this.variants = [];
    if (!this.form?.productId) return;
    this.form.variantId = null;
    this.save(
      this.productService.getProductVariants(this.form.productId),
      String(),
      (variants: ProductVariantResponse[]): void => {
        this.variants = variants.filter((v: ProductVariantResponse): boolean => v.isActive);
      },
    );
  }

  /**
   * Saves the form. The API applies it immediately.
   */
  public submit(): void {
    const form: StockForm | null = this.form;
    if (!form) return;
    this.error = this.problemWith(form);
    if (this.error) return;

    const productVariantId: number = form.variantId!;
    const storeLocationId: number = form.locationId!;
    const notes: string = form.note.trim();
    const requests: Record<StockAction, () => Observable<unknown>> = {
      receive: () =>
        this.inventory.receive({ productVariantId, storeLocationId, quantity: form.quantity, notes }),
      adjust: () =>
        this.inventory.adjust({
          productVariantId,
          storeLocationId,
          quantityChange: form.quantity,
          reason: notes,
        }),
      transfer: () =>
        this.inventory.transfer({
          productVariantId,
          fromStoreLocationId: storeLocationId,
          toStoreLocationId: form.toLocationId!,
          quantity: form.quantity,
          notes,
        }),
    };
    this.save(requests[form.action](), 'The stock was updated.', (): void => {
      this.form = null;
      this.reload();
    });
  }

  /**
   * Checks the form.
   *
   * @param form The form.
   * @returns What is wrong, or `null`.
   */
  private problemWith(form: StockForm): string | null {
    if (!form.variantId || !form.locationId) return 'Choose a product and a location.';
    if (!Number.isInteger(form.quantity) || form.quantity === 0) return 'Enter a whole number.';
    if (form.action !== 'adjust' && form.quantity < 0) return 'Enter a number above zero.';
    if (form.action === 'adjust' && !form.note.trim()) return 'Enter a reason.';
    if (form.action === 'transfer' && (!form.toLocationId || form.toLocationId === form.locationId)) {
      return 'Choose another location to move the stock to.';
    }
    return null;
  }
}
