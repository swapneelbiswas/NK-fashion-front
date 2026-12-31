import { JewelleryItemResponse } from '@models/nk-fashion.model';

export interface PosProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  warehouseStock: number;
  mumbaiStock: number;
  /** Set for clothing and accessories from the API. */
  productVariantId?: number;
  barcode?: string | null;
  /** Available stock from the API, by store location ID. */
  stockByStore?: Partial<Record<number, number>>;
  /** Set for a single tracked piece: at most one can be sold. */
  jewelleryItemId?: number;
  /** Set when the piece comes from pos.json instead of the API. */
  isDemo?: boolean;
}

export interface RegisterItem {
  product: PosProduct;
  quantity: number;
  discount: number;
}

export interface ParkedOrder {
  id: string;
  customerName: string;
  items: RegisterItem[];
  subtotal: number;
  parkedAt: string;
}

export interface CompletedSaleItem {
  id: string;
  invoice: string;
  customerName: string;
  total: number;
  paymentMethod: string;
  items: RegisterItem[];
  taxAmount: number;
  /** Cash kept in the drawer: all, part (split) or none of the total. */
  cashAmount: number;
  timestamp: string;
  /** True once the shift it belongs to was closed. */
  shiftClosed?: boolean;
}

export interface ReturnItemRecord {
  id: string;
  returnId: string;
  originalInvoice: string;
  customerName: string;
  productName: string;
  sku: string;
  quantity: number;
  refundAmount: number;
  /** Part of the refund paid out of the drawer. */
  cashRefund: number;
  reason: string;
  refundType: 'Store Credit Voucher' | 'Original Payment';
  /** Manager or admin whose PIN approved the refund. */
  approvedBy?: string;
  timestamp: string;
  /** True once the shift it belongs to was closed. */
  shiftClosed?: boolean;
}

export interface CashFloatEntry {
  id: string;
  type: 'CASH_IN' | 'CASH_OUT';
  amount: number;
  reason: string;
  timestamp: string;
}

/** Everything the POS records. */
export interface PosRecords {
  shiftOpeningFloat: number;
  sales: CompletedSaleItem[];
  returns: ReturnItemRecord[];
  floatEntries: CashFloatEntry[];
  parkedOrders: ParkedOrder[];
  /** IDs of demo jewellery pieces that were sold. */
  soldDemoPieces: number[];
}

/** Contents of /assets/data/pos.json. */
export interface PosSeed {
  records: PosRecords;
  products: PosProduct[];
  jewellery: JewelleryItemResponse[];
}
