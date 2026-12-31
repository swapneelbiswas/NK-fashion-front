# Product Details Page

Route: `/product/:id`, public. The code is in `src/app/pages/common/product-details`.

## What it shows

- Photos with thumbnails, or a drawing when a product has none.
- Brand, name, price including GST, description, details and delivery information.
- **Clothing and accessories:** colour and size. Combinations that don't exist are crossed out, and the price follows the choice.
- **Jewellery:** the pieces in stock. Each is a single item with its own weight and price.
- Other products of the same category.

## Where the data comes from

`StorefrontService` loads the product, its variants and its jewellery pieces. `CartService` keeps the bag in `localStorage`, shared by the shop and this page.

`GET /api/products` currently needs a staff account. Until the backend opens it to guests, shoppers see the example products from `public/assets/data/products.json`. Those can be viewed, but not ordered with real accounts.

## Ordering

`StoreOrderService.placeOnline` creates a draft order, compares its total with the one shown, and confirms it, which reserves the stock. If anything fails the draft is cancelled and the bag is kept. Orders are cash on delivery, as the API has no payments.
