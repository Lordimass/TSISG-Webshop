import Stripe from "stripe";
import {Basket} from "@/lib";
import {getProducts} from "@/lib/functions/supabaseRPC.ts";
import {type NextRequest, NextResponse} from "next/server";
import {stripe} from "@/lib/stripe/server.ts";
import {createClient} from "@/lib/supabase/server.ts";
import {fetchStripeProduct} from "@/lib/stripe/serverFunctions.ts";

interface Body {
    basket: Basket;
}

export async function POST(request: NextRequest) {
    console.log(process.env.STRIPE_SECRET_KEY)
    if (!stripe) return new NextResponse(
        "Stripe client not initialised, check STRIPE_SECRET_KEY environment variable",
        {status: 500}
    );

    let {basket} = await request.json() as Body

    // Verify and update basket data with up-to-date information
    const priceCheckResp = await updateBasketData(basket);
    if (!priceCheckResp.ok) return priceCheckResp
    else basket = await priceCheckResp.json()

    // Fetch list of Stripe prices matching the Supabase products.
    const allStripeProducts: Stripe.Product[] = (await stripe.products.list({active: true})).data;
    const stripePrices = await Promise.all(
        basket.products.map(
            async prod => {
                // Fetch matching Stripe Product
                const stripeProd = await fetchStripeProduct(prod.sku, allStripeProducts)
                if (!stripeProd) {return new NextResponse(
                    `Couldn't find a Stripe product matching product: ${prod.sku} ${prod.name}`,
                    {status: 500}
                )}
                // Extract price ID
                if (!stripeProd.default_price) {return new NextResponse(
                    `No default price found on product: ${prod.sku} ${prod.name}`,
                    {status: 500}
                )}
                if (typeof stripeProd.default_price === "string") {
                    return {price: stripeProd.default_price, quantity: prod.basketQuantity}
                } else {
                    return {price: stripeProd.default_price.id, quantity: prod.basketQuantity}
                }
            }
        )
    )

    return new Response(JSON.stringify(stripePrices), {status: 200})
}

/**
 * Update price and images information to make sure it matches the database and hasn't been tampered with
 *
 * This has to be done as part of the stripe prices fetch flow to ensure there's no possibility for bad
 * actors to tamper with the basket before its sent to this function
 */
async function updateBasketData(basket: Basket) {

    // Fetch products
    const freshProducts = await getProducts(
        await createClient(), basket.products.map(p=> p.sku),
        false,
    )

    // Check and amend prices
    for (let i=0; i<basket.products.length; i++) {
        const basketItem = basket.products[i]
        for (let j=0; j<freshProducts.length; j++) {
            const dataItem = freshProducts[i]
            if (dataItem.sku == basketItem.sku) {
                basketItem.price = dataItem.price
                basketItem.images = dataItem.images
            }
        }
    }
    return new Response(JSON.stringify(basket), {status: 200})
}