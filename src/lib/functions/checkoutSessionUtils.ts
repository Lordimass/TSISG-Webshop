import {stripe} from "@/lib/stripe/server.ts";
import Stripe from "stripe";
import type {StripeProduct, StripeProductMeta} from "../../../netlify/lib/getCheckoutSessionItems.ts";
import {createClient} from "@/lib/supabase/server.ts";
import {getProducts} from "@/lib/functions/supabaseRPC.ts";
import {BasketProduct} from "@/lib";

/**
 * Get basket products associated with the order
 *
 * @param supabase SupabaseClient to use to fetch the products.
 * @param sessionId The ID of the checkout session from which to fetch line items.
 */

export async function getCheckoutSessionItems(sessionId: string): Promise<BasketProduct[]> {
    const resp: {data: any[]} = await stripe.checkout.sessions.listLineItems(sessionId, {
        limit: 100
    });
    console.log(`Checkout Session Line Items: ${JSON.stringify(resp)}`)

    // Find all the products associated with the line items
    const productIDs = resp.data.map(item => {
        if (!item.price) throw new Error("Line item is missing price!");
        return item.price.product as string;
    });
    const productsResp: {data: StripeProduct[]} = await stripe.products.list({ids: productIDs});
    const products = productsResp.data.filter(item => {
        if (!item.metadata.sku) {
            console.warn("Stripe product " + item.id + " missing metadata SKU!")
            return false;
        }
        return true;
    })

    const supabase = await createClient()
    // Fetch supabase items associated with these line items
    const supabaseProducts = await getProducts(supabase, products.map(p => p.metadata.sku))
    // Add quantities for each

    return supabaseProducts.map(p => {
        const stripeProduct = products.find(stripeProduct => p.sku.toString() === stripeProduct.metadata.sku);
        if (!stripeProduct) throw new Error("No stripe product mapped to product with SKU " + p.sku)
        const lineItem = resp.data.find(lineItem => lineItem.price.id = stripeProduct.id)
        return new BasketProduct(p.sku, lineItem.quantity, p)
    })
}

function getProductMetadata(product: Stripe.Product): StripeProductMeta {
    if (!product.metadata) throw new Error("Product is missing metadata");
    const metadata: StripeProductMeta = product.metadata as unknown as StripeProductMeta
    if (!metadata.sku) throw new Error("Product is missing required metadata.");
    return metadata
}