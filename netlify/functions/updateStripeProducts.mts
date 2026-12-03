import dotenv from "dotenv";

dotenv.config({path: ".env.production", override: true}); // Production keys for updating Live Mode

/**
 * Sync saved Stripe Product data with Supabase
 *
 * When run without a body, updates all Stripe products to match Supabase, otherwise just updates based on the change
 * reported by the body. Must be in `WebhookPayload` format
 *
 * This function is primarily designed to be called by a Supabase Webhook.
 * For local development, use Cloudflared tunnel or similar with `cloudflared tunnel run`.
 *
 * ---
 * # Query String Parameters
 * Specify `archiveAllOldPrices` query string parameter to request that all old Stripe prices are archived, instead of
 * just the current default. This isn't done by default to save on API calls and resources since it shouldn't be
 * necessary more than once.
 *
 * Specify `sku` as a Supabase product SKU to request that a specific SKU be updated. This only works if the body is
 * empty and the request is local (i.e. running in Netlify Local Development Environment). This is only designed to be
 * used in development and is not an available option in production.
 *
 * Specify 'liveMode' to update products in live mode. Only works if STRIPE_SECRET_KEY is supplied in `.env.production`.
 *
 * @endpoint POST /.netlify/functions/updateStripeProducts
 * @see [Supabase Documentation](https://supabase.com/docs/guides/database/webhooks)
 * @see [Webhook Configuration](https://supabase.com/dashboard/project/iumlpfiybqlkwoscrjzt/integrations/webhooks/webhooks)
 * @see WebhookPayload
 */
