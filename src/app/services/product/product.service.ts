import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  CreateProductRequest,
  CreateProductVariantRequest,
  ErrorMessage,
  GetProductsQuery,
  ProductImageResponse,
  ProductResponse,
  ProductVariantResponse,
  UpdateProductRequest,
  UpdateProductVariantRequest,
  VariantBarcodeResponse,
} from '@models/nk-fashion.model';

/**
 * Service for managing products and product variants via /api/products.
 */
@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly apiUrl: string = '/api/products';

  constructor(private readonly http: HttpClient) {}

  /**
   * Searches and lists products with optional filters.
   *
   * @param query Optional filter parameters.
   * @returns Observable emitting matching products ordered by name.
   */
  public getProducts(query?: GetProductsQuery): Observable<ProductResponse[]> {
    let params: HttpParams = new HttpParams();
    if (query) {
      if (query.search && query.search.trim().length > 0) {
        params = params.set('search', query.search.trim());
      }
      if (query.categoryId !== undefined && query.categoryId !== null) {
        params = params.set('categoryId', query.categoryId);
      }
      if (query.brandId !== undefined && query.brandId !== null) {
        params = params.set('brandId', query.brandId);
      }
      if (query.productType !== undefined && query.productType !== null) {
        params = params.set('productType', query.productType);
      }
      if (query.isActive !== undefined && query.isActive !== null) {
        params = params.set('isActive', query.isActive);
      }
      if (query.isFeatured !== undefined && query.isFeatured !== null) {
        params = params.set('isFeatured', query.isFeatured);
      }
    }

    return this.http.get<ProductResponse[]>(this.apiUrl, {
      withCredentials: true,
      params,
    });
  }

  /**
   * Retrieves a single product by ID.
   *
   * @param id Product identifier.
   * @returns Observable emitting the matching product.
   */
  public getProductById(id: number): Observable<ProductResponse> {
    return this.http.get<ProductResponse>(`${this.apiUrl}/${id}`, {
      withCredentials: true,
    });
  }

  /**
   * Creates a new product.
   *
   * @param payload Product creation payload.
   * @returns Observable emitting the created product.
   */
  public createProduct(
    payload: CreateProductRequest,
  ): Observable<ProductResponse> {
    return this.http.post<ProductResponse>(this.apiUrl, payload, {
      withCredentials: true,
    });
  }

  /**
   * Updates an existing product.
   *
   * @param id Product identifier.
   * @param payload Updated product fields.
   * @returns Observable emitting the updated product.
   */
  public updateProduct(
    id: number,
    payload: UpdateProductRequest,
  ): Observable<ProductResponse> {
    return this.http.put<ProductResponse>(`${this.apiUrl}/${id}`, payload, {
      withCredentials: true,
    });
  }

  /**
   * Deletes a product.
   *
   * @param id Product identifier.
   * @returns Observable emitting the API's confirmation.
   */
  public deleteProduct(id: number): Observable<ErrorMessage> {
    return this.http.delete<ErrorMessage>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }

  /**
   * Lists the photos of a product.
   *
   * @param productId Product identifier.
   * @returns Observable emitting the photos in display order.
   */
  public getProductImages(productId: number): Observable<ProductImageResponse[]> {
    return this.http.get<ProductImageResponse[]>(`${this.apiUrl}/${productId}/images`, {
      withCredentials: true,
    });
  }

  /**
   * Uploads photos: up to 10 JPG, PNG or WebP files of 10 MB each.
   *
   * @param productId Product identifier.
   * @param files The photos.
   * @returns Observable emitting the saved photos.
   */
  public uploadProductImages(productId: number, files: File[]): Observable<ProductImageResponse[]> {
    const form: FormData = new FormData();
    files.forEach((file: File): void => form.append('files', file));
    return this.http.post<ProductImageResponse[]>(`${this.apiUrl}/${productId}/images`, form, {
      withCredentials: true,
    });
  }

  /**
   * Makes a photo the product's main photo.
   *
   * @param productId Product identifier.
   * @param imageId Photo identifier.
   * @returns Observable completing when it is saved.
   */
  public setPrimaryImage(productId: number, imageId: number): Observable<unknown> {
    return this.http.put<unknown>(
      `${this.apiUrl}/${productId}/images/${imageId}/primary`,
      {},
      { withCredentials: true },
    );
  }

  /**
   * Deletes a photo.
   *
   * @param productId Product identifier.
   * @param imageId Photo identifier.
   * @returns Observable completing when it is deleted.
   */
  public deleteProductImage(productId: number, imageId: number): Observable<unknown> {
    return this.http.delete<unknown>(`${this.apiUrl}/${productId}/images/${imageId}`, {
      withCredentials: true,
    });
  }

  /**
   * Creates the barcode of a variant.
   *
   * @param productId Parent product identifier.
   * @param id Variant identifier.
   * @returns Observable emitting the barcode.
   */
  public createVariantBarcode(productId: number, id: number): Observable<VariantBarcodeResponse> {
    return this.http.post<VariantBarcodeResponse>(
      `${this.apiUrl}/${productId}/variants/${id}/barcode`,
      {},
      { withCredentials: true },
    );
  }

  /**
   * Lists all variants belonging to a product.
   *
   * @param productId Parent product identifier.
   * @returns Observable emitting variants ordered by size and colour.
   */
  public getProductVariants(
    productId: number,
  ): Observable<ProductVariantResponse[]> {
    return this.http.get<ProductVariantResponse[]>(
      `${this.apiUrl}/${productId}/variants`,
      { withCredentials: true },
    );
  }

  /**
   * Retrieves a specific product variant by ID.
   *
   * @param productId Parent product identifier.
   * @param id Variant identifier.
   * @returns Observable emitting the matching variant.
   */
  public getProductVariantById(
    productId: number,
    id: number,
  ): Observable<ProductVariantResponse> {
    return this.http.get<ProductVariantResponse>(
      `${this.apiUrl}/${productId}/variants/${id}`,
      { withCredentials: true },
    );
  }

  /**
   * Creates a new variant under a product.
   *
   * @param productId Parent product identifier.
   * @param payload Variant creation payload.
   * @returns Observable emitting the created variant.
   */
  public createProductVariant(
    productId: number,
    payload: CreateProductVariantRequest,
  ): Observable<ProductVariantResponse> {
    return this.http.post<ProductVariantResponse>(
      `${this.apiUrl}/${productId}/variants`,
      payload,
      { withCredentials: true },
    );
  }

  /**
   * Updates an existing product variant.
   *
   * @param productId Parent product identifier.
   * @param id Variant identifier.
   * @param payload Updated variant fields.
   * @returns Observable emitting the updated variant.
   */
  public updateProductVariant(
    productId: number,
    id: number,
    payload: UpdateProductVariantRequest,
  ): Observable<ProductVariantResponse> {
    return this.http.put<ProductVariantResponse>(
      `${this.apiUrl}/${productId}/variants/${id}`,
      payload,
      { withCredentials: true },
    );
  }

  /**
   * Soft-deletes (deactivates) a product variant.
   *
   * @param productId Parent product identifier.
   * @param id Variant identifier.
   * @returns Observable completing when deactivation succeeds.
   */
  public deactivateProductVariant(
    productId: number,
    id: number,
  ): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/${productId}/variants/${id}`,
      { withCredentials: true },
    );
  }
}

