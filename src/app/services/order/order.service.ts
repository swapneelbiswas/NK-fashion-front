import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import { NewShopOrder, OrderItem, ShopOrder } from '@models/order.model';
import { toMoney } from '@utils/money';

/** Where new orders are kept in the browser. The older `nk_orders` holds rupee amounts. */
export const ORDER_STORAGE_KEY: string = 'nk_orders_aud';

/**
 * Keeps online orders until the backend has an order API. New orders are saved
 * in this browser only: the store never receives them. Only use it for demos.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  constructor(private readonly http: HttpClient) {}

  /**
   * Places an order. The total is calculated here from the items.
   *
   * @param order The order.
   * @returns Observable emitting the saved order, or an error if it can't be saved.
   */
  public place(order: NewShopOrder): Observable<ShopOrder> {
    return this.loadDemoOrders().pipe(
      map((demo: ShopOrder[]): ShopOrder => {
        const saved: ShopOrder[] = this.savedOrders();
        const year: number = new Date().getFullYear();
        const last: number = [...saved, ...demo]
          .filter((o: ShopOrder): boolean => o.orderNumber.startsWith(`NF-${year}-`))
          .reduce((max: number, o: ShopOrder): number => Math.max(max, Number(o.orderNumber.slice(8)) || 0), 0);
        const orderNumber: string = `NF-${year}-${String(last + 1).padStart(4, '0')}`;
        const placed: ShopOrder = {
          ...order,
          id: orderNumber,
          orderNumber,
          total: toMoney(
            order.items.reduce(
              (sum: number, item: OrderItem): number => sum + item.price * item.qty,
              0,
            ),
          ),
          status: 'Placed',
          stepIndex: 1,
          courier: null,
          trackingNumber: null,
          date: new Date().toLocaleDateString('en-CA'),
        };
        localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify([placed, ...saved]));
        return placed;
      }),
    );
  }

  /**
   * Gets a customer's orders.
   *
   * @param loginId User ID of the customer.
   * @returns Observable emitting the orders, newest first.
   */
  public getOrders(loginId: string): Observable<ShopOrder[]> {
    return this.loadDemoOrders().pipe(
      map((demo: ShopOrder[]): ShopOrder[] =>
        [...this.savedOrders(), ...demo].filter((o: ShopOrder): boolean => o.loginId === loginId),
      ),
    );
  }

  /**
   * Checks whether a product was ordered in this browser.
   *
   * @param sku SKU or barcode.
   * @returns `true` if an order contains it.
   */
  public isOrdered(sku: string): boolean {
    return this.savedOrders().some((o: ShopOrder): boolean =>
      o.items.some((item: OrderItem): boolean => item.sku === sku),
    );
  }

  /**
   * Loads the example orders.
   *
   * @returns Observable emitting the orders, or none if the file can't be loaded.
   */
  private loadDemoOrders(): Observable<ShopOrder[]> {
    return this.http
      .get<ShopOrder[]>('/assets/data/orders.json')
      .pipe(catchError((): Observable<ShopOrder[]> => of([])));
  }

  /**
   * Reads the orders placed in this browser.
   *
   * @returns The orders, newest first.
   */
  private savedOrders(): ShopOrder[] {
    try {
      return JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) ?? '[]');
    } catch {
      return [];
    }
  }
}