export default async function handler() {
    // try {
//     // Check form of request
//     if (request.method !== "POST" && request.method !== "GET") {
//         console.error(`Method ${request.method} not allowed`)
//         return new Response(`Method ${request.method} not allowed`, {status: 405});
//     } else if (request.headers.get("Content-Type") !== "application/json" && request.method == "POST") {
//         console.error("'Content-Type' must be 'application/json'")
//         return new Response("'Content-Type' must be 'application/json'", {status: 412})
//     }
//
//     // Authorise request.
//     // Key is static so this isn't a hard and fast check, should still be careful with request contents.
//     if (request.headers.get("Authorization") != `Bearer ${process.env.SUPABASE_WEBHOOK_SIGNING_SECRET}`) {
//         return new Response(undefined, {status: 403})
//     }
//
//     const searchParams = new URL(request.url).searchParams
//
//     // Check if request was called locally.
//     // Locally, this function can be run to update products without need for a change to the products table.
//     let local = context.ip === "::1"
//     let livemode = searchParams.has("liveMode") && local
//
//     const body = await request.json()
//     const archiveAllOldPrices = searchParams.has("archiveAllOldPrices")
//     let payload // Supabase Webhook Payload (If this is a webhook request)
//     switch (body.type) {
//         case "INSERT": // Add a new product on Stripe
//             payload = await processBody(request);
//             await handleInsertCase(payload.record, testModeStripe)
//             break;
//         case "UPDATE": // Update product data on Stripe
//             payload = await processBody(request);
//             await handleUpdateCase(payload.record, archiveAllOldPrices, testModeStripe)
//             break;
//         case "DELETE": // Remove a product from Stripe
//             payload = await processBody(request);
//             await handleDeleteCase(payload.old_record, testModeStripe);
//             break;
//         default: // Payload not from Supabase, if local, update the product from query string.
//             if (local && searchParams.has("sku")) {
//                 /** Stripe object, in live mode if requested to be so */
//                 if (livemode) console.log(`Livemode update enabled, will update products on live mode if STRIPE_SECRET_KEY key has been supplied in .env.production`)
//                 if (!process.env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY does not exist!")
//                 const stripe = livemode
//                     ? new Stripe(process.env.STRIPE_SECRET_KEY, {apiVersion: '2025-08-27.basil'})
//                     : testModeStripe;
//                 const sku = Number(searchParams.get("sku")!);
//                 if (!Number.isNaN(Number(sku))) {
//                     await updateFromSku(
//                         sku,
//                         stripe,
//                         searchParams.has("archiveAllOldPrices"),
//                         body
//                     )
//                 }
//             } else if (local) {
//                 return new Response(
//                     "Local request and no body provided, but no `sku` query string parameter was provided.",
//                     {status: 400}
//                 );
//             } else {
//                 return new Response(
//                     "Invalid Payload",
//                     {status: 400}
//                 )
//             }
//             break;
//     }
//
//     return new Response(undefined)
//
// } catch(error: unknown) {
//     if (VALIDATORS.StatusedError(error)) {
//         const netlifyFunctionError = error as StatusedError;
//         return new Response(netlifyFunctionError.message, {status: netlifyFunctionError.status});
//     } else {
//         console.error(error)
//         return new Response(undefined, {status: 500})
//     }
// }
}
//
// /**
//  * Validate the body of the request and return a typed version of the body.
//  */
// async function processBody(body: any): Promise<WebhookPayload> {
//     if (!VALIDATORS.WebhookPayload(body)) {
//         throw new StatusedError("Request body malformed", 400);
//     }
//     return body as WebhookPayload;
// }
//
// /**
//  * Update a product on Stripe with the data from the given Supabase product.
//  * @param stripeProduct The product to update on Stripe.
//  * @param supabaseProduct The data to update the Stripe product with.
//  * @param stripe Stripe object to use for update
//  * @param archiveAllOldPrices Whether to archive all the old prices, instead of just the current default, when updating
//  * prices.
//  * @param cachedExchangeRates Cached conversion rates to prevent having to fetch new ones
//  */
// async function updateStripeProduct(
//     stripeProduct: Stripe.Product,
//     supabaseProduct: ProductData,
//     stripe: Stripe,
//     archiveAllOldPrices = false,
//     cachedExchangeRates?: ExchangeRates
// ) {
//     console.log(`Updating ${supabaseProduct.name} on Stripe...`)
//
//     // Update price data for the product
//     const unit_amount = Math.round(supabaseProduct.price*100)
//     const lookup_key = `${supabaseProduct.sku}_${supabaseProduct.name}`
//     const currency_options = await generateStripeCurrencyOptions(
//         Math.round(supabaseProduct.price*100),
//         "PRODUCT",
//         undefined,
//         cachedExchangeRates
//     )
//     process.stdout.write("Updating Stripe price data - Saving new price data... ")
//     const newPrice = await stripe.prices.create({ // Create new price
//         product: stripeProduct.id,
//         currency: "gbp",
//         tax_behavior: "inclusive",
//         unit_amount,
//         currency_options,
//         lookup_key,
//         transfer_lookup_key: true
//     })
//     process.stdout.write("\r\x1b[K") // Clear line
//     process.stdout.write("Updated Stripe price data, updating other data... ")
//
//     // Update all other data for the product
//     const imageURL = getImageURL(supabaseProduct.images[0])
//     await stripe.products.update(stripeProduct.id, {
//         description: supabaseProduct.description,
//         name: supabaseProduct.name,
//         images: imageURL ? [imageURL] : [],
//         metadata: {
//             category_id: supabaseProduct.category.id,
//             category: supabaseProduct.category.name,
//             sku: supabaseProduct.sku
//         },
//         url: `https://thisshopissogay.com/products/${supabaseProduct.sku}`,
//         default_price: newPrice.id // Set default price to the newly created one
//     })
//
//     // Deactivate old price(s)
//     if (archiveAllOldPrices) {
//         process.stdout.write("\r\x1b[K") // Clear line
//         process.stdout.write("Updated Stripe product data, archiving all old prices... ")
//         // Archive all prices other than the one we just set
//         const prices = await stripe.prices.list({product: stripeProduct.id})
//         for (const price of prices.data) {
//             if (price.id === newPrice.id) {continue}
//             process.stdout.write("\r\x1b[K") // Clear line
//             process.stdout.write(`Updated Stripe product data, archiving old price: ${price.id}... `)
//             await stripe.prices.update(price.id, {active: false})
//         }
//
//     } else {
//         process.stdout.write("\r\x1b[K") // Clear line
//         process.stdout.write("Updated Stripe product data, archiving old price... ")
//         // Just deactive the last default price.
//         // Note that stripeProduct.default_price is locally still set to the OLD default price, not the one we just set.
//         await stripe.prices.update(stripeProduct.default_price as string, {active: false})
//     }
//     process.stdout.write("\r\x1b[K") // Clear line
// }
//
// /**
//  * Create a new product on Stripe with the data from the given Supabase product.
//  * @param supabaseProduct The data to create the new Stripe product to match.
//  * @param stripe The Stripe object to create the product with
//  * @param cachedExchangeRates Cached conversion rates to prevent having to fetch new ones.
//  */
// async function createStripeProduct(
//     supabaseProduct: ProductData,
//     stripe: Stripe,
//     cachedExchangeRates?: ExchangeRates
// ) {
//     console.log(`Creating new Stripe product for ${supabaseProduct.name}`);
//     // Update price data for the product
//     const unit_amount = Math.round(supabaseProduct.price*100)
//     const lookup_key = `${supabaseProduct.sku}_${supabaseProduct.name}`
//     const currency_options = await generateStripeCurrencyOptions(
//         Math.round(supabaseProduct.price*100),
//         "PRODUCT",
//         undefined,
//         cachedExchangeRates
//     )
//
//     process.stdout.write("Creating Stripe product... ")
//     // Create product
//     const imageURL = getImageURL(supabaseProduct.images[0])
//     const newProd = await stripe.products.create({
//         description: supabaseProduct.description ?? undefined,
//         name: supabaseProduct.name,
//         images: imageURL ? [imageURL] : [],
//         metadata: {
//             category_id: supabaseProduct.category.id,
//             category: supabaseProduct.category.name,
//             sku: supabaseProduct.sku
//         },
//         url: `https://thisshopissogay.com/products/${supabaseProduct.sku}`,
//         default_price_data: { // Create new price
//             currency: "gbp",
//             tax_behavior: "inclusive",
//             unit_amount,
//             currency_options,
//         }
//     })
//
//     process.stdout.write("\r\x1b[K") // Clear line
//     process.stdout.write("Updating price lookup key... ")
//     // Update lookup key for the newly created price
//     await stripe.prices.update(newProd.default_price as string, {
//         lookup_key, transfer_lookup_key: true
//     })
//     process.stdout.write("\r\x1b[K") // Clear line
// }
//
// /** Handle insertion of a new product record .
//  * @param prod The new product record
//  * @param stripe Stripe object to handle the insert case with
//  */
// async function handleInsertCase(prod: RawProductData, stripe: Stripe) {
//     const supabaseProd = await getProducts(supabaseAnon, [prod.sku]);
//     await createStripeProduct(supabaseProd[0], stripe);
// }
//
// /** Handle deletion of a product record.
//  * @param prod The contents of the record prior to deletion
//  * @param stripe The Stripe object to handle the deletion with
//  */
// async function handleDeleteCase(prod: RawProductData, stripe: Stripe) {
//     const stripeProd = await fetchStripeProduct(prod.sku, undefined, stripe)
//     if (stripeProd) {
//         await stripe.products.update(stripeProd.id, {active: false})
//     }
// }
//
// /** Handle updating an existing product record.
//  * @param prod The new product record.
//  * @param archiveAllOldPrices Whether to archive all the old prices, instead of just the current default, when updating
//  * prices.
//  * @param stripe Stripe object to handle the update with
//  */
// async function handleUpdateCase(prod: RawProductData, archiveAllOldPrices = false, stripe: Stripe) {
//     const supabaseProds = await getProducts(supabaseAnon, [prod.sku]);
//     const stripeProd = await fetchStripeProduct(prod.sku, undefined, stripe)
//     if (stripeProd && supabaseProds.length > 0) {
//         await updateStripeProduct(stripeProd, supabaseProds[0], stripe, archiveAllOldPrices)
//     }
// }
//
// /**
//  * Update to product on Stripe from only a Supabase SKU. If no Stripe product exists, create one.
//  * @param sku The SKU on supabase of the product to update from
//  * @param stripe The Stripe object to handle the update with
//  * @param archiveAllOldPrices Whether to archive all old prices, or just the current default
//  * @param cachedExchangeRates Cached exchange rates to prevent having to fetch them for every update
//  */
// async function updateFromSku(sku: number, stripe: Stripe, archiveAllOldPrices = false, cachedExchangeRates?: ExchangeRates) {
//     const supabaseProds = await getProducts(supabaseAnon, [sku]);
//     const stripeProd = await fetchStripeProduct(sku, undefined, stripe);
//     if (stripeProd && supabaseProds.length > 0) {
//         await updateStripeProduct(stripeProd, supabaseProds[0], stripe, archiveAllOldPrices, cachedExchangeRates)
//     } else if (supabaseProds.length > 0) {
//         await createStripeProduct(supabaseProds[0], stripe, cachedExchangeRates)
//     }
// }